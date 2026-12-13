const { body, param, query } = require('express-validator');
const { Application } = require('../models');
const { reportValidationErrors } = require('./auth.validators');

const APPLICATION_STATUSES = Application.schema.path('status').enumValues;
const APPLICATION_TYPES = ['job', 'internship'];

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

function applicationIdParamValidators() {
  return [
    param('applicationId')
      .isMongoId()
      .withMessage('applicationId must be a valid identifier.'),
    reportValidationErrors,
  ];
}

function opportunityIdParamValidators() {
  return [
    param('opportunityId')
      .isMongoId()
      .withMessage('opportunityId must be a valid identifier.'),
    reportValidationErrors,
  ];
}

function applicationBodyValidators(allowedFields, validators) {
  return [
    rejectUnknownFields(allowedFields, 'body'),
    ...validators,
    reportValidationErrors,
  ];
}

const createApplicationValidators = applicationBodyValidators(
  ['coverLetter'],
  [
    body('coverLetter')
      .optional()
      .isString()
      .withMessage('coverLetter must be a string.')
      .bail()
      .trim()
      .isLength({ max: 5000 })
      .withMessage('coverLetter must be at most 5000 characters.'),
  ],
);

function applicationListValidators() {
  return [
    rejectUnknownFields(
      ['page', 'limit', 'status', 'opportunityType'],
      'query',
    ),
    query('page')
      .optional()
      .isInt({ min: 1, max: 10000 })
      .withMessage('page must be an integer between 1 and 10000.'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('limit must be an integer between 1 and 50.'),
    query('status')
      .optional()
      .isIn(APPLICATION_STATUSES)
      .withMessage('status must be a supported application status.'),
    query('opportunityType')
      .optional()
      .isIn(APPLICATION_TYPES)
      .withMessage('opportunityType must be job or internship.'),
    reportValidationErrors,
  ];
}

function dateRangeValidation(req, res, next) {
  const { appliedFrom, appliedTo } = req.query;
  if (
    appliedFrom &&
    appliedTo &&
    new Date(appliedFrom) > new Date(appliedTo)
  ) {
    return validationFailure(res, [{
      field: 'appliedTo',
      message: 'appliedTo must not precede appliedFrom.',
    }]);
  }
  return next();
}

function applicationPaginationValidators(allowedFields) {
  return [
    rejectUnknownFields(allowedFields, 'query'),
    query('page')
      .optional()
      .isInt({ min: 1, max: 10000 })
      .withMessage('page must be an integer between 1 and 10000.'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('limit must be an integer between 1 and 50.'),
    reportValidationErrors,
  ];
}

const adminApplicationListValidators = [
  rejectUnknownFields(
    [
      'page',
      'limit',
      'status',
      'opportunityType',
      'studentName',
      'studentEmail',
      'opportunityId',
      'company',
      'appliedFrom',
      'appliedTo',
    ],
    'query',
  ),
  query('page')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50.'),
  query('status')
    .optional()
    .isIn(APPLICATION_STATUSES)
    .withMessage('status must be a supported application status.'),
  query('opportunityType')
    .optional()
    .isIn(APPLICATION_TYPES)
    .withMessage('opportunityType must be job or internship.'),
  query('studentName')
    .optional()
    .isString()
    .withMessage('studentName must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('studentName must be between 2 and 100 characters.'),
  query('studentEmail')
    .optional()
    .isString()
    .withMessage('studentEmail must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 254 })
    .withMessage('studentEmail must be between 2 and 254 characters.')
    .bail()
    .custom((value) => !/\s/.test(value))
    .withMessage('studentEmail must not contain whitespace.'),
  query('opportunityId')
    .optional()
    .isMongoId()
    .withMessage('opportunityId must be a valid identifier.'),
  query('company')
    .optional()
    .isString()
    .withMessage('company must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 160 })
    .withMessage('company must be between 1 and 160 characters.'),
  query('appliedFrom')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('appliedFrom must be a valid ISO 8601 date.'),
  query('appliedTo')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('appliedTo must be a valid ISO 8601 date.'),
  reportValidationErrors,
  dateRangeValidation,
];

const applicationReviewNotesListValidators = applicationPaginationValidators([
  'page',
  'limit',
]);

const createApplicationReviewNoteValidators = applicationBodyValidators(
  ['note'],
  [
    body('note')
      .isString()
      .withMessage('note must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage('note must be between 1 and 2000 characters.'),
  ],
);

const bulkApplicationStatusValidators = [
  rejectUnknownFields(['applicationIds', 'status', 'note'], 'body'),
  body('applicationIds')
    .isArray({ min: 1, max: 100 })
    .withMessage('applicationIds must contain between 1 and 100 identifiers.'),
  body('applicationIds.*')
    .isMongoId()
    .withMessage('Every applicationId must be a valid identifier.'),
  body('applicationIds')
    .custom((ids) => (
      !Array.isArray(ids) ||
      new Set(ids.map((id) => id.toString())).size === ids.length
    ))
    .withMessage('applicationIds must not contain duplicates.'),
  body('status')
    .isString()
    .withMessage('status must be a string.')
    .bail()
    .isIn(APPLICATION_STATUSES)
    .withMessage('status must be a supported application status.'),
  body('note')
    .optional()
    .isString()
    .withMessage('note must be a string.')
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('note must be at most 1000 characters.'),
  reportValidationErrors,
];

const updateApplicationStatusValidators = applicationBodyValidators(
  ['status', 'note'],
  [
    body('status')
      .isString()
      .withMessage('status must be a string.')
      .bail()
      .isIn(APPLICATION_STATUSES)
      .withMessage('status must be a supported application status.'),
    body('note')
      .optional()
      .isString()
      .withMessage('note must be a string.')
      .bail()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('note must be at most 1000 characters.'),
  ],
);

module.exports = {
  APPLICATION_STATUSES,
  adminApplicationListValidators,
  applicationIdParamValidators,
  applicationListValidators: applicationListValidators(),
  applicationReviewNotesListValidators,
  bulkApplicationStatusValidators,
  createApplicationValidators,
  createApplicationReviewNoteValidators,
  opportunityIdParamValidators,
  updateApplicationStatusValidators,
};
