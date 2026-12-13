const { body, param } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');

const PROFILE_FIELDS = [
  'headline',
  'bio',
  'phone',
  'location',
  'linkedinUrl',
  'githubUrl',
  'portfolioUrl',
];

const EDUCATION_FIELDS = [
  'institution',
  'degree',
  'fieldOfStudy',
  'startDate',
  'endDate',
  'isCurrent',
  'grade',
];

const SKILL_FIELDS = ['name', 'category', 'proficiency', 'yearsExperience'];

const CERTIFICATION_FIELDS = [
  'name',
  'issuer',
  'issueDate',
  'expiryDate',
  'credentialId',
  'credentialUrl',
];

function validateAllowedBodyFields(allowedFields, { atLeastOne = false } = {}) {
  return function rejectUnexpectedBodyFields(req, res, next) {
    const errors = [];
    const bodyValue = req.body;

    if (!bodyValue || typeof bodyValue !== 'object' || Array.isArray(bodyValue)) {
      errors.push({
        field: 'body',
        message: 'Request body must be a JSON object.',
      });
    } else {
      const allowed = new Set(allowedFields);
      for (const field of Object.keys(bodyValue)) {
        if (!allowed.has(field)) {
          errors.push({
            field,
            message: 'This field is not allowed.',
          });
        }
      }

      if (atLeastOne && Object.keys(bodyValue).length === 0) {
        errors.push({
          field: 'body',
          message: 'At least one field must be provided.',
        });
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed.',
        errors,
      });
    }

    return next();
  };
}

function optionalText(field, maxLength) {
  return body(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .isLength({ max: maxLength })
    .withMessage(`${field} must be at most ${maxLength} characters.`);
}

function optionalUrl(field) {
  return body(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .trim()
    .custom((value) => value === '' || /^https?:\/\/\S+$/i.test(value))
    .withMessage(`${field} must be a valid HTTP(S) URL.`);
}

const profileFieldValidators = [
  optionalText('headline', 160),
  optionalText('bio', 2000),
  optionalText('phone', 32),
  optionalText('location', 160),
  optionalUrl('linkedinUrl'),
  optionalUrl('githubUrl'),
  optionalUrl('portfolioUrl'),
];

const createProfileValidators = [
  validateAllowedBodyFields(PROFILE_FIELDS),
  ...profileFieldValidators,
  reportValidationErrors,
];

const updateProfileValidators = [
  validateAllowedBodyFields(PROFILE_FIELDS, { atLeastOne: true }),
  ...profileFieldValidators,
  reportValidationErrors,
];

const createEducationValidators = [
  validateAllowedBodyFields(EDUCATION_FIELDS),
  body('institution')
    .isString()
    .withMessage('institution must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 160 })
    .withMessage('institution must be between 1 and 160 characters.'),
  body('degree')
    .isString()
    .withMessage('degree must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('degree must be between 1 and 120 characters.'),
  optionalText('fieldOfStudy', 120),
  body('startDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('startDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('endDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('endDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('isCurrent')
    .optional()
    .isBoolean()
    .withMessage('isCurrent must be a boolean.')
    .bail()
    .toBoolean(),
  optionalText('grade', 40),
  reportValidationErrors,
];

const updateEducationValidators = [
  validateAllowedBodyFields(EDUCATION_FIELDS, { atLeastOne: true }),
  optionalText('institution', 160),
  optionalText('degree', 120),
  optionalText('fieldOfStudy', 120),
  body('startDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('startDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('endDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('endDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('isCurrent')
    .optional()
    .isBoolean()
    .withMessage('isCurrent must be a boolean.')
    .bail()
    .toBoolean(),
  optionalText('grade', 40),
  reportValidationErrors,
];

const createSkillValidators = [
  validateAllowedBodyFields(SKILL_FIELDS),
  body('name')
    .isString()
    .withMessage('name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage('name must be between 1 and 80 characters.'),
  body('category')
    .optional()
    .isIn(['technical', 'soft'])
    .withMessage('category must be technical or soft.'),
  body('proficiency')
    .optional()
    .isIn(['beginner', 'intermediate', 'advanced', 'expert'])
    .withMessage('proficiency must be a supported proficiency level.'),
  body('yearsExperience')
    .optional()
    .isFloat({ min: 0, max: 80 })
    .withMessage('yearsExperience must be between 0 and 80.')
    .bail()
    .toFloat(),
  reportValidationErrors,
];

const updateSkillValidators = [
  validateAllowedBodyFields(SKILL_FIELDS, { atLeastOne: true }),
  optionalText('name', 80),
  body('category')
    .optional()
    .isIn(['technical', 'soft'])
    .withMessage('category must be technical or soft.'),
  body('proficiency')
    .optional()
    .isIn(['beginner', 'intermediate', 'advanced', 'expert'])
    .withMessage('proficiency must be a supported proficiency level.'),
  body('yearsExperience')
    .optional()
    .isFloat({ min: 0, max: 80 })
    .withMessage('yearsExperience must be between 0 and 80.')
    .bail()
    .toFloat(),
  reportValidationErrors,
];

const createCertificationValidators = [
  validateAllowedBodyFields(CERTIFICATION_FIELDS),
  body('name')
    .isString()
    .withMessage('name must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 160 })
    .withMessage('name must be between 1 and 160 characters.'),
  body('issuer')
    .isString()
    .withMessage('issuer must be a string.')
    .bail()
    .trim()
    .isLength({ min: 1, max: 160 })
    .withMessage('issuer must be between 1 and 160 characters.'),
  body('issueDate')
    .isISO8601({ strict: true })
    .withMessage('issueDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('expiryDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('expiryDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  optionalText('credentialId', 120),
  optionalUrl('credentialUrl'),
  reportValidationErrors,
];

const updateCertificationValidators = [
  validateAllowedBodyFields(CERTIFICATION_FIELDS, { atLeastOne: true }),
  optionalText('name', 160),
  optionalText('issuer', 160),
  body('issueDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('issueDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  body('expiryDate')
    .optional()
    .isISO8601({ strict: true })
    .withMessage('expiryDate must be a valid ISO 8601 date.')
    .bail()
    .toDate(),
  optionalText('credentialId', 120),
  optionalUrl('credentialUrl'),
  reportValidationErrors,
];

function idParamValidators(paramName) {
  return [
    param(paramName)
      .isMongoId()
      .withMessage(`${paramName} must be a valid identifier.`),
    reportValidationErrors,
  ];
}

module.exports = {
  createCertificationValidators,
  createEducationValidators,
  createProfileValidators,
  createSkillValidators,
  idParamValidators,
  updateCertificationValidators,
  updateEducationValidators,
  updateProfileValidators,
  updateSkillValidators,
};
