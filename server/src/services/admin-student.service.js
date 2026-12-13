const mongoose = require('mongoose');
const {
  Application,
  Certification,
  Interview,
  Internship,
  Job,
  Resume,
  Skill,
  StudentProfile,
  User,
} = require('../models');
const { calculateProfileCompletion } = require('./student-profile.service');
const { getStudentDashboard } = require('./dashboard.service');
const { getPagination, escapeRegex } = require('./opportunity.service');
const { serializeResume } = require('./resume.service');

const USER_FIELDS = 'name email role isActive createdAt updatedAt';

function createServiceError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getStudentListPipeline(query, pagination) {
  const userFilter = { role: 'student' };
  if (query.name) {
    userFilter.nameSearch = {
      $regex: `^${escapeRegex(query.name.trim().toLowerCase())}`,
    };
  }
  if (query.email) {
    userFilter.email = {
      $regex: `^${escapeRegex(query.email.trim().toLowerCase())}`,
    };
  }
  if (query.status === 'active') {
    userFilter.isActive = true;
  } else if (query.status === 'inactive') {
    userFilter.isActive = false;
  }

  const profileStages = [
    {
      $lookup: {
        from: StudentProfile.collection.name,
        localField: '_id',
        foreignField: 'user',
        as: 'profile',
      },
    },
    {
      $unwind: {
        path: '$profile',
        preserveNullAndEmptyArrays: true,
      },
    },
  ];

  if (query.graduationYear) {
    const year = Number(query.graduationYear);
    profileStages.push({
      $match: {
        'profile.education': {
          $elemMatch: {
            endDate: {
              $gte: new Date(Date.UTC(year, 0, 1)),
              $lt: new Date(Date.UTC(year + 1, 0, 1)),
            },
          },
        },
      },
    });
  }

  if (query.skill) {
    profileStages.push(
      {
        $lookup: {
          from: Skill.collection.name,
          let: { profileId: '$profile._id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$studentProfile', '$$profileId'] },
                name: { $regex: `^${escapeRegex(query.skill.trim())}`, $options: 'i' },
              },
            },
            { $limit: 1 },
          ],
          as: 'matchingSkill',
        },
      },
      { $match: { 'matchingSkill.0': { $exists: true } } },
    );
  }

  return [
    { $match: userFilter },
    ...profileStages,
    {
      $facet: {
        items: [
          { $sort: { createdAt: -1, _id: -1 } },
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $project: {
              _id: 1,
              name: 1,
              email: 1,
              isActive: 1,
              createdAt: 1,
              profile: {
                headline: '$profile.headline',
                location: '$profile.location',
                education: {
                  $map: {
                    input: { $ifNull: ['$profile.education', []] },
                    as: 'education',
                    in: {
                      degree: '$$education.degree',
                      institution: '$$education.institution',
                      endDate: '$$education.endDate',
                      isCurrent: '$$education.isCurrent',
                    },
                  },
                },
              },
            },
          },
        ],
        total: [{ $count: 'value' }],
      },
    },
  ];
}

async function listAdminStudents(query = {}) {
  const pagination = getPagination(query);
  const [result = { items: [], total: [] }] = await User.aggregate(
    getStudentListPipeline(query, pagination),
  );
  const total = result.total[0]?.value || 0;
  return {
    students: result.items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

function serializeProfile(profile) {
  if (!profile) {
    return null;
  }
  const result = profile.toObject({ versionKey: false });
  delete result.user;
  return result;
}

function serializeCertification(record) {
  const result = record.toObject({ versionKey: false });
  delete result.studentProfile;
  return result;
}

function buildInterviewHistoryPipeline(studentId, pagination) {
  return [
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
        items: [
          { $sort: { 'interview.scheduledAt': -1, 'interview._id': -1 } },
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
            $lookup: {
              from: Internship.collection.name,
              localField: 'internship',
              foreignField: '_id',
              as: 'internship',
            },
          },
          {
            $project: {
              _id: '$interview._id',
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
              feedback: '$interview.feedback',
              application: {
                _id: '$_id',
                status: '$status',
                opportunityType: '$opportunityType',
                opportunity: {
                  $cond: [
                    { $eq: ['$opportunityType', 'job'] },
                    {
                      _id: { $arrayElemAt: ['$job._id', 0] },
                      title: { $arrayElemAt: ['$job.title', 0] },
                      company: { $arrayElemAt: ['$job.company', 0] },
                    },
                    {
                      _id: { $arrayElemAt: ['$internship._id', 0] },
                      title: { $arrayElemAt: ['$internship.title', 0] },
                      company: { $arrayElemAt: ['$internship.company', 0] },
                    },
                  ],
                },
              },
            },
          },
        ],
        total: [{ $count: 'value' }],
      },
    },
  ];
}

async function listStudentApplicationsForAdmin(studentId, pagination) {
  const filter = { student: studentId };
  const [applications, total] = await Promise.all([
    Application.find(filter)
      .select('opportunityType job internship status statusHistory appliedAt createdAt updatedAt')
      .populate({ path: 'job', select: 'title company location status' })
      .populate({ path: 'internship', select: 'title company location status' })
      .sort({ appliedAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Application.countDocuments(filter),
  ]);
  return {
    items: applications,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function listStudentInterviewsForAdmin(studentId, pagination) {
  const [result = { items: [], total: [] }] = await Application.aggregate(
    buildInterviewHistoryPipeline(studentId, pagination),
  );
  const total = result.total[0]?.value || 0;
  return {
    items: result.items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function getAdminStudent(studentId, query = {}) {
  if (!mongoose.isValidObjectId(studentId)) {
    return null;
  }
  const user = await User.findOne({ _id: studentId, role: 'student' }).select(USER_FIELDS);
  if (!user) {
    return null;
  }

  const pagination = getPagination(query);
  const profile = await StudentProfile.findOne({ user: user._id });
  const profileId = profile?._id;
  const [skills, certifications, resumes, applications, interviews, dashboard] =
    await Promise.all([
      profileId ? Skill.find({ studentProfile: profileId }).sort({ name: 1 }) : [],
      profileId
        ? Certification.find({ studentProfile: profileId }).sort({ issueDate: -1 })
        : [],
      profileId
        ? Resume.find({
            studentProfile: profileId,
            isPrimary: true,
            isDeleted: { $ne: true },
          }).select('title fileName contentType sizeBytes isPrimary createdAt +storageKey')
        : [],
      listStudentApplicationsForAdmin(user._id, pagination),
      listStudentInterviewsForAdmin(user._id, pagination),
      getStudentDashboard(user._id, { page: 1, limit: 5 }),
    ]);

  const studentProfile = profile || null;
  const studentSkills = skills || [];
  const studentCertifications = certifications || [];
  const primaryResume = resumes[0] ? serializeResume(resumes[0]) : null;

  return {
    student: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    profile: serializeProfile(studentProfile),
    skills: studentSkills.map((skill) => {
      const result = skill.toObject({ versionKey: false });
      delete result.studentProfile;
      return result;
    }),
    certifications: studentCertifications.map(serializeCertification),
    resume: primaryResume,
    readiness: {
      profileCompletion: calculateProfileCompletion(
        studentProfile,
        studentSkills,
        studentCertifications,
      ),
      hasPrimaryResume: Boolean(primaryResume?.downloadAvailable),
      placementProgress: dashboard.placementProgress,
      applications: dashboard.applications.total,
      upcomingInterviews: dashboard.interviews.upcomingCount,
    },
    applications,
    interviews,
  };
}

async function updateAdminStudentStatus(studentId, isActive) {
  if (!mongoose.isValidObjectId(studentId)) {
    return null;
  }
  const user = await User.findOneAndUpdate(
    { _id: studentId, role: 'student' },
    { $set: { isActive } },
    { new: true, runValidators: true, select: USER_FIELDS },
  );
  if (!user) {
    return null;
  }
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    updatedAt: user.updatedAt,
  };
}

module.exports = {
  getAdminStudent,
  listAdminStudents,
  updateAdminStudentStatus,
};
