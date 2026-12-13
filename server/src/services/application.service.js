const mongoose = require('mongoose');
const {
  Application,
  ApplicationReviewNote,
  Certification,
  Internship,
  Job,
  Resume,
  Skill,
  StudentProfile,
  User,
} = require('../models');
const { getPagination, escapeRegex } = require('./opportunity.service');
const {
  bulkUpdateApplicationStatus: bulkTransitionApplicationStatus,
  updateApplicationStatus: transitionApplicationStatus,
} = require('./application-status.service');

const MAX_FILTER_MATCHES = 1000;
const COMPANY_COLLATION = { locale: 'en', strength: 2 };

const OPPORTUNITY_FIELDS = [
  'title',
  'company',
  'location',
  'workMode',
  'applicationDeadline',
  'employmentType',
  'experienceLevel',
  'durationWeeks',
  'internshipType',
  'status',
].join(' ');

const OPPORTUNITY_DETAIL_FIELDS =
  `${OPPORTUNITY_FIELDS} description requirements responsibilities skillsRequired compensation companyWebsite`;

function buildApplicationFilter(query = {}, { studentId } = {}) {
  const filter = {};
  if (studentId) {
    filter.student = studentId;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.opportunityType) {
    filter.opportunityType = query.opportunityType;
  }
  return filter;
}

function populateApplication(
  query,
  { includeStudent = false, includeOpportunityDetails = false } = {},
) {
  const opportunityFields = includeOpportunityDetails
    ? OPPORTUNITY_DETAIL_FIELDS
    : OPPORTUNITY_FIELDS;
  query
    .populate({ path: 'job', select: opportunityFields })
    .populate({ path: 'internship', select: opportunityFields });

  if (includeStudent) {
    query.populate({ path: 'student', select: 'name email' });
  }

  return query;
}

async function populateApplicationDocument(application, { includeStudent = false } = {}) {
  const paths = [
    { path: 'job', select: OPPORTUNITY_FIELDS },
    { path: 'internship', select: OPPORTUNITY_FIELDS },
  ];
  if (includeStudent) {
    paths.push({ path: 'student', select: 'name email' });
  }
  await application.populate(paths);
  return application;
}

function serializeApplication(application, { includeStudent = false } = {}) {
  const result = application.toObject({ versionKey: false });
  if (!includeStudent) {
    delete result.student;
  }
  return result;
}

function opportunityModelFor(type) {
  return type === 'job' ? Job : Internship;
}

function createFilterError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

async function findMatchingIds({ model, filter, label, collation }) {
  let findQuery = model.find(filter);
  if (collation) {
    findQuery = findQuery.collation(collation);
  }
  const records = await findQuery
    .select('_id')
    .limit(MAX_FILTER_MATCHES + 1)
    .lean();

  if (records.length > MAX_FILTER_MATCHES) {
    throw createFilterError(
      `${label} filter matches too many records; narrow the search.`,
    );
  }
  return records.map((record) => record._id);
}

async function resolveAdminApplicationFilters(query) {
  const filter = {};

  if (query.status) {
    filter.status = query.status;
  }
  if (query.opportunityType) {
    filter.opportunityType = query.opportunityType;
  }
  if (query.appliedFrom || query.appliedTo) {
    filter.appliedAt = {};
    if (query.appliedFrom) {
      filter.appliedAt.$gte = new Date(query.appliedFrom);
    }
    if (query.appliedTo) {
      filter.appliedAt.$lte = new Date(query.appliedTo);
    }
  }

  const studentFilter = { role: 'student' };
  if (query.studentName) {
    studentFilter.nameSearch = {
      $regex: `^${escapeRegex(query.studentName.trim().toLowerCase())}`,
    };
  }
  if (query.studentEmail) {
    studentFilter.email = {
      $regex: `^${escapeRegex(query.studentEmail.trim().toLowerCase())}`,
    };
  }

  if (query.studentName || query.studentEmail) {
    const studentIds = await findMatchingIds({
      model: User,
      filter: studentFilter,
      label: 'Student',
    });
    if (studentIds.length === 0) {
      return { filter: null };
    }
    filter.student = { $in: studentIds };
  }

  const additionalConditions = [];
  if (query.opportunityId) {
    const opportunityId = new mongoose.Types.ObjectId(query.opportunityId);
    if (query.opportunityType) {
      additionalConditions.push({ [query.opportunityType]: opportunityId });
    } else {
      additionalConditions.push({
        $or: [{ job: opportunityId }, { internship: opportunityId }],
      });
    }
  }

  if (query.company) {
    const [jobIds, internshipIds] = await Promise.all([
      query.opportunityType === 'internship'
        ? []
        : findMatchingIds({
            model: Job,
            filter: { company: query.company.trim() },
            label: 'Company',
            collation: COMPANY_COLLATION,
          }),
      query.opportunityType === 'job'
        ? []
        : findMatchingIds({
            model: Internship,
            filter: { company: query.company.trim() },
            label: 'Company',
            collation: COMPANY_COLLATION,
          }),
    ]);
    const companyConditions = [];
    if (jobIds.length > 0) {
      companyConditions.push({ job: { $in: jobIds } });
    }
    if (internshipIds.length > 0) {
      companyConditions.push({ internship: { $in: internshipIds } });
    }
    if (companyConditions.length === 0) {
      return { filter: null };
    }
    additionalConditions.push({ $or: companyConditions });
  }

  if (additionalConditions.length > 0) {
    filter.$and = additionalConditions;
  }

  return { filter };
}

async function listAdminApplications(query = {}) {
  const pagination = getPagination(query);
  const resolved = await resolveAdminApplicationFilters(query);
  if (!resolved.filter) {
    return {
      applications: [],
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const findQuery = populateApplication(
    Application.find(resolved.filter)
      .sort({ appliedAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    { includeStudent: true },
  );
  const [records, total] = await Promise.all([
    findQuery,
    Application.countDocuments(resolved.filter),
  ]);

  return {
    applications: records.map((record) =>
      serializeApplication(record, { includeStudent: true }),
    ),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function buildAdminStudentDetails(userId) {
  const profile = await StudentProfile.findOne({ user: userId })
    .select(
      'headline bio phone location education linkedinUrl githubUrl portfolioUrl',
    )
    .lean();

  if (!profile) {
    return {
      profile: null,
      skills: [],
      certifications: [],
      primaryResume: null,
    };
  }

  const [skills, certifications, primaryResume] = await Promise.all([
    Skill.find({ studentProfile: profile._id })
      .select('name category proficiency yearsExperience')
      .sort({ name: 1 })
      .lean(),
    Certification.find({ studentProfile: profile._id })
      .select('name issuer issueDate expiryDate credentialUrl')
      .sort({ issueDate: -1 })
      .lean(),
    Resume.findOne({
      studentProfile: profile._id,
      isPrimary: true,
      isDeleted: { $ne: true },
    })
      .select('title fileName contentType sizeBytes isPrimary createdAt +storageKey')
      .lean(),
  ]);

  const safePrimaryResume = primaryResume
    ? {
        _id: primaryResume._id,
        title: primaryResume.title,
        fileName: primaryResume.fileName,
        contentType: primaryResume.contentType,
        sizeBytes: primaryResume.sizeBytes,
        isPrimary: primaryResume.isPrimary,
        createdAt: primaryResume.createdAt,
        downloadAvailable: Boolean(primaryResume.storageKey),
      }
    : null;

  return {
    profile,
    skills,
    certifications,
    primaryResume: safePrimaryResume,
  };
}

async function createApplication({
  studentId,
  opportunityType,
  opportunityId,
  coverLetter,
  now = new Date(),
}) {
  const Opportunity = opportunityModelFor(opportunityType);
  const opportunity = await Opportunity.findOne({
    _id: opportunityId,
    status: 'published',
    applicationDeadline: { $gt: now },
  });

  if (!opportunity) {
    return null;
  }

  const opportunityField = opportunityType;
  const duplicate = await Application.exists({
    student: studentId,
    [opportunityField]: opportunityId,
  });
  if (duplicate) {
    const error = new Error('You have already applied to this opportunity.');
    error.status = 409;
    throw error;
  }

  const application = new Application({
    student: studentId,
    opportunityType,
    [opportunityField]: opportunityId,
    ...(coverLetter === undefined ? {} : { coverLetter }),
  });
  const changedAt = now;
  application.statusHistory.push({
    status: application.status,
    changedBy: studentId,
    changedAt,
  });
  await application.save();
  await populateApplicationDocument(application);
  return serializeApplication(application);
}

async function listApplications(query = {}, options = {}) {
  const pagination = getPagination(query);
  const filter = buildApplicationFilter(query, options);
  const findQuery = populateApplication(
    Application.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    { includeStudent: options.includeStudent },
  );

  const [records, total] = await Promise.all([
    findQuery,
    Application.countDocuments(filter),
  ]);

  return {
    applications: records.map((record) => serializeApplication(record, {
      includeStudent: options.includeStudent,
    })),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function getApplication(applicationId, options = {}) {
  const filter = { _id: applicationId };
  if (options.studentId) {
    filter.student = options.studentId;
  }

  const application = await populateApplication(
    Application.findOne(filter),
    { includeStudent: options.includeStudent, includeOpportunityDetails: true },
  );

  if (!application) {
    return null;
  }

  const result = serializeApplication(application, {
    includeStudent: options.includeStudent,
  });
  if (options.includeStudent) {
    const studentId = application.student?._id || application.student;
    result.studentProfile = studentId
      ? await buildAdminStudentDetails(studentId)
      : null;
  }
  return result;
}

async function updateApplicationStatus({
  applicationId,
  status,
  changedBy,
  note,
  changedAt = new Date(),
}) {
  const application = await transitionApplicationStatus({
    applicationId,
    status,
    changedBy,
    changedAt,
    note,
  });

  if (!application) {
    return null;
  }

  await populateApplicationDocument(application, { includeStudent: true });
  return serializeApplication(application, { includeStudent: true });
}

async function bulkUpdateApplicationsStatus(options) {
  const result = await bulkTransitionApplicationStatus(options);
  const records = await populateApplication(
    Application.find({ _id: { $in: result.applicationIds } }),
    { includeStudent: true },
  );
  const recordsById = new Map(
    records.map((application) => [
      application._id.toString(),
      serializeApplication(application, { includeStudent: true }),
    ]),
  );

  return {
    applications: result.applicationIds
      .map((id) => recordsById.get(id.toString()))
      .filter(Boolean),
    changedCount: result.changedCount,
    unchangedCount: result.unchangedCount,
  };
}

async function listApplicationReviewNotes(applicationId, query = {}) {
  if (!await Application.exists({ _id: applicationId })) {
    return null;
  }

  const pagination = getPagination(query);
  const filter = { application: applicationId };
  const [records, total] = await Promise.all([
    ApplicationReviewNote.find(filter)
      .populate({ path: 'author', select: 'name' })
      .sort({ createdAt: -1, _id: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit),
    ApplicationReviewNote.countDocuments(filter),
  ]);

  return {
    notes: records.map((record) => record.toObject({ versionKey: false })),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

async function createApplicationReviewNote({
  applicationId,
  authorId,
  note,
}) {
  if (!await Application.exists({ _id: applicationId })) {
    return null;
  }

  const reviewNote = await ApplicationReviewNote.create({
    application: applicationId,
    author: authorId,
    note,
  });
  await reviewNote.populate({ path: 'author', select: 'name' });
  return reviewNote.toObject({ versionKey: false });
}

module.exports = {
  buildApplicationFilter,
  bulkUpdateApplicationsStatus,
  createApplicationReviewNote,
  createApplication,
  getApplication,
  listAdminApplications,
  listApplicationReviewNotes,
  listApplications,
  resolveAdminApplicationFilters,
  serializeApplication,
  updateApplicationStatus,
};
