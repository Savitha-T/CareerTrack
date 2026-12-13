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
  Certification,
  Skill,
  StudentProfile,
  User,
} = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const TEST_SECRET = 'student-profile-test-secret-with-sufficient-length';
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
    throw new Error('The student profile integration test requires careertrack_test.');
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

async function request(baseUrl, pathName, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  const response = await fetch(`${baseUrl}/api/student${pathName}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  return { response, body: await response.json() };
}

test(
  'student profile APIs persist data, enforce ownership, and calculate completion',
  async (t) => {
    const previousJwtSecret = process.env.JWT_SECRET;
    const createdUserIds = [];
    let server;

    t.after(async () => {
      try {
        if (createdUserIds.length > 0 && mongoose.connection.readyState === 1) {
          const profiles = await StudentProfile.find({
            user: { $in: createdUserIds },
          }).select('_id');
          const profileIds = profiles.map((profile) => profile._id);

          if (profileIds.length > 0) {
            await Skill.deleteMany({ studentProfile: { $in: profileIds } });
            await Certification.deleteMany({ studentProfile: { $in: profileIds } });
          }

          await StudentProfile.deleteMany({ user: { $in: createdUserIds } });
          await User.deleteMany({ _id: { $in: createdUserIds } });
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
      StudentProfile.init(),
      Skill.init(),
      Certification.init(),
    ]);

    const runId = randomUUID();
    const passwordHash = await hashPassword('valid-student-profile-test-password');
    const owner = await User.create({
      name: 'Profile Owner',
      email: `profile-owner-${runId}@example.invalid`,
      password: passwordHash,
      role: 'student',
    });
    createdUserIds.push(owner._id);
    const otherStudent = await User.create({
      name: 'Other Student',
      email: `other-student-${runId}@example.invalid`,
      password: passwordHash,
      role: 'student',
    });
    createdUserIds.push(otherStudent._id);
    const admin = await User.create({
      name: 'Profile Test Admin',
      email: `profile-admin-${runId}@example.invalid`,
      password: passwordHash,
      role: 'admin',
    });
    createdUserIds.push(admin._id);

    const ownerToken = makeToken(owner._id.toString(), 'student');
    const otherStudentToken = makeToken(otherStudent._id.toString(), 'student');
    const adminToken = makeToken(admin._id.toString(), 'admin');
    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;
    let educationId;
    let skillId;
    let certificationId;

    await t.test('profile routes enforce authentication and roles', async () => {
      const unauthenticated = await request(baseUrl, '/profile');
      const adminAccess = await request(baseUrl, '/profile', { token: adminToken });

      assert.equal(unauthenticated.response.status, 401);
      assert.equal(adminAccess.response.status, 403);
    });

    await t.test('profile creation, safe partial updates, and duplicate handling', async () => {
      const initialCompletion = await request(baseUrl, '/profile/completion', {
        token: ownerToken,
      });
      assert.equal(initialCompletion.response.status, 200);
      assert.equal(initialCompletion.body.data.completion.percentage, 0);

      const missingProfile = await request(baseUrl, '/profile', {
        token: ownerToken,
      });
      assert.equal(missingProfile.response.status, 404);

      const forbiddenField = await request(baseUrl, '/profile', {
        method: 'POST',
        token: ownerToken,
        body: { user: otherStudent._id.toString() },
      });
      assert.equal(forbiddenField.response.status, 400);

      const created = await request(baseUrl, '/profile', {
        method: 'POST',
        token: ownerToken,
        body: {
          headline: 'Software engineering student',
          location: 'Toronto',
          phone: '+1 555 0100',
        },
      });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.completion.percentage, 30);
      assert.equal(Object.hasOwn(created.body.data.profile, 'user'), false);
      assert.equal(Object.hasOwn(created.body.data.profile, 'password'), false);
      assert.equal(Object.hasOwn(created.body.data, 'token'), false);

      const duplicate = await request(baseUrl, '/profile', {
        method: 'POST',
        token: ownerToken,
        body: {},
      });
      assert.equal(duplicate.response.status, 409);

      const emptyPatch = await request(baseUrl, '/profile', {
        method: 'PATCH',
        token: ownerToken,
        body: {},
      });
      assert.equal(emptyPatch.response.status, 400);

      const invalidUrl = await request(baseUrl, '/profile', {
        method: 'PATCH',
        token: ownerToken,
        body: { githubUrl: 'not-a-url' },
      });
      assert.equal(invalidUrl.response.status, 400);

      const patched = await request(baseUrl, '/profile', {
        method: 'PATCH',
        token: ownerToken,
        body: { bio: 'Interested in reliable software.' },
      });
      assert.equal(patched.response.status, 200);
      assert.equal(patched.body.data.profile.headline, 'Software engineering student');
      assert.equal(patched.body.data.profile.location, 'Toronto');
      assert.equal(patched.body.data.profile.bio, 'Interested in reliable software.');
      assert.equal(patched.body.data.completion.percentage, 40);

      const clearedUrl = await request(baseUrl, '/profile', {
        method: 'PATCH',
        token: ownerToken,
        body: { githubUrl: 'https://github.com/profile-owner' },
      });
      const clearResult = await request(baseUrl, '/profile', {
        method: 'PATCH',
        token: ownerToken,
        body: { githubUrl: '' },
      });
      assert.equal(clearedUrl.response.status, 200);
      assert.equal(clearResult.response.status, 200);
      assert.equal(clearResult.body.data.profile.githubUrl, undefined);
      assert.equal(clearResult.body.data.completion.percentage, 40);
    });

    await t.test('education records validate, update, delete, and remain owner-scoped', async () => {
      const invalidDates = await request(baseUrl, '/profile/education', {
        method: 'POST',
        token: ownerToken,
        body: {
          institution: 'Example University',
          degree: 'Bachelor of Science',
          startDate: '2025-01-01',
          endDate: '2024-01-01',
        },
      });
      assert.equal(invalidDates.response.status, 400);

      const created = await request(baseUrl, '/profile/education', {
        method: 'POST',
        token: ownerToken,
        body: {
          institution: 'Example University',
          degree: 'Bachelor of Science',
          fieldOfStudy: 'Computer Science',
          startDate: '2022-09-01',
          isCurrent: true,
        },
      });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.profile.education.length, 1);
      educationId = created.body.data.profile.education[0]._id;
      assert.equal(created.body.data.completion.percentage, 60);

      const updated = await request(
        baseUrl,
        `/profile/education/${educationId}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: { grade: 'A' },
        },
      );
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.profile.education[0].institution, 'Example University');
      assert.equal(updated.body.data.profile.education[0].grade, 'A');

      const otherStudentUpdate = await request(
        baseUrl,
        `/profile/education/${educationId}`,
        {
          method: 'PATCH',
          token: otherStudentToken,
          body: { grade: 'Unauthorized' },
        },
      );
      assert.equal(otherStudentUpdate.response.status, 404);

      const deleted = await request(
        baseUrl,
        `/profile/education/${educationId}`,
        { method: 'DELETE', token: ownerToken },
      );
      assert.equal(deleted.response.status, 200);
      assert.equal(deleted.body.data.profile.education.length, 0);
      assert.equal(deleted.body.data.completion.percentage, 40);
    });

    await t.test('skills support CRUD, duplicate protection, and ownership checks', async () => {
      const created = await request(baseUrl, '/profile/skills', {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'JavaScript',
          category: 'technical',
          proficiency: 'intermediate',
          yearsExperience: 2,
        },
      });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.skills.length, 1);
      skillId = created.body.data.skills[0]._id;
      assert.equal(created.body.data.completion.percentage, 55);
      assert.equal(Object.hasOwn(created.body.data.skills[0], 'studentProfile'), false);

      const duplicate = await request(baseUrl, '/profile/skills', {
        method: 'POST',
        token: ownerToken,
        body: { name: 'JavaScript' },
      });
      assert.equal(duplicate.response.status, 409);

      const invalidSkill = await request(baseUrl, '/profile/skills', {
        method: 'POST',
        token: ownerToken,
        body: { name: 'Rust', category: 'unrecognized' },
      });
      assert.equal(invalidSkill.response.status, 400);

      const updated = await request(baseUrl, `/profile/skills/${skillId}`, {
        method: 'PATCH',
        token: ownerToken,
        body: { proficiency: 'advanced' },
      });
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.skills[0].name, 'JavaScript');
      assert.equal(updated.body.data.skills[0].proficiency, 'advanced');

      const otherStudentDelete = await request(
        baseUrl,
        `/profile/skills/${skillId}`,
        { method: 'DELETE', token: otherStudentToken },
      );
      assert.equal(otherStudentDelete.response.status, 404);

      const adminDelete = await request(baseUrl, `/profile/skills/${skillId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(adminDelete.response.status, 403);

      const deleted = await request(baseUrl, `/profile/skills/${skillId}`, {
        method: 'DELETE',
        token: ownerToken,
      });
      assert.equal(deleted.response.status, 200);
      assert.equal(deleted.body.data.skills.length, 0);
      assert.equal(deleted.body.data.completion.percentage, 40);
    });

    await t.test('certifications support CRUD, validation, duplicates, and ownership checks', async () => {
      const created = await request(baseUrl, '/profile/certifications', {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'Cloud Fundamentals',
          issuer: 'Example Academy',
          issueDate: '2025-01-01',
          expiryDate: '2027-01-01',
          credentialUrl: 'https://credentials.example.test/cert',
        },
      });
      assert.equal(created.response.status, 201);
      assert.equal(created.body.data.certifications.length, 1);
      certificationId = created.body.data.certifications[0]._id;
      assert.equal(created.body.data.completion.percentage, 50);
      assert.equal(Object.hasOwn(created.body.data.certifications[0], 'studentProfile'), false);

      const duplicate = await request(baseUrl, '/profile/certifications', {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'Cloud Fundamentals',
          issuer: 'Example Academy',
          issueDate: '2025-01-01',
          expiryDate: '2027-01-01',
          credentialUrl: 'https://credentials.example.test/cert',
        },
      });
      assert.equal(duplicate.response.status, 409);

      const invalidUrl = await request(baseUrl, '/profile/certifications', {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'Invalid Credential',
          issuer: 'Example Academy',
          issueDate: '2025-01-01',
          credentialUrl: 'invalid',
        },
      });
      assert.equal(invalidUrl.response.status, 400);

      const invalidExpiry = await request(
        baseUrl,
        `/profile/certifications/${certificationId}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: { expiryDate: '2024-01-01' },
        },
      );
      assert.equal(invalidExpiry.response.status, 400);

      const updated = await request(
        baseUrl,
        `/profile/certifications/${certificationId}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: { credentialId: 'CERT-TEST-1' },
        },
      );
      assert.equal(updated.response.status, 200);
      assert.equal(updated.body.data.certifications[0].name, 'Cloud Fundamentals');
      assert.equal(updated.body.data.certifications[0].credentialId, 'CERT-TEST-1');
      assert.equal(updated.body.data.completion.percentage, 50);

      const otherStudentUpdate = await request(
        baseUrl,
        `/profile/certifications/${certificationId}`,
        {
          method: 'PATCH',
          token: otherStudentToken,
          body: { credentialId: 'UNAUTHORIZED' },
        },
      );
      assert.equal(otherStudentUpdate.response.status, 404);

      const deleted = await request(
        baseUrl,
        `/profile/certifications/${certificationId}`,
        { method: 'DELETE', token: ownerToken },
      );
      assert.equal(deleted.response.status, 200);
      assert.equal(deleted.body.data.certifications.length, 0);
      assert.equal(deleted.body.data.completion.percentage, 40);
    });
  },
);
