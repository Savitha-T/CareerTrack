const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('node:path');
const test = require('node:test');
const dotenv = require('dotenv');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const {
  Application,
  Internship,
  Job,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const TEST_SECRET = 'application-test-secret-with-sufficient-length';
const envPath = path.resolve(__dirname, '../.env');
const envConfig = dotenv.config({ path: envPath, quiet: true });
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error(
    'MONGODB_TEST_URI is missing from server/.env. Configure a dedicated test database URI.',
  );
}

function databaseTarget(uri) {
  try {
    const parsed = new URL(uri);
    return `${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  } catch {
    throw new Error('MONGODB_TEST_URI must be a valid MongoDB connection URI.');
  }
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (parsed.pathname.replace(/\/$/, '') !== '/careertrack_test') {
    throw new Error('Application integration tests require careertrack_test.');
  }

  const possibleDevelopmentUris = [
    envConfig.parsed?.MONGODB_URI,
    process.env.MONGODB_URI,
  ].filter(Boolean);

  if (possibleDevelopmentUris.some((developmentUri) => (
    databaseTarget(uri) === databaseTarget(developmentUri)
  ))) {
    throw new Error(
      'MONGODB_TEST_URI must target a database different from MONGODB_URI.',
    );
  }
}

function makeToken(userId, role) {
  return jwt.sign({ role }, TEST_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '1h',
    subject: userId,
  });
}

async function startTestServer() {
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });

  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function request(baseUrl, route, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { response, body: await response.json() };
}

function makeJob({ postedBy, title = 'Application Test Job', deadline } = {}) {
  return {
    title,
    company: 'Application Test Company',
    description: 'A job used by application API integration tests.',
    employmentType: 'full-time',
    applicationDeadline: deadline || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'published',
    publishedAt: new Date(),
  };
}

function makeInternship({ postedBy } = {}) {
  return {
    title: 'Application Test Internship',
    company: 'Application Test Company',
    description: 'An internship used by application API integration tests.',
    durationWeeks: 12,
    applicationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'published',
    publishedAt: new Date(),
  };
}

test(
  'student applications enforce ownership, availability, duplicate protection, and admin status history',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdJobIds = [];
    const createdInternshipIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdUserIds.length > 0) {
            await Application.deleteMany({ student: { $in: createdUserIds } });
            await User.deleteMany({ _id: { $in: createdUserIds } });
          }
          if (createdJobIds.length > 0) {
            await Job.deleteMany({ _id: { $in: createdJobIds } });
          }
          if (createdInternshipIds.length > 0) {
            await Internship.deleteMany({ _id: { $in: createdInternshipIds } });
          }
        }
      } finally {
        if (server) {
          await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
          });
        }
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
        if (previousJwtSecret === undefined) {
          delete process.env.JWT_SECRET;
        } else {
          process.env.JWT_SECRET = previousJwtSecret;
        }
      }
    });

    assertDedicatedTestDatabase(testUri);
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
    process.env.JWT_SECRET = TEST_SECRET;
    await Promise.all([
      User.init(),
      Application.init(),
      Job.init(),
      Internship.init(),
    ]);

    const runId = randomUUID();
    const password = await hashPassword('valid-application-test-password');
    const [admin, student, otherStudent] = await Promise.all([
      User.create({
        name: 'Application Admin',
        email: `application-admin-${runId}@example.invalid`,
        password,
        role: 'admin',
      }),
      User.create({
        name: 'Application Student',
        email: `application-student-${runId}@example.invalid`,
        password,
        role: 'student',
      }),
      User.create({
        name: 'Other Application Student',
        email: `application-other-${runId}@example.invalid`,
        password,
        role: 'student',
      }),
    ]);
    createdUserIds.push(admin._id, student._id, otherStudent._id);

    const [job, internship, concurrentJob, draftJob, expiredJob, controlledFieldsJob] =
      await Promise.all([
        Job.create(makeJob({ postedBy: admin._id })),
        Internship.create(makeInternship({ postedBy: admin._id })),
        Job.create(makeJob({ postedBy: admin._id, title: 'Concurrent Application Job' })),
        Job.create(makeJob({
          postedBy: admin._id,
          title: 'Draft Application Job',
        })),
        Job.create(makeJob({
          postedBy: admin._id,
          title: 'Expired Application Job',
          deadline: new Date(Date.now() - 24 * 60 * 60 * 1000),
        })),
        Job.create(makeJob({ postedBy: admin._id, title: 'Controlled Fields Job' })),
      ]);
    createdJobIds.push(
      job._id,
      concurrentJob._id,
      draftJob._id,
      expiredJob._id,
      controlledFieldsJob._id,
    );
    createdInternshipIds.push(internship._id);
    await Promise.all([
      Job.updateOne({ _id: draftJob._id }, { $set: { status: 'draft' } }),
    ]);

    const adminToken = makeToken(admin._id.toString(), 'admin');
    const studentToken = makeToken(student._id.toString(), 'student');
    const otherStudentToken = makeToken(otherStudent._id.toString(), 'student');
    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;

    const unauthenticated = await request(
      baseUrl,
      `/api/student/jobs/${job._id}/applications`,
      { method: 'POST', body: {} },
    );
    const adminStudentRoute = await request(
      baseUrl,
      `/api/student/jobs/${job._id}/applications`,
      { method: 'POST', token: adminToken, body: {} },
    );
    assert.equal(unauthenticated.response.status, 401);
    assert.equal(adminStudentRoute.response.status, 403);

    const jobApplicationResponse = await request(
      baseUrl,
      `/api/student/jobs/${job._id}/applications`,
      {
        method: 'POST',
        token: studentToken,
        body: { coverLetter: 'I would like to apply.' },
      },
    );
    assert.equal(jobApplicationResponse.response.status, 201);
    const jobApplication = jobApplicationResponse.body.data.application;
    assert.equal(jobApplication.status, 'pending');
    assert.equal(jobApplication.opportunityType, 'job');
    assert.equal(jobApplication.job._id, job._id.toString());
    assert.equal(jobApplication.coverLetter, 'I would like to apply.');
    assert.equal(jobApplication.statusHistory.length, 1);
    assert.equal(jobApplication.statusHistory[0].status, 'pending');
    assert.equal(jobApplication.statusHistory[0].changedBy, student._id.toString());
    assert.equal(Object.hasOwn(jobApplication, 'student'), false);

    const internshipApplicationResponse = await request(
      baseUrl,
      `/api/student/internships/${internship._id}/applications`,
      { method: 'POST', token: studentToken, body: {} },
    );
    assert.equal(internshipApplicationResponse.response.status, 201);
    const internshipApplication = internshipApplicationResponse.body.data.application;
    assert.equal(internshipApplication.opportunityType, 'internship');
    assert.equal(internshipApplication.internship._id, internship._id.toString());

    const duplicateInternship = await request(
      baseUrl,
      `/api/student/internships/${internship._id}/applications`,
      { method: 'POST', token: studentToken, body: {} },
    );
    assert.equal(duplicateInternship.response.status, 409);

    const duplicate = await request(
      baseUrl,
      `/api/student/jobs/${job._id}/applications`,
      { method: 'POST', token: studentToken, body: {} },
    );
    assert.equal(duplicate.response.status, 409);

    const concurrentResponses = await Promise.all([
      request(baseUrl, `/api/student/jobs/${concurrentJob._id}/applications`, {
        method: 'POST',
        token: studentToken,
        body: {},
      }),
      request(baseUrl, `/api/student/jobs/${concurrentJob._id}/applications`, {
        method: 'POST',
        token: studentToken,
        body: {},
      }),
    ]);
    assert.deepEqual(
      concurrentResponses.map(({ response }) => response.status).sort(),
      [201, 409],
    );

    const invalidControlledFields = await request(
      baseUrl,
      `/api/student/jobs/${controlledFieldsJob._id}/applications`,
      {
        method: 'POST',
        token: studentToken,
        body: {
          student: otherStudent._id.toString(),
          job: controlledFieldsJob._id.toString(),
          opportunityType: 'job',
          status: 'selected',
          statusHistory: [],
        },
      },
    );
    assert.equal(invalidControlledFields.response.status, 400);

    for (const unavailableJob of [draftJob, expiredJob]) {
      const unavailableApplication = await request(
        baseUrl,
        `/api/student/jobs/${unavailableJob._id}/applications`,
        { method: 'POST', token: studentToken, body: {} },
      );
      assert.equal(unavailableApplication.response.status, 404);
    }

    const studentApplications = await request(
      baseUrl,
      '/api/student/applications?opportunityType=job&status=pending&page=1&limit=1',
      { token: studentToken },
    );
    assert.equal(studentApplications.response.status, 200);
    assert.equal(studentApplications.body.data.applications.length, 1);
    assert.equal(studentApplications.body.data.pagination.total, 2);
    assert.equal(studentApplications.body.data.pagination.limit, 1);

    const ownApplication = await request(
      baseUrl,
      `/api/student/applications/${jobApplication._id}`,
      { token: studentToken },
    );
    const otherStudentApplication = await request(
      baseUrl,
      `/api/student/applications/${jobApplication._id}`,
      { token: otherStudentToken },
    );
    const adminStudentApplication = await request(
      baseUrl,
      `/api/student/applications/${jobApplication._id}`,
      { token: adminToken },
    );
    assert.equal(ownApplication.response.status, 200);
    assert.equal(otherStudentApplication.response.status, 404);
    assert.equal(adminStudentApplication.response.status, 403);
    assert.equal(
      ownApplication.body.data.application.job.description,
      job.description,
    );

    const ownInternshipApplication = await request(
      baseUrl,
      `/api/student/applications/${internshipApplication._id}`,
      { token: studentToken },
    );
    assert.equal(ownInternshipApplication.response.status, 200);
    assert.equal(
      ownInternshipApplication.body.data.application.internship.description,
      internship.description,
    );

    const adminApplications = await request(
      baseUrl,
      `/api/admin/applications?status=pending&opportunityType=job&studentEmail=${encodeURIComponent(`application-student-${runId}`)}`,
      { token: adminToken },
    );
    assert.equal(adminApplications.response.status, 200);
    assert.equal(adminApplications.body.data.pagination.total, 2);
    assert.equal(
      adminApplications.body.data.applications[0].student.email,
      student.email,
    );
    const adminApplicationDetail = await request(
      baseUrl,
      `/api/admin/applications/${jobApplication._id}`,
      { token: adminToken },
    );
    assert.equal(adminApplicationDetail.response.status, 200);

    const invalidStatus = await request(
      baseUrl,
      `/api/admin/applications/${jobApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'hired' },
      },
    );
    const studentStatusUpdate = await request(
      baseUrl,
      `/api/admin/applications/${jobApplication._id}/status`,
      {
        method: 'PATCH',
        token: studentToken,
        body: { status: 'selected' },
      },
    );
    const studentStatusRoute = await request(
      baseUrl,
      `/api/student/applications/${jobApplication._id}/status`,
      {
        method: 'PATCH',
        token: studentToken,
        body: { status: 'selected' },
      },
    );
    assert.equal(invalidStatus.response.status, 400);
    assert.equal(studentStatusUpdate.response.status, 403);
    assert.equal(studentStatusRoute.response.status, 404);

    const updatedStatus = await request(
      baseUrl,
      `/api/admin/applications/${jobApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review', note: 'Application is under review.' },
      },
    );
    assert.equal(updatedStatus.response.status, 200);
    assert.equal(updatedStatus.body.data.application.status, 'under_review');
    assert.equal(updatedStatus.body.data.application.statusHistory.length, 2);
    assert.equal(
      updatedStatus.body.data.application.statusHistory[1].changedBy,
      admin._id.toString(),
    );
    assert.equal(
      updatedStatus.body.data.application.statusHistory[1].note,
      'Application is under review.',
    );
    assert.ok(updatedStatus.body.data.application.statusHistory[1].changedAt);

    const unchangedStatus = await request(
      baseUrl,
      `/api/admin/applications/${jobApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review', note: 'Should not add another history entry.' },
      },
    );
    assert.equal(unchangedStatus.response.status, 200);
    assert.equal(unchangedStatus.body.data.application.statusHistory.length, 2);

    const studentTracksStatus = await request(
      baseUrl,
      `/api/student/applications/${jobApplication._id}`,
      { token: studentToken },
    );
    assert.equal(studentTracksStatus.response.status, 200);
    assert.equal(studentTracksStatus.body.data.application.status, 'under_review');
    assert.equal(studentTracksStatus.body.data.application.statusHistory.length, 2);
  },
);
