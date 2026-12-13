const { body, param, query } = require('express-validator');
const { reportValidationErrors } = require('./auth.validators');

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

const JOB_FIELDS = [...COMMON_FIELDS, 'employmentType', 'experienceLevel'];
const INTERNSHIP_FIELDS = [...COMMON_FIELDS, 'durationWeeks', 'internshipType'];
const COMMON_QUERY_FIELDS = [
  'q',
  'company',
  'location',
  'workMode',
  'deadlineFrom',
  'deadlineTo',
  'page',
  'limit',
  'sort',
  'order',
];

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

    return errors.length > 0
      ? validationFailure(res, errors)
      : next();
  };
}

function validateAtLeastOneBodyField(req, res, next) {
  if (Object.keys(req.body).length === 0) {
    return validationFailure(res, [{
      field: 'body',
      message: 'At least one field must be provided.',
    }]);
  }
  return next();
}

function validateCompensationShape(req, res, next) {
  const compensation = req.body.compensation;
  if (compensation === undefined) {
    return next();
  }

  if (
    compensation === null ||
    typeof compensation !== 'object' ||
    Array.isArray(compensation)
  ) {
    return validationFailure(res, [{
      field: 'compensation',
      message: 'compensation must be an object.',
    }]);
  }

  const allowed = new Set(['minimum', 'maximum', 'currency']);
  const errors = Object.keys(compensation)
    .filter((field) => !allowed.has(field))
    .map((field) => ({
      field: `compensation.${field}`,
      message: 'This field is not allowed.',
    }));

  return errors.length > 0
    ? validationFailure(res, errors)
    : next();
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

function commonBodyValidators({ creating }) {
  return [
    ...(creating
      ? [
          body('status')
            .optional()
            .equals('draft')
            .withMessage('New opportunities must be saved as drafts.'),
        ]
      : []),
    creating
      ? body('title')
          .isString()
          .withMessage('title must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 160 })
          .withMessage('title must be between 1 and 160 characters.')
      : optionalText('title', 160),
    creating
      ? body('company')
          .isString()
          .withMessage('company must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 160 })
          .withMessage('company must be between 1 and 160 characters.')
      : optionalText('company', 160),
    optionalUrl('companyWebsite'),
    optionalText('location', 160),
    body('workMode')
      .optional()
      .isIn(['onsite', 'hybrid', 'remote'])
      .withMessage('workMode must be onsite, hybrid, or remote.'),
    creating
      ? body('description')
          .optional({ checkFalsy: true })
          .isString()
          .withMessage('description must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 10000 })
          .withMessage('description must be between 1 and 10000 characters.')
      : body('description')
          .optional({ checkFalsy: true })
          .isString()
          .withMessage('description must be a string.')
          .bail()
          .trim()
          .isLength({ min: 1, max: 10000 })
          .withMessage('description must be between 1 and 10000 characters.'),
    body('requirements')
      .optional()
      .isArray({ max: 50 })
      .withMessage('requirements must be an array of at most 50 items.'),
    body('requirements.*')
      .isString()
      .withMessage('Each requirement must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 500 })
      .withMessage('Each requirement must be between 1 and 500 characters.'),
    body('responsibilities')
      .optional()
      .isArray({ max: 50 })
      .withMessage('responsibilities must be an array of at most 50 items.'),
    body('responsibilities.*')
      .isString()
      .withMessage('Each responsibility must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 500 })
      .withMessage('Each responsibility must be between 1 and 500 characters.'),
    body('skillsRequired')
      .optional()
      .isArray({ max: 50 })
      .withMessage('skillsRequired must be an array of at most 50 items.'),
    body('skillsRequired.*')
      .isString()
      .withMessage('Each required skill must be a string.')
      .bail()
      .trim()
      .isLength({ min: 1, max: 80 })
      .withMessage('Each required skill must be between 1 and 80 characters.'),
    body('availablePositions')
      .optional()
      .isInt({ min: 1, max: 10000 })
      .withMessage('availablePositions must be an integer between 1 and 10000.')
      .bail()
      .toInt(),
    creating
      ? body('applicationDeadline')
          .optional({ checkFalsy: true })
          .isISO8601({ strict: true })
          .withMessage('applicationDeadline must be a valid ISO 8601 date.')
          .bail()
          .toDate()
      : body('applicationDeadline')
          .optional({ checkFalsy: true })
          .isISO8601({ strict: true })
          .withMessage('applicationDeadline must be a valid ISO 8601 date.')
          .bail()
          .toDate(),
    body('compensation')
      .optional()
      .isObject()
      .withMessage('compensation must be an object.'),
    body('compensation.minimum')
      .optional()
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('compensation.minimum must be between 0 and 1000000000.')
      .bail()
      .toFloat(),
    body('compensation.maximum')
      .optional()
      .isFloat({ min: 0, max: 1000000000 })
      .withMessage('compensation.maximum must be between 0 and 1000000000.')
      .bail()
      .toFloat(),
    body('compensation.currency')
      .optional()
      .isString()
      .withMessage('compensation.currency must be a string.')
      .bail()
      .trim()
      .isAlpha()
      .withMessage('compensation.currency must contain letters only.')
      .bail()
      .isLength({ min: 3, max: 3 })
      .withMessage('compensation.currency must be a three-letter code.')
      .toUpperCase(),
  ];
}

function opportunityBodyValidators(kind, { creating }) {
  const fields = kind === 'job' ? JOB_FIELDS : INTERNSHIP_FIELDS;
  const shapeValidators = commonBodyValidators({ creating });
  const typeValidators = kind === 'job'
    ? [
        body('employmentType')
          .optional()
          .isIn(['full-time', 'part-time', 'contract', 'temporary'])
          .withMessage('employmentType must be a supported employment type.'),
        body('experienceLevel')
          .optional()
          .isIn(['entry', 'associate', 'mid', 'senior'])
          .withMessage('experienceLevel must be a supported experience level.'),
      ]
    : [
        body('durationWeeks')
          .optional()
          .isInt({ min: 1, max: 104 })
          .withMessage('durationWeeks must be an integer between 1 and 104.')
          .bail()
          .toInt(),
        body('internshipType')
          .optional()
          .isIn(['full-time', 'part-time'])
          .withMessage('internshipType must be full-time or part-time.'),
      ];

  return [
    rejectUnknownFields(
      creating ? [...fields, 'status'] : fields,
      'body',
    ),
    ...(creating ? [] : [validateAtLeastOneBodyField]),
    validateCompensationShape,
    ...shapeValidators,
    ...typeValidators,
    reportValidationErrors,
  ];
}

function queryString(field, maxLength) {
  return query(field)
    .optional()
    .isString()
    .withMessage(`${field} must be a string.`)
    .bail()
    .isLength({ min: 1, max: maxLength })
    .withMessage(`${field} must be between 1 and ${maxLength} characters.`)
    .bail()
    .custom((value) => value.trim().length > 0)
    .withMessage(`${field} must not be blank.`);
}

function queryDate(field) {
  return query(field)
    .optional()
    .isISO8601({ strict: true })
    .withMessage(`${field} must be a valid ISO 8601 date.`);
}

function filterRangeValidation(req, res, next) {
  const errors = [];
  const { deadlineFrom, deadlineTo, durationMin, durationMax } = req.query;

  if (deadlineFrom && deadlineTo && new Date(deadlineFrom) > new Date(deadlineTo)) {
    errors.push({
      field: 'deadlineTo',
      message: 'deadlineTo must not precede deadlineFrom.',
    });
  }

  if (
    durationMin !== undefined &&
    durationMax !== undefined &&
    Number(durationMin) > Number(durationMax)
  ) {
    errors.push({
      field: 'durationMax',
      message: 'durationMax must not be less than durationMin.',
    });
  }

  return errors.length > 0
    ? validationFailure(res, errors)
    : next();
}

function listQueryValidators(kind, { admin }) {
  const fields = [
    ...COMMON_QUERY_FIELDS,
    ...(kind === 'job'
      ? ['employmentType', 'experienceLevel']
      : ['internshipType', 'durationMin', 'durationMax']),
    ...(admin ? ['status'] : []),
  ];

  const specificValidators = kind === 'job'
    ? [
        query('employmentType')
          .optional()
          .isIn(['full-time', 'part-time', 'contract', 'temporary'])
          .withMessage('employmentType must be a supported employment type.'),
        query('experienceLevel')
          .optional()
          .isIn(['entry', 'associate', 'mid', 'senior'])
          .withMessage('experienceLevel must be a supported experience level.'),
      ]
    : [
        query('internshipType')
          .optional()
          .isIn(['full-time', 'part-time'])
          .withMessage('internshipType must be full-time or part-time.'),
        query('durationMin')
          .optional()
          .isInt({ min: 1, max: 104 })
          .withMessage('durationMin must be an integer between 1 and 104.'),
        query('durationMax')
          .optional()
          .isInt({ min: 1, max: 104 })
          .withMessage('durationMax must be an integer between 1 and 104.'),
      ];

  return [
    rejectUnknownFields(fields, 'query'),
    queryString('q', 100),
    queryString('company', 100),
    queryString('location', 100),
    query('workMode')
      .optional()
      .isIn(['onsite', 'hybrid', 'remote'])
      .withMessage('workMode must be onsite, hybrid, or remote.'),
    queryDate('deadlineFrom'),
    queryDate('deadlineTo'),
    query('page')
      .optional()
      .isInt({ min: 1, max: 10000 })
      .withMessage('page must be an integer between 1 and 10000.'),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 50 })
      .withMessage('limit must be an integer between 1 and 50.'),
    query('sort')
      .optional()
      .isIn(['newest', 'deadline', 'title'])
      .withMessage('sort must be newest, deadline, or title.'),
    query('order')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('order must be asc or desc.'),
    ...(admin
      ? [
          query('status')
            .optional()
            .isIn(['draft', 'published', 'closed'])
            .withMessage('status must be draft, published, or closed.'),
        ]
      : []),
    ...specificValidators,
    reportValidationErrors,
    filterRangeValidation,
  ];
}

function idParamValidators(paramName) {
  return [
    param(paramName)
      .isMongoId()
      .withMessage(`${paramName} must be a valid identifier.`),
    reportValidationErrors,
  ];
}

module.exports = {
  idParamValidators,
  jobAdminListValidators: listQueryValidators('job', { admin: true }),
  jobCreateValidators: opportunityBodyValidators('job', { creating: true }),
  jobStudentListValidators: listQueryValidators('job', { admin: false }),
  jobUpdateValidators: opportunityBodyValidators('job', { creating: false }),
  internshipAdminListValidators: listQueryValidators('internship', { admin: true }),
  internshipCreateValidators: opportunityBodyValidators('internship', { creating: true }),
  internshipStudentListValidators: listQueryValidators('internship', { admin: false }),
  internshipUpdateValidators: opportunityBodyValidators('internship', { creating: false }),
};
