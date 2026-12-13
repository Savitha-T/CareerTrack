const { Notification, NotificationOutbox, User } = require('../models');

const DEFAULT_BATCH_SIZE = 20;
const RECIPIENT_BATCH_SIZE = 200;
const LEASE_DURATION_MS = 60 * 1000;
const BASE_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;

function notificationFromEvent(event, recipient) {
  return {
    recipient,
    eventKey: event.eventKey,
    type: event.type,
    title: event.title,
    message: event.message,
    relatedEntityType: event.relatedEntityType,
    relatedEntityId: event.relatedEntityId,
    createdAt: event.createdAt,
    updatedAt: event.createdAt,
  };
}

function retryDelay(attempt) {
  return Math.min(
    BASE_RETRY_DELAY_MS * (2 ** Math.max(0, attempt - 1)),
    MAX_RETRY_DELAY_MS,
  );
}

async function upsertNotifications(records, notificationModel = Notification) {
  if (records.length === 0) {
    return;
  }

  await notificationModel.bulkWrite(
    records.map((record) => ({
      updateOne: {
        filter: { recipient: record.recipient, eventKey: record.eventKey },
        update: { $setOnInsert: record },
        upsert: true,
      },
    })),
    { ordered: false, timestamps: false },
  );
}

async function deliverOutboxEvent(
  event,
  {
    notificationModel = Notification,
    userModel = User,
    recipientBatchSize = RECIPIENT_BATCH_SIZE,
  } = {},
) {
  if (event.recipient) {
    await upsertNotifications(
      [notificationFromEvent(event, event.recipient)],
      notificationModel,
    );
    return;
  }

  let lastCreatedAt;
  let lastId;
  while (true) {
    const filter = {
      role: 'student',
      isActive: true,
      createdAt: { $lte: event.createdAt },
      ...(lastCreatedAt
        ? {
            $or: [
              { createdAt: { $gt: lastCreatedAt } },
              { createdAt: lastCreatedAt, _id: { $gt: lastId } },
            ],
          }
        : {}),
    };
    const recipients = await userModel.find(filter)
      .select('_id createdAt')
      .sort({ createdAt: 1, _id: 1 })
      .limit(recipientBatchSize)
      .lean();
    if (recipients.length === 0) {
      break;
    }

    await upsertNotifications(
      recipients.map(({ _id }) => notificationFromEvent(event, _id)),
      notificationModel,
    );
    lastCreatedAt = recipients[recipients.length - 1].createdAt;
    lastId = recipients[recipients.length - 1]._id;
  }
}

async function claimOutboxEvent(
  now,
  outboxModel = NotificationOutbox,
  eventFilter = {},
) {
  return outboxModel.findOneAndUpdate(
    {
      ...eventFilter,
      $or: [
        { status: 'pending', nextAttemptAt: { $lte: now } },
        { status: 'processing', lockedUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        status: 'processing',
        lockedUntil: new Date(now.getTime() + LEASE_DURATION_MS),
      },
    },
    { returnDocument: 'after', sort: { createdAt: 1, _id: 1 } },
  ).lean();
}

async function processOutboxBatch({
  batchSize = DEFAULT_BATCH_SIZE,
  now = new Date(),
  deliverEvent = deliverOutboxEvent,
  outboxModel = NotificationOutbox,
  logger = console,
  eventFilter = {},
} = {}) {
  let delivered = 0;
  let retried = 0;

  for (let index = 0; index < batchSize; index += 1) {
    const event = await claimOutboxEvent(now, outboxModel, eventFilter);
    if (!event) {
      break;
    }

    try {
      await deliverEvent(event);
      await outboxModel.updateOne(
        { _id: event._id, status: 'processing' },
        {
          $set: {
            status: 'delivered',
            deliveredAt: now,
            lockedUntil: null,
          },
          $unset: { lastErrorCode: 1 },
        },
      );
      delivered += 1;
    } catch (error) {
      const attempts = event.attempts + 1;
      const code = typeof error?.code === 'string'
        ? error.code.slice(0, 80)
        : 'DELIVERY_FAILED';
      await outboxModel.updateOne(
        { _id: event._id, status: 'processing' },
        {
          $set: {
            status: 'pending',
            attempts,
            nextAttemptAt: new Date(now.getTime() + retryDelay(attempts)),
            lockedUntil: null,
            lastErrorCode: code,
          },
        },
      );
      logger.error('Notification outbox delivery failed; retry scheduled.', {
        eventId: event._id.toString(),
        eventType: event.type,
        attempt: attempts,
      });
      retried += 1;
    }
  }

  return { delivered, retried };
}

function startNotificationOutboxWorker({
  pollIntervalMs = 2000,
  batchSize = DEFAULT_BATCH_SIZE,
  logger = console,
} = {}) {
  let stopped = false;
  let timer;
  let currentRun;

  const run = async () => {
    if (stopped) {
      return;
    }
    currentRun = processOutboxBatch({ batchSize, logger })
      .catch((error) => {
        logger.error('Notification outbox worker iteration failed.', {
          errorType: error?.name || 'Error',
        });
      })
      .finally(() => {
        currentRun = null;
        if (!stopped) {
          timer = setTimeout(run, pollIntervalMs);
        }
      });
    await currentRun;
  };

  timer = setTimeout(run, 0);
  return async function stopNotificationOutboxWorker() {
    stopped = true;
    clearTimeout(timer);
    if (currentRun) {
      await currentRun;
    }
  };
}

module.exports = {
  deliverOutboxEvent,
  notificationFromEvent,
  processOutboxBatch,
  retryDelay,
  startNotificationOutboxWorker,
};
