const mongoose = require('mongoose');
const { Certification, Skill, StudentProfile } = require('../models');
const { calculateProfileCompletion } = require('../services/student-profile.service');

const PROFILE_FIELDS = [
  'headline',
  'bio',
  'phone',
  'location',
  'linkedinUrl',
  'githubUrl',
  'portfolioUrl',
];
const EDUCATION_FIELDS = [
  'institution',
  'degree',
  'fieldOfStudy',
  'startDate',
  'endDate',
  'isCurrent',
  'grade',
];
const SKILL_FIELDS = ['name', 'category', 'proficiency', 'yearsExperience'];
const CERTIFICATION_FIELDS = [
  'name',
  'issuer',
  'issueDate',
  'expiryDate',
  'credentialId',
  'credentialUrl',
];
const URL_FIELDS = new Set(['linkedinUrl', 'githubUrl', 'portfolioUrl', 'credentialUrl']);

function sendNotFound(res, message = 'Student profile not found.') {
  return res.status(404).json({ success: false, message });
}

function sendConflict(res) {
  return res.status(409).json({
    success: false,
    message: 'A record with the provided unique value already exists.',
  });
}

function sendModelValidationError(res, error) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors: Object.values(error.errors).map((validationError) => ({
      field: validationError.path,
      message: validationError.message,
    })),
  });
}

function withControllerErrorHandling(handler) {
  return async function handleStudentProfileRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        return sendModelValidationError(res, error);
      }

      if (error.code === 11000) {
        return sendConflict(res);
      }

      return next(error);
    }
  };
}

function assignFields(document, source, fields) {
  for (const field of fields) {
    if (Object.hasOwn(source, field)) {
      document[field] = URL_FIELDS.has(field) && source[field] === ''
        ? undefined
        : source[field];
    }
  }
}

function serializeProfile(profile) {
  const result = profile.toObject({ versionKey: false });
  delete result.user;
  return result;
}

function serializeChildRecord(record) {
  const result = record.toObject({ versionKey: false });
  delete result.studentProfile;
  return result;
}

async function buildProfileData(profile) {
  const [skills, certifications] = await Promise.all([
    Skill.find({ studentProfile: profile._id }).sort({ name: 1 }),
    Certification.find({ studentProfile: profile._id }).sort({ issueDate: -1 }),
  ]);

  return {
    profile: serializeProfile(profile),
    skills: skills.map(serializeChildRecord),
    certifications: certifications.map(serializeChildRecord),
    completion: calculateProfileCompletion(profile, skills, certifications),
  };
}

async function findStudentProfile(userId) {
  return StudentProfile.findOne({ user: userId });
}

async function findCertificationDuplicate(profileId, values, excludedId) {
  const filter = {
    studentProfile: profileId,
    name: values.name,
    issuer: values.issuer,
    issueDate: values.issueDate,
  };

  if (excludedId) {
    filter._id = { $ne: excludedId };
  }

  return Certification.exists(filter);
}

const getStudentProfile = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const getProfileCompletion = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  const [skills, certifications] = profile
    ? await Promise.all([
        Skill.find({ studentProfile: profile._id }),
        Certification.find({ studentProfile: profile._id }),
      ])
    : [[], []];

  return res.status(200).json({
    success: true,
    data: {
      completion: calculateProfileCompletion(profile, skills, certifications),
    },
  });
});

const createStudentProfile = withControllerErrorHandling(async (req, res) => {
  const existingProfile = await findStudentProfile(req.auth.id);
  if (existingProfile) {
    return sendConflict(res);
  }

  const profile = await StudentProfile.create({
    user: req.auth.id,
    ...req.body,
  });

  return res.status(201).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const updateStudentProfile = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  assignFields(profile, req.body, PROFILE_FIELDS);
  await profile.save();

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const addEducation = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  profile.education.push(req.body);
  await profile.save();

  return res.status(201).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const updateEducation = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const education = profile.education.id(req.params.educationId);
  if (!education) {
    return sendNotFound(res, 'Education record not found.');
  }

  assignFields(education, req.body, EDUCATION_FIELDS);
  await profile.save();

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const deleteEducation = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const education = profile.education.id(req.params.educationId);
  if (!education) {
    return sendNotFound(res, 'Education record not found.');
  }

  education.deleteOne();
  await profile.save();

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const addSkill = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  await Skill.create({ studentProfile: profile._id, ...req.body });

  return res.status(201).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const updateSkill = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const skill = await Skill.findOne({
    _id: req.params.skillId,
    studentProfile: profile._id,
  });
  if (!skill) {
    return sendNotFound(res, 'Skill record not found.');
  }

  assignFields(skill, req.body, SKILL_FIELDS);
  await skill.save();

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const deleteSkill = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const skill = await Skill.findOneAndDelete({
    _id: req.params.skillId,
    studentProfile: profile._id,
  });
  if (!skill) {
    return sendNotFound(res, 'Skill record not found.');
  }

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const addCertification = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  if (await findCertificationDuplicate(profile._id, req.body)) {
    return sendConflict(res);
  }

  await Certification.create({ studentProfile: profile._id, ...req.body });

  return res.status(201).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const updateCertification = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const certification = await Certification.findOne({
    _id: req.params.certificationId,
    studentProfile: profile._id,
  });
  if (!certification) {
    return sendNotFound(res, 'Certification record not found.');
  }

  assignFields(certification, req.body, CERTIFICATION_FIELDS);
  if (await findCertificationDuplicate(profile._id, certification, certification._id)) {
    return sendConflict(res);
  }

  await certification.save();

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

const deleteCertification = withControllerErrorHandling(async (req, res) => {
  const profile = await findStudentProfile(req.auth.id);
  if (!profile) {
    return sendNotFound(res);
  }

  const certification = await Certification.findOneAndDelete({
    _id: req.params.certificationId,
    studentProfile: profile._id,
  });
  if (!certification) {
    return sendNotFound(res, 'Certification record not found.');
  }

  return res.status(200).json({
    success: true,
    data: await buildProfileData(profile),
  });
});

module.exports = {
  addCertification,
  addEducation,
  addSkill,
  createStudentProfile,
  deleteCertification,
  deleteEducation,
  deleteSkill,
  getProfileCompletion,
  getStudentProfile,
  updateCertification,
  updateEducation,
  updateSkill,
  updateStudentProfile,
};
