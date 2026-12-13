const { body, query } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');
const { idParamValidators } = require('./student-profile.validators');

function rejectUnknownFields(allowedFields, source = 'query') {
  return function rejectUnexpectedFields(request, response, next) {
    const values = source === 'body' ? request.body : request.query;
    const allowed = new Set(allowedFields);
    const invalidField = Object.keys(values || {}).find((field) => !allowed.has(field));
    if (invalidField) {
      response.status(400).json({
        success: false,
        message: `Field "${invalidField}" is not allowed.`,
      });
      return;
    }
    next();
  };
}

const studentIdParamValidators = idParamValidators('studentId');
const adminStudentListValidators = [
  rejectUnknownFields(['name', 'email', 'skill', 'graduationYear', 'status', 'page', 'limit']),
  query('name').optional().trim().isLength({ min: 1, max: 100 })
    .withMessage('name must contain 1 to 100 characters.'),
  query('email').optional().trim().isLength({ min: 1, max: 254 })
    .withMessage('email must contain 1 to 254 characters.'),
  query('skill').optional().trim().isLength({ min: 1, max: 80 })
    .withMessage('skill must contain 1 to 80 characters.'),
  query('graduationYear')
    .optional()
    .isInt({
      min: 1950,
      max: new Date().getUTCFullYear() + 15,
    })
    .withMessage('graduationYear is outside the supported range.')
    .toInt(),
  query('status')
    .optional()
    .isIn(['active', 'inactive'])
    .withMessage('status must be active or inactive.'),
  query('page').optional().isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50.').toInt(),
  reportValidationErrors,
];

const adminStudentDetailValidators = [
  rejectUnknownFields(['page', 'limit']),
  query('page').optional().isInt({ min: 1, max: 10000 })
    .withMessage('page must be an integer between 1 and 10000.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50.').toInt(),
  reportValidationErrors,
];

const adminStudentStatusValidators = [
  rejectUnknownFields(['isActive'], 'body'),
  body('isActive')
    .exists()
    .withMessage('isActive is required.')
    .bail()
    .isBoolean()
    .withMessage('isActive must be true or false.')
    .toBoolean(),
  reportValidationErrors,
];

module.exports = {
  adminStudentDetailValidators,
  adminStudentListValidators,
  adminStudentStatusValidators,
  studentIdParamValidators,
};
