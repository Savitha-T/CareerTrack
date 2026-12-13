const mongoose = require('mongoose');

const notificationOutboxSchema = new mongoose.Schema(
  {
    eventKey: { type: String, required: true, unique: true, maxlength: 300 },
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
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    audience: { type: String, enum: ['students'] },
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
    status: {
      type: String,
      enum: ['pending', 'processing', 'delivered'],
      default: 'pending',
      required: true,
    },
    attempts: { type: Number, min: 0, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: Date,
    deliveredAt: Date,
    lastErrorCode: { type: String, maxlength: 80 },
  },
  { timestamps: true },
);

notificationOutboxSchema.pre('validate', function () {
  if (Boolean(this.recipient) === Boolean(this.audience)) {
    this.invalidate(
      'recipient',
      'An outbox event must target either one recipient or an audience.',
    );
  }
});

notificationOutboxSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
notificationOutboxSchema.index({ status: 1, lockedUntil: 1 });
notificationOutboxSchema.index({ createdAt: -1, _id: -1 });

module.exports =
  mongoose.models.NotificationOutbox ||
  mongoose.model('NotificationOutbox', notificationOutboxSchema);
