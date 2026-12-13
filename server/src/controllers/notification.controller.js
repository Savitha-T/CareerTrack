const mongoose = require('mongoose');
const {
  getUnreadNotificationCount,
  listStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
} = require('../services/notification.service');

function withNotificationErrorHandling(handler) {
  return async function handleNotificationRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({
          success: false,
          message: 'Notification request contains an invalid identifier or value.',
        });
      }
      return next(error);
    }
  };
}

const listStudentNotificationsHandler = withNotificationErrorHandling(
  async (req, res) => {
    const data = await listStudentNotifications(req.auth.id, req.query);
    return res.status(200).json({ success: true, data });
  },
);

const unreadNotificationCountHandler = withNotificationErrorHandling(
  async (req, res) => {
    const count = await getUnreadNotificationCount(req.auth.id);
    return res.status(200).json({
      success: true,
      data: { unreadCount: count },
    });
  },
);

const markStudentNotificationReadHandler = withNotificationErrorHandling(
  async (req, res) => {
    const notification = await markStudentNotificationRead(
      req.params.notificationId,
      req.auth.id,
    );
    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found.',
      });
    }
    return res.status(200).json({
      success: true,
      data: { notification },
    });
  },
);

const markAllStudentNotificationsReadHandler = withNotificationErrorHandling(
  async (req, res) => {
    const modifiedCount = await markAllStudentNotificationsRead(req.auth.id);
    return res.status(200).json({
      success: true,
      data: { modifiedCount },
    });
  },
);

module.exports = {
  listStudentNotificationsHandler,
  markAllStudentNotificationsReadHandler,
  markStudentNotificationReadHandler,
  unreadNotificationCountHandler,
};
