const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const path = require('node:path');
const dotenv = require('dotenv');
const test = require('node:test');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const {
  Application,
  ApplicationReviewNote,
  Certification,
  Interview,
  Job,
  Resume,
  Skill,
  StudentProfile,
  User,
} = require('../src/models');

const TEST_SECRET = 'admin-student-test-secret-with-sufficient-length';
const envConfig = dotenv.config({
  path: path.resolve(__dirname, '../.env'),
  quiet: true,
});
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error('MONGODB_TEST_URI must be configured for admin student integration tests.');
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (parsed.pathname.replace(/\/$/, '') !== '/careertrack_test') {
    throw new Error('Admin student integration tests require careertrack_test.');
  }
  const target = `${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  const configuredProductionUri = envConfig.parsed?.MONGODB_URI || process.env.MONGODB_URI;
  if (configuredProductionUri) {
    const production = new URL(configuredProductionUri);
    const productionTarget = `${production.hostname.toLowerCase()}${production.port ? `:${production.port}` : ''}${production.pathname}`;
    if (target === productionTarget) {
      throw new Error('MONGODB_TEST_URI must not match MONGODB_URI.');
    }
  }
}

function makeToken(userId, role) {
  return jwt.sign({ role }, TEST_SECRET, {
    algorithm: JWT_ALGORITHM,
    expiresIn: '1h',
    subject: String(userId),
  });
}

async function startTestServer() {
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function request(baseUrl, route, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { response, body: await response.json() };
}

test('admin student directory filters, paginates, protects details, and deactivation invalidates sessions', async (t) => {
  const previousJwtSecret = process.env.JWT_SECRET;
  const userIds = [];
  const profileIds = [];
  const jobIds = [];
  const applicationIds = [];
  const interviewIds = [];
  const reviewNoteIds = [];
  let server;

  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        if (applicationIds.length) {
          await ApplicationReviewNote.deleteMany({ _id: { $in: reviewNoteIds } });
          await Interview.deleteMany({ _id: { $in: interviewIds } });
          await Application.deleteMany({ _id: { $in: applicationIds } });
        }
        if (profileIds.length) {
          await Promise.all([
            Skill.deleteMany({ studentProfile: { $in: profileIds } }),
            Certification.deleteMany({ studentProfile: { $in: profileIds } }),
            Resume.deleteMany({ studentProfile: { $in: profileIds } }),
            StudentProfile.deleteMany({ _id: { $in: profileIds } }),
          ]);
        }
        if (jobIds.length) await Job.deleteMany({ _id: { $in: jobIds } });
        if (userIds.length) await User.deleteMany({ _id: { $in: userIds } });
      }
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
      if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousJwtSecret;
    }
  });

  assertDedicatedTestDatabase(testUri);
  process.env.JWT_SECRET = TEST_SECRET;
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.init(),
    StudentProfile.init(),
    Skill.init(),
    Certification.init(),
    Job.init(),
    Application.init(),
    Interview.init(),
    ApplicationReviewNote.init(),
    Resume.init(),
  ]);

  const runId = randomUUID();
  const [admin, student, otherStudent] = await Promise.all([
    User.create({
      name: `Directory Admin ${runId.slice(0, 8)}`,
      email: `directory-admin-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'admin',
    }),
    User.create({
      name: `Mira Student ${runId.slice(0, 8)}`,
      email: `mira-student-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'student',
    }),
    User.create({
      name: `Other Student ${runId.slice(0, 8)}`,
      email: `other-student-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'student',
    }),
  ]);
  userIds.push(admin._id, student._id, otherStudent._id);

  const [profile, otherProfile] = await Promise.all([
    StudentProfile.create({
      user: student._id,
      headline: 'Software engineering student',
      phone: '+1-555-0101',
      location: 'Toronto',
      education: [{
        institution: 'Example University',
        degree: 'Bachelor of Computer Science',
        fieldOfStudy: 'Computer Science',
        startDate: new Date('2022-09-01'),
        endDate: new Date('2026-06-01'),
        isCurrent: false,
        grade: 'A',
      }],
    }),
    StudentProfile.create({
      user: otherStudent._id,
      education: [],
    }),
  ]);
  profileIds.push(profile._id, otherProfile._id);

  await Promise.all([
    Skill.create({
      studentProfile: profile._id,
      name: 'React',
      category: 'technical',
      proficiency: 'advanced',
      yearsExperience: 2,
    }),
    Certification.create({
      studentProfile: profile._id,
      name: 'Cloud Fundamentals',
      issuer: 'Example Academy',
      issueDate: new Date('2025-01-15'),
      credentialUrl: 'https://certificates.example.invalid/credential',
    }),
  ]);

  const job = await Job.create({
    title: 'Placement Engineer',
    company: 'CareerTrack Example',
    description: 'Integration test role.',
    employmentType: 'full-time',
    applicationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    postedBy: admin._id,
    status: 'published',
    publishedAt: new Date(),
  });
  jobIds.push(job._id);

  const application = await Application.create({
    student: student._id,
    opportunityType: 'job',
    job: job._id,
    status: 'interview_scheduled',
    statusHistory: [{
      status: 'pending',
      changedBy: student._id,
      changedAt: new Date(),
    }, {
      status: 'interview_scheduled',
      changedBy: admin._id,
      changedAt: new Date(),
    }],
    appliedAt: new Date(),
  });
  applicationIds.push(application._id);

  const interview = await Interview.create({
    application: application._id,
    round: 1,
    type: 'technical',
    scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    durationMinutes: 45,
    format: 'online',
    meetingUrl: 'https://meet.example.invalid/phase-final',
    scheduledBy: admin._id,
  });
  interviewIds.push(interview._id);
  const reviewNote = await ApplicationReviewNote.create({
    application: application._id,
    author: admin._id,
    note: `Internal hiring note ${runId}`,
  });
  reviewNoteIds.push(reviewNote._id);

  await Resume.create({
    studentProfile: profile._id,
    title: 'External legacy resume',
    fileName: 'legacy.pdf',
    fileUrl: 'https://files.example.invalid/private-looking-url',
    contentType: 'application/pdf',
    sizeBytes: 1200,
    isPrimary: true,
  });

  const adminToken = makeToken(admin._id, 'admin');
  const studentToken = makeToken(student._id, 'student');
  const unauthenticated = await startTestServer();
  server = unauthenticated.server;
  const { baseUrl } = unauthenticated;

  const noToken = await request(baseUrl, '/api/admin/students');
  const studentDenied = await request(baseUrl, '/api/admin/students', { token: studentToken });
  assert.equal(noToken.response.status, 401);
  assert.equal(studentDenied.response.status, 403);

  const filteredList = await request(
    baseUrl,
    `/api/admin/students?name=${encodeURIComponent(student.name.slice(0, 4))}&email=${encodeURIComponent(student.email.slice(0, 5))}&skill=Re&graduationYear=2026&status=active&page=1&limit=1`,
    { token: adminToken },
  );
  assert.equal(filteredList.response.status, 200);
  assert.equal(filteredList.body.data.pagination.total, 1);
  assert.equal(filteredList.body.data.students.length, 1);
  assert.equal(filteredList.body.data.students[0]._id, student._id.toString());
  assert.equal(Object.hasOwn(filteredList.body.data.students[0], 'password'), false);

  const studentDetail = await request(
    baseUrl,
    `/api/admin/students/${student._id}?page=1&limit=10`,
    { token: adminToken },
  );
  assert.equal(studentDetail.response.status, 200);
  const detail = studentDetail.body.data;
  assert.equal(detail.student.email, student.email);
  assert.equal(Object.hasOwn(detail.student, 'password'), false);
  assert.equal(JSON.stringify(detail).includes('hashed-test-password'), false);
  assert.equal(detail.profile.education[0].institution, 'Example University');
  assert.equal(detail.skills[0].name, 'React');
  assert.equal(detail.certifications[0].name, 'Cloud Fundamentals');
  assert.equal(detail.applications.items[0]._id, application._id.toString());
  assert.equal(detail.interviews.items[0]._id, interview._id.toString());
  assert.equal(detail.resume.downloadAvailable, false);
  assert.equal(JSON.stringify(detail).includes('files.example.invalid'), false);
  assert.equal(JSON.stringify(detail).includes(`Internal hiring note ${runId}`), false);

  const ownApplication = await request(
    baseUrl,
    `/api/student/applications/${application._id}`,
    { token: studentToken },
  );
  assert.equal(ownApplication.response.status, 200);
  assert.equal(JSON.stringify(ownApplication.body).includes(`Internal hiring note ${runId}`), false);

  const deactivate = await request(
    baseUrl,
    `/api/admin/students/${student._id}/status`,
    { method: 'PATCH', token: adminToken, body: { isActive: false } },
  );
  assert.equal(deactivate.response.status, 200);
  assert.equal(deactivate.body.data.student.isActive, false);

  const invalidatedExistingSession = await request(
    baseUrl,
    `/api/student/applications/${application._id}`,
    { token: studentToken },
  );
  assert.equal(invalidatedExistingSession.response.status, 401);

  const reactivate = await request(
    baseUrl,
    `/api/admin/students/${student._id}/status`,
    { method: 'PATCH', token: adminToken, body: { isActive: true } },
  );
  assert.equal(reactivate.response.status, 200);
  assert.equal(reactivate.body.data.student.isActive, true);

  const invalidStatusBody = await request(
    baseUrl,
    `/api/admin/students/${student._id}/status`,
    { method: 'PATCH', token: adminToken, body: { isActive: 'not-a-boolean' } },
  );
  assert.equal(invalidStatusBody.response.status, 400);
});
