const mongoose = require('mongoose');
const { Application, Interview } = require('../models');
const { enqueueNotificationEvent } = require('./notification-outbox.service');
const {
  isTransactionUnsupportedError,
  withMongoTransaction,
} = require('./transaction.service');

const TERMINAL_APPLICATION_STATUSES = new Set([
  'selected',
  'rejected',
  'withdrawn',
]);

const APPLICATION_STATUS_TRANSITIONS = Object.freeze({
  pending: ['under_review', 'rejected', 'withdrawn'],
  under_review: ['shortlisted', 'interview_scheduled', 'rejected', 'withdrawn'],
  shortlisted: ['interview_scheduled', 'selected', 'rejected', 'withdrawn'],
  interview_scheduled: ['selected', 'rejected', 'withdrawn'],
  selected: [],
  rejected: [],
  withdrawn: [],
});

function createStatusError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function isStatusTransitionAllowed(currentStatus, nextStatus) {
  return APPLICATION_STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus) || false;
}

function validateNextStatus(status) {
  if (!Application.schema.path('status').enumValues.includes(status)) {
    throw createStatusError('status must be a supported application status.', 400);
  }
}

async function cancelScheduledInterviews({
  applicationId,
  changedBy,
  changedAt,
  session,
}) {
  await Interview.updateMany(
    { application: applicationId, status: 'scheduled' },
    {
      $set: {
        status: 'cancelled',
        updatedBy: changedBy,
        cancelledBy: changedBy,
        cancelledAt: changedAt,
      },
    },
    { session, runValidators: true },
  );
}

async function updateOneStatus({
  applicationId,
  status,
  changedBy,
  note,
  changedAt = new Date(),
  session,
}) {
  const currentQuery = Application.findById(applicationId);
  if (session) {
    currentQuery.session(session);
  }
  const current = await currentQuery;
  if (!current) {
    return null;
  }

  if (current.status === status) {
    if (TERMINAL_APPLICATION_STATUSES.has(status)) {
      await cancelScheduledInterviews({
        applicationId,
        changedBy,
        changedAt,
        session,
      });
    }
    return { application: current, changed: false };
  }

  if (!isStatusTransitionAllowed(current.status, status)) {
    throw createStatusError(
      `Application status cannot change from ${current.status} to ${status}.`,
      409,
    );
  }

  const historyEntry = {
    status,
    changedBy,
    changedAt,
    ...(note ? { note } : {}),
  };
  const updated = await Application.findOneAndUpdate(
    { _id: applicationId, status: current.status },
    {
      $set: { status },
      $push: { statusHistory: historyEntry },
    },
    { returnDocument: 'after', runValidators: true, session },
  );

  if (!updated) {
    throw createStatusError(
      'Application status changed concurrently; reload and retry.',
      409,
    );
  }

  await enqueueNotificationEvent({
    eventKey: `application:${applicationId}:status:${current.statusHistory.length}:${status}`,
    type: 'application_status_changed',
    recipient: current.student,
    title: 'Application status updated',
    message: `Your application status changed to ${status.replace(/_/g, ' ')}.`,
    relatedEntityType: 'application',
    relatedEntityId: current._id,
  }, session);

  if (TERMINAL_APPLICATION_STATUSES.has(status)) {
    await cancelScheduledInterviews({
      applicationId,
      changedBy,
      changedAt,
      session,
    });
  }

  return { application: updated, changed: true };
}

function validateBulkInput(applicationIds, status) {
  validateNextStatus(status);

  if (
    !Array.isArray(applicationIds) ||
    applicationIds.length < 1 ||
    applicationIds.length > 100
  ) {
    throw createStatusError(
      'applicationIds must contain between 1 and 100 identifiers.',
      400,
    );
  }

  if (applicationIds.some((id) => !mongoose.isValidObjectId(id))) {
    throw createStatusError('Every applicationId must be a valid identifier.', 400);
  }

  const normalizedIds = applicationIds.map((id) => id.toString());
  if (new Set(normalizedIds).size !== normalizedIds.length) {
    throw createStatusError('applicationIds must not contain duplicates.', 400);
  }
}

async function updateApplicationStatus(options) {
  validateNextStatus(options.status);
  if (options.session) {
    const result = await updateOneStatus(options);
    return result?.application || null;
  }

  return withMongoTransaction(async (session) => {
    const result = await updateOneStatus({ ...options, session });
    return result?.application || null;
  }, 'Application status updates require MongoDB transaction support.');
}

async function bulkUpdateApplicationStatus({
  applicationIds,
  status,
  changedBy,
  note,
}) {
  validateBulkInput(applicationIds, status);
  const ids = applicationIds.map((id) => new mongoose.Types.ObjectId(id));
  let changedCount = 0;
  let unchangedCount = 0;

  await withMongoTransaction(async (session) => {
    changedCount = 0;
    unchangedCount = 0;

    for (const id of ids) {
      const result = await updateOneStatus({
        applicationId: id,
        status,
        changedBy,
        note,
        session,
      });
      if (!result) {
        throw createStatusError('One or more applications were not found.', 404);
      }
      if (result.changed) {
        changedCount += 1;
      } else {
        unchangedCount += 1;
      }
    }
  }, 'Bulk status updates require MongoDB transaction support.');

  return {
    applicationIds: ids,
    changedCount,
    unchangedCount,
  };
}

module.exports = {
  APPLICATION_STATUS_TRANSITIONS,
  bulkUpdateApplicationStatus,
  isStatusTransitionAllowed,
  isTransactionUnsupportedError,
  updateApplicationStatus,
};
