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
  ApplicationReviewNote,
  Interview,
  Job,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const TEST_SECRET = 'interview-integration-test-secret-with-sufficient-length';
const envPath = path.resolve(__dirname, '../.env');
const envConfig = dotenv.config({ path: envPath, quiet: true });
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error(
    'MONGODB_TEST_URI is missing from server/.env. Configure a dedicated test database URI.',
  );
}

function databaseTarget(uri) {
  const parsed = new URL(uri);
  return `${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (
    (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') ||
    parsed.pathname.replace(/\/+$/, '') !== '/careertrack_test'
  ) {
    throw new Error('Interview integration tests require careertrack_test.');
  }

  const productionUris = [
    envConfig.parsed?.MONGODB_URI,
    process.env.MONGODB_URI,
  ].filter(Boolean);
  if (productionUris.some((productionUri) => (
    databaseTarget(uri) === databaseTarget(productionUri)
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

async function createApplicationFixture({ student, admin, job, status }) {
  const statuses = ['pending'];
  if (status === 'under_review') {
    statuses.push('under_review');
  }
  if (status === 'shortlisted') {
    statuses.push('under_review', 'shortlisted');
  }
  return Application.create({
    student,
    opportunityType: 'job',
    job,
    status,
    statusHistory: statuses.map((historyStatus, index) => ({
      status: historyStatus,
      changedBy: index === 0 ? student : admin,
      changedAt: new Date(Date.now() - (statuses.length - index) * 1000),
    })),
  });
}

function makeScheduleBody({ round, scheduledAt, overrides = {} }) {
  return {
    round,
    type: round === 1 ? 'technical' : 'hr',
    scheduledAt: scheduledAt || new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString(),
    durationMinutes: 45,
    format: 'online',
    meetingUrl: 'https://meet.example.test/careertrack-interview',
    ...overrides,
  };
}

test(
  'interview scheduling, ownership, results, application status, and privacy',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdJobIds = [];
    const createdApplicationIds = [];
    const createdInterviewIds = [];
    const createdReviewNoteIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdReviewNoteIds.length > 0) {
            await ApplicationReviewNote.deleteMany({
              _id: { $in: createdReviewNoteIds },
            });
          }
          if (createdInterviewIds.length > 0) {
            await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
          }
          if (createdApplicationIds.length > 0) {
            await Application.deleteMany({
              _id: { $in: createdApplicationIds },
            });
          }
          if (createdJobIds.length > 0) {
            await Job.deleteMany({ _id: { $in: createdJobIds } });
          }
          if (createdUserIds.length > 0) {
            await User.deleteMany({ _id: { $in: createdUserIds } });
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
      ApplicationReviewNote.init(),
      Interview.init(),
      Job.init(),
    ]);

    const runId = randomUUID();
    const password = await hashPassword('valid-interview-integration-test-password');
    const [admin, student, otherStudent] = await Promise.all([
      User.create({
        name: 'Interview Phase Admin',
        email: `interview-admin-${runId}@example.invalid`,
        password,
        role: 'admin',
      }),
      User.create({
        name: 'Interview Phase Student',
        email: `interview-student-${runId}@example.invalid`,
        password,
        role: 'student',
      }),
      User.create({
        name: 'Other Interview Student',
        email: `interview-other-${runId}@example.invalid`,
        password,
        role: 'student',
      }),
    ]);
    createdUserIds.push(admin._id, student._id, otherStudent._id);

    const makeJob = (suffix) => ({
      title: `Interview ${suffix} ${runId}`,
      company: `Interview Company ${runId}`,
      description: 'A Phase 9 integration-test opportunity.',
      employmentType: 'full-time',
      applicationDeadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      postedBy: admin._id,
      status: 'published',
      publishedAt: new Date(),
    });
    const [failedJob, selectedJob, pendingJob, cancelJob] = await Promise.all([
      Job.create(makeJob('Failed')),
      Job.create(makeJob('Selected')),
      Job.create(makeJob('Pending')),
      Job.create(makeJob('Cancel')),
    ]);
    createdJobIds.push(
      failedJob._id,
      selectedJob._id,
      pendingJob._id,
      cancelJob._id,
    );

    const [
      failedApplication,
      selectedApplication,
      pendingApplication,
      cancelApplication,
    ] =
      await Promise.all([
        createApplicationFixture({
          student: student._id,
          admin: admin._id,
          job: failedJob._id,
          status: 'under_review',
        }),
        createApplicationFixture({
          student: student._id,
          admin: admin._id,
          job: selectedJob._id,
          status: 'shortlisted',
        }),
        createApplicationFixture({
          student: student._id,
          admin: admin._id,
          job: pendingJob._id,
          status: 'pending',
        }),
        createApplicationFixture({
          student: student._id,
          admin: admin._id,
          job: cancelJob._id,
          status: 'under_review',
        }),
      ]);
    createdApplicationIds.push(
      failedApplication._id,
      selectedApplication._id,
      pendingApplication._id,
      cancelApplication._id,
    );

    const reviewNote = await ApplicationReviewNote.create({
      application: failedApplication._id,
      author: admin._id,
      note: 'Internal note must not appear in student interview responses.',
    });
    createdReviewNoteIds.push(reviewNote._id);

    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;
    const adminToken = makeToken(admin._id.toString(), 'admin');
    const studentToken = makeToken(student._id.toString(), 'student');
    const otherStudentToken = makeToken(otherStudent._id.toString(), 'student');

    const unauthenticated = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      { method: 'POST', body: makeScheduleBody({ round: 1 }) },
    );
    const studentAdminWrite = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      {
        method: 'POST',
        token: studentToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(unauthenticated.response.status, 401);
    assert.equal(studentAdminWrite.response.status, 403);

    const invalidMeeting = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1, overrides: { meetingUrl: undefined } }),
      },
    );
    assert.equal(invalidMeeting.response.status, 400);

    const scheduledFirst = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(scheduledFirst.response.status, 201);
    const firstInterview = scheduledFirst.body.data.interview;
    createdInterviewIds.push(firstInterview._id);
    assert.equal(firstInterview.round, 1);
    assert.equal(firstInterview.application.status, 'interview_scheduled');
    assert.equal(Object.hasOwn(firstInterview, 'scheduledBy'), false);

    const duplicateRound = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(duplicateRound.response.status, 409);

    const applicationAfterFirstRound = await Application.findById(
      failedApplication._id,
    ).lean();
    assert.equal(applicationAfterFirstRound.status, 'interview_scheduled');
    assert.equal(applicationAfterFirstRound.statusHistory.length, 3);
    assert.equal(
      applicationAfterFirstRound.statusHistory[2].changedBy.toString(),
      admin._id.toString(),
    );

    const scheduledSecond = await request(
      baseUrl,
      `/api/admin/applications/${failedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({
          round: 2,
          scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        }),
      },
    );
    assert.equal(scheduledSecond.response.status, 201);
    const secondInterview = scheduledSecond.body.data.interview;
    createdInterviewIds.push(secondInterview._id);
    assert.equal(
      (await Application.findById(failedApplication._id).lean())
        .statusHistory.length,
      3,
    );

    const rescheduledSecond = await request(
      baseUrl,
      `/api/admin/interviews/${secondInterview._id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: {
          scheduledAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
          meetingDetails: 'Join five minutes early.',
        },
      },
    );
    assert.equal(rescheduledSecond.response.status, 200);
    assert.equal(
      rescheduledSecond.body.data.interview.meetingDetails,
      'Join five minutes early.',
    );

    const studentDetail = await request(
      baseUrl,
      `/api/student/interviews/${firstInterview._id}`,
      { token: studentToken },
    );
    const otherStudentDetail = await request(
      baseUrl,
      `/api/student/interviews/${firstInterview._id}`,
      { token: otherStudentToken },
    );
    assert.equal(studentDetail.response.status, 200);
    assert.equal(otherStudentDetail.response.status, 404);
    assert.equal(Object.hasOwn(studentDetail.body.data.interview, 'scheduledBy'), false);
    assert.equal(
      Object.hasOwn(studentDetail.body.data.interview, 'reviewNotes'),
      false,
    );

    const failedResult = await request(
      baseUrl,
      `/api/admin/interviews/${firstInterview._id}/result`,
      {
        method: 'PATCH',
        token: adminToken,
        body: {
          result: 'failed',
          score: 40,
          feedback: 'The required technical criteria were not met.',
        },
      },
    );
    assert.equal(failedResult.response.status, 200);
    assert.equal(failedResult.body.data.interview.status, 'completed');
    assert.equal(failedResult.body.data.interview.result, 'failed');
    assert.equal(failedResult.body.data.interview.application.status, 'rejected');

    const rejectedApplication = await Application.findById(
      failedApplication._id,
    ).lean();
    assert.equal(rejectedApplication.status, 'rejected');
    assert.equal(rejectedApplication.statusHistory.length, 4);
    assert.equal(
      rejectedApplication.statusHistory[3].changedBy.toString(),
      admin._id.toString(),
    );
    const cancelledSecond = await Interview.findById(secondInterview._id).lean();
    assert.equal(cancelledSecond.status, 'cancelled');
    assert.equal(cancelledSecond.cancelledBy.toString(), admin._id.toString());

    const failedStudentDetail = await request(
      baseUrl,
      `/api/student/interviews/${firstInterview._id}`,
      { token: studentToken },
    );
    assert.equal(failedStudentDetail.response.status, 200);
    assert.equal(
      failedStudentDetail.body.data.interview.feedback,
      'The required technical criteria were not met.',
    );
    assert.equal(
      Object.hasOwn(failedStudentDetail.body.data.interview, 'reviewNotes'),
      false,
    );

    const pendingSchedule = await request(
      baseUrl,
      `/api/admin/applications/${pendingApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(pendingSchedule.response.status, 409);
    assert.equal(
      (await Application.findById(pendingApplication._id).lean()).status,
      'pending',
    );

    const scheduledForCancellation = await request(
      baseUrl,
      `/api/admin/applications/${cancelApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(scheduledForCancellation.response.status, 201);
    const interviewToCancel = scheduledForCancellation.body.data.interview;
    createdInterviewIds.push(interviewToCancel._id);
    const cancelledInterview = await request(
      baseUrl,
      `/api/admin/interviews/${interviewToCancel._id}/cancel`,
      { method: 'POST', token: adminToken },
    );
    assert.equal(cancelledInterview.response.status, 200);
    assert.equal(cancelledInterview.body.data.interview.status, 'cancelled');
    assert.equal(
      cancelledInterview.body.data.interview.application.status,
      'interview_scheduled',
    );

    const selectedFirst = await request(
      baseUrl,
      `/api/admin/applications/${selectedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({ round: 1 }),
      },
    );
    assert.equal(selectedFirst.response.status, 201);
    createdInterviewIds.push(selectedFirst.body.data.interview._id);
    const selectedSecond = await request(
      baseUrl,
      `/api/admin/applications/${selectedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({
          round: 2,
          scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        }),
      },
    );
    assert.equal(selectedSecond.response.status, 201);
    createdInterviewIds.push(selectedSecond.body.data.interview._id);

    const passedResult = await request(
      baseUrl,
      `/api/admin/interviews/${selectedFirst.body.data.interview._id}/result`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { result: 'passed', score: 90, feedback: 'Strong performance.' },
      },
    );
    assert.equal(passedResult.response.status, 200);
    assert.equal(passedResult.body.data.interview.application.status, 'interview_scheduled');

    const noShowResult = await request(
      baseUrl,
      `/api/admin/interviews/${selectedSecond.body.data.interview._id}/result`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { result: 'no_show' },
      },
    );
    assert.equal(noShowResult.response.status, 200);
    assert.equal(noShowResult.body.data.interview.result, 'no_show');
    assert.equal(noShowResult.body.data.interview.application.status, 'interview_scheduled');

    const selectedThird = await request(
      baseUrl,
      `/api/admin/applications/${selectedApplication._id}/interviews`,
      {
        method: 'POST',
        token: adminToken,
        body: makeScheduleBody({
          round: 3,
          scheduledAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
        }),
      },
    );
    assert.equal(selectedThird.response.status, 201);
    createdInterviewIds.push(selectedThird.body.data.interview._id);

    const studentList = await request(
      baseUrl,
      '/api/student/interviews?page=1&limit=2',
      { token: studentToken },
    );
    assert.equal(studentList.response.status, 200);
    assert.equal(studentList.body.data.interviews.length, 2);
    assert.ok(
      studentList.body.data.interviews.every((interview) => (
        [
          failedApplication._id.toString(),
          selectedApplication._id.toString(),
          cancelApplication._id.toString(),
        ]
          .includes(interview.application._id.toString())
      )),
    );

    const selectedStatus = await request(
      baseUrl,
      `/api/admin/applications/${selectedApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'selected', note: 'Final round completed successfully.' },
      },
    );
    assert.equal(selectedStatus.response.status, 200);
    const cancelledAfterSelection = await Interview.findById(
      selectedThird.body.data.interview._id,
    ).lean();
    assert.equal(cancelledAfterSelection.status, 'cancelled');
  },
);
