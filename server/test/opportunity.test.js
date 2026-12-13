const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const { Internship, Job, User } = require('../src/models');
const {
  buildOpportunityFilter,
  buildOpportunitySort,
  escapeRegex,
  getPagination,
} = require('../src/services/opportunity.service');

const objectId = () => new mongoose.Types.ObjectId();
const TEST_SECRET = 'opportunity-route-test-secret-with-sufficient-length';
const ADMIN_ID = '507f1f77bcf86cd799439011';
const STUDENT_ID = '507f1f77bcf86cd799439012';

function makeToken(userId, role) {
  return jwt.sign({ role }, TEST_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '1h',
    subject: userId,
  });
}

async function withServer(run) {
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });

  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('job and internship schemas have one text index and preserve existing indexes', () => {
  for (const Model of [Job, Internship]) {
    const indexes = Model.schema.indexes();
    const textIndexes = indexes.filter(([, options]) => options.weights);
    const indexKeys = indexes.map(([fields]) => JSON.stringify(fields));

    assert.equal(textIndexes.length, 1);
    assert.equal(new Set(indexKeys).size, indexes.length);
  }

  assert.ok(Job.schema.indexes().some(([fields]) => (
    fields.status === 1 && fields.applicationDeadline === 1
  )));
  assert.ok(Internship.schema.indexes().some(([fields]) => (
    fields.postedBy === 1 && fields.createdAt === -1
  )));
});

test('job and internship model validation retains their required fields and enums', async () => {
  const validJob = new Job({
    title: 'Software Engineer',
    company: 'Example Company',
    description: 'Build software.',
    employmentType: 'full-time',
    applicationDeadline: new Date('2030-01-01'),
    postedBy: objectId(),
  });
  const invalidInternship = new Internship({
    title: 'Engineering Intern',
    company: 'Example Company',
    description: 'Contribute to engineering work.',
    durationWeeks: 105,
    applicationDeadline: new Date('2030-01-01'),
    postedBy: objectId(),
  });

  await validJob.validate();
  await assert.rejects(invalidInternship.validate(), (error) => {
    assert.ok(error.errors.durationWeeks);
    return true;
  });
});

test('draft listings may omit publication details while published listings require them', async () => {
  const draftJob = new Job({
    title: 'Draft role',
    company: 'Example Company',
    postedBy: objectId(),
  });
  const draftInternship = new Internship({
    title: 'Draft internship',
    company: 'Example Company',
    postedBy: objectId(),
  });
  const publishedJob = new Job({
    title: 'Incomplete role',
    company: 'Example Company',
    postedBy: objectId(),
    status: 'published',
  });
  const publishedInternship = new Internship({
    title: 'Incomplete internship',
    company: 'Example Company',
    postedBy: objectId(),
    status: 'published',
  });

  await draftJob.validate();
  await draftInternship.validate();
  await assert.rejects(publishedJob.validate(), (error) => {
    assert.ok(error.errors.description);
    assert.ok(error.errors.applicationDeadline);
    assert.ok(error.errors.employmentType);
    return true;
  });
  await assert.rejects(publishedInternship.validate(), (error) => {
    assert.ok(error.errors.description);
    assert.ok(error.errors.applicationDeadline);
    assert.ok(error.errors.durationWeeks);
    return true;
  });
});

test('compensation validation rejects maximums below minimums', async () => {
  const job = new Job({
    title: 'Software Engineer',
    company: 'Example Company',
    description: 'Build software.',
    employmentType: 'full-time',
    applicationDeadline: new Date('2030-01-01'),
    postedBy: objectId(),
    compensation: { minimum: 100000, maximum: 90000 },
  });

  await assert.rejects(job.validate(), (error) => {
    assert.ok(error.errors['compensation.maximum']);
    return true;
  });
});

test('pagination defaults are stable and values are bounded', () => {
  assert.deepEqual(getPagination({}), {
    page: 1,
    limit: 20,
    skip: 0,
  });
  assert.deepEqual(getPagination({ page: '3', limit: '50' }), {
    page: 3,
    limit: 50,
    skip: 100,
  });
  assert.throws(() => getPagination({ page: '10001' }), {
    status: 400,
    message: 'Pagination values are outside the allowed range.',
  });
  assert.throws(() => getPagination({ limit: '51' }), {
    status: 400,
    message: 'Pagination values are outside the allowed range.',
  });
});

test('student opportunity filters always enforce published status and open deadlines', () => {
  const now = new Date('2030-01-01T00:00:00.000Z');
  const filter = buildOpportunityFilter(
    {
      status: 'draft',
      employmentType: 'full-time',
      deadlineFrom: '2030-02-01T00:00:00.000Z',
    },
    { admin: false, kind: 'job', now },
  );

  assert.equal(filter.status, 'published');
  assert.equal(filter.employmentType, 'full-time');
  assert.deepEqual(filter.applicationDeadline, {
    $gt: now,
    $gte: new Date('2030-02-01T00:00:00.000Z'),
  });
});

test('admin filters can include non-published statuses and internship duration ranges', () => {
  const filter = buildOpportunityFilter(
    {
      status: 'draft',
      internshipType: 'part-time',
      durationMin: '8',
      durationMax: '16',
    },
    { admin: true, kind: 'internship' },
  );

  assert.equal(filter.status, 'draft');
  assert.equal(filter.internshipType, 'part-time');
  assert.deepEqual(filter.durationWeeks, { $gte: 8, $lte: 16 });
});

test('search filters are escaped and searches sort by relevance', () => {
  assert.equal(escapeRegex('Engineering.*'), 'Engineering\\.\\*');
  assert.deepEqual(
    buildOpportunityFilter(
      { q: '  backend developer  ', company: 'Acme.*' },
      { admin: true, kind: 'job' },
    ),
    {
      $text: { $search: 'backend developer' },
      company: { $regex: 'Acme\\.\\*', $options: 'i' },
    },
  );
  assert.deepEqual(buildOpportunitySort({ q: 'backend developer' }), {
    textScore: { $meta: 'textScore' },
    _id: -1,
  });
});

test('non-search list sorting is deterministic with an id tie-breaker', () => {
  assert.deepEqual(buildOpportunitySort({ sort: 'deadline', order: 'asc' }), {
    applicationDeadline: 1,
    _id: 1,
  });
});

test('opportunity routes reject unauthorized roles and invalid control inputs before database access', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  const users = {
    [ADMIN_ID]: {
      _id: ADMIN_ID,
      name: 'Test Admin',
      email: 'admin@example.test',
      role: 'admin',
      isActive: true,
    },
    [STUDENT_ID]: {
      _id: STUDENT_ID,
      name: 'Test Student',
      email: 'student@example.test',
      role: 'student',
      isActive: true,
    },
  };
  process.env.JWT_SECRET = TEST_SECRET;
  User.findById = (id) => ({
    select() {
      return Promise.resolve(users[id] || null);
    },
  });

  try {
    await withServer(async (baseUrl) => {
      const noToken = await fetch(`${baseUrl}/api/student/jobs`);
      const studentAdminWrite = await fetch(`${baseUrl}/api/admin/jobs`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${makeToken(STUDENT_ID, 'student')}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const adminStudentRead = await fetch(`${baseUrl}/api/student/jobs`, {
        headers: {
          authorization: `Bearer ${makeToken(ADMIN_ID, 'admin')}`,
        },
      });
      const studentStatusFilter = await fetch(
        `${baseUrl}/api/student/jobs?status=draft`,
        {
          headers: {
            authorization: `Bearer ${makeToken(STUDENT_ID, 'student')}`,
          },
        },
      );
      const attemptedStatus = await fetch(`${baseUrl}/api/admin/jobs`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${makeToken(ADMIN_ID, 'admin')}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ status: 'published' }),
      });
      const expiredCreate = await fetch(`${baseUrl}/api/admin/jobs`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${makeToken(ADMIN_ID, 'admin')}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          title: 'Expired Job',
          company: 'Example Company',
          description: 'A valid but expired job listing.',
          employmentType: 'full-time',
          applicationDeadline: '2020-01-01',
        }),
      });
      const excessiveLimit = await fetch(
        `${baseUrl}/api/admin/jobs?limit=51`,
        {
          headers: {
            authorization: `Bearer ${makeToken(ADMIN_ID, 'admin')}`,
          },
        },
      );
      const invalidId = await fetch(`${baseUrl}/api/admin/jobs/not-an-id`, {
        headers: {
          authorization: `Bearer ${makeToken(ADMIN_ID, 'admin')}`,
        },
      });

      assert.equal(noToken.status, 401);
      assert.equal(studentAdminWrite.status, 403);
      assert.equal(adminStudentRead.status, 403);
      assert.equal(studentStatusFilter.status, 400);
      assert.equal(attemptedStatus.status, 400);
      assert.equal(expiredCreate.status, 400);
      assert.equal(excessiveLimit.status, 400);
      assert.equal(invalidId.status, 400);
    });
  } finally {
    User.findById = originalFindById;
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});
