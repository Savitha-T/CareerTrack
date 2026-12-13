const { NotificationOutbox } = require('../models');

const NOTIFICATION_TITLE_MAX_LENGTH = 180;

function clampNotificationTitle(title, maxLength = NOTIFICATION_TITLE_MAX_LENGTH) {
  const text = String(title ?? '').trim();
  if (text.length <= maxLength) {
    return text;
  }
  if (maxLength <= 3) {
    return text.slice(0, maxLength);
  }
  return `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

async function enqueueNotificationEvent(event, session) {
  const outboxEvent = new NotificationOutbox({
    ...event,
    title: clampNotificationTitle(event.title),
  });
  await outboxEvent.save({ session });
  return outboxEvent;
}

module.exports = {
  clampNotificationTitle,
  enqueueNotificationEvent,
  NOTIFICATION_TITLE_MAX_LENGTH,
};
