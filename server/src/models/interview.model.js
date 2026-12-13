const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    round: { type: Number, required: true, min: 1 },
    type: {
      type: String,
      enum: ['screening', 'technical', 'hr', 'assessment', 'other'],
      default: 'technical',
      required: true,
    },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, min: 1, max: 1440, default: 60 },
    format: {
      type: String,
      enum: ['online', 'in_person', 'phone'],
      required: true,
    },
    meetingUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Meeting URL must be a valid HTTP(S) URL.'],
    },
    location: { type: String, trim: true, maxlength: 200 },
    meetingDetails: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      required: true,
    },
    result: {
      type: String,
      enum: ['pending', 'passed', 'failed', 'no_show'],
      default: 'pending',
      required: true,
    },
    feedback: { type: String, trim: true, maxlength: 3000 },
    score: { type: Number, min: 0, max: 100 },
    scheduledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resultRecordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resultRecordedAt: { type: Date },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
  },
  { timestamps: true },
);

interviewSchema.pre('validate', function () {
  if (this.format === 'online' && !this.meetingUrl) {
    this.invalidate('meetingUrl', 'An online interview requires a meeting URL.');
  }
  if (this.format === 'in_person' && !this.location) {
    this.invalidate('location', 'An in-person interview requires a location.');
  }
  if (
    this.format === 'phone' &&
    !this.meetingUrl &&
    !this.meetingDetails
  ) {
    this.invalidate(
      'meetingDetails',
      'A phone interview requires meeting details or a meeting URL.',
    );
  }

  if (this.status === 'scheduled' && this.result !== 'pending') {
    this.invalidate('result', 'A scheduled interview must have a pending result.');
  }
  if (this.status === 'completed' && this.result === 'pending') {
    this.invalidate('result', 'A completed interview must have a recorded result.');
  }
  if (this.status === 'cancelled' && this.result !== 'pending') {
    this.invalidate('result', 'A cancelled interview cannot have a recorded result.');
  }

  const hasResultActor = this.resultRecordedBy != null;
  const hasResultTime = this.resultRecordedAt != null;
  if (this.result === 'pending' && (hasResultActor || hasResultTime)) {
    this.invalidate(
      'resultRecordedBy',
      'Pending results cannot have result-recording metadata.',
    );
  }
  if (this.result !== 'pending' && (!hasResultActor || !hasResultTime)) {
    this.invalidate(
      'resultRecordedBy',
      'Recorded results require an actor and timestamp.',
    );
  }

  const hasCancellationActor = this.cancelledBy != null;
  const hasCancellationTime = this.cancelledAt != null;
  if (this.status === 'cancelled' && (!hasCancellationActor || !hasCancellationTime)) {
    this.invalidate(
      'cancelledBy',
      'Cancelled interviews require an actor and timestamp.',
    );
  }
  if (this.status !== 'cancelled' && (hasCancellationActor || hasCancellationTime)) {
    this.invalidate(
      'cancelledBy',
      'Cancellation metadata is only valid for cancelled interviews.',
    );
  }
});

interviewSchema.index({ application: 1, round: 1 }, { unique: true });
interviewSchema.index({ scheduledAt: 1, status: 1 });
interviewSchema.index({ application: 1, scheduledAt: 1, _id: 1 });

module.exports =
  mongoose.models.Interview || mongoose.model('Interview', interviewSchema);
