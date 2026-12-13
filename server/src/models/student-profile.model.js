const mongoose = require('mongoose');

const educationSchema = new mongoose.Schema(
  {
    institution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    degree: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    fieldOfStudy: { type: String, trim: true, maxlength: 120 },
    startDate: Date,
    endDate: Date,
    isCurrent: { type: Boolean, default: false },
    grade: { type: String, trim: true, maxlength: 40 },
  },
  { timestamps: false },
);

educationSchema.pre('validate', function () {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'Education end date cannot precede its start date.');
  }
});

const studentProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    headline: { type: String, trim: true, maxlength: 160 },
    bio: { type: String, trim: true, maxlength: 2000 },
    phone: { type: String, trim: true, maxlength: 32 },
    location: { type: String, trim: true, maxlength: 160 },
    education: { type: [educationSchema], default: [] },
    linkedinUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'LinkedIn URL must be a valid HTTP(S) URL.'],
    },
    githubUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'GitHub URL must be a valid HTTP(S) URL.'],
    },
    portfolioUrl: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Portfolio URL must be a valid HTTP(S) URL.'],
    },
  },
  { timestamps: true },
);

module.exports =
  mongoose.models.StudentProfile ||
  mongoose.model('StudentProfile', studentProfileSchema);
