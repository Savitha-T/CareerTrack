const { query } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');

const MAX_LIMIT = 20;
const MAX_DATE_RANGE_MS = 365 * 24 * 60 * 60 * 1000;
const DEFAULT_DATE_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

function validationFailure(res, errors) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors,
  });
}

function rejectUnknownQueryFields(allowedFields) {
  return function rejectUnexpectedFields(req, res, next) {
    const allowed = new Set(allowedFields);
    const errors = Object.keys(req.query)
      .filter((field) => !allowed.has(field))
      .map((field) => ({
        field,
        message: 'This field is not allowed.',
      }));
    return errors.length > 0 ? validationFailure(res, errors) : next();
  };
}

function paginationValidators() {
  return [
    query('page')
      .optional()
      .isInt({ min: 1, max: 10000 })
      .withMessage('page must be an integer between 1 and 10000.')
      .toInt(),
    query('limit')
      .optional()
      .isInt({ min: 1, max: MAX_LIMIT })
      .withMessage(`limit must be an integer between 1 and ${MAX_LIMIT}.`)
      .toInt(),
  ];
}

const studentDashboardValidators = [
  rejectUnknownQueryFields(['page', 'limit']),
  ...paginationValidators(),
  reportValidationErrors,
];

function validateAdminDashboardRange(req, res, next) {
  const now = new Date();
  const to = req.query.to ? new Date(req.query.to) : now;
  const from = req.query.from
    ? new Date(req.query.from)
    : new Date(to.getTime() - DEFAULT_DATE_RANGE_MS);

  if (from > to) {
    return validationFailure(res, [{
      field: 'from',
      message: 'from must not be later than to.',
    }]);
  }
  if (to > now) {
    return validationFailure(res, [{
      field: 'to',
      message: 'to must not be in the future.',
    }]);
  }
  if (to.getTime() - from.getTime() > MAX_DATE_RANGE_MS) {
    return validationFailure(res, [{
      field: 'from',
      message: 'The application trend range must not exceed 365 days.',
    }]);
  }

  req.dashboardDateRange = {
    from,
    to,
    granularity: req.query.granularity || 'day',
  };
  return next();
}

const adminDashboardValidators = [
  rejectUnknownQueryFields(['page', 'limit', 'from', 'to', 'granularity']),
  ...paginationValidators(),
  query('from')
    .optional()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('from must be a valid ISO 8601 date.')
    .bail()
    .custom((value) => (
      /^\d{4}-\d{2}-\d{2}$/.test(value) ||
      /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
    ))
    .withMessage('from must include a timezone when it includes a time.')
    .bail()
    .toDate(),
  query('to')
    .optional()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('to must be a valid ISO 8601 date.')
    .bail()
    .custom((value) => (
      /^\d{4}-\d{2}-\d{2}$/.test(value) ||
      /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
    ))
    .withMessage('to must include a timezone when it includes a time.')
    .bail()
    .toDate(),
  query('granularity')
    .optional()
    .isIn(['day', 'week', 'month'])
    .withMessage('granularity must be day, week, or month.'),
  reportValidationErrors,
  validateAdminDashboardRange,
];

module.exports = {
  adminDashboardValidators,
  studentDashboardValidators,
};
