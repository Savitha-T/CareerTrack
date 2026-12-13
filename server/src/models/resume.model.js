const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    studentProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    fileName: { type: String, required: true, trim: true, maxlength: 255 },
    fileUrl: {
      type: String,
      select: false,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Resume URL must be a valid HTTP(S) URL.'],
    },
    storageKey: {
      type: String,
      select: false,
      match: /^[0-9a-f-]{36}\.pdf$/i,
    },
    pendingCleanupKeys: {
      type: [String],
      default: [],
      select: false,
    },
    isDeleted: { type: Boolean, default: false },
    contentType: {
      type: String,
      enum: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      required: true,
    },
    sizeBytes: { type: Number, required: true, min: 1, max: 10485760 },
    isPrimary: { type: Boolean, default: false },
  },
  { timestamps: true },
);

resumeSchema.set('toJSON', {
  transform(_document, result) {
    delete result.fileUrl;
    delete result.storageKey;
    delete result.pendingCleanupKeys;
    delete result.studentProfile;
    return result;
  },
});

resumeSchema.index(
  { studentProfile: 1, isPrimary: 1 },
  { unique: true, partialFilterExpression: { isPrimary: true } },
);
resumeSchema.index({ studentProfile: 1, createdAt: -1 });

module.exports = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
