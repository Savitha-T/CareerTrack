const mongoose = require('mongoose');
const {
  cancelInterview,
  createInterview,
  getStudentInterview,
  listAdminInterviews,
  listStudentInterviews: listStudentInterviewsService,
  recordInterviewResult,
  updateInterviewSchedule,
} = require('../services/interview.service');

function sendNotFound(res, message = 'Interview not found.') {
  return res.status(404).json({ success: false, message });
}

function sendValidationError(res, error) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors: Object.values(error.errors).map((validationError) => ({
      field: validationError.path,
      message: validationError.message,
    })),
  });
}

function withInterviewErrorHandling(handler) {
  return async function handleInterviewRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'An interview already exists for this application round.',
        });
      }

      if ([400, 404, 409, 503].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
        });
      }

      if (error instanceof mongoose.Error.ValidationError) {
        return sendValidationError(res, error);
      }
      if (error instanceof mongoose.Error.CastError) {
        return res.status(400).json({
          success: false,
          message: 'Interview request contains an invalid identifier or value.',
        });
      }

      return next(error);
    }
  };
}

const createAdminInterview = withInterviewErrorHandling(async (req, res) => {
  const interview = await createInterview({
    ...req.body,
    applicationId: req.params.applicationId,
    scheduledBy: req.auth.id,
  });
  if (!interview) {
    return sendNotFound(res, 'Application not found.');
  }
  return res.status(201).json({
    success: true,
    data: { interview },
  });
});

const listAdminInterviewsForApplication = withInterviewErrorHandling(
  async (req, res) => {
    const data = await listAdminInterviews(
      req.params.applicationId,
      req.query,
    );
    if (!data) {
      return sendNotFound(res, 'Application not found.');
    }
    return res.status(200).json({ success: true, data });
  },
);

const updateAdminInterviewSchedule = withInterviewErrorHandling(
  async (req, res) => {
    const interview = await updateInterviewSchedule({
      interviewId: req.params.interviewId,
      updatedBy: req.auth.id,
      changes: req.body,
    });
    if (!interview) {
      return sendNotFound(res);
    }
    return res.status(200).json({
      success: true,
      data: { interview },
    });
  },
);

const cancelAdminInterview = withInterviewErrorHandling(async (req, res) => {
  const interview = await cancelInterview({
    interviewId: req.params.interviewId,
    cancelledBy: req.auth.id,
  });
  if (!interview) {
    return sendNotFound(res);
  }
  return res.status(200).json({
    success: true,
    data: { interview },
  });
});

const recordAdminInterviewResult = withInterviewErrorHandling(
  async (req, res) => {
    const interview = await recordInterviewResult({
      ...req.body,
      interviewId: req.params.interviewId,
      recordedBy: req.auth.id,
    });
    if (!interview) {
      return sendNotFound(res);
    }
    return res.status(200).json({
      success: true,
      data: { interview },
    });
  },
);

const listStudentInterviews = withInterviewErrorHandling(async (req, res) => {
  const data = await listStudentInterviewsService(req.auth.id, req.query);
  return res.status(200).json({ success: true, data });
});

const getStudentInterviewById = withInterviewErrorHandling(async (req, res) => {
  const interview = await getStudentInterview(
    req.params.interviewId,
    req.auth.id,
  );
  if (!interview) {
    return sendNotFound(res);
  }
  return res.status(200).json({
    success: true,
    data: { interview },
  });
});

module.exports = {
  cancelAdminInterview,
  createAdminInterview,
  getStudentInterviewById,
  listAdminInterviewsForApplication,
  listStudentInterviews,
  recordAdminInterviewResult,
  updateAdminInterviewSchedule,
};
