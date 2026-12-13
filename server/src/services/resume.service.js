const mongoose = require('mongoose');
const { Certification, Resume, Skill, StudentProfile } = require('../models');
const { withMongoTransaction } = require('./transaction.service');
const {
  isValidResumePdf,
  removeResumeFile,
  resolveStoragePath,
  sanitizeOriginalFileName,
  storeResumeFile,
} = require('../config/resume-storage');

function createServiceError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function serializeResume(resume) {
  const result = resume.toObject({ versionKey: false });
  const storageKey = result.storageKey;
  const pendingCleanupKeys = result.pendingCleanupKeys || [];
  delete result.fileUrl;
  delete result.storageKey;
  delete result.pendingCleanupKeys;
  delete result.studentProfile;
  result.downloadAvailable = Boolean(storageKey) && !result.isDeleted;
  result.cleanupPending = pendingCleanupKeys.length > 0 || result.isDeleted === true;
  return result;
}

async function findStudentProfile(userId) {
  const profile = await StudentProfile.findOne({ user: userId }).select('_id');
  if (!profile) {
    throw createServiceError(404, 'Student profile not found. Complete your profile before managing resumes.');
  }
  return profile;
}

function resumeForOwner(resumeId, profileId) {
  if (!mongoose.isValidObjectId(resumeId)) {
    throw createServiceError(404, 'Resume not found.');
  }
  return Resume.findOne({ _id: resumeId, studentProfile: profileId })
    .select('+storageKey +fileUrl +pendingCleanupKeys');
}

async function cleanupStoredKeys(resume, keys) {
  const remaining = [];
  for (const storageKey of new Set(keys.filter(Boolean))) {
    try {
      await removeResumeFile(storageKey);
    } catch (error) {
      remaining.push(storageKey);
      console.error('Resume private-file cleanup failed.', {
        resumeId: String(resume._id),
        errorCode: error.code || 'UNKNOWN',
      });
    }
  }

  await Resume.updateOne(
    { _id: resume._id },
    { $set: { pendingCleanupKeys: remaining } },
  );
  return remaining;
}

async function listStudentResumes(userId) {
  const profile = await findStudentProfile(userId);
  const resumes = await Resume.find({ studentProfile: profile._id })
    .select('+storageKey +fileUrl +pendingCleanupKeys')
    .sort({ isDeleted: 1, createdAt: -1, _id: -1 });

  return {
    resumes: resumes.map(serializeResume),
    primaryResumeId: String(resumes.find((resume) => resume.isPrimary && !resume.isDeleted)?._id || ''),
  };
}

async function createStudentResume({ userId, file, title, setAsPrimary = false }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw createServiceError(400, 'A PDF file is required.');
  }
  if (file.mimetype !== 'application/pdf' || !isValidResumePdf(file.buffer)) {
    throw createServiceError(400, 'Upload a valid PDF document.');
  }

  const profile = await findStudentProfile(userId);
  const fileName = sanitizeOriginalFileName(file.originalname);
  const safeTitle = typeof title === 'string' && title.trim()
    ? title.trim()
    : fileName.replace(/\.pdf$/i, '');
  const storedFile = await storeResumeFile(file.buffer);
  let createdResumeId;

  try {
    await withMongoTransaction(async (session) => {
      const currentPrimary = await Resume.findOne({
        studentProfile: profile._id,
        isPrimary: true,
        isDeleted: { $ne: true },
      }).session(session);
      const isPrimary = setAsPrimary || !currentPrimary;

      if (isPrimary) {
        await Resume.updateMany(
          { studentProfile: profile._id, isPrimary: true },
          { $set: { isPrimary: false } },
          { session },
        );
      }

      const [resume] = await Resume.create(
        [{
          studentProfile: profile._id,
          title: safeTitle,
          fileName,
          storageKey: storedFile.storageKey,
          contentType: 'application/pdf',
          sizeBytes: file.buffer.length,
          isPrimary,
          pendingCleanupKeys: [],
        }],
        { session },
      );
      createdResumeId = resume._id;
    }, 'Resume primary status could not be updated because MongoDB transactions are unavailable.');
  } catch (error) {
    await removeResumeFile(storedFile.storageKey);
    throw error;
  }

  const createdResume = await Resume.findById(createdResumeId)
    .select('+storageKey +pendingCleanupKeys');
  return serializeResume(createdResume);
}

async function setStudentPrimaryResume({ userId, resumeId }) {
  const profile = await findStudentProfile(userId);
  const selectedResume = await resumeForOwner(resumeId, profile._id);
  if (!selectedResume || selectedResume.isDeleted) {
    throw createServiceError(404, 'Resume not found.');
  }

  await withMongoTransaction(async (session) => {
    await Resume.updateMany(
      { studentProfile: profile._id, isPrimary: true, _id: { $ne: selectedResume._id } },
      { $set: { isPrimary: false } },
      { session },
    );
    await Resume.updateOne(
      { _id: selectedResume._id, studentProfile: profile._id, isDeleted: { $ne: true } },
      { $set: { isPrimary: true } },
      { session },
    );
  }, 'Resume primary status could not be updated because MongoDB transactions are unavailable.');

  const updatedResume = await resumeForOwner(resumeId, profile._id);
  return serializeResume(updatedResume);
}

async function replaceStudentResume({ userId, resumeId, file, title }) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw createServiceError(400, 'A PDF file is required.');
  }
  if (file.mimetype !== 'application/pdf' || !isValidResumePdf(file.buffer)) {
    throw createServiceError(400, 'Upload a valid PDF document.');
  }

  const profile = await findStudentProfile(userId);
  const resume = await resumeForOwner(resumeId, profile._id);
  if (!resume || resume.isDeleted) {
    throw createServiceError(404, 'Resume not found.');
  }

  const fileName = sanitizeOriginalFileName(file.originalname);
  const safeTitle = typeof title === 'string' && title.trim() ? title.trim() : resume.title;
  const storedFile = await storeResumeFile(file.buffer);
  const oldKeys = [...(resume.pendingCleanupKeys || []), resume.storageKey].filter(Boolean);

  resume.storageKey = storedFile.storageKey;
  resume.fileName = fileName;
  resume.contentType = 'application/pdf';
  resume.sizeBytes = file.buffer.length;
  resume.title = safeTitle;
  resume.pendingCleanupKeys = [...new Set(oldKeys)];
  resume.fileUrl = undefined;

  try {
    await resume.save();
  } catch (error) {
    await removeResumeFile(storedFile.storageKey);
    throw error;
  }

  const remaining = await cleanupStoredKeys(resume, oldKeys);
  const updatedResume = await resumeForOwner(resumeId, profile._id);
  return {
    resume: serializeResume(updatedResume),
    cleanupWarning: remaining.length
      ? 'Resume replaced, but cleanup of the previous private file is pending. Retry cleanup before replacing it again.'
      : null,
  };
}

async function updateStudentResumeDetails({ userId, resumeId, title }) {
  const profile = await findStudentProfile(userId);
  const resume = await resumeForOwner(resumeId, profile._id);
  if (!resume || resume.isDeleted) {
    throw createServiceError(404, 'Resume not found.');
  }
  resume.title = title.trim();
  await resume.save();
  return serializeResume(resume);
}

async function retryStudentResumeCleanup({ userId, resumeId }) {
  const profile = await findStudentProfile(userId);
  const resume = await resumeForOwner(resumeId, profile._id);
  if (!resume || !resume.pendingCleanupKeys?.length) {
    if (!resume) {
      throw createServiceError(404, 'Resume not found.');
    }
    return { resume: serializeResume(resume), cleanupPending: false };
  }

  const remaining = await cleanupStoredKeys(resume, resume.pendingCleanupKeys);
  const updatedResume = await resumeForOwner(resumeId, profile._id);
  return {
    resume: serializeResume(updatedResume),
    cleanupPending: remaining.length > 0,
  };
}

async function deleteStudentResume({ userId, resumeId }) {
  const profile = await findStudentProfile(userId);
  const resume = await resumeForOwner(resumeId, profile._id);
  if (!resume) {
    throw createServiceError(404, 'Resume not found.');
  }

  if (!resume.isDeleted) {
    const wasPrimary = resume.isPrimary;
    await withMongoTransaction(async (session) => {
      resume.isDeleted = true;
      resume.isPrimary = false;
      resume.pendingCleanupKeys = [
        ...new Set([...(resume.pendingCleanupKeys || []), resume.storageKey].filter(Boolean)),
      ];
      await resume.save({ session });

      if (wasPrimary) {
        const replacement = await Resume.findOne({
          studentProfile: profile._id,
          _id: { $ne: resume._id },
          isDeleted: { $ne: true },
        })
          .sort({ createdAt: -1, _id: -1 })
          .session(session);

        if (replacement) {
          await Resume.updateOne(
            { _id: replacement._id, isDeleted: { $ne: true } },
            { $set: { isPrimary: true } },
            { session },
          );
        }
      }
    }, 'Resume deletion could not be completed because MongoDB transactions are unavailable.');
  }

  const pendingKeys = resume.pendingCleanupKeys || [];
  const remaining = await cleanupStoredKeys(resume, pendingKeys);
  if (remaining.length) {
    throw createServiceError(503, 'Resume metadata was removed from active use, but private-file cleanup is pending. Retry the removal.');
  }

  await Resume.deleteOne({ _id: resume._id, studentProfile: profile._id, isDeleted: true });
  return { deleted: true };
}

async function getResumeDownload({ resumeId, studentId, studentProfileId }) {
  let profileId = studentProfileId;
  if (!profileId) {
    const profile = await StudentProfile.findOne({ user: studentId }).select('_id');
    if (!profile) {
      throw createServiceError(404, 'Student profile not found.');
    }
    profileId = profile._id;
  }

  const resume = await resumeForOwner(resumeId, profileId);
  if (!resume || resume.isDeleted || !resume.storageKey) {
    throw createServiceError(404, 'Private resume file not found.');
  }

  return {
    filePath: resolveStoragePath(resume.storageKey),
    fileName: resume.fileName,
  };
}

async function getStudentProfileSummary(profileId) {
  const [profile, skills, certifications, resumes] = await Promise.all([
    StudentProfile.findById(profileId),
    Skill.find({ studentProfile: profileId }).sort({ name: 1 }),
    Certification.find({ studentProfile: profileId }).sort({ issueDate: -1 }),
    Resume.find({
      studentProfile: profileId,
      isPrimary: true,
      isDeleted: { $ne: true },
    }).select('title fileName contentType sizeBytes isPrimary createdAt +storageKey'),
  ]);
  return {
    profile,
    skills,
    certifications,
    primaryResume: resumes[0] ? serializeResume(resumes[0]) : null,
  };
}

module.exports = {
  createStudentResume,
  deleteStudentResume,
  getResumeDownload,
  getStudentProfileSummary,
  listStudentResumes,
  replaceStudentResume,
  retryStudentResumeCleanup,
  serializeResume,
  setStudentPrimaryResume,
  updateStudentResumeDetails,
};
