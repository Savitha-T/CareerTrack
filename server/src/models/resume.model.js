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
      required: true,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Resume URL must be a valid HTTP(S) URL.'],
    },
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

resumeSchema.index(
  { studentProfile: 1, isPrimary: 1 },
  { unique: true, partialFilterExpression: { isPrimary: true } },
);
resumeSchema.index({ studentProfile: 1, createdAt: -1 });

module.exports = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
