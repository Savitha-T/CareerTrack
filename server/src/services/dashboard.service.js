const mongoose = require('mongoose');
const {
  Application,
  Certification,
  Interview,
  Internship,
  Job,
  NotificationOutbox,
  Resume,
  Skill,
  StudentProfile,
  User,
} = require('../models');
const { calculateProfileCompletion } = require('./student-profile.service');
const { listStudentNotifications } = require('./notification.service');

const APPLICATION_STATUSES = Application.schema.path('status').enumValues;
const OPPORTUNITY_STATUSES = Job.schema.path('status').enumValues;
const INTERVIEW_STATUSES = Interview.schema.path('status').enumValues;
const INTERVIEW_RESULTS = Interview.schema.path('result').enumValues;
const ACTIVE_APPLICATION_STATUSES = new Set([
  'pending',
  'under_review',
  'shortlisted',
  'interview_scheduled',
]);

function getStatusCounts(statuses, rows) {
  const counts = new Map(
    rows.map((row) => [row._id, row.count]),
  );
  return statuses.map((status) => ({
    status,
    count: counts.get(status) || 0,
  }));
}

function summarizeApplicationCounts(statusCounts) {
  return statusCounts.reduce((summary, item) => {
    summary.total += item.count;
    if (ACTIVE_APPLICATION_STATUSES.has(item.status)) {
      summary.active += item.count;
    }
    return summary;
  }, { total: 0, active: 0 });
}

function dateBucketStart(date, granularity) {
  const bucket = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  ));
  if (granularity === 'week') {
    const daysSinceMonday = (bucket.getUTCDay() + 6) % 7;
    bucket.setUTCDate(bucket.getUTCDate() - daysSinceMonday);
  } else if (granularity === 'month') {
    bucket.setUTCDate(1);
  }
  return bucket;
}

function advanceDateBucket(date, granularity) {
  const next = new Date(date);
  if (granularity === 'week') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (granularity === 'month') {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next;
}

function fillTrendBuckets(rows, from, to, granularity) {
  const counts = new Map(
    rows.map((row) => [new Date(row._id).toISOString(), row.count]),
  );
  const buckets = [];
  const finalBucket = dateBucketStart(to, granularity);
  let current = dateBucketStart(from, granularity);

  while (current <= finalBucket) {
    const period = current.toISOString();
    buckets.push({
      period,
      applications: counts.get(period) || 0,
    });
    current = advanceDateBucket(current, granularity);
  }

  return buckets;
}

function getPagination(query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 5 : Number(query.limit);
  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function paginationMetadata(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

async function getStudentApplications(studentId, pagination) {
  const [result = {}] = await Application.aggregate([
    { $match: { student: new mongoose.Types.ObjectId(studentId) } },
    {
      $facet: {
        byStatus: [
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ],
        recentTotal: [{ $count: 'total' }],
        recent: [
          { $sort: { appliedAt: -1, _id: -1 } },
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $lookup: {
              from: Job.collection.name,
              localField: 'job',
              foreignField: '_id',
              as: 'job',
            },
          },
          {
            $unwind: {
              path: '$job',
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $lookup: {
              from: Internship.collection.name,
              localField: 'internship',
              foreignField: '_id',
              as: 'internship',
            },
          },
          {
            $unwind: {
              path: '$internship',
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $project: {
              _id: 1,
              opportunityType: 1,
              status: 1,
              appliedAt: 1,
              opportunity: {
                $cond: [
                  { $eq: ['$opportunityType', 'job'] },
                  {
                    _id: '$job._id',
                    title: '$job.title',
                    company: '$job.company',
                  },
                  {
                    _id: '$internship._id',
                    title: '$internship.title',
                    company: '$internship.company',
                  },
                ],
              },
            },
          },
        ],
      },
    },
  ]);
  const byStatus = getStatusCounts(
    APPLICATION_STATUSES,
    result.byStatus || [],
  );
  const totals = summarizeApplicationCounts(byStatus);
  const recentTotal = result.recentTotal?.[0]?.total || 0;

  return {
    total: totals.total,
    byStatus,
    recent: result.recent || [],
    pagination: paginationMetadata(
      pagination.page,
      pagination.limit,
      recentTotal,
    ),
  };
}

function interviewDashboardProjection() {
  return {
    _id: '$interview._id',
    application: {
      _id: '$_id',
      status: '$status',
      opportunityType: '$opportunityType',
    },
    round: '$interview.round',
    type: '$interview.type',
    scheduledAt: '$interview.scheduledAt',
    durationMinutes: '$interview.durationMinutes',
    format: '$interview.format',
    meetingUrl: '$interview.meetingUrl',
    location: '$interview.location',
    status: '$interview.status',
    result: '$interview.result',
    score: '$interview.score',
  };
}

async function getStudentInterviews(studentId, pagination, now) {
  const matchFutureScheduled = {
    'interview.status': 'scheduled',
    'interview.scheduledAt': { $gt: now },
  };
  const matchHistory = {
    $or: [
      { 'interview.scheduledAt': { $lte: now } },
      { 'interview.status': { $in: ['completed', 'cancelled'] } },
    ],
  };
  const [result = {}] = await Application.aggregate([
    { $match: { student: new mongoose.Types.ObjectId(studentId) } },
    {
      $lookup: {
        from: Interview.collection.name,
        localField: '_id',
        foreignField: 'application',
        as: 'interview',
      },
    },
    { $unwind: '$interview' },
    {
      $facet: {
        upcoming: [
          { $match: matchFutureScheduled },
          { $sort: { 'interview.scheduledAt': 1, 'interview._id': 1 } },
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          { $project: interviewDashboardProjection() },
        ],
        upcomingTotal: [
          { $match: matchFutureScheduled },
          { $count: 'total' },
        ],
        recent: [
          { $match: matchHistory },
          { $sort: { 'interview.scheduledAt': -1, 'interview._id': -1 } },
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          { $project: interviewDashboardProjection() },
        ],
        recentTotal: [
          { $match: matchHistory },
          { $count: 'total' },
        ],
        counts: [
          {
            $group: {
              _id: {
                status: '$interview.status',
                result: '$interview.result',
              },
              count: { $sum: 1 },
              upcomingCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$interview.status', 'scheduled'] },
                        { $gt: ['$interview.scheduledAt', now] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
      },
    },
  ]);

  const countsByStatus = new Map();
  const countsByResult = new Map();
  let total = 0;
  let upcomingTotalCount = 0;
  for (const row of result.counts || []) {
    countsByStatus.set(
      row._id.status,
      (countsByStatus.get(row._id.status) || 0) + row.count,
    );
    countsByResult.set(
      row._id.result,
      (countsByResult.get(row._id.result) || 0) + row.count,
    );
    total += row.count;
    upcomingTotalCount += row.upcomingCount;
  }

  const byStatus = getStatusCounts(
    INTERVIEW_STATUSES,
    [...countsByStatus].map(([_id, count]) => ({ _id, count })),
  );
  const byResult = getStatusCounts(
    INTERVIEW_RESULTS,
    [...countsByResult].map(([_id, count]) => ({ _id, count })),
  );

  return {
    total,
    byStatus,
    byResult: byResult.map(({ status, count }) => ({
      result: status,
      count,
    })),
    upcoming: result.upcoming || [],
    upcomingPagination: paginationMetadata(
      pagination.page,
      pagination.limit,
      result.upcomingTotal?.[0]?.total || 0,
    ),
    recent: result.recent || [],
    recentPagination: paginationMetadata(
      pagination.page,
      pagination.limit,
      result.recentTotal?.[0]?.total || 0,
    ),
    upcomingCount: upcomingTotalCount,
  };
}

async function getStudentProfileSummary(studentId) {
  const profile = await StudentProfile.findOne({ user: studentId })
    .select(
      'headline bio phone location education linkedinUrl githubUrl portfolioUrl',
    )
    .lean();

  if (!profile) {
    return {
      completion: calculateProfileCompletion(null),
      skills: { total: 0, technical: 0, soft: 0 },
      certifications: { total: 0 },
      resumes: { total: 0, hasPrimary: false },
    };
  }

  const [skillCounts, certificationCount, resumeCounts] = await Promise.all([
    Skill.aggregate([
      { $match: { studentProfile: profile._id } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]),
    Certification.countDocuments({ studentProfile: profile._id }),
    Resume.aggregate([
      { $match: { studentProfile: profile._id, isDeleted: { $ne: true } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          primary: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$isPrimary', true] },
                    { $ne: [{ $ifNull: ['$storageKey', null] }, null] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  const skillCountMap = new Map(skillCounts.map((row) => [row._id, row.count]));
  const technical = skillCountMap.get('technical') || 0;
  const soft = skillCountMap.get('soft') || 0;
  const profileSkills = [
    ...(technical > 0 ? [{ category: 'technical' }] : []),
    ...(soft > 0 ? [{ category: 'soft' }] : []),
  ];

  return {
    completion: calculateProfileCompletion(
      profile,
      profileSkills,
      certificationCount > 0 ? [{}] : [],
    ),
    skills: {
      total: technical + soft,
      technical,
      soft,
    },
    certifications: { total: certificationCount },
    resumes: {
      total: resumeCounts[0]?.total || 0,
      hasPrimary: (resumeCounts[0]?.primary || 0) > 0,
    },
  };
}

async function getStudentDashboard(studentId, query = {}, now = new Date()) {
  const pagination = getPagination(query);
  const [profile, applications, interviews, activity] = await Promise.all([
    getStudentProfileSummary(studentId),
    getStudentApplications(studentId, pagination),
    getStudentInterviews(studentId, pagination, now),
    listStudentNotifications(studentId, {
      page: pagination.page,
      limit: pagination.limit,
    }),
  ]);

  const applicationCounts = new Map(
    applications.byStatus.map((row) => [row.status, row.count]),
  );
  const activeApplications = APPLICATION_STATUSES
    .filter((status) => ACTIVE_APPLICATION_STATUSES.has(status))
    .reduce((total, status) => total + (applicationCounts.get(status) || 0), 0);

  return {
    profileCompletion: profile.completion,
    applications: {
      total: applications.total,
      byStatus: applications.byStatus,
      recent: applications.recent,
      pagination: applications.pagination,
    },
    interviews: {
      total: interviews.total,
      byStatus: interviews.byStatus,
      byResult: interviews.byResult,
      upcomingCount: interviews.upcomingCount,
      upcoming: interviews.upcoming,
      upcomingPagination: interviews.upcomingPagination,
      recent: interviews.recent,
      recentPagination: interviews.recentPagination,
    },
    skills: profile.skills,
    certifications: profile.certifications,
    resumes: profile.resumes,
    placementProgress: {
      applicationsSubmitted: applications.total,
      activeApplications,
      shortlistedApplications: applicationCounts.get('shortlisted') || 0,
      interviewScheduledApplications:
        applicationCounts.get('interview_scheduled') || 0,
      selectedApplications: applicationCounts.get('selected') || 0,
      upcomingInterviews: interviews.upcomingCount,
      completedInterviews:
        interviews.byStatus.find((row) => row.status === 'completed')?.count || 0,
      hasPrimaryResume: profile.resumes.hasPrimary,
    },
    recentActivity: {
      items: activity.notifications,
      pagination: activity.pagination,
    },
  };
}

async function getOpportunitySummary(Model) {
  const rows = await Model.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = getStatusCounts(OPPORTUNITY_STATUSES, rows);
  return {
    total: byStatus.reduce((total, row) => total + row.count, 0),
    byStatus,
  };
}

async function getStudentSummary() {
  const [summary = { total: 0, active: 0 }] = await User.aggregate([
    { $match: { role: 'student' } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: {
          $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] },
        },
      },
    },
    { $project: { _id: 0, total: 1, active: 1 } },
  ]);
  return summary;
}

async function getApplicationSummary() {
  const rows = await Application.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = getStatusCounts(APPLICATION_STATUSES, rows);
  return {
    total: byStatus.reduce((total, row) => total + row.count, 0),
    byStatus,
    selectedApplications:
      byStatus.find((row) => row.status === 'selected')?.count || 0,
  };
}

async function getSelectedStudentCount() {
  const [result] = await Application.aggregate([
    { $match: { status: 'selected' } },
    { $group: { _id: '$student' } },
    { $count: 'total' },
  ]);
  return result?.total || 0;
}

async function getApplicationTrends({ from, to, granularity }) {
  const rows = await Application.aggregate([
    { $match: { appliedAt: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: {
          $dateTrunc: {
            date: '$appliedAt',
            unit: granularity,
            timezone: 'UTC',
          },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  return fillTrendBuckets(rows, from, to, granularity);
}

async function getInterviewSummary() {
  const rows = await Interview.aggregate([
    {
      $group: {
        _id: { status: '$status', result: '$result' },
        count: { $sum: 1 },
      },
    },
  ]);
  const statusCounts = new Map();
  const resultCounts = new Map();
  let total = 0;
  for (const row of rows) {
    statusCounts.set(
      row._id.status,
      (statusCounts.get(row._id.status) || 0) + row.count,
    );
    resultCounts.set(
      row._id.result,
      (resultCounts.get(row._id.result) || 0) + row.count,
    );
    total += row.count;
  }
  return {
    total,
    byStatus: getStatusCounts(
      INTERVIEW_STATUSES,
      [...statusCounts].map(([_id, count]) => ({ _id, count })),
    ),
    byResult: getStatusCounts(
      INTERVIEW_RESULTS,
      [...resultCounts].map(([_id, count]) => ({ _id, count })),
    ).map(({ status, count }) => ({ result: status, count })),
  };
}

async function getRecentAdminApplications(pagination) {
  const [result = {}] = await Application.aggregate([
    { $sort: { appliedAt: -1, _id: -1 } },
    {
      $facet: {
        total: [{ $count: 'total' }],
        applications: [
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $lookup: {
              from: User.collection.name,
              localField: 'student',
              foreignField: '_id',
              as: 'student',
            },
          },
          { $unwind: { path: '$student', preserveNullAndEmptyArrays: true } },
          {
            $lookup: {
              from: Job.collection.name,
              localField: 'job',
              foreignField: '_id',
              as: 'job',
            },
          },
          { $unwind: { path: '$job', preserveNullAndEmptyArrays: true } },
          {
            $lookup: {
              from: Internship.collection.name,
              localField: 'internship',
              foreignField: '_id',
              as: 'internship',
            },
          },
          {
            $unwind: {
              path: '$internship',
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $project: {
              _id: 1,
              opportunityType: 1,
              status: 1,
              appliedAt: 1,
              student: {
                _id: '$student._id',
                name: '$student.name',
                email: '$student.email',
              },
              opportunity: {
                $cond: [
                  { $eq: ['$opportunityType', 'job'] },
                  {
                    _id: '$job._id',
                    title: '$job.title',
                    company: '$job.company',
                  },
                  {
                    _id: '$internship._id',
                    title: '$internship.title',
                    company: '$internship.company',
                  },
                ],
              },
            },
          },
        ],
      },
    },
  ]);
  const total = result.total?.[0]?.total || 0;
  return {
    applications: result.applications || [],
    pagination: paginationMetadata(
      pagination.page,
      pagination.limit,
      total,
    ),
  };
}

async function getRecentAdminActivity({ from, to }, pagination) {
  const filter = { createdAt: { $gte: from, $lte: to } };
  const [items, total] = await Promise.all([
    NotificationOutbox.find(filter)
      .select('type title message relatedEntityType relatedEntityId createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    NotificationOutbox.countDocuments(filter),
  ]);
  return {
    items,
    pagination: paginationMetadata(
      pagination.page,
      pagination.limit,
      total,
    ),
  };
}

async function getAdminDashboard(query = {}, dateRange) {
  const pagination = getPagination(query);
  const [
    students,
    jobs,
    internships,
    applications,
    selectedStudents,
    applicationTrends,
    interviews,
    recentApplications,
    recentActivity,
  ] = await Promise.all([
    getStudentSummary(),
    getOpportunitySummary(Job),
    getOpportunitySummary(Internship),
    getApplicationSummary(),
    getSelectedStudentCount(),
    getApplicationTrends(dateRange),
    getInterviewSummary(),
    getRecentAdminApplications(pagination),
    getRecentAdminActivity(dateRange, pagination),
  ]);

  return {
    students,
    opportunities: { jobs, internships },
    applications: {
      total: applications.total,
      byStatus: applications.byStatus,
    },
    selectionOutcomes: {
      selectedApplications: applications.selectedApplications,
      selectedStudents,
      definition:
        'Counts reflect applications currently in selected status; they do not confirm employment or predict outcomes.',
    },
    applicationTrends: {
      from: dateRange.from,
      to: dateRange.to,
      granularity: dateRange.granularity,
      buckets: applicationTrends,
    },
    interviews,
    recentApplications,
    recentActivity,
  };
}

module.exports = {
  APPLICATION_STATUSES,
  ACTIVE_APPLICATION_STATUSES,
  dateBucketStart,
  fillTrendBuckets,
  getAdminDashboard,
  getApplicationTrends,
  getPagination,
  getStatusCounts,
  getStudentDashboard,
  summarizeApplicationCounts,
};
