const mongoose = require('mongoose');
const {
  createAnnouncement,
  deleteAnnouncement,
  getAdminAnnouncement,
  listAdminAnnouncements,
  listStudentAnnouncements,
  publishAnnouncement,
  unpublishAnnouncement,
  updateAnnouncement,
} = require('../services/announcement.service');

function sendValidationError(res, error) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors: Object.values(error.errors).map((validationError) => ({
      field: validationError.path,
      message: validationError.message,
    })),
  });
}

function withAnnouncementErrorHandling(handler) {
  return async function handleAnnouncementRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        return sendValidationError(res, error);
      }
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'A record with the provided unique value already exists.',
        });
      }
      return next(error);
    }
  };
}

function sendNotFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Announcement not found.',
  });
}

const listAdminAnnouncementsHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const data = await listAdminAnnouncements(req.query);
    return res.status(200).json({ success: true, data });
  },
);

const getAdminAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const announcement = await getAdminAnnouncement(req.params.announcementId);
    if (!announcement) {
      return sendNotFound(res);
    }
    return res.status(200).json({ success: true, data: { announcement } });
  },
);

const createAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const announcement = await createAnnouncement({
      ...req.body,
      createdBy: req.auth.id,
    });
    return res.status(201).json({ success: true, data: { announcement } });
  },
);

const updateAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const announcement = await updateAnnouncement(
      req.params.announcementId,
      req.body,
    );
    if (!announcement) {
      return sendNotFound(res);
    }
    return res.status(200).json({ success: true, data: { announcement } });
  },
);

const publishAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const announcement = await publishAnnouncement(req.params.announcementId);
    return res.status(200).json({ success: true, data: { announcement } });
  },
);

const unpublishAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const announcement = await unpublishAnnouncement(req.params.announcementId);
    if (!announcement) {
      return sendNotFound(res);
    }
    return res.status(200).json({ success: true, data: { announcement } });
  },
);

const deleteAnnouncementHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const result = await deleteAnnouncement(req.params.announcementId);
    if (!result) {
      return sendNotFound(res);
    }
    return res.status(200).json({ success: true, data: result });
  },
);

const listStudentAnnouncementsHandler = withAnnouncementErrorHandling(
  async (req, res) => {
    const data = await listStudentAnnouncements(req.query);
    return res.status(200).json({ success: true, data });
  },
);

module.exports = {
  createAnnouncementHandler,
  deleteAnnouncementHandler,
  getAdminAnnouncementHandler,
  listAdminAnnouncementsHandler,
  listStudentAnnouncementsHandler,
  publishAnnouncementHandler,
  unpublishAnnouncementHandler,
  updateAnnouncementHandler,
};
