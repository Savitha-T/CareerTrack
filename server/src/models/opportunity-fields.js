const mongoose = require('mongoose');

function requiresPublicationDetails() {
  return this.status !== 'draft';
}

const compensationSchema = new mongoose.Schema(
  {
    minimum: { type: Number, min: 0 },
    maximum: { type: Number, min: 0 },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
      default: 'USD',
    },
  },
  { _id: false },
);

compensationSchema.pre('validate', function () {
  if (
    this.minimum !== undefined &&
    this.maximum !== undefined &&
    this.maximum < this.minimum
  ) {
    this.invalidate('maximum', 'Maximum compensation cannot be less than minimum.');
  }
});

function createOpportunityFields() {
  return {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    company: { type: String, required: true, trim: true, maxlength: 160 },
    companyWebsite: {
      type: String,
      trim: true,
      match: [/^https?:\/\/\S+$/i, 'Company website must be a valid HTTP(S) URL.'],
    },
    location: { type: String, trim: true, maxlength: 160 },
    workMode: {
      type: String,
      enum: ['onsite', 'hybrid', 'remote'],
      default: 'onsite',
      required: true,
    },
    description: {
      type: String,
      required: requiresPublicationDetails,
      trim: true,
      maxlength: 10000,
    },
    requirements: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    responsibilities: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    skillsRequired: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: [],
    },
    availablePositions: { type: Number, min: 1, default: 1 },
    applicationDeadline: { type: Date, required: requiresPublicationDetails },
    compensation: { type: compensationSchema, default: undefined },
    status: {
      type: String,
      enum: ['draft', 'published', 'closed'],
      default: 'draft',
      required: true,
    },
    publishedAt: Date,
    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  };
}

module.exports = { createOpportunityFields, requiresPublicationDetails };
