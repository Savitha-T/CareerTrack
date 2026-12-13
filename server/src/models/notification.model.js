const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    eventKey: { type: String, required: true, maxlength: 300 },
    type: {
      type: String,
      enum: [
        'opportunity_published',
        'application_status_changed',
        'interview_scheduled',
        'interview_rescheduled',
        'interview_result',
        'announcement_published',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    relatedEntityType: {
      type: String,
      enum: ['job', 'internship', 'application', 'interview', 'announcement'],
      required: true,
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    readAt: Date,
  },
  { timestamps: true },
);

notificationSchema.index(
  { recipient: 1, eventKey: 1 },
  { unique: true },
);
notificationSchema.index({ recipient: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1, _id: -1 });

module.exports =
  mongoose.models.Notification ||
  mongoose.model('Notification', notificationSchema);
