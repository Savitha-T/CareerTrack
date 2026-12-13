const mongoose = require('mongoose');
const {
  createStudentResume,
  deleteStudentResume,
  getResumeDownload,
  listStudentResumes,
  replaceStudentResume,
  retryStudentResumeCleanup,
  setStudentPrimaryResume,
  updateStudentResumeDetails,
} = require('../services/resume.service');

function withResumeErrorHandling(handler) {
  return async function handleResumeRequest(request, response, next) {
    try {
      return await handler(request, response, next);
    } catch (error) {
      if ([400, 404, 409, 413, 503].includes(error.status)) {
        return response.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      if (error instanceof mongoose.Error.ValidationError) {
        return response.status(400).json({
          success: false,
          message: 'Resume validation failed.',
          errors: Object.values(error.errors).map((validationError) => ({
            field: validationError.path,
            message: validationError.message,
          })),
        });
      }

      if (error.code === 11000) {
        return response.status(409).json({
          success: false,
          message: 'A resume with this primary status already exists. Retry the operation.',
        });
      }

      return next(error);
    }
  };
}

function sendDownload(response, filePath, fileName, next) {
  response.set('Cache-Control', 'private, no-store');
  response.set('X-Content-Type-Options', 'nosniff');
  response.type('application/pdf');
  response.download(filePath, fileName, { dotfiles: 'allow' }, (error) => {
    if (error) {
      next(error);
    }
  });
}

const listMyResumes = withResumeErrorHandling(async (request, response) => {
  const data = await listStudentResumes(request.auth.id);
  return response.status(200).json({ success: true, data });
});

const uploadMyResume = withResumeErrorHandling(async (request, response) => {
  const resume = await createStudentResume({
    userId: request.auth.id,
    file: request.file,
    title: request.body.title,
    setAsPrimary: request.body.setAsPrimary === true,
  });
  return response.status(201).json({ success: true, data: { resume } });
});

const replaceMyResumeFile = withResumeErrorHandling(async (request, response) => {
  const result = await replaceStudentResume({
    userId: request.auth.id,
    resumeId: request.params.resumeId,
    file: request.file,
    title: request.body.title,
  });
  return response.status(result.cleanupWarning ? 202 : 200).json({
    success: true,
    data: result,
  });
});

const setMyPrimaryResume = withResumeErrorHandling(async (request, response) => {
  const resume = await setStudentPrimaryResume({
    userId: request.auth.id,
    resumeId: request.params.resumeId,
  });
  return response.status(200).json({ success: true, data: { resume } });
});

const updateMyResumeDetails = withResumeErrorHandling(async (request, response) => {
  const resume = await updateStudentResumeDetails({
    userId: request.auth.id,
    resumeId: request.params.resumeId,
    title: request.body.title,
  });
  return response.status(200).json({ success: true, data: { resume } });
});

const retryMyResumeCleanup = withResumeErrorHandling(async (request, response) => {
  const result = await retryStudentResumeCleanup({
    userId: request.auth.id,
    resumeId: request.params.resumeId,
  });
  return response.status(result.cleanupPending ? 202 : 200).json({
    success: true,
    data: result,
  });
});

const deleteMyResume = withResumeErrorHandling(async (request, response) => {
  const data = await deleteStudentResume({
    userId: request.auth.id,
    resumeId: request.params.resumeId,
  });
  return response.status(200).json({ success: true, data });
});

const downloadMyResume = withResumeErrorHandling(async (request, response, next) => {
  const download = await getResumeDownload({
    resumeId: request.params.resumeId,
    studentId: request.auth.id,
  });
  return sendDownload(response, download.filePath, download.fileName, next);
});

const downloadStudentResume = withResumeErrorHandling(async (request, response, next) => {
  const download = await getResumeDownload({
    resumeId: request.params.resumeId,
    studentId: request.params.studentId,
  });
  return sendDownload(response, download.filePath, download.fileName, next);
});

module.exports = {
  deleteMyResume,
  downloadMyResume,
  downloadStudentResume,
  listMyResumes,
  replaceMyResumeFile,
  retryMyResumeCleanup,
  setMyPrimaryResume,
  updateMyResumeDetails,
  uploadMyResume,
  withResumeErrorHandling,
};
