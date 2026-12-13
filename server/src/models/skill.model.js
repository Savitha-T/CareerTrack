const mongoose = require('mongoose');

const skillSchema = new mongoose.Schema(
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
      maxlength: 80,
    },
    category: {
      type: String,
      enum: ['technical', 'soft'],
      default: 'technical',
      required: true,
    },
    proficiency: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'expert'],
      default: 'beginner',
      required: true,
    },
    yearsExperience: {
      type: Number,
      min: 0,
      max: 80,
      default: 0,
    },
  },
  { timestamps: true },
);

skillSchema.index({ studentProfile: 1, name: 1 }, { unique: true });

module.exports = mongoose.models.Skill || mongoose.model('Skill', skillSchema);
