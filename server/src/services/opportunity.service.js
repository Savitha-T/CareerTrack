const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_PAGE = 10000;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getPagination(query = {}) {
  const page = query.page === undefined ? DEFAULT_PAGE : Number(query.page);
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > MAX_PAGE ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_LIMIT
  ) {
    const error = new Error('Pagination values are outside the allowed range.');
    error.status = 400;
    throw error;
  }

  return { page, limit, skip: (page - 1) * limit };
}

function buildOpportunityFilter(query, { admin, kind, now = new Date() }) {
  const filter = {};
  const deadline = {};
  const searchTerm = typeof query.q === 'string' ? query.q.trim() : '';

  if (!admin) {
    filter.status = 'published';
    deadline.$gt = now;
  } else if (query.status) {
    filter.status = query.status;
  }

  if (searchTerm) {
    filter.$text = { $search: searchTerm };
  }

  if (query.company) {
    filter.company = {
      $regex: escapeRegex(query.company.trim()),
      $options: 'i',
    };
  }

  if (query.location) {
    filter.location = {
      $regex: escapeRegex(query.location.trim()),
      $options: 'i',
    };
  }

  if (query.workMode) {
    filter.workMode = query.workMode;
  }

  if (query.deadlineFrom) {
    deadline.$gte = new Date(query.deadlineFrom);
  }
  if (query.deadlineTo) {
    deadline.$lte = new Date(query.deadlineTo);
  }
  if (Object.keys(deadline).length > 0) {
    filter.applicationDeadline = deadline;
  }

  if (kind === 'job') {
    if (query.employmentType) {
      filter.employmentType = query.employmentType;
    }
    if (query.experienceLevel) {
      filter.experienceLevel = query.experienceLevel;
    }
  } else {
    if (query.internshipType) {
      filter.internshipType = query.internshipType;
    }
    if (query.durationMin !== undefined || query.durationMax !== undefined) {
      filter.durationWeeks = {};
      if (query.durationMin !== undefined) {
        filter.durationWeeks.$gte = Number(query.durationMin);
      }
      if (query.durationMax !== undefined) {
        filter.durationWeeks.$lte = Number(query.durationMax);
      }
    }
  }

  return filter;
}

function buildOpportunitySort(query = {}) {
  if (typeof query.q === 'string' && query.q.trim()) {
    return { textScore: { $meta: 'textScore' }, _id: -1 };
  }

  const direction = query.order === 'asc'
    ? 1
    : query.order === 'desc'
      ? -1
      : query.sort === 'deadline'
        ? 1
        : -1;

  if (query.sort === 'deadline') {
    return { applicationDeadline: direction, _id: direction };
  }
  if (query.sort === 'title') {
    return { title: direction, _id: direction };
  }

  return { createdAt: direction, _id: direction };
}

function serializeOpportunity(opportunity, { includeCreator = true } = {}) {
  const result = opportunity.toObject({ versionKey: false });
  if (!includeCreator) {
    delete result.postedBy;
  }
  return result;
}

async function listOpportunities(Model, query, options) {
  const pagination = getPagination(query);
  const filter = buildOpportunityFilter(query, options);
  const sort = buildOpportunitySort(query);
  const projection = query.q?.trim()
    ? { textScore: { $meta: 'textScore' } }
    : undefined;

  const [records, total] = await Promise.all([
    Model.find(filter, projection)
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit),
    Model.countDocuments(filter),
  ]);

  return {
    opportunities: records.map((record) =>
      serializeOpportunity(record, { includeCreator: options.admin }),
    ),
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit),
    },
  };
}

module.exports = {
  MAX_LIMIT,
  MAX_PAGE,
  buildOpportunityFilter,
  buildOpportunitySort,
  escapeRegex,
  getPagination,
  listOpportunities,
  serializeOpportunity,
};
