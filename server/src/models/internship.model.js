const mongoose = require('mongoose');
const {
  createOpportunityFields,
  requiresPublicationDetails,
} = require('./opportunity-fields');

const internshipSchema = new mongoose.Schema(
  {
    ...createOpportunityFields(),
    durationWeeks: {
      type: Number,
      required: requiresPublicationDetails,
      min: 1,
      max: 104,
    },
    internshipType: {
      type: String,
      enum: ['full-time', 'part-time'],
      default: 'full-time',
      required: true,
    },
  },
  { timestamps: true },
);

internshipSchema.index({ status: 1, applicationDeadline: 1 });
internshipSchema.index({ postedBy: 1, createdAt: -1 });
internshipSchema.index(
  { company: 1 },
  { name: 'internship_company_case_insensitive', collation: { locale: 'en', strength: 2 } },
);
internshipSchema.index(
  {
    title: 'text',
    company: 'text',
    location: 'text',
    description: 'text',
    requirements: 'text',
    responsibilities: 'text',
    skillsRequired: 'text',
  },
  {
    name: 'internship_text_search',
    weights: {
      title: 10,
      company: 5,
      skillsRequired: 4,
      location: 3,
      description: 2,
      requirements: 1,
      responsibilities: 1,
    },
  },
);

module.exports =
  mongoose.models.Internship || mongoose.model('Internship', internshipSchema);
