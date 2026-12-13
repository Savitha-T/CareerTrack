const mongoose = require('mongoose');

const certificationSchema = new mongoose.Schema(
  {
    studentProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StudentProfile',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    issuer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    issueDate: { type: Date, required: true },
    expiryDate: {
      type: Date,
      validate: {
        validator(value) {
          return !value || !this.issueDate || value >= this.issueDate;
        },
        message: 'Certification expiry date cannot precede its issue date.',
      },
    },
    credentialId: { type: String, trim: true, maxlength: 120 },
    credentialUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Credential URL must be a valid HTTP(S) URL.'],
    },
  },
  { timestamps: true },
);

certificationSchema.index({ studentProfile: 1, issueDate: -1 });

module.exports =
  mongoose.models.Certification ||
  mongoose.model('Certification', certificationSchema);
