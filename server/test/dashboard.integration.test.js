const assert = require('node:assert/strict');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('node:path');
const test = require('node:test');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const {
  Application,
  Certification,
  Interview,
  Internship,
  Job,
  Notification,
  NotificationOutbox,
  Skill,
  StudentProfile,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const TEST_SECRET = 'dashboard-integration-test-secret-2026';
const envConfig = dotenv.config({
  path: path.resolve(__dirname, '../.env'),
  quiet: true,
});
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error(
    'MONGODB_TEST_URI is missing from server/.env. Configure a dedicated test database URI.',
  );
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (
    !['mongodb:', 'mongodb+srv:'].includes(parsed.protocol) ||
    parsed.pathname.replace(/\/+$/, '') !== '/careertrack_test'
  ) {
    throw new Error('Dashboard integration tests require careertrack_test.');
  }

  const testTarget = `${parsed.hostname.toLowerCase()}${parsed.pathname.replace(/\/+$/, '')}`;
  const productionUris = [
    envConfig.parsed?.MONGODB_URI,
    process.env.MONGODB_URI,
  ].filter(Boolean);
  if (productionUris.some((productionUri) => {
    const production = new URL(productionUri);
    return testTarget === `${production.hostname.toLowerCase()}${production.pathname.replace(/\/+$/, '')}`;
  })) {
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

async function request(baseUrl, route, { token, method = 'GET' } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const response = await fetch(`${baseUrl}${route}`, { method, headers });
  return { response, body: await response.json() };
}

function makeJob(postedBy, index, status = 'published') {
  return {
    title: `Dashboard Integration Job ${index}`,
    company: 'Dashboard Systems',
    description: 'A job used by dashboard integration tests.',
    employmentType: 'full-time',
    applicationDeadline: new Date('2030-01-01T00:00:00.000Z'),
    postedBy,
    status,
  };
}

function trendDate(index) {
  return new Date(Date.UTC(2001, 5, 1 + (index % 3), 10, index));
}

test(
  'student and admin dashboards aggregate scoped data, validate filters, and protect private fields',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdProfileIds = [];
    const createdSkillIds = [];
    const createdCertificationIds = [];
    const createdApplicationIds = [];
    const createdInterviewIds = [];
    const createdJobIds = [];
    const createdInternshipIds = [];
    const createdNotificationIds = [];
    const createdOutboxIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdNotificationIds.length > 0) {
            await Notification.deleteMany({
              _id: { $in: createdNotificationIds },
            });
          }
          if (createdOutboxIds.length > 0) {
            await NotificationOutbox.deleteMany({
              _id: { $in: createdOutboxIds },
            });
          }
          if (createdInterviewIds.length > 0) {
            await Interview.deleteMany({ _id: { $in: createdInterviewIds } });
          }
          if (createdApplicationIds.length > 0) {
            await Application.deleteMany({ _id: { $in: createdApplicationIds } });
          }
          if (createdSkillIds.length > 0) {
            await Skill.deleteMany({ _id: { $in: createdSkillIds } });
          }
          if (createdCertificationIds.length > 0) {
            await Certification.deleteMany({
              _id: { $in: createdCertificationIds },
            });
          }
          if (createdProfileIds.length > 0) {
            await StudentProfile.deleteMany({
              _id: { $in: createdProfileIds },
            });
          }
          if (createdJobIds.length > 0) {
            await Job.deleteMany({ _id: { $in: createdJobIds } });
          }
          if (createdInternshipIds.length > 0) {
            await Internship.deleteMany({ _id: { $in: createdInternshipIds } });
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
    assert.equal(mongoose.connection.name, 'careertrack_test');
    process.env.JWT_SECRET = TEST_SECRET;
    await Promise.all([
      Application.init(),
      Certification.init(),
      Interview.init(),
      Internship.init(),
      Job.init(),
      Notification.init(),
      NotificationOutbox.init(),
      Skill.init(),
      StudentProfile.init(),
      User.init(),
    ]);

    const password = await hashPassword('test-password-123');
    const [admin, student, secondStudent] = await User.create([
      {
        name: 'Dashboard Admin',
        email: `dashboard-admin-${Date.now()}@example.test`,
        password,
        role: 'admin',
      },
      {
        name: 'Dashboard Student',
        email: `dashboard-student-${Date.now()}@example.test`,
        password,
      },
      {
        name: 'Dashboard Other Student',
        email: `dashboard-other-${Date.now()}@example.test`,
        password,
      },
    ]);
    createdUserIds.push(admin._id, student._id, secondStudent._id);
    const tokens = {
      admin: makeToken(admin._id.toString(), 'admin'),
      student: makeToken(student._id.toString(), 'student'),
      secondStudent: makeToken(secondStudent._id.toString(), 'student'),
    };

    const profile = await StudentProfile.create({
      user: student._id,
      headline: 'Software engineering student',
      education: [{ institution: 'Example University', degree: 'BSc' }],
      linkedinUrl: 'https://linkedin.example.test/student',
    });
    createdProfileIds.push(profile._id);
    const skills = await Skill.create([
      {
        studentProfile: profile._id,
        name: 'JavaScript',
        category: 'technical',
      },
      {
        studentProfile: profile._id,
        name: 'Communication',
        category: 'soft',
      },
    ]);
    createdSkillIds.push(...skills.map((skill) => skill._id));
    const certification = await Certification.create({
      studentProfile: profile._id,
      name: 'Cloud Fundamentals',
      issuer: 'Example Academy',
      issueDate: new Date('2025-01-01T00:00:00.000Z'),
    });
    createdCertificationIds.push(certification._id);

    const jobStatuses = [
      'pending',
      'under_review',
      'shortlisted',
      'interview_scheduled',
      'selected',
      'rejected',
      'withdrawn',
      'selected',
    ];
    const jobs = await Job.create(
      jobStatuses.map((_status, index) => makeJob(admin._id, index + 1)),
    );
    createdJobIds.push(...jobs.map((job) => job._id));
    const internship = await Internship.create({
      title: 'Dashboard Integration Internship',
      company: 'Dashboard Systems',
      description: 'An internship used by dashboard integration tests.',
      durationWeeks: 12,
      applicationDeadline: new Date('2030-01-01T00:00:00.000Z'),
      postedBy: admin._id,
      status: 'published',
    });
    createdInternshipIds.push(internship._id);

    const applications = await Application.create([
      ...jobStatuses.map((status, index) => ({
        student: student._id,
        opportunityType: 'job',
        job: jobs[index]._id,
        status,
        appliedAt: trendDate(index),
        statusHistory: [{
          status,
          changedBy: admin._id,
          changedAt: trendDate(index),
        }],
      })),
      {
        student: student._id,
        opportunityType: 'internship',
        internship: internship._id,
        status: 'pending',
        appliedAt: trendDate(8),
        statusHistory: [{
          status: 'pending',
          changedBy: admin._id,
          changedAt: trendDate(8),
        }],
      },
    ]);
    createdApplicationIds.push(...applications.map((application) => application._id));

    const interviewRecords = await Interview.create([
      {
        application: applications[0]._id,
        round: 1,
        scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        format: 'online',
        meetingUrl: 'https://meet.example.test/dashboard',
        scheduledBy: admin._id,
      },
      {
        application: applications[1]._id,
        round: 1,
        scheduledAt: new Date('2001-06-02T10:00:00.000Z'),
        format: 'online',
        meetingUrl: 'https://meet.example.test/dashboard-history',
        status: 'completed',
        result: 'passed',
        resultRecordedBy: admin._id,
        resultRecordedAt: new Date('2001-06-02T11:00:00.000Z'),
        scheduledBy: admin._id,
      },
    ]);
    createdInterviewIds.push(...interviewRecords.map((interview) => interview._id));

    const notification = await Notification.create({
      recipient: student._id,
      eventKey: `dashboard:application:${applications[0]._id}`,
      type: 'application_status_changed',
      title: 'Application status updated',
      message: 'Your application is being reviewed.',
      relatedEntityType: 'application',
      relatedEntityId: applications[0]._id,
    });
    createdNotificationIds.push(notification._id);
    const outboxEvent = await NotificationOutbox.create({
      eventKey: `dashboard:admin-activity:${applications[0]._id}`,
      type: 'application_status_changed',
      recipient: student._id,
      title: 'Application status changed',
      message: 'A student application status changed.',
      relatedEntityType: 'application',
      relatedEntityId: applications[0]._id,
      createdAt: trendDate(0),
      updatedAt: trendDate(0),
    });
    createdOutboxIds.push(outboxEvent._id);

    const started = await startTestServer();
    server = started.server;

    const studentDashboard = await request(
      started.baseUrl,
      '/api/student/dashboard?limit=20',
      { token: tokens.student },
    );
    assert.equal(studentDashboard.response.status, 200);
    assert.equal(studentDashboard.body.data.profileCompletion.percentage, 70);
    assert.equal(studentDashboard.body.data.applications.total, 9);
    assert.deepEqual(
      studentDashboard.body.data.applications.byStatus.map(({ count }) => count),
      [2, 1, 1, 1, 2, 1, 1],
    );
    assert.equal(studentDashboard.body.data.interviews.total, 2);
    assert.equal(studentDashboard.body.data.interviews.upcomingCount, 1);
    assert.equal(studentDashboard.body.data.interviews.upcoming.length, 1);
    assert.equal(studentDashboard.body.data.interviews.recent.length, 1);
    assert.deepEqual(studentDashboard.body.data.skills, {
      total: 2,
      technical: 1,
      soft: 1,
    });
    assert.equal(studentDashboard.body.data.certifications.total, 1);
    assert.equal(studentDashboard.body.data.recentActivity.items.length, 1);
    assert.equal(
      Object.hasOwn(studentDashboard.body.data.recentActivity.items[0], 'recipient'),
      false,
    );
    assert.equal(Object.hasOwn(studentDashboard.body.data, 'resumeUrl'), false);

    const isolatedStudentDashboard = await request(
      started.baseUrl,
      '/api/student/dashboard',
      { token: tokens.secondStudent },
    );
    assert.equal(isolatedStudentDashboard.response.status, 200);
    assert.equal(isolatedStudentDashboard.body.data.applications.total, 0);
    assert.equal(isolatedStudentDashboard.body.data.interviews.total, 0);
    assert.equal(
      isolatedStudentDashboard.body.data.applications.byStatus
        .every(({ count }) => count === 0),
      true,
    );

    const studentAdminDenied = await request(
      started.baseUrl,
      '/api/admin/dashboard',
      { token: tokens.student },
    );
    assert.equal(studentAdminDenied.response.status, 403);
    const adminStudentDenied = await request(
      started.baseUrl,
      '/api/student/dashboard',
      { token: tokens.admin },
    );
    assert.equal(adminStudentDenied.response.status, 403);
    const unauthenticated = await request(
      started.baseUrl,
      '/api/student/dashboard',
    );
    assert.equal(unauthenticated.response.status, 401);

    const from = '2001-06-01T00:00:00.000Z';
    const to = '2001-06-03T23:59:59.999Z';
    const adminDashboard = await request(
      started.baseUrl,
      `/api/admin/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&granularity=day&limit=1`,
      { token: tokens.admin },
    );
    assert.equal(adminDashboard.response.status, 200);
    assert.ok(adminDashboard.body.data.students.total >= 2);
    assert.ok(adminDashboard.body.data.opportunities.jobs.total >= jobs.length);
    assert.ok(adminDashboard.body.data.applications.total >= applications.length);
    assert.ok(
      adminDashboard.body.data.selectionOutcomes.selectedStudents
        <= adminDashboard.body.data.selectionOutcomes.selectedApplications,
    );
    assert.deepEqual(
      adminDashboard.body.data.applicationTrends.buckets.map(
        ({ applications: count }) => count,
      ),
      [3, 3, 3],
    );
    assert.equal(adminDashboard.body.data.recentApplications.pagination.limit, 1);
    assert.ok(adminDashboard.body.data.interviews.total >= interviewRecords.length);
    assert.equal(
      adminDashboard.body.data.recentActivity.items
        .some((item) => item._id === outboxEvent._id.toString()),
      true,
    );
    assert.equal(
      Object.hasOwn(
        adminDashboard.body.data.recentApplications.applications[0]?.student || {},
        'password',
      ),
      false,
    );

    const reversedRange = await request(
      started.baseUrl,
      `/api/admin/dashboard?from=${encodeURIComponent(to)}&to=${encodeURIComponent(from)}`,
      { token: tokens.admin },
    );
    assert.equal(reversedRange.response.status, 400);
    const excessiveRange = await request(
      started.baseUrl,
      '/api/admin/dashboard?from=2024-01-01&to=2026-01-02',
      { token: tokens.admin },
    );
    assert.equal(excessiveRange.response.status, 400);
    const invalidGranularity = await request(
      started.baseUrl,
      '/api/admin/dashboard?granularity=hour',
      { token: tokens.admin },
    );
    assert.equal(invalidGranularity.response.status, 400);
    const excessivePageSize = await request(
      started.baseUrl,
      '/api/student/dashboard?limit=21',
      { token: tokens.student },
    );
    assert.equal(excessivePageSize.response.status, 400);
  },
);
