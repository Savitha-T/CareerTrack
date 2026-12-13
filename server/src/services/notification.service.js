const mongoose = require('mongoose');
const { Notification } = require('../models');
const { getPagination } = require('./opportunity.service');

const NOTIFICATION_RESPONSE_FIELDS = [
  '_id',
  'type',
  'title',
  'message',
  'relatedEntityType',
  'relatedEntityId',
  'readAt',
  'createdAt',
];

function serializeNotification(notification) {
  const source = notification.toObject
    ? notification.toObject({ versionKey: false })
    : notification;
  return Object.fromEntries(
    NOTIFICATION_RESPONSE_FIELDS
      .filter((field) => source[field] !== undefined)
      .map((field) => [field, source[field]]),
  );
}

async function listStudentNotifications(studentId, query = {}) {
  const pagination = getPagination(query);
  const filter = { recipient: new mongoose.Types.ObjectId(studentId) };
  if (query.unreadOnly === true || query.unreadOnly === 'true') {
    filter.readAt = null;
  }

  const [records, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Notification.countDocuments(filter),
  ]);

  return {
    notifications: records.map(serializeNotification),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function getUnreadNotificationCount(studentId) {
  return Notification.countDocuments({
    recipient: new mongoose.Types.ObjectId(studentId),
    readAt: null,
  });
}

async function markStudentNotificationRead(notificationId, studentId, now = new Date()) {
  const filter = {
    _id: notificationId,
    recipient: studentId,
  };
  const updated = await Notification.findOneAndUpdate(
    { ...filter, readAt: null },
    { $set: { readAt: now } },
    { returnDocument: 'after', runValidators: true },
  ).lean();

  if (updated) {
    return serializeNotification(updated);
  }

  const existing = await Notification.findOne(filter).lean();
  return existing ? serializeNotification(existing) : null;
}

async function markAllStudentNotificationsRead(studentId, now = new Date()) {
  const result = await Notification.updateMany(
    { recipient: studentId, readAt: null },
    { $set: { readAt: now } },
  );
  return result.modifiedCount;
}

module.exports = {
  getUnreadNotificationCount,
  listStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
  serializeNotification,
};
