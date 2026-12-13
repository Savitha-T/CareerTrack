const mongoose = require('mongoose');
const { Application } = require('../models');
const { enqueueNotificationEvent } = require('../services/notification-outbox.service');
const { withMongoTransaction } = require('../services/transaction.service');
const {
  listOpportunities,
  serializeOpportunity,
} = require('../services/opportunity.service');

const COMMON_FIELDS = [
  'title',
  'company',
  'companyWebsite',
  'location',
  'workMode',
  'description',
  'requirements',
  'responsibilities',
  'skillsRequired',
  'availablePositions',
  'applicationDeadline',
  'compensation',
];
function sendNotFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Opportunity not found.',
  });
}

function sendConflict(res, message = 'Opportunity state does not allow this operation.') {
  return res.status(409).json({ success: false, message });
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

function withControllerErrorHandling(handler) {
  return async function handleOpportunityRequest(req, res, next) {
    try {
      return await handler(req, res, next);
    } catch (error) {
      if (error instanceof mongoose.Error.ValidationError) {
        return sendValidationError(res, error);
      }

      if ([400, 404, 409, 503].includes(error.status)) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
          ...(Array.isArray(error.errors) ? { errors: error.errors } : {}),
        });
      }

      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          message: 'A record with the provided unique value already exists.',
        });
      }

      return next(error);
    }
  };
}

function assignFields(document, source, fields) {
  for (const field of fields) {
    if (Object.hasOwn(source, field)) {
      if (field === 'compensation') {
        const existingCompensation = document.compensation?.toObject
          ? document.compensation.toObject()
          : document.compensation || {};
        document.compensation = {
          ...existingCompensation,
          ...source.compensation,
        };
        continue;
      }

      document[field] = source[field] === ''
        ? undefined
        : source[field];
    }
  }
}

function createOpportunityHandlers({ Model, kind, specificFields }) {
  const editableFields = [...COMMON_FIELDS, ...specificFields];

  const listAdmin = withControllerErrorHandling(async (req, res) => {
    const data = await listOpportunities(Model, req.query, { admin: true, kind });
    return res.status(200).json({ success: true, data });
  });

  const listPublished = withControllerErrorHandling(async (req, res) => {
    const data = await listOpportunities(Model, req.query, { admin: false, kind });
    return res.status(200).json({ success: true, data });
  });

  const getAdmin = withControllerErrorHandling(async (req, res) => {
    const opportunity = await Model.findById(req.params.opportunityId);
    if (!opportunity) {
      return sendNotFound(res);
    }

    return res.status(200).json({
      success: true,
      data: { opportunity: serializeOpportunity(opportunity) },
    });
  });

  const getPublished = withControllerErrorHandling(async (req, res) => {
    const opportunity = await Model.findOne({
      _id: req.params.opportunityId,
      status: 'published',
      applicationDeadline: { $gt: new Date() },
    });
    if (!opportunity) {
      return sendNotFound(res);
    }

    return res.status(200).json({
      success: true,
      data: {
        opportunity: serializeOpportunity(opportunity, { includeCreator: false }),
      },
    });
  });

  const create = withControllerErrorHandling(async (req, res) => {
    if (
      req.body.applicationDeadline &&
      req.body.applicationDeadline <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Application deadline must be in the future.',
      });
    }

    const opportunity = new Model({
      postedBy: req.auth.id,
      status: 'draft',
    });
    assignFields(opportunity, req.body, editableFields);
    await opportunity.save();

    return res.status(201).json({
      success: true,
      data: { opportunity: serializeOpportunity(opportunity) },
    });
  });

  const update = withControllerErrorHandling(async (req, res) => {
    const opportunity = await Model.findById(req.params.opportunityId);
    if (!opportunity) {
      return sendNotFound(res);
    }

    if (
      Object.hasOwn(req.body, 'applicationDeadline') &&
      req.body.applicationDeadline &&
      req.body.applicationDeadline <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Application deadline must be in the future.',
      });
    }

    assignFields(opportunity, req.body, editableFields);
    await opportunity.save();

    return res.status(200).json({
      success: true,
      data: { opportunity: serializeOpportunity(opportunity) },
    });
  });

  const remove = withControllerErrorHandling(async (req, res) => {
    const opportunity = await Model.findById(req.params.opportunityId);
    if (!opportunity) {
      return sendNotFound(res);
    }

    const applicationExists = await Application.exists({
      [kind]: opportunity._id,
    });
    if (applicationExists) {
      return sendConflict(
        res,
        'Opportunity cannot be deleted because applications reference it.',
      );
    }

    await opportunity.deleteOne();
    return res.status(200).json({
      success: true,
      data: { id: opportunity._id, deleted: true },
    });
  });

  const publish = withControllerErrorHandling(async (req, res) => {
    const publishedAt = new Date();
    const publicationEventId = new mongoose.Types.ObjectId().toString();
    const opportunity = await withMongoTransaction(async (session) => {
      const record = await Model.findById(req.params.opportunityId).session(session);
      if (!record) {
        const error = new Error('Opportunity not found.');
        error.status = 404;
        throw error;
      }
      if (record.status !== 'draft') {
        const error = new Error('Only draft opportunities can be published.');
        error.status = 409;
        throw error;
      }
      const missingFields = [];
      if (!record.description?.trim()) missingFields.push('description');
      if (!record.applicationDeadline) missingFields.push('applicationDeadline');
      if (kind === 'job' && !record.employmentType) {
        missingFields.push('employmentType');
      }
      if (kind === 'internship' && !record.durationWeeks) {
        missingFields.push('durationWeeks');
      }
      if (missingFields.length > 0) {
        const error = new Error(
          'Complete the required opportunity details before publishing.',
        );
        error.status = 400;
        error.errors = missingFields.map((field) => ({
          field,
          message: `${field} is required before publishing.`,
        }));
        throw error;
      }
      if (
        !record.applicationDeadline ||
        record.applicationDeadline <= publishedAt
      ) {
        const error = new Error('Application deadline must be in the future to publish.');
        error.status = 400;
        throw error;
      }

      record.status = 'published';
      record.publishedAt = publishedAt;
      await record.save({ session });
      await enqueueNotificationEvent({
        eventKey: `opportunity:${kind}:${record._id}:published:${publicationEventId}`,
        type: 'opportunity_published',
        audience: 'students',
        title: `New ${kind} opportunity: ${record.title}`,
        message: `${record.company} published a new ${kind} opportunity.`,
        relatedEntityType: kind,
        relatedEntityId: record._id,
      }, session);
      return record;
    }, 'Publishing opportunities requires MongoDB transaction support.');

    return res.status(200).json({
      success: true,
      data: { opportunity: serializeOpportunity(opportunity) },
    });
  });

  const unpublish = withControllerErrorHandling(async (req, res) => {
    const opportunity = await Model.findById(req.params.opportunityId);
    if (!opportunity) {
      return sendNotFound(res);
    }
    if (opportunity.status !== 'published') {
      return sendConflict(res, 'Only published opportunities can be unpublished.');
    }

    opportunity.status = 'draft';
    opportunity.publishedAt = undefined;
    await opportunity.save();

    return res.status(200).json({
      success: true,
      data: { opportunity: serializeOpportunity(opportunity) },
    });
  });

  return {
    create,
    getAdmin,
    getPublished,
    listAdmin,
    listPublished,
    publish,
    remove,
    unpublish,
    update,
  };
}

module.exports = { createOpportunityHandlers };
