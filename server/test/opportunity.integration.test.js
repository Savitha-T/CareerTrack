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

const TEST_SECRET = 'opportunity-test-secret-with-sufficient-length';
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
    throw new Error('Opportunity integration tests require careertrack_test.');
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
  return jwt.sign(
    { role },
    TEST_SECRET,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: '1h',
      subject: userId,
    },
  );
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

function jobPayload(overrides = {}) {
  return {
    title: 'Backend Engineer',
    company: 'Nova Systems',
    location: 'Toronto',
    workMode: 'remote',
    description: 'Build backend services and APIs.',
    requirements: ['Node.js experience'],
    responsibilities: ['Build APIs'],
    skillsRequired: ['Node.js', 'MongoDB'],
    compensation: { minimum: 80000, maximum: 120000, currency: 'USD' },
    employmentType: 'full-time',
    experienceLevel: 'entry',
    availablePositions: 2,
    applicationDeadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    ...overrides,
  };
}

function internshipPayload(overrides = {}) {
  return {
    title: 'Backend Engineering Intern',
    company: 'Nova Systems',
    location: 'Toronto',
    workMode: 'hybrid',
    description: 'Contribute to backend service development.',
    requirements: ['Programming fundamentals'],
    skillsRequired: ['JavaScript'],
    durationWeeks: 12,
    internshipType: 'full-time',
    applicationDeadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    ...overrides,
  };
}

test(
  'job and internship APIs enforce roles, publishing rules, filters, and relationship safety',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    const createdJobIds = [];
    const createdInternshipIds = [];
    const createdApplicationIds = [];
    let server;

    t.after(async () => {
      try {
        if (mongoose.connection.readyState === 1) {
          if (createdApplicationIds.length > 0) {
            await Application.deleteMany({ _id: { $in: createdApplicationIds } });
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
      Job.init(),
      Internship.init(),
      Application.init(),
    ]);

    const runId = randomUUID();
    const uniqueCompany = `Opportunity Test ${runId}`;
    const makeJobPayload = (overrides = {}) =>
      jobPayload({ company: uniqueCompany, ...overrides });
    const makeInternshipPayload = (overrides = {}) =>
      internshipPayload({ company: uniqueCompany, ...overrides });
    const passwordHash = await hashPassword('valid-opportunity-test-password');
    const creatorAdmin = await User.create({
      name: 'Opportunity Creator',
      email: `opportunity-admin-${runId}@example.invalid`,
      password: passwordHash,
      role: 'admin',
    });
    createdUserIds.push(creatorAdmin._id);
    const managingAdmin = await User.create({
      name: 'Opportunity Manager',
      email: `opportunity-manager-${runId}@example.invalid`,
      password: passwordHash,
      role: 'admin',
    });
    createdUserIds.push(managingAdmin._id);
    const student = await User.create({
      name: 'Opportunity Student',
      email: `opportunity-student-${runId}@example.invalid`,
      password: passwordHash,
      role: 'student',
    });
    createdUserIds.push(student._id);

    const creatorToken = makeToken(creatorAdmin._id.toString(), 'admin');
    const managingToken = makeToken(managingAdmin._id.toString(), 'admin');
    const studentToken = makeToken(student._id.toString(), 'student');
    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;
    let draftJobId;
    let publishedJobId;
    let draftInternshipId;
    let publishedInternshipId;
    let hiddenDraftJobId;
    let closedJobId;
    let expiredJobId;
    let protectedJobId;
    let protectedInternshipId;
    let deletableJobId;
    let draftPublishedAt;
    let minimumDraftJobId;
    let minimumDraftInternshipId;

    async function createAdminOpportunity(route, payload, idCollection) {
      const result = await request(baseUrl, route, {
        method: 'POST',
        token: creatorToken,
        body: payload,
      });
      if (result.response.status === 201) {
        idCollection.push(result.body.data.opportunity._id);
      }
      return result;
    }

    await t.test('authentication and role restrictions are enforced', async () => {
      const unauthenticated = await request(baseUrl, '/api/student/jobs');
      const studentAdminList = await request(baseUrl, '/api/admin/jobs', {
        token: studentToken,
      });
      const adminStudentList = await request(baseUrl, '/api/student/jobs', {
        token: creatorToken,
      });

      assert.equal(unauthenticated.response.status, 401);
      assert.equal(studentAdminList.response.status, 403);
      assert.equal(adminStudentList.response.status, 403);
    });

    await t.test('admins create drafts and cannot assign status or creator fields', async () => {
      const studentCreate = await request(baseUrl, '/api/admin/jobs', {
        method: 'POST',
        token: studentToken,
        body: jobPayload(),
      });
      assert.equal(studentCreate.response.status, 403);

      const attemptedPublish = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ status: 'published' }),
        createdJobIds,
      );
      assert.equal(attemptedPublish.response.status, 400);

      const attemptedCreator = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ postedBy: managingAdmin._id.toString() }),
        createdJobIds,
      );
      assert.equal(attemptedCreator.response.status, 400);

      const createdJob = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload(),
        createdJobIds,
      );
      assert.equal(createdJob.response.status, 201);
      assert.equal(createdJob.body.data.opportunity.status, 'draft');
      assert.equal(createdJob.body.data.opportunity.postedBy, creatorAdmin._id.toString());
      draftJobId = createdJob.body.data.opportunity._id;

      const missingJobFields = await createAdminOpportunity(
        '/api/admin/jobs',
        { company: uniqueCompany },
        createdJobIds,
      );
      assert.equal(missingJobFields.response.status, 400);

      const createdInternship = await createAdminOpportunity(
        '/api/admin/internships',
        makeInternshipPayload(),
        createdInternshipIds,
      );
      assert.equal(createdInternship.response.status, 201);
      assert.equal(createdInternship.body.data.opportunity.status, 'draft');
      draftInternshipId = createdInternship.body.data.opportunity._id;

      const invalidInternship = await createAdminOpportunity(
        '/api/admin/internships',
        makeInternshipPayload({ durationWeeks: 105 }),
        createdInternshipIds,
      );
      assert.equal(invalidInternship.response.status, 400);
    });

    await t.test('admins can persist and reopen minimal drafts without publication details', async () => {
      const minimalJob = await createAdminOpportunity(
        '/api/admin/jobs',
        {
          title: 'Minimum saved job draft',
          company: uniqueCompany,
          description: '',
          applicationDeadline: '',
          status: 'draft',
        },
        createdJobIds,
      );
      assert.equal(minimalJob.response.status, 201);
      assert.equal(minimalJob.body.data.opportunity.status, 'draft');
      minimumDraftJobId = minimalJob.body.data.opportunity._id;

      const minimalInternship = await createAdminOpportunity(
        '/api/admin/internships',
        {
          title: 'Minimum saved internship draft',
          company: uniqueCompany,
          status: 'draft',
        },
        createdInternshipIds,
      );
      assert.equal(minimalInternship.response.status, 201);
      assert.equal(minimalInternship.body.data.opportunity.status, 'draft');
      minimumDraftInternshipId = minimalInternship.body.data.opportunity._id;

      const persistedJob = await Job.findById(minimumDraftJobId);
      const persistedInternship = await Internship.findById(minimumDraftInternshipId);
      assert.ok(persistedJob);
      assert.ok(persistedInternship);
      assert.equal(persistedJob.applicationDeadline, undefined);
      assert.equal(persistedInternship.applicationDeadline, undefined);

      const reopenedJob = await request(
        baseUrl,
        `/api/admin/jobs/${minimumDraftJobId}`,
        { token: managingToken },
      );
      const reopenedInternship = await request(
        baseUrl,
        `/api/admin/internships/${minimumDraftInternshipId}`,
        { token: managingToken },
      );
      assert.equal(reopenedJob.response.status, 200);
      assert.equal(reopenedJob.body.data.opportunity.status, 'draft');
      assert.equal(reopenedInternship.response.status, 200);
      assert.equal(reopenedInternship.body.data.opportunity.status, 'draft');

      const draftJobs = await request(
        baseUrl,
        '/api/admin/jobs?status=draft&limit=50',
        { token: managingToken },
      );
      const draftInternships = await request(
        baseUrl,
        '/api/admin/internships?status=draft&limit=50',
        { token: managingToken },
      );
      assert.ok(draftJobs.body.data.opportunities.some(
        (opportunity) => opportunity._id === minimumDraftJobId,
      ));
      assert.ok(draftInternships.body.data.opportunities.some(
        (opportunity) => opportunity._id === minimumDraftInternshipId,
      ));

      const studentJob = await request(
        baseUrl,
        `/api/student/jobs/${minimumDraftJobId}`,
        { token: studentToken },
      );
      const studentInternship = await request(
        baseUrl,
        `/api/student/internships/${minimumDraftInternshipId}`,
        { token: studentToken },
      );
      assert.equal(studentJob.response.status, 404);
      assert.equal(studentInternship.response.status, 404);

      const incompletePublish = await request(
        baseUrl,
        `/api/admin/jobs/${minimumDraftJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(incompletePublish.response.status, 400);
      assert.ok(incompletePublish.body.errors.some(
        (error) => error.field === 'applicationDeadline',
      ));
      assert.ok(incompletePublish.body.errors.some(
        (error) => error.field === 'description',
      ));
    });

    await t.test('any admin may edit, while creator and lifecycle fields remain protected', async () => {
      const updated = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { title: 'Updated Backend Engineer' },
        },
      );
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.opportunity.title, 'Updated Backend Engineer');
      assert.equal(updated.body.data.opportunity.company, uniqueCompany);
      assert.equal(updated.body.data.opportunity.postedBy, creatorAdmin._id.toString());
      assert.equal(updated.body.data.opportunity.status, 'draft');
      const persistedJob = await Job.findById(draftJobId);
      assert.equal(persistedJob.company, uniqueCompany);

      const partialCompensation = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { compensation: { minimum: 90000 } },
        },
      );
      assert.equal(partialCompensation.response.status, 200);
      assert.equal(partialCompensation.body.data.opportunity.compensation.minimum, 90000);
      assert.equal(partialCompensation.body.data.opportunity.compensation.maximum, 120000);
      assert.equal(partialCompensation.body.data.opportunity.compensation.currency, 'USD');

      const attemptedStatusUpdate = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { status: 'published' },
        },
      );
      assert.equal(attemptedStatusUpdate.response.status, 400);

      const attemptedPublishedAtUpdate = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { publishedAt: new Date().toISOString() },
        },
      );
      assert.equal(attemptedPublishedAtUpdate.response.status, 400);

      const attemptedCreatorUpdate = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { postedBy: managingAdmin._id.toString() },
        },
      );
      assert.equal(attemptedCreatorUpdate.response.status, 400);

      const emptyPatch = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        { method: 'PATCH', token: managingToken, body: {} },
      );
      assert.equal(emptyPatch.response.status, 400);

      const invalidCompensation = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: { compensation: { minimum: 120000, maximum: 100000 } },
        },
      );
      assert.equal(invalidCompensation.response.status, 400);
    });

    await t.test('publishing and unpublishing enforce lifecycle and deadline rules', async () => {
      const published = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(published.response.status, 200);
      assert.equal(published.body.data.opportunity.status, 'published');
      assert.ok(published.body.data.opportunity.publishedAt);
      draftPublishedAt = published.body.data.opportunity.publishedAt;
      publishedJobId = draftJobId;

      const duplicatePublish = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(duplicatePublish.response.status, 409);

      const invalidDeadlineUpdate = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}`,
        {
          method: 'PATCH',
          token: managingToken,
          body: {
            applicationDeadline: new Date(Date.now() - 24 * 60 * 60 * 1000)
              .toISOString()
              .slice(0, 10),
          },
        },
      );
      assert.equal(invalidDeadlineUpdate.response.status, 400);

      const unpublish = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}/unpublish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(unpublish.response.status, 200);
      assert.equal(unpublish.body.data.opportunity.status, 'draft');
      assert.equal(unpublish.body.data.opportunity.publishedAt, undefined);

      const duplicateUnpublish = await request(
        baseUrl,
        `/api/admin/jobs/${draftJobId}/unpublish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(duplicateUnpublish.response.status, 409);

      const expired = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({
          title: 'Expired Draft',
        }),
        createdJobIds,
      );
      assert.equal(expired.response.status, 201);
      expiredJobId = expired.body.data.opportunity._id;
      await Job.updateOne(
        { _id: expiredJobId },
        { $set: { applicationDeadline: new Date('2020-01-01T00:00:00Z') } },
      );

      const expiredPublish = await request(
        baseUrl,
        `/api/admin/jobs/${expiredJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(expiredPublish.response.status, 400);
    });

    await t.test('students see only active published records and bounded filtered pages', async () => {
      const republished = await request(
        baseUrl,
        `/api/admin/jobs/${publishedJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(republished.response.status, 200);
      assert.ok(republished.body.data.opportunity.publishedAt);
      assert.notEqual(republished.body.data.opportunity.publishedAt, draftPublishedAt);

      const createdJob = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({
          title: 'Data Platform Engineer',
          employmentType: 'contract',
          workMode: 'onsite',
        }),
        createdJobIds,
      );
      assert.equal(createdJob.response.status, 201);
      const otherJobId = createdJob.body.data.opportunity._id;
      const otherJobPublished = await request(
        baseUrl,
        `/api/admin/jobs/${otherJobId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(otherJobPublished.response.status, 200);

      const publishedInternship = await request(
        baseUrl,
        `/api/admin/internships/${draftInternshipId}/publish`,
        { method: 'POST', token: managingToken },
      );
      assert.equal(publishedInternship.response.status, 200);
      publishedInternshipId = draftInternshipId;

      const hiddenDraft = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ title: 'Still Draft Opportunity' }),
        createdJobIds,
      );
      assert.equal(hiddenDraft.response.status, 201);
      hiddenDraftJobId = hiddenDraft.body.data.opportunity._id;

      const closed = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ title: 'Closed Opportunity' }),
        createdJobIds,
      );
      assert.equal(closed.response.status, 201);
      closedJobId = closed.body.data.opportunity._id;
      await Job.updateOne({ _id: closedJobId }, { $set: { status: 'closed' } });

      const draftDetail = await request(
        baseUrl,
        `/api/student/jobs/${expiredJobId}`,
        { token: studentToken },
      );
      const closedDetail = await request(
        baseUrl,
        `/api/student/jobs/${closedJobId}`,
        { token: studentToken },
      );
      assert.equal(draftDetail.response.status, 404);
      assert.equal(closedDetail.response.status, 404);

      const adminDraftDetail = await request(
        baseUrl,
        `/api/admin/jobs/${hiddenDraftJobId}`,
        { token: managingToken },
      );
      assert.equal(adminDraftDetail.response.status, 200);
      assert.equal(adminDraftDetail.body.data.opportunity.status, 'draft');

      const companyFilter = encodeURIComponent(uniqueCompany);
      const studentJobs = await request(
        baseUrl,
        `/api/student/jobs?company=${companyFilter}&limit=50`,
        {
        token: studentToken,
        },
      );
      assert.equal(studentJobs.response.status, 200);
      assert.ok(studentJobs.body.data.opportunities.length >= 2);
      assert.ok(studentJobs.body.data.opportunities.every(
        (opportunity) => opportunity.status === 'published',
      ));
      assert.equal(
        Object.hasOwn(studentJobs.body.data.opportunities[0], 'postedBy'),
        false,
      );

      const hiddenDraftDetail = await request(
        baseUrl,
        `/api/student/jobs/${hiddenDraftJobId}`,
        { token: studentToken },
      );
      assert.equal(hiddenDraftDetail.response.status, 404);

      const studentStatusFilter = await request(
        baseUrl,
        '/api/student/jobs?status=draft',
        { token: studentToken },
      );
      assert.equal(studentStatusFilter.response.status, 400);

      const searched = await request(
        baseUrl,
        `/api/student/jobs?q=backend&company=${companyFilter}&workMode=remote&employmentType=full-time`,
        { token: studentToken },
      );
      assert.equal(searched.response.status, 200);
      assert.ok(searched.body.data.opportunities.some(
        (opportunity) => opportunity._id === publishedJobId,
      ));

      const filteredInternships = await request(
        baseUrl,
        `/api/student/internships?company=${companyFilter}&durationMin=8&durationMax=16&internshipType=full-time`,
        { token: studentToken },
      );
      assert.equal(filteredInternships.response.status, 200);
      assert.equal(filteredInternships.body.data.opportunities.length, 1);
      assert.equal(
        filteredInternships.body.data.opportunities[0]._id,
        publishedInternshipId,
      );

      const firstPage = await request(
        baseUrl,
        `/api/student/jobs?company=${companyFilter}&limit=1&page=1&sort=newest`,
        { token: studentToken },
      );
      const secondPage = await request(
        baseUrl,
        `/api/student/jobs?company=${companyFilter}&limit=1&page=2&sort=newest`,
        { token: studentToken },
      );
      assert.equal(firstPage.response.status, 200);
      assert.equal(secondPage.response.status, 200);
      assert.equal(firstPage.body.data.pagination.limit, 1);
      assert.equal(firstPage.body.data.pagination.total, 2);
      assert.notEqual(
        firstPage.body.data.opportunities[0]._id,
        secondPage.body.data.opportunities[0]._id,
      );

      const invalidLimit = await request(
        baseUrl,
        '/api/student/jobs?limit=51',
        { token: studentToken },
      );
      const invalidRange = await request(
        baseUrl,
        '/api/student/internships?durationMin=20&durationMax=10',
        { token: studentToken },
      );
      assert.equal(invalidLimit.response.status, 400);
      assert.equal(invalidRange.response.status, 400);
    });

    await t.test('opportunities with application history cannot be deleted', async () => {
      const protectedJob = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ title: 'Applied Job' }),
        createdJobIds,
      );
      const protectedInternship = await createAdminOpportunity(
        '/api/admin/internships',
        makeInternshipPayload({ title: 'Applied Internship' }),
        createdInternshipIds,
      );
      assert.equal(protectedJob.response.status, 201);
      assert.equal(protectedInternship.response.status, 201);
      protectedJobId = protectedJob.body.data.opportunity._id;
      protectedInternshipId = protectedInternship.body.data.opportunity._id;

      const jobApplication = await Application.create({
        student: student._id,
        opportunityType: 'job',
        job: protectedJobId,
      });
      createdApplicationIds.push(jobApplication._id);
      const internshipApplication = await Application.create({
        student: student._id,
        opportunityType: 'internship',
        internship: protectedInternshipId,
      });
      createdApplicationIds.push(internshipApplication._id);

      const deleteJob = await request(
        baseUrl,
        `/api/admin/jobs/${protectedJobId}`,
        { method: 'DELETE', token: managingToken },
      );
      const deleteInternship = await request(
        baseUrl,
        `/api/admin/internships/${protectedInternshipId}`,
        { method: 'DELETE', token: managingToken },
      );
      assert.equal(deleteJob.response.status, 409);
      assert.equal(deleteInternship.response.status, 409);
      assert.ok(await Job.exists({ _id: protectedJobId }));
      assert.ok(await Internship.exists({ _id: protectedInternshipId }));
      assert.ok(await Application.exists({ _id: jobApplication._id }));
      assert.ok(await Application.exists({ _id: internshipApplication._id }));

      const deletable = await createAdminOpportunity(
        '/api/admin/jobs',
        makeJobPayload({ title: 'Unused Opportunity' }),
        createdJobIds,
      );
      assert.equal(deletable.response.status, 201);
      deletableJobId = deletable.body.data.opportunity._id;
      const deleted = await request(
        baseUrl,
        `/api/admin/jobs/${deletableJobId}`,
        { method: 'DELETE', token: managingToken },
      );
      assert.equal(deleted.response.status, 200);
      assert.equal(await Job.exists({ _id: deletableJobId }), null);
    });
  },
);
