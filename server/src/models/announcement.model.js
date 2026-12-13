const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    content: { type: String, required: true, trim: true, maxlength: 10000 },
    category: {
      type: String,
      enum: ['general', 'placement', 'event', 'deadline'],
      default: 'general',
      required: true,
    },
    targetAudience: {
      type: String,
      enum: ['all', 'students'],
      default: 'all',
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      required: true,
    },
    publishedAt: Date,
    expiresAt: Date,
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);

announcementSchema.index({ status: 1, publishedAt: -1 });
announcementSchema.index({
  status: 1,
  targetAudience: 1,
  publishedAt: -1,
  _id: -1,
});
announcementSchema.index({ expiresAt: 1 });

announcementSchema.pre('validate', function () {
  if (
    this.status === 'published' &&
    (!this.publishedAt || Number.isNaN(this.publishedAt.getTime()))
  ) {
    this.invalidate('publishedAt', 'Published announcements require a publication date.');
  }
  if (
    this.expiresAt &&
    this.publishedAt &&
    this.expiresAt <= this.publishedAt
  ) {
    this.invalidate('expiresAt', 'expiresAt must be after publishedAt.');
  }
});

module.exports =
  mongoose.models.Announcement ||
  mongoose.model('Announcement', announcementSchema);
