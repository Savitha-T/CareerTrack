const { NotificationOutbox } = require('../models');

async function enqueueNotificationEvent(event, session) {
  const outboxEvent = new NotificationOutbox(event);
  await outboxEvent.save({ session });
  return outboxEvent;
}

module.exports = { enqueueNotificationEvent };
