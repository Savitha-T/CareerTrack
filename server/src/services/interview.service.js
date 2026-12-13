const mongoose = require('mongoose');
const { Application, Interview } = require('../models');
const { getPagination } = require('./opportunity.service');
const { enqueueNotificationEvent } = require('./notification-outbox.service');
const {
  updateApplicationStatus,
} = require('./application-status.service');
const { withMongoTransaction } = require('./transaction.service');

const APPLICATION_TERMINAL_STATUSES = new Set([
  'selected',
  'rejected',
  'withdrawn',
]);
const SCHEDULABLE_APPLICATION_STATUSES = new Set([
  'under_review',
  'shortlisted',
  'interview_scheduled',
]);
const INTERVIEW_RESPONSE_FIELDS = [
  '_id',
  'round',
  'type',
  'scheduledAt',
  'durationMinutes',
  'format',
  'meetingUrl',
  'location',
  'meetingDetails',
  'status',
  'result',
  'feedback',
  'score',
  'createdAt',
  'updatedAt',
];

function createInterviewError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function applicationSummary(application) {
  return {
    _id: application._id,
    status: application.status,
    opportunityType: application.opportunityType,
  };
}

function serializeInterview(interview, application) {
  const source = interview.toObject
    ? interview.toObject({ versionKey: false })
    : interview;
  const result = {};
  for (const field of INTERVIEW_RESPONSE_FIELDS) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }
  result.application = applicationSummary(application);
  return result;
}

function assertFutureSchedule(scheduledAt, now = new Date()) {
  const date = new Date(scheduledAt);
  if (!Number.isFinite(date.getTime()) || date <= now) {
    throw createInterviewError('scheduledAt must be a future date and time.', 400);
  }
  return date;
}

async function createInterview({
  applicationId,
  round,
  type,
  scheduledAt,
  durationMinutes,
  format,
  meetingUrl,
  location,
  meetingDetails,
  scheduledBy,
  now = new Date(),
}) {
  const schedule = assertFutureSchedule(scheduledAt, now);
  const interviewId = new mongoose.Types.ObjectId();

  return withMongoTransaction(async (session) => {
    const application = await Application.findById(applicationId).session(session);
    if (!application) {
      return null;
    }
    if (!SCHEDULABLE_APPLICATION_STATUSES.has(application.status)) {
      throw createInterviewError(
        application.status === 'pending'
          ? 'The application must be reviewed before an interview can be scheduled.'
          : 'Interviews cannot be scheduled for a terminal application.',
        409,
      );
    }

    const latestRound = await Interview.findOne({ application: applicationId })
      .sort({ round: -1 })
      .select('round')
      .session(session)
      .lean();
    const expectedRound = (latestRound?.round || 0) + 1;
    if (round !== expectedRound) {
      throw createInterviewError(
        `The next interview round must be ${expectedRound}.`,
        409,
      );
    }

    if (application.status !== 'interview_scheduled') {
      await updateApplicationStatus({
        applicationId,
        status: 'interview_scheduled',
        changedBy: scheduledBy,
        changedAt: now,
        note: `Interview round ${round} scheduled.`,
        session,
      });
    }

    const interview = new Interview({
      _id: interviewId,
      application: applicationId,
      round,
      type,
      scheduledAt: schedule,
      durationMinutes,
      format,
      meetingUrl,
      location,
      meetingDetails,
      scheduledBy,
    });
    await interview.save({ session });
    await enqueueNotificationEvent({
      eventKey: `interview:${interview._id}:scheduled`,
      type: 'interview_scheduled',
      recipient: application.student,
      title: 'Interview scheduled',
      message: `Your round ${round} interview is scheduled for ${schedule.toISOString()}.`,
      relatedEntityType: 'interview',
      relatedEntityId: interview._id,
    }, session);
    return serializeInterview(interview, {
      _id: application._id,
      status: 'interview_scheduled',
      opportunityType: application.opportunityType,
    });
  }, 'Interview management requires MongoDB transaction support.');
}

async function listAdminInterviews(applicationId, query = {}) {
  const application = await Application.findById(applicationId)
    .select('_id status opportunityType')
    .lean();
  if (!application) {
    return null;
  }

  const pagination = getPagination(query);
  const filter = { application: applicationId };
  if (query.status) {
    filter.status = query.status;
  }
  if (query.from || query.to) {
    filter.scheduledAt = {};
    if (query.from) {
      filter.scheduledAt.$gte = new Date(query.from);
    }
    if (query.to) {
      filter.scheduledAt.$lte = new Date(query.to);
    }
  }

  const [records, total] = await Promise.all([
    Interview.find(filter)
      .sort({ scheduledAt: 1, _id: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Interview.countDocuments(filter),
  ]);
  return {
    interviews: records.map((record) => serializeInterview(record, application)),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function listStudentInterviews(studentId, query = {}) {
  const pagination = getPagination(query);
  const applicationMatch = { student: new mongoose.Types.ObjectId(studentId) };
  const interviewMatch = {};
  if (query.status) {
    interviewMatch['interviews.status'] = query.status;
  }
  if (query.from || query.to) {
    interviewMatch['interviews.scheduledAt'] = {};
    if (query.from) {
      interviewMatch['interviews.scheduledAt'].$gte = new Date(query.from);
    }
    if (query.to) {
      interviewMatch['interviews.scheduledAt'].$lte = new Date(query.to);
    }
  }

  const [result] = await Application.aggregate([
    { $match: applicationMatch },
    {
      $lookup: {
        from: Interview.collection.name,
        localField: '_id',
        foreignField: 'application',
        as: 'interviews',
      },
    },
    { $unwind: '$interviews' },
    ...(Object.keys(interviewMatch).length > 0
      ? [{ $match: interviewMatch }]
      : []),
    { $sort: { 'interviews.scheduledAt': 1, 'interviews._id': 1 } },
    {
      $facet: {
        interviews: [
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          {
            $project: {
              _id: '$interviews._id',
              application: {
                _id: '$_id',
                status: '$status',
                opportunityType: '$opportunityType',
              },
              round: '$interviews.round',
              type: '$interviews.type',
              scheduledAt: '$interviews.scheduledAt',
              durationMinutes: '$interviews.durationMinutes',
              format: '$interviews.format',
              meetingUrl: '$interviews.meetingUrl',
              location: '$interviews.location',
              meetingDetails: '$interviews.meetingDetails',
              status: '$interviews.status',
              result: '$interviews.result',
              feedback: '$interviews.feedback',
              score: '$interviews.score',
              createdAt: '$interviews.createdAt',
              updatedAt: '$interviews.updatedAt',
            },
          },
        ],
        metadata: [{ $count: 'total' }],
      },
    },
  ]);
  const interviews = result?.interviews || [];
  const total = result?.metadata[0]?.total || 0;
  return {
    interviews,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function getStudentInterview(interviewId, studentId) {
  const interview = await Interview.findById(interviewId).lean();
  if (!interview) {
    return null;
  }

  const application = await Application.findOne({
    _id: interview.application,
    student: studentId,
  })
    .select('_id status opportunityType')
    .lean();
  return application ? serializeInterview(interview, application) : null;
}

async function updateInterviewSchedule({
  interviewId,
  updatedBy,
  changes,
  now = new Date(),
}) {
  const rescheduleEventKey = new mongoose.Types.ObjectId().toString();
  if (changes.scheduledAt !== undefined) {
    changes.scheduledAt = assertFutureSchedule(changes.scheduledAt, now);
  }

  return withMongoTransaction(async (session) => {
    const interview = await Interview.findById(interviewId).session(session);
    if (!interview) {
      return null;
    }
    if (interview.status !== 'scheduled') {
      throw createInterviewError(
        'Only scheduled interviews can be rescheduled or edited.',
        409,
      );
    }

    const application = await Application.findById(interview.application)
      .select('_id status opportunityType student')
      .session(session);
    if (!application) {
      return null;
    }
    if (APPLICATION_TERMINAL_STATUSES.has(application.status)) {
      throw createInterviewError(
        'Interviews cannot be changed for a terminal application.',
        409,
      );
    }
    if (interview.scheduledAt <= now) {
      throw createInterviewError(
        'Past interviews cannot be rescheduled or edited.',
        409,
      );
    }

    const hasChanges = Object.entries(changes).some(([field, value]) => {
      const currentValue = interview[field];
      if (currentValue instanceof Date) {
        return new Date(value).getTime() !== currentValue.getTime();
      }
      if (value instanceof Date) {
        return !(currentValue instanceof Date) ||
          value.getTime() !== currentValue.getTime();
      }
      return currentValue !== value;
    });
    if (!hasChanges) {
      return serializeInterview(interview, application);
    }

    interview.set(changes);
    interview.updatedBy = updatedBy;
    await interview.save({ session });
    await enqueueNotificationEvent({
      eventKey: `interview:${interview._id}:rescheduled:${rescheduleEventKey}`,
      type: 'interview_rescheduled',
      recipient: application.student,
      title: 'Interview schedule updated',
      message: `Your round ${interview.round} interview schedule has been updated.`,
      relatedEntityType: 'interview',
      relatedEntityId: interview._id,
    }, session);
    return serializeInterview(interview, application);
  }, 'Interview management requires MongoDB transaction support.');
}

async function cancelInterview({
  interviewId,
  cancelledBy,
  now = new Date(),
}) {
  return withMongoTransaction(async (session) => {
    const interview = await Interview.findById(interviewId).session(session);
    if (!interview) {
      return null;
    }
    if (interview.status === 'cancelled') {
      const application = await Application.findById(interview.application)
        .select('_id status opportunityType student')
        .session(session);
      return application ? serializeInterview(interview, application) : null;
    }
    if (interview.status !== 'scheduled') {
      throw createInterviewError('Only scheduled interviews can be cancelled.', 409);
    }

    const application = await Application.findById(interview.application)
      .select('_id status opportunityType student')
      .session(session);
    if (!application) {
      return null;
    }

    interview.status = 'cancelled';
    interview.updatedBy = cancelledBy;
    interview.cancelledBy = cancelledBy;
    interview.cancelledAt = now;
    await interview.save({ session });
    return serializeInterview(interview, application);
  }, 'Interview management requires MongoDB transaction support.');
}

async function recordInterviewResult({
  interviewId,
  result,
  score,
  feedback,
  recordedBy,
  now = new Date(),
}) {
  return withMongoTransaction(async (session) => {
    const interview = await Interview.findById(interviewId).session(session);
    if (!interview) {
      return null;
    }
    if (interview.status !== 'scheduled' || interview.result !== 'pending') {
      throw createInterviewError(
        'Only scheduled interviews without a recorded result can be completed.',
        409,
      );
    }

    const application = await Application.findById(interview.application)
      .select('_id status opportunityType student')
      .session(session);
    if (!application) {
      return null;
    }
    if (application.status !== 'interview_scheduled') {
      throw createInterviewError(
        'The application must be in interview_scheduled status to record an outcome.',
        409,
      );
    }

    interview.status = 'completed';
    interview.result = result;
    if (score !== undefined) {
      interview.score = score;
    }
    if (feedback !== undefined) {
      interview.feedback = feedback;
    }
    interview.updatedBy = recordedBy;
    interview.resultRecordedBy = recordedBy;
    interview.resultRecordedAt = now;
    await interview.save({ session });

    if (result === 'failed') {
      const updatedApplication = await updateApplicationStatus({
        applicationId: application._id,
        status: 'rejected',
        changedBy: recordedBy,
        changedAt: now,
        note: `Interview round ${interview.round} failed.`,
        session,
      });
      application.status = updatedApplication.status;
    }

    await enqueueNotificationEvent({
      eventKey: `interview:${interview._id}:result`,
      type: 'interview_result',
      recipient: application.student,
      title: 'Interview result available',
      message: `Your round ${interview.round} interview result is ${result.replace(/_/g, ' ')}.`,
      relatedEntityType: 'interview',
      relatedEntityId: interview._id,
    }, session);

    return serializeInterview(interview, application);
  }, 'Interview management requires MongoDB transaction support.');
}

module.exports = {
  cancelInterview,
  createInterview,
  getStudentInterview,
  listAdminInterviews,
  listStudentInterviews,
  recordInterviewResult,
  serializeInterview,
  updateInterviewSchedule,
};
