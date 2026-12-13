const { body, param, query } = require('express-validator');
const { Interview } = require('../models');
const { reportValidationErrors } = require('./auth.validators');

const INTERVIEW_TYPES = Interview.schema.path('type').enumValues;
const INTERVIEW_FORMATS = Interview.schema.path('format').enumValues;
const INTERVIEW_STATUSES = Interview.schema.path('status').enumValues;
const INTERVIEW_RESULTS = Interview.schema.path('result').enumValues.filter(
  (result) => result !== 'pending',
);
const MAX_PAGE_SIZE = 50;

function validationFailure(res, errors) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors,
  });
}

function rejectUnknownFields(allowedFields, location) {
  return function rejectUnexpectedFields(req, res, next) {
    const values = req[location];
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      return validationFailure(res, [{
        field: location,
        message: `${location} must be an object.`,
      }]);
    }

    const allowed = new Set(allowedFields);
    const errors = Object.keys(values)
      .filter((field) => !allowed.has(field))
      .map((field) => ({
        field,
        message: 'This field is not allowed.',
      }));
    return errors.length > 0 ? validationFailure(res, errors) : next();
  };
}

function requireNonEmptyBody(req, res, next) {
  if (Object.keys(req.body || {}).length === 0) {
    return validationFailure(res, [{
      field: 'body',
      message: 'At least one field is required.',
    }]);
  }
  return next();
}

function validateMeetingDetails(req, res, next) {
  const { format, meetingUrl, location, meetingDetails } = req.body;
  const missingField =
    format === 'online' && !meetingUrl
      ? 'meetingUrl'
      : format === 'in_person' && !location
        ? 'location'
        : format === 'phone' && !meetingUrl && !meetingDetails
          ? 'meetingDetails'
          : null;
  if (missingField) {
    return validationFailure(res, [{
      field: missingField,
      message: `The selected interview format requires ${missingField}.`,
    }]);
  }
  return next();
}

function validateDateRange(req, res, next) {
  const { from, to } = req.query;
  if (from && to && new Date(from) > new Date(to)) {
    return validationFailure(res, [{
      field: 'to',
      message: 'to must not precede from.',
    }]);
  }
  return next();
}

const applicationInterviewParamValidators = [
  param('applicationId')
    .isMongoId()
    .withMessage('applicationId must be a valid identifier.'),
  reportValidationErrors,
];

const interviewIdParamValidators = [
  param('interviewId')
    .isMongoId()
    .withMessage('interviewId must be a valid identifier.'),
  reportValidationErrors,
];

const scheduleInterviewValidators = [
  rejectUnknownFields([
    'round',
    'type',
    'scheduledAt',
    'durationMinutes',
    'format',
    'meetingUrl',
    'location',
    'meetingDetails',
  ], 'body'),
  body('round')
    .isInt({ min: 1, max: 50 })
    .withMessage('round must be an integer between 1 and 50.')
    .toInt(),
  body('type')
    .isIn(INTERVIEW_TYPES)
    .withMessage('type must be a supported interview type.'),
  body('scheduledAt')
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('scheduledAt must be a valid ISO 8601 date and time.')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('scheduledAt must include a timezone.')
    .bail()
    .custom((value) => new Date(value).getTime() > Date.now())
    .withMessage('scheduledAt must be in the future.'),
  body('durationMinutes')
    .optional()
    .isInt({ min: 1, max: 1440 })
    .withMessage('durationMinutes must be between 1 and 1440.')
    .toInt(),
  body('format')
    .isIn(INTERVIEW_FORMATS)
    .withMessage('format must be a supported interview format.'),
  body('meetingUrl')
    .optional()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('meetingUrl must be a valid HTTP(S) URL.')
    .bail()
    .trim(),
  body('location')
    .optional()
    .isString()
    .withMessage('location must be a string.')
    .bail()
    .trim()
    .isLength({ max: 200 })
    .withMessage('location must be at most 200 characters.'),
  body('meetingDetails')
    .optional()
    .isString()
    .withMessage('meetingDetails must be a string.')
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('meetingDetails must be at most 1000 characters.'),
  reportValidationErrors,
  validateMeetingDetails,
];

const updateInterviewScheduleValidators = [
  rejectUnknownFields([
    'scheduledAt',
    'durationMinutes',
    'format',
    'meetingUrl',
    'location',
    'meetingDetails',
  ], 'body'),
  requireNonEmptyBody,
  body('scheduledAt')
    .optional()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('scheduledAt must be a valid ISO 8601 date and time.')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('scheduledAt must include a timezone.')
    .bail()
    .custom((value) => new Date(value).getTime() > Date.now())
    .withMessage('scheduledAt must be in the future.'),
  body('durationMinutes')
    .optional()
    .isInt({ min: 1, max: 1440 })
    .withMessage('durationMinutes must be between 1 and 1440.')
    .toInt(),
  body('format')
    .optional()
    .isIn(INTERVIEW_FORMATS)
    .withMessage('format must be a supported interview format.'),
  body('meetingUrl')
    .optional()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('meetingUrl must be a valid HTTP(S) URL.')
    .bail()
    .trim(),
  body('location')
    .optional()
    .isString()
    .withMessage('location must be a string.')
    .bail()
    .trim()
    .isLength({ max: 200 })
    .withMessage('location must be at most 200 characters.'),
  body('meetingDetails')
    .optional()
    .isString()
    .withMessage('meetingDetails must be a string.')
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('meetingDetails must be at most 1000 characters.'),
  reportValidationErrors,
];

const recordInterviewResultValidators = [
  rejectUnknownFields(['result', 'score', 'feedback'], 'body'),
  body('result')
    .isIn(INTERVIEW_RESULTS)
    .withMessage('result must be passed, failed, or no_show.'),
  body('score')
    .optional()
    .isFloat({ min: 0, max: 100 })
    .withMessage('score must be between 0 and 100.')
    .toFloat(),
  body('feedback')
    .optional()
    .isString()
    .withMessage('feedback must be a string.')
    .bail()
    .trim()
    .isLength({ max: 3000 })
    .withMessage('feedback must be at most 3000 characters.'),
  reportValidationErrors,
];

const interviewListValidators = [
  rejectUnknownFields(['page', 'limit', 'status', 'from', 'to'], 'query'),
  query('page')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: MAX_PAGE_SIZE })
    .withMessage(`limit must be an integer between 1 and ${MAX_PAGE_SIZE}.`),
  query('status')
    .optional()
    .isIn(INTERVIEW_STATUSES)
    .withMessage('status must be a supported interview status.'),
  query('from')
    .optional()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('from must be a valid ISO 8601 date and time.')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('from must include a timezone.'),
  query('to')
    .optional()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('to must be a valid ISO 8601 date and time.')
    .bail()
    .custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value))
    .withMessage('to must include a timezone.'),
  reportValidationErrors,
  validateDateRange,
];

module.exports = {
  applicationInterviewParamValidators,
  interviewIdParamValidators,
  interviewListValidators,
  recordInterviewResultValidators,
  scheduleInterviewValidators,
  updateInterviewScheduleValidators,
};
