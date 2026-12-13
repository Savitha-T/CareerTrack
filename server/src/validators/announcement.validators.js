const { body, param, query } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');

const ANNOUNCEMENT_CATEGORIES = ['general', 'placement', 'event', 'deadline'];
const ANNOUNCEMENT_AUDIENCES = ['all', 'students'];
const ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'];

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
      message: 'At least one field must be provided.',
    }]);
  }
  return next();
}

const announcementIdParamValidators = [
  param('announcementId')
    .isMongoId()
    .withMessage('announcementId must be a valid identifier.'),
  reportValidationErrors,
];

const announcementListValidators = [
  rejectUnknownFields(
    ['page', 'limit', 'status', 'category', 'targetAudience'],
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
    .isIn(ANNOUNCEMENT_STATUSES)
    .withMessage('status must be a supported announcement status.'),
  query('category')
    .optional()
    .isIn(ANNOUNCEMENT_CATEGORIES)
    .withMessage('category must be a supported announcement category.'),
  query('targetAudience')
    .optional()
    .isIn(ANNOUNCEMENT_AUDIENCES)
    .withMessage('targetAudience must be all or students.'),
  reportValidationErrors,
];

const studentAnnouncementListValidators = [
  rejectUnknownFields(['page', 'limit', 'category'], 'query'),
  query('page')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50.'),
  query('category')
    .optional()
    .isIn(ANNOUNCEMENT_CATEGORIES)
    .withMessage('category must be a supported announcement category.'),
  reportValidationErrors,
];

function announcementBodyValidators({ creating }) {
  const allowedFields = ['title', 'content', 'category', 'targetAudience', 'expiresAt'];
  return [
    rejectUnknownFields(allowedFields, 'body'),
    ...(creating ? [] : [requireNonEmptyBody]),
    creating
      ? body('title')
          .isString()
          .withMessage('title must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 180 })
          .withMessage('title must be between 1 and 180 characters.')
      : body('title')
          .optional()
          .isString()
          .withMessage('title must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 180 })
          .withMessage('title must be between 1 and 180 characters.'),
    creating
      ? body('content')
          .isString()
          .withMessage('content must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 10000 })
          .withMessage('content must be between 1 and 10000 characters.')
      : body('content')
          .optional()
          .isString()
          .withMessage('content must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 10000 })
          .withMessage('content must be between 1 and 10000 characters.'),
    body('category')
      .optional()
      .isIn(ANNOUNCEMENT_CATEGORIES)
      .withMessage('category must be a supported announcement category.'),
    body('targetAudience')
      .optional()
      .isIn(ANNOUNCEMENT_AUDIENCES)
      .withMessage('targetAudience must be all or students.'),
    body('expiresAt')
      .optional({ nullable: true })
      .isISO8601({ strict: true })
      .withMessage('expiresAt must be a valid ISO 8601 date.')
      .bail()
      .toDate(),
    reportValidationErrors,
  ];
}

module.exports = {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_CATEGORIES,
  announcementIdParamValidators,
  announcementListValidators,
  createAnnouncementValidators: announcementBodyValidators({ creating: true }),
  studentAnnouncementListValidators,
  updateAnnouncementValidators: announcementBodyValidators({ creating: false }),
};
