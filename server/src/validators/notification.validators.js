const { param, query } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');

function validationFailure(res, errors) {
  return res.status(400).json({
    success: false,
    message: 'Validation failed.',
    errors,
  });
}

function rejectUnknownQueryFields(allowedFields) {
  return function rejectUnexpectedFields(req, res, next) {
    const values = req.query;
    const allowed = new Set(allowedFields);
    const errors = Object.keys(values)
      .filter((field) => !allowed.has(field))
      .map((field) => ({
        field,
        message: 'This field is not allowed.',
      }));
    return errors.length > 0
      ? validationFailure(res, errors)
      : next();
  };
}

const notificationListValidators = [
  rejectUnknownQueryFields(['page', 'limit', 'unreadOnly']),
  query('page')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50.'),
  query('unreadOnly')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('unreadOnly must be true or false.')
    .bail()
    .toBoolean(),
  reportValidationErrors,
];

const notificationIdParamValidators = [
  param('notificationId')
    .isMongoId()
    .withMessage('notificationId must be a valid identifier.'),
  reportValidationErrors,
];

module.exports = {
  notificationIdParamValidators,
  notificationListValidators,
};
