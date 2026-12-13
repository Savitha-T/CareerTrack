const mongoose = require('mongoose');
const {
  createOpportunityFields,
  requiresPublicationDetails,
} = require('./opportunity-fields');

const jobSchema = new mongoose.Schema(
  {
    ...createOpportunityFields(),
    employmentType: {
      type: String,
      enum: ['full-time', 'part-time', 'contract', 'temporary'],
      required: requiresPublicationDetails,
    },
    experienceLevel: {
      type: String,
      enum: ['entry', 'associate', 'mid', 'senior'],
      default: 'entry',
    },
  },
  { timestamps: true },
);

jobSchema.index({ status: 1, applicationDeadline: 1 });
jobSchema.index({ postedBy: 1, createdAt: -1 });
jobSchema.index(
  { company: 1 },
  { name: 'job_company_case_insensitive', collation: { locale: 'en', strength: 2 } },
);
jobSchema.index(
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
    name: 'job_text_search',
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

module.exports = mongoose.models.Job || mongoose.model('Job', jobSchema);
