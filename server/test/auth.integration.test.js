const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const dotenv = require('dotenv');

const envPath = path.resolve(__dirname, '../.env');
const envConfig = dotenv.config({ path: envPath, quiet: true });
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error(
    'MONGODB_TEST_URI is missing from server/.env. Configure a dedicated test database URI.',
  );
}

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { User } = require('../src/models');
const app = require('../src/app');

function databaseTarget(uri) {
  try {
    const parsed = new URL(uri);
    return `${parsed.hostname.toLowerCase()}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  } catch {
    throw new Error('MONGODB_TEST_URI must be a valid MongoDB connection URI.');
  }
}

function assertDedicatedTestDatabase(uri) {
  if (process.env.MONGODB_URI && databaseTarget(uri) === databaseTarget(process.env.MONGODB_URI)) {
    throw new Error(
      'MONGODB_TEST_URI must target a database different from MONGODB_URI.',
    );
  }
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

test(
  'authentication persistence and role integration',
  { skip: testUri ? false : 'Set MONGODB_TEST_URI to a separate test database.' },
  async (t) => {
    assertDedicatedTestDatabase(testUri);
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
    await User.init();

    const runId = randomUUID();
    const studentEmail = `student-${runId}@example.invalid`;
    const adminEmail = `admin-${runId}@example.invalid`;
    const studentPassword = 'valid-student-test-password';
    const adminPassword = 'valid-admin-test-password';
    let studentToken;
    let adminToken;
    let server;

    t.after(async () => {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      await User.deleteMany({ email: { $in: [studentEmail, adminEmail] } });
      await mongoose.disconnect();
    });

    const listeningServer = await startTestServer();
    server = listeningServer.server;
    const { baseUrl } = listeningServer;

    await t.test('student registration persists only a password hash', async () => {
      const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Integration Student',
          email: studentEmail,
          password: studentPassword,
        }),
      });
      const body = await response.json();

      assert.equal(response.status, 201);
      assert.equal(body.data.user.role, 'student');
      assert.equal(Object.hasOwn(body.data.user, 'password'), false);
      assert.equal(typeof body.data.token, 'string');

      const persistedUser = await User.findOne({ email: studentEmail }).select('+password');
      assert.ok(persistedUser);
      assert.notEqual(persistedUser.password, studentPassword);
      assert.equal(await bcrypt.compare(studentPassword, persistedUser.password), true);
    });

    await t.test('student login issues a token with student-only access', async () => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: studentEmail, password: studentPassword }),
      });
      const body = await response.json();

      assert.equal(response.status, 200);
      studentToken = body.data.token;

      const studentAccess = await fetch(`${baseUrl}/api/student/me`, {
        headers: { authorization: `Bearer ${studentToken}` },
      });
      const adminAccess = await fetch(`${baseUrl}/api/admin/me`, {
        headers: { authorization: `Bearer ${studentToken}` },
      });

      assert.equal(studentAccess.status, 200);
      assert.equal(adminAccess.status, 403);
    });

    await t.test('invalid credentials are rejected', async () => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: studentEmail,
          password: 'incorrect-student-password',
        }),
      });

      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        success: false,
        message: 'Invalid email or password.',
      });
    });

    await t.test('duplicate student email is rejected', async () => {
      const response = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Duplicate Student',
          email: studentEmail,
          password: studentPassword,
        }),
      });

      assert.equal(response.status, 409);
    });

    await t.test('admin registration is blocked and admin access is role-restricted', async () => {
      const attemptedAdminRegistration = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Attempted Admin',
          email: `attempt-${runId}@example.invalid`,
          password: 'valid-admin-test-password',
          role: 'admin',
        }),
      });
      assert.equal(attemptedAdminRegistration.status, 400);

      await User.create({
        name: 'Integration Administrator',
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 12),
        role: 'admin',
      });

      const studentUsingAdminLogin = await fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: studentEmail, password: studentPassword }),
      });
      assert.equal(studentUsingAdminLogin.status, 401);

      const adminLogin = await fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      const adminBody = await adminLogin.json();
      assert.equal(adminLogin.status, 200);
      adminToken = adminBody.data.token;

      const adminAccess = await fetch(`${baseUrl}/api/admin/me`, {
        headers: { authorization: `Bearer ${adminToken}` },
      });
      const studentAccess = await fetch(`${baseUrl}/api/student/me`, {
        headers: { authorization: `Bearer ${adminToken}` },
      });

      assert.equal(adminAccess.status, 200);
      assert.equal(studentAccess.status, 403);
    });

    assert.equal(typeof studentToken, 'string');
    assert.equal(typeof adminToken, 'string');
  },
);
