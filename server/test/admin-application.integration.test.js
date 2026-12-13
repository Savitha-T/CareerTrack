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
  Certification,
  Internship,
  Job,
  Resume,
  Skill,
  StudentProfile,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const TEST_SECRET = 'admin-application-test-secret-with-sufficient-length';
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
    throw new Error('Admin application integration tests require careertrack_test.');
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

function makeJob({ postedBy, title, company }) {
  return {
    title,
    company,
    description: 'A Phase 8 application-review integration fixture.',
    employmentType: 'full-time',
    applicationDeadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'published',
    publishedAt: new Date(),
  };
}

function makeInternship({ postedBy, title, company }) {
  return {
    title,
    company,
    description: 'A Phase 8 internship integration fixture.',
    durationWeeks: 12,
    applicationDeadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
    postedBy,
    status: 'published',
    publishedAt: new Date(),
  };
}

async function createApplication({
  student,
  admin,
  opportunityType = 'job',
  opportunity,
  status = 'pending',
  appliedAt,
}) {
  return Application.create({
    student,
    opportunityType,
    [opportunityType]: opportunity,
    status,
    appliedAt,
    statusHistory: [{
      status,
      changedBy: status === 'pending' ? student : admin,
      changedAt: appliedAt,
    }],
  });
}

test(
  'admin application search, review privacy, status transitions, and transactional bulk updates',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdJobIds = [];
    const createdInternshipIds = [];
    const createdApplicationIds = [];
    const createdReviewNoteIds = [];
    const createdProfileIds = [];
    const createdSkillIds = [];
    const createdCertificationIds = [];
    const createdResumeIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdReviewNoteIds.length > 0) {
            await ApplicationReviewNote.deleteMany({
              _id: { $in: createdReviewNoteIds },
            });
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
          if (createdResumeIds.length > 0) {
            await Resume.deleteMany({ _id: { $in: createdResumeIds } });
          }
          if (createdProfileIds.length > 0) {
            await StudentProfile.deleteMany({ _id: { $in: createdProfileIds } });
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
    process.env.JWT_SECRET = TEST_SECRET;
    await Promise.all([
      User.init(),
      Application.init(),
      ApplicationReviewNote.init(),
      Job.init(),
      Internship.init(),
      StudentProfile.init(),
      Skill.init(),
      Certification.init(),
      Resume.init(),
    ]);

    const runId = randomUUID();
    const runTag = runId.split('-')[0];
    const password = await hashPassword('valid-admin-application-test-password');
    const admin = await User.create({
      name: 'Phase Eight Admin',
      email: `phase8-admin-${runId}@example.invalid`,
      password,
      role: 'admin',
    });
    createdUserIds.push(admin._id);
    const student = await User.create({
      name: `CareerTrack ${runTag} Alice Candidate`,
      email: `phase8-${runTag}-alice@example.invalid`,
      password,
      role: 'student',
    });
    createdUserIds.push(student._id);
    const otherStudent = await User.create({
      name: `Other Candidate ${runTag}`,
      email: `phase8-${runTag}-other@example.invalid`,
      password,
      role: 'student',
    });
    createdUserIds.push(otherStudent._id);

    const company = `Acme Labs ${runTag}`;
    const otherCompany = `Other Systems ${runTag}`;
    const bulkCompany = `Bulk Systems ${runTag}`;
    const jobOne = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Searchable Backend Engineer',
      company,
    }));
    createdJobIds.push(jobOne._id);
    const jobTwo = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Searchable Platform Engineer',
      company,
    }));
    createdJobIds.push(jobTwo._id);
    const statusJob = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Status Review Engineer',
      company: otherCompany,
    }));
    createdJobIds.push(statusJob._id);
    const bulkJobOne = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Bulk Review One',
      company: bulkCompany,
    }));
    createdJobIds.push(bulkJobOne._id);
    const bulkJobTwo = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Bulk Review Two',
      company: bulkCompany,
    }));
    createdJobIds.push(bulkJobTwo._id);
    const rollbackJob = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Rollback Review',
      company: bulkCompany,
    }));
    createdJobIds.push(rollbackJob._id);
    const terminalJob = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Terminal Review',
      company: bulkCompany,
    }));
    createdJobIds.push(terminalJob._id);
    const otherStudentJob = await Job.create(makeJob({
      postedBy: admin._id,
      title: 'Other Student Review',
      company: otherCompany,
    }));
    createdJobIds.push(otherStudentJob._id);
    const internship = await Internship.create(makeInternship({
      postedBy: admin._id,
      title: 'Searchable Data Internship',
      company: `Internship Group ${runTag}`,
    }));
    createdInternshipIds.push(internship._id);

    const applicationOne = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: jobOne._id,
      appliedAt: new Date('2026-03-10T12:00:00.000Z'),
    });
    createdApplicationIds.push(applicationOne._id);
    const applicationTwo = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: jobTwo._id,
      appliedAt: new Date('2026-03-20T12:00:00.000Z'),
    });
    createdApplicationIds.push(applicationTwo._id);
    const internshipApplication = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunityType: 'internship',
      opportunity: internship._id,
      appliedAt: new Date('2026-04-01T12:00:00.000Z'),
    });
    createdApplicationIds.push(internshipApplication._id);
    const statusApplication = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: statusJob._id,
      appliedAt: new Date('2026-05-01T12:00:00.000Z'),
    });
    createdApplicationIds.push(statusApplication._id);
    const bulkApplicationOne = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: bulkJobOne._id,
      appliedAt: new Date('2026-05-02T12:00:00.000Z'),
    });
    createdApplicationIds.push(bulkApplicationOne._id);
    const bulkApplicationTwo = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: bulkJobTwo._id,
      appliedAt: new Date('2026-05-03T12:00:00.000Z'),
    });
    createdApplicationIds.push(bulkApplicationTwo._id);
    const rollbackApplication = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: rollbackJob._id,
      appliedAt: new Date('2026-05-04T12:00:00.000Z'),
    });
    createdApplicationIds.push(rollbackApplication._id);
    const terminalApplication = await createApplication({
      student: student._id,
      admin: admin._id,
      opportunity: terminalJob._id,
      status: 'rejected',
      appliedAt: new Date('2026-05-05T12:00:00.000Z'),
    });
    createdApplicationIds.push(terminalApplication._id);
    const otherStudentApplication = await createApplication({
      student: otherStudent._id,
      admin: admin._id,
      opportunity: otherStudentJob._id,
      appliedAt: new Date('2026-03-15T12:00:00.000Z'),
    });
    createdApplicationIds.push(otherStudentApplication._id);

    const profile = await StudentProfile.create({
      user: student._id,
      headline: 'Backend developer',
      bio: 'A profile for admin review testing.',
      phone: '+10000000000',
      location: 'Toronto',
      education: [{
        institution: 'Example University',
        degree: 'BSc',
        fieldOfStudy: 'Computer Science',
        startDate: new Date('2022-09-01T00:00:00.000Z'),
        isCurrent: true,
      }],
      linkedinUrl: 'https://linkedin.example.test/profile',
    });
    createdProfileIds.push(profile._id);
    const skill = await Skill.create({
      studentProfile: profile._id,
      name: 'Node.js',
      category: 'technical',
      proficiency: 'advanced',
      yearsExperience: 3,
    });
    createdSkillIds.push(skill._id);
    const certification = await Certification.create({
      studentProfile: profile._id,
      name: 'Cloud Fundamentals',
      issuer: 'Example Academy',
      issueDate: new Date('2025-01-01T00:00:00.000Z'),
      credentialId: 'private-credential-id',
      credentialUrl: 'https://credentials.example.test/certificate',
    });
    createdCertificationIds.push(certification._id);
    const primaryResume = await Resume.create({
      studentProfile: profile._id,
      title: 'Current Resume',
      fileName: 'current-resume.pdf',
      fileUrl: 'https://files.example.test/current-resume',
      contentType: 'application/pdf',
      sizeBytes: 1200,
      isPrimary: true,
    });
    createdResumeIds.push(primaryResume._id);
    const olderResume = await Resume.create({
      studentProfile: profile._id,
      title: 'Older Resume',
      fileName: 'older-resume.pdf',
      fileUrl: 'https://files.example.test/older-resume',
      contentType: 'application/pdf',
      sizeBytes: 900,
      isPrimary: false,
    });
    createdResumeIds.push(olderResume._id);

    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;
    const adminToken = makeToken(admin._id.toString(), 'admin');
    const studentToken = makeToken(student._id.toString(), 'student');

    const unauthenticatedList = await request(baseUrl, '/api/admin/applications');
    const studentAdminList = await request(
      baseUrl,
      '/api/admin/applications',
      { token: studentToken },
    );
    assert.equal(unauthenticatedList.response.status, 401);
    assert.equal(studentAdminList.response.status, 403);

    const search = await request(
      baseUrl,
      `/api/admin/applications?studentName=${encodeURIComponent(`CAREERTRACK ${runTag.slice(0, 4)}`)}&studentEmail=${encodeURIComponent(`PHASE8-${runTag}`)}&limit=50`,
      { token: adminToken },
    );
    assert.equal(search.response.status, 200);
    assert.equal(search.body.data.pagination.total, 8);

    const companyFilter = await request(
      baseUrl,
      `/api/admin/applications?company=${encodeURIComponent(company.toLowerCase())}`,
      { token: adminToken },
    );
    assert.equal(companyFilter.response.status, 200);
    assert.equal(companyFilter.body.data.pagination.total, 2);

    const opportunityFilter = await request(
      baseUrl,
      `/api/admin/applications?opportunityId=${jobOne._id}&opportunityType=job`,
      { token: adminToken },
    );
    assert.equal(opportunityFilter.response.status, 200);
    assert.equal(opportunityFilter.body.data.pagination.total, 1);
    assert.equal(
      opportunityFilter.body.data.applications[0]._id,
      applicationOne._id.toString(),
    );

    const dateAndStatusFilter = await request(
      baseUrl,
      '/api/admin/applications?appliedFrom=2026-03-01T00%3A00%3A00.000Z&appliedTo=2026-03-31T23%3A59%3A59.999Z&status=pending&opportunityType=job',
      { token: adminToken },
    );
    assert.equal(dateAndStatusFilter.response.status, 200);
    assert.equal(dateAndStatusFilter.body.data.pagination.total, 3);
    assert.deepEqual(
      dateAndStatusFilter.body.data.applications.map((item) => item._id),
      [
        applicationTwo._id.toString(),
        otherStudentApplication._id.toString(),
        applicationOne._id.toString(),
      ],
    );
    assert.ok(
      dateAndStatusFilter.body.data.applications.every((item) => (
        item.appliedAt >= '2026-03-01T00:00:00.000Z' &&
        item.appliedAt <= '2026-03-31T23:59:59.999Z'
      )),
    );

    const invalidDateRange = await request(
      baseUrl,
      '/api/admin/applications?appliedFrom=2026-04-01&appliedTo=2026-03-01',
      { token: adminToken },
    );
    const excessivePageSize = await request(
      baseUrl,
      '/api/admin/applications?limit=51',
      { token: adminToken },
    );
    assert.equal(invalidDateRange.response.status, 400);
    assert.equal(excessivePageSize.response.status, 400);

    const adminDetail = await request(
      baseUrl,
      `/api/admin/applications/${applicationOne._id}`,
      { token: adminToken },
    );
    assert.equal(adminDetail.response.status, 200);
    const detail = adminDetail.body.data.application;
    assert.equal(detail.student.name, student.name);
    assert.equal(detail.student.email, student.email);
    assert.equal(Object.hasOwn(detail.student, 'password'), false);
    assert.equal(detail.studentProfile.profile.headline, 'Backend developer');
    assert.equal(detail.studentProfile.profile.education[0].institution, 'Example University');
    assert.equal(detail.studentProfile.skills[0].name, 'Node.js');
    assert.equal(detail.studentProfile.certifications[0].name, 'Cloud Fundamentals');
    assert.equal(detail.studentProfile.certifications[0].credentialId, undefined);
    assert.equal(detail.studentProfile.primaryResume.title, 'Current Resume');
    assert.equal(detail.studentProfile.primaryResume.fileUrl, undefined);
    assert.equal(detail.studentProfile.primaryResume.fileName, 'current-resume.pdf');
    assert.equal(Object.hasOwn(detail, 'reviewNotes'), false);

    const studentApplications = await request(
      baseUrl,
      '/api/student/applications',
      { token: studentToken },
    );
    const studentApplicationDetail = await request(
      baseUrl,
      `/api/student/applications/${applicationOne._id}`,
      { token: studentToken },
    );
    const studentUnsupportedFilter = await request(
      baseUrl,
      '/api/student/applications?studentName=CareerTrack',
      { token: studentToken },
    );
    assert.equal(studentApplications.response.status, 200);
    assert.equal(studentApplicationDetail.response.status, 200);
    assert.equal(studentUnsupportedFilter.response.status, 400);
    assert.equal(Object.hasOwn(studentApplicationDetail.body.data.application, 'studentProfile'), false);
    assert.equal(Object.hasOwn(studentApplicationDetail.body.data.application, 'reviewNotes'), false);

    const createNote = await request(
      baseUrl,
      `/api/admin/applications/${applicationOne._id}/review-notes`,
      {
        method: 'POST',
        token: adminToken,
        body: { note: 'Internal review: verify the project portfolio.' },
      },
    );
    assert.equal(createNote.response.status, 201);
    createdReviewNoteIds.push(createNote.body.data.reviewNote._id);
    assert.equal(createNote.body.data.reviewNote.author.name, admin.name);

    const listNotes = await request(
      baseUrl,
      `/api/admin/applications/${applicationOne._id}/review-notes`,
      { token: adminToken },
    );
    const studentListNotes = await request(
      baseUrl,
      `/api/admin/applications/${applicationOne._id}/review-notes`,
      { token: studentToken },
    );
    const studentDetailAfterNote = await request(
      baseUrl,
      `/api/student/applications/${applicationOne._id}`,
      { token: studentToken },
    );
    const attemptToEditNote = await request(
      baseUrl,
      `/api/admin/applications/${applicationOne._id}/review-notes/${createNote.body.data.reviewNote._id}`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { note: 'Edited note.' },
      },
    );
    assert.equal(listNotes.response.status, 200);
    assert.equal(listNotes.body.data.notes.length, 1);
    assert.equal(studentListNotes.response.status, 403);
    assert.equal(studentDetailAfterNote.response.status, 200);
    assert.equal(Object.hasOwn(studentDetailAfterNote.body.data.application, 'notes'), false);
    assert.equal(attemptToEditNote.response.status, 404);

    const statusUpdate = await request(
      baseUrl,
      `/api/admin/applications/${statusApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'under_review', note: 'Initial review.' },
      },
    );
    const invalidSkippedStatus = await request(
      baseUrl,
      `/api/admin/applications/${statusApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'selected' },
      },
    );
    assert.equal(statusUpdate.response.status, 200);
    assert.equal(statusUpdate.body.data.application.statusHistory.length, 2);
    assert.equal(invalidSkippedStatus.response.status, 409);

    const shortlist = await request(
      baseUrl,
      `/api/admin/applications/${statusApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'shortlisted' },
      },
    );
    const select = await request(
      baseUrl,
      `/api/admin/applications/${statusApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'selected' },
      },
    );
    const repeatSelected = await request(
      baseUrl,
      `/api/admin/applications/${statusApplication._id}/status`,
      {
        method: 'PATCH',
        token: adminToken,
        body: { status: 'selected', note: 'Must not create a repeated event.' },
      },
    );
    assert.equal(shortlist.response.status, 200);
    assert.equal(select.response.status, 200);
    assert.equal(repeatSelected.response.status, 200);
    assert.equal(repeatSelected.body.data.application.statusHistory.length, 4);

    const invalidBulkIds = await request(
      baseUrl,
      '/api/admin/applications/bulk-status',
      {
        method: 'POST',
        token: adminToken,
        body: { applicationIds: ['invalid'], status: 'under_review' },
      },
    );
    const duplicateBulkIds = await request(
      baseUrl,
      '/api/admin/applications/bulk-status',
      {
        method: 'POST',
        token: adminToken,
        body: {
          applicationIds: [bulkApplicationOne._id, bulkApplicationOne._id],
          status: 'under_review',
        },
      },
    );
    const oversizedBulk = await request(
      baseUrl,
      '/api/admin/applications/bulk-status',
      {
        method: 'POST',
        token: adminToken,
        body: {
          applicationIds: Array.from({ length: 101 }, () => new mongoose.Types.ObjectId()),
          status: 'under_review',
        },
      },
    );
    const missingBulkRecord = await request(
      baseUrl,
      '/api/admin/applications/bulk-status',
      {
        method: 'POST',
        token: adminToken,
        body: {
          applicationIds: [new mongoose.Types.ObjectId().toString()],
          status: 'under_review',
        },
      },
    );
    assert.equal(invalidBulkIds.response.status, 400);
    assert.equal(duplicateBulkIds.response.status, 400);
    assert.equal(oversizedBulk.response.status, 400);
    assert.ok([404, 503].includes(missingBulkRecord.response.status));

    await t.test('bulk updates use transactions and roll back failed batches', async (bulkTest) => {
      const missingStatus = await request(
        baseUrl,
        '/api/admin/applications/bulk-status',
        {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [
              rollbackApplication._id.toString(),
              new mongoose.Types.ObjectId().toString(),
            ],
            status: 'under_review',
          },
        },
      );

      if (missingStatus.response.status === 503) {
        const [rollbackFirstState, rollbackTerminalState] = await Promise.all([
          Application.findById(rollbackApplication._id),
          Application.findById(terminalApplication._id),
        ]);
        assert.equal(rollbackFirstState.status, 'pending');
        assert.equal(rollbackFirstState.statusHistory.length, 1);
        assert.equal(rollbackTerminalState.status, 'rejected');
        bulkTest.skip(
          'The configured MongoDB test deployment does not support transactions; the API rejected the batch without writes.',
        );
        return;
      }

      assert.equal(missingStatus.response.status, 404);
      const [afterMissingFirst, afterMissingTerminal] = await Promise.all([
        Application.findById(rollbackApplication._id),
        Application.findById(terminalApplication._id),
      ]);
      assert.equal(afterMissingFirst.status, 'pending');
      assert.equal(afterMissingFirst.statusHistory.length, 1);
      assert.equal(afterMissingTerminal.status, 'rejected');

      const transitionRollback = await request(
        baseUrl,
        '/api/admin/applications/bulk-status',
        {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [
              rollbackApplication._id.toString(),
              terminalApplication._id.toString(),
            ],
            status: 'under_review',
          },
        },
      );
      assert.equal(transitionRollback.response.status, 409);
      const rollbackAfterInvalidTransition = await Application.findById(
        rollbackApplication._id,
      );
      assert.equal(rollbackAfterInvalidTransition.status, 'pending');
      assert.equal(rollbackAfterInvalidTransition.statusHistory.length, 1);

      const successfulBulk = await request(
        baseUrl,
        '/api/admin/applications/bulk-status',
        {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [
              bulkApplicationOne._id.toString(),
              bulkApplicationTwo._id.toString(),
            ],
            status: 'under_review',
            note: 'Batch review.',
          },
        },
      );
      assert.equal(successfulBulk.response.status, 200);
      assert.equal(successfulBulk.body.data.changedCount, 2);
      assert.equal(successfulBulk.body.data.unchangedCount, 0);

      const repeatedBulk = await request(
        baseUrl,
        '/api/admin/applications/bulk-status',
        {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [
              bulkApplicationOne._id.toString(),
              bulkApplicationTwo._id.toString(),
            ],
            status: 'under_review',
          },
        },
      );
      assert.equal(repeatedBulk.response.status, 200);
      assert.equal(repeatedBulk.body.data.changedCount, 0);
      assert.equal(repeatedBulk.body.data.unchangedCount, 2);

      const concurrentUpdates = await Promise.all([
        request(baseUrl, '/api/admin/applications/bulk-status', {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [bulkApplicationOne._id.toString()],
            status: 'shortlisted',
          },
        }),
        request(baseUrl, '/api/admin/applications/bulk-status', {
          method: 'POST',
          token: adminToken,
          body: {
            applicationIds: [bulkApplicationOne._id.toString()],
            status: 'shortlisted',
          },
        }),
      ]);
      assert.ok(concurrentUpdates.every(({ response }) => (
        [200, 409].includes(response.status)
      )));
      const concurrentFinal = await Application.findById(bulkApplicationOne._id);
      assert.equal(concurrentFinal.status, 'shortlisted');
      assert.equal(concurrentFinal.statusHistory.length, 3);
    });
  },
);
