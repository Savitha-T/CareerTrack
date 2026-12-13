const { body } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');
const { idParamValidators } = require('./student-profile.validators');

function validateAllowedResumeFields(allowedFields) {
  return function rejectUnexpectedResumeFields(request, response, next) {
    const invalidField = Object.keys(request.body || {}).find((field) => !allowedFields.includes(field));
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

const resumeIdParamValidators = idParamValidators('resumeId');
const createResumeValidators = [
  validateAllowedResumeFields(['title', 'setAsPrimary']),
  body('title')
    .optional({ checkFalsy: true })
    .isString()
    .withMessage('Title must be a string.')
    .bail()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Title must be 120 characters or fewer.'),
  body('setAsPrimary')
    .optional()
    .isBoolean()
    .withMessage('setAsPrimary must be true or false.')
    .toBoolean(),
  reportValidationErrors,
];
const updateResumeValidators = [
  validateAllowedResumeFields(['title']),
  body('title')
    .optional({ checkFalsy: true })
    .isString()
    .withMessage('Title must be a string.')
    .bail()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Title must be 120 characters or fewer.'),
  reportValidationErrors,
];
const updateResumeDetailsValidators = [
  validateAllowedResumeFields(['title']),
  body('title')
    .exists()
    .withMessage('title is required.')
    .bail()
    .isString()
    .withMessage('Title must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('Title must contain 1 to 120 characters.'),
  reportValidationErrors,
];

module.exports = {
  createResumeValidators,
  resumeIdParamValidators,
  updateResumeDetailsValidators,
  updateResumeValidators,
};
