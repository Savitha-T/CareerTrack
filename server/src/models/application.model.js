const mongoose = require('mongoose');

const applicationStatuses = [
  'pending',
  'under_review',
  'shortlisted',
  'interview_scheduled',
  'selected',
  'rejected',
  'withdrawn',
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: applicationStatuses, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, trim: true, maxlength: 1000 },
    changedAt: { type: Date, default: Date.now, required: true },
  },
  { _id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    opportunityType: {
      type: String,
      enum: ['job', 'internship'],
      required: true,
    },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    internship: { type: mongoose.Schema.Types.ObjectId, ref: 'Internship' },
    coverLetter: { type: String, trim: true, maxlength: 5000 },
    status: {
      type: String,
      enum: applicationStatuses,
      default: 'pending',
      required: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
    appliedAt: { type: Date, default: Date.now, required: true },
  },
  { timestamps: true },
);

applicationSchema.pre('validate', function () {
  const hasJob = this.job != null;
  const hasInternship = this.internship != null;

  if (this.opportunityType === 'job') {
    if (!hasJob) {
      this.invalidate('job', 'A job application must reference a job.');
    }
    if (hasInternship) {
      this.invalidate('internship', 'A job application cannot reference an internship.');
    }
  }

  if (this.opportunityType === 'internship') {
    if (!hasInternship) {
      this.invalidate('internship', 'An internship application must reference an internship.');
    }
    if (hasJob) {
      this.invalidate('job', 'An internship application cannot reference a job.');
    }
  }
});

applicationSchema.index({ student: 1, createdAt: -1 });
applicationSchema.index({ status: 1, createdAt: -1 });
applicationSchema.index({ appliedAt: -1, _id: -1 });
applicationSchema.index({ status: 1, appliedAt: -1, _id: -1 });
applicationSchema.index({ student: 1, appliedAt: -1, _id: -1 });
applicationSchema.index({ job: 1, appliedAt: -1, _id: -1 });
applicationSchema.index({ internship: 1, appliedAt: -1, _id: -1 });
applicationSchema.index(
  { student: 1, job: 1 },
  { unique: true, partialFilterExpression: { job: { $type: 'objectId' } } },
);
applicationSchema.index(
  { student: 1, internship: 1 },
  { unique: true, partialFilterExpression: { internship: { $type: 'objectId' } } },
);

module.exports =
  mongoose.models.Application || mongoose.model('Application', applicationSchema);
