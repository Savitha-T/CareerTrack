const { body, validationResult } = require('express-validator');

function reportValidationErrors(req, res, next) {
  const result = validationResult(req);

  if (!result.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed.',
      errors: result.array().map((error) => ({
        field: error.path,
        message: error.msg,
      })),
    });
  }

  return next();
}

const emailValidator = body('email')
  .isString()
  .withMessage('Email must be a string.')
  .bail()
  .trim()
  .isEmail()
  .withMessage('Enter a valid email address.')
  .bail()
  .toLowerCase();

const passwordValidator = body('password')
  .isString()
  .withMessage('Password must be a string.')
  .bail()
  .custom((password) => {
    const byteLength = Buffer.byteLength(password, 'utf8');
    return byteLength >= 8 && byteLength <= 72;
  })
  .withMessage('Password must be between 8 and 72 UTF-8 bytes.');

const registrationValidators = [
  body('name')
    .isString()
    .withMessage('Name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters.'),
  emailValidator,
  passwordValidator,
  body('role')
    .not()
    .exists()
    .withMessage('Role cannot be assigned during student registration.'),
  reportValidationErrors,
];

const loginValidators = [emailValidator, passwordValidator, reportValidationErrors];

module.exports = {
  loginValidators,
  registrationValidators,
  reportValidationErrors,
};
