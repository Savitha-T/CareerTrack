const mongoose = require('mongoose');
const {
  bulkUpdateApplicationsStatus,
  createApplicationReviewNote,
  createApplication,
  getApplication,
  listAdminApplications: listAdminApplicationsService,
  listApplicationReviewNotes,
  listApplications,
  updateApplicationStatus,
} = require('../services/application.service');

function sendNotFound(res, message = 'Application not found.') {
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

function withApplicationErrorHandling(handler) {
  return async function handleApplicationRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'You have already applied to this opportunity.',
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

      return next(error);
    }
  };
}

function createApplicationHandler(opportunityType) {
  return withApplicationErrorHandling(async (req, res) => {
    const application = await createApplication({
      studentId: req.auth.id,
      opportunityType,
      opportunityId: req.params.opportunityId,
      coverLetter: req.body.coverLetter,
    });

    if (!application) {
      return sendNotFound(
        res,
        'Published opportunity not found or its application deadline has passed.',
      );
    }

    return res.status(201).json({
      success: true,
      data: { application },
    });
  });
}

const applyToJob = createApplicationHandler('job');
const applyToInternship = createApplicationHandler('internship');

const listStudentApplications = withApplicationErrorHandling(async (req, res) => {
  const data = await listApplications(req.query, { studentId: req.auth.id });
  return res.status(200).json({ success: true, data });
});

const getStudentApplication = withApplicationErrorHandling(async (req, res) => {
  const application = await getApplication(req.params.applicationId, {
    studentId: req.auth.id,
  });
  if (!application) {
    return sendNotFound(res);
  }

  return res.status(200).json({
    success: true,
    data: { application },
  });
});

const listAdminApplications = withApplicationErrorHandling(async (req, res) => {
  const data = await listAdminApplicationsService(req.query);
  return res.status(200).json({ success: true, data });
});

const listAdminApplicationReviewNotes = withApplicationErrorHandling(
  async (req, res) => {
    const data = await listApplicationReviewNotes(
      req.params.applicationId,
      req.query,
    );
    if (!data) {
      return sendNotFound(res);
    }

    return res.status(200).json({ success: true, data });
  },
);

const createAdminApplicationReviewNote = withApplicationErrorHandling(
  async (req, res) => {
    const reviewNote = await createApplicationReviewNote({
      applicationId: req.params.applicationId,
      authorId: req.auth.id,
      note: req.body.note,
    });
    if (!reviewNote) {
      return sendNotFound(res);
    }

    return res.status(201).json({
      success: true,
      data: { reviewNote },
    });
  },
);

const bulkUpdateAdminApplicationStatuses = withApplicationErrorHandling(
  async (req, res) => {
    const data = await bulkUpdateApplicationsStatus({
      applicationIds: req.body.applicationIds,
      status: req.body.status,
      changedBy: req.auth.id,
      note: req.body.note,
    });
    return res.status(200).json({ success: true, data });
  },
);

const getAdminApplication = withApplicationErrorHandling(async (req, res) => {
  const application = await getApplication(req.params.applicationId, {
    includeStudent: true,
  });
  if (!application) {
    return sendNotFound(res);
  }

  return res.status(200).json({
    success: true,
    data: { application },
  });
});

const updateAdminApplicationStatus = withApplicationErrorHandling(
  async (req, res) => {
    const application = await updateApplicationStatus({
      applicationId: req.params.applicationId,
      status: req.body.status,
      changedBy: req.auth.id,
      note: req.body.note,
    });
    if (!application) {
      return sendNotFound(res);
    }

    return res.status(200).json({
      success: true,
      data: { application },
    });
  },
);

module.exports = {
  applyToInternship,
  applyToJob,
  bulkUpdateAdminApplicationStatuses,
  createAdminApplicationReviewNote,
  getAdminApplication,
  getStudentApplication,
  listAdminApplicationReviewNotes,
  listAdminApplications,
  listStudentApplications,
  updateAdminApplicationStatus,
};
