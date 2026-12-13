const { randomUUID } = require('node:crypto');
const { Announcement } = require('../models');
const { getPagination } = require('./opportunity.service');
const { enqueueNotificationEvent } = require('./notification-outbox.service');
const { withMongoTransaction } = require('./transaction.service');

const ANNOUNCEMENT_FIELDS = [
  '_id',
  'title',
  'content',
  'category',
  'targetAudience',
  'status',
  'publishedAt',
  'expiresAt',
  'createdAt',
  'updatedAt',
];

function createAnnouncementError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function serializeAnnouncement(announcement) {
  const source = announcement.toObject
    ? announcement.toObject({ versionKey: false })
    : announcement;
  return Object.fromEntries(
    ANNOUNCEMENT_FIELDS
      .filter((field) => source[field] !== undefined)
      .map((field) => [field, source[field]]),
  );
}

function buildAdminAnnouncementFilter(query = {}) {
  const filter = {};
  if (query.status) {
    filter.status = query.status;
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.targetAudience) {
    filter.targetAudience = query.targetAudience;
  }
  return filter;
}

async function listAdminAnnouncements(query = {}) {
  const pagination = getPagination(query);
  const filter = buildAdminAnnouncementFilter(query);
  const [records, total] = await Promise.all([
    Announcement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Announcement.countDocuments(filter),
  ]);
  return {
    announcements: records.map(serializeAnnouncement),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function listStudentAnnouncements(query = {}, now = new Date()) {
  const pagination = getPagination(query);
  const filter = {
    status: 'published',
    targetAudience: { $in: ['all', 'students'] },
    publishedAt: { $lte: now },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  };
  if (query.category) {
    filter.category = query.category;
  }

  const [records, total] = await Promise.all([
    Announcement.find(filter)
      .sort({ publishedAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    Announcement.countDocuments(filter),
  ]);
  return {
    announcements: records.map(serializeAnnouncement),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function getAdminAnnouncement(announcementId) {
  const announcement = await Announcement.findById(announcementId).lean();
  return announcement ? serializeAnnouncement(announcement) : null;
}

async function createAnnouncement({ createdBy, ...fields }) {
  const announcement = new Announcement({
    ...fields,
    status: 'draft',
    createdBy,
  });
  await announcement.save();
  return serializeAnnouncement(announcement);
}

async function updateAnnouncement(announcementId, changes) {
  const announcement = await Announcement.findById(announcementId);
  if (!announcement) {
    return null;
  }

  for (const [field, value] of Object.entries(changes)) {
    if (field === 'expiresAt') {
      announcement.expiresAt = value === null ? undefined : new Date(value);
    } else {
      announcement[field] = value;
    }
  }
  await announcement.save();
  return serializeAnnouncement(announcement);
}

async function publishAnnouncement(announcementId, now = new Date()) {
  const publicationEventId = randomUUID();
  return withMongoTransaction(async (session) => {
    const announcement = await Announcement.findById(announcementId).session(session);
    if (!announcement) {
      throw createAnnouncementError('Announcement not found.', 404);
    }
    if (announcement.status !== 'draft') {
      throw createAnnouncementError(
        'Only draft announcements can be published.',
        409,
      );
    }
    if (announcement.expiresAt && announcement.expiresAt <= now) {
      throw createAnnouncementError(
        'Announcement expiry must be in the future to publish.',
        400,
      );
    }

    announcement.status = 'published';
    announcement.publishedAt = now;
    await announcement.save({ session });
    await enqueueNotificationEvent({
      eventKey: `announcement:${announcement._id}:published:${publicationEventId}`,
      type: 'announcement_published',
      audience: 'students',
      title: announcement.title,
      message: `A new announcement was published: ${announcement.title}`,
      relatedEntityType: 'announcement',
      relatedEntityId: announcement._id,
    }, session);
    return serializeAnnouncement(announcement);
  }, 'Publishing announcements requires MongoDB transaction support.');
}

async function unpublishAnnouncement(announcementId) {
  const announcement = await Announcement.findById(announcementId);
  if (!announcement) {
    return null;
  }
  if (announcement.status !== 'published') {
    throw createAnnouncementError(
      'Only published announcements can be unpublished.',
      409,
    );
  }
  announcement.status = 'draft';
  announcement.publishedAt = undefined;
  await announcement.save();
  return serializeAnnouncement(announcement);
}

async function deleteAnnouncement(announcementId) {
  const announcement = await Announcement.findById(announcementId);
  if (!announcement) {
    return null;
  }
  await announcement.deleteOne();
  return { id: announcement._id, deleted: true };
}

module.exports = {
  buildAdminAnnouncementFilter,
  createAnnouncement,
  deleteAnnouncement,
  getAdminAnnouncement,
  listAdminAnnouncements,
  listStudentAnnouncements,
  publishAnnouncement,
  serializeAnnouncement,
  unpublishAnnouncement,
  updateAnnouncement,
};
