const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const test = require('node:test');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const {
  createRequireAuth,
} = require('../src/middleware/auth.middleware');
const { authorizeRoles } = require('../src/middleware/authorize.middleware');
const { User } = require('../src/models');
const {
  hashPassword,
  toPublicUser,
  verifyPassword,
} = require('../src/services/auth.service');

const TEST_SECRET = 'test-secret-with-at-least-32-characters';
const TEST_USER_ID = '507f1f77bcf86cd799439011';
const TEST_ADMIN_ID = '507f1f77bcf86cd799439012';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function invokeMiddleware(middleware, authorization, auth) {
  const req = {
    auth,
    get(header) {
      return header.toLowerCase() === 'authorization' ? authorization : undefined;
    },
  };
  const res = makeResponse();
  let nextCalled = false;
  let nextError;

  await middleware(req, res, (error) => {
    nextError = error;
    nextCalled = !error;
  });

  if (nextError) {
    throw nextError;
  }

  return { req, res, nextCalled };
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

function makeUserModel(user) {
  return {
    findById(id) {
      assert.equal(id, TEST_USER_ID);
      return {
        select(fields) {
          assert.equal(fields, '_id name email role isActive createdAt');
          return Promise.resolve(user);
        },
      };
    },
  };
}

function makeToken(overrides = {}) {
  return jwt.sign(
    { role: 'student', ...overrides },
    TEST_SECRET,
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: '1h',
      subject: TEST_USER_ID,
    },
  );
}

test('password hashing verifies passwords without storing the original value', async () => {
  const password = 'valid-test-password';
  const passwordHash = await hashPassword(password);

  assert.notEqual(passwordHash, password);
  assert.equal(await verifyPassword(password, passwordHash), true);
  assert.equal(await verifyPassword('incorrect-test-password', passwordHash), false);
});

test('password hashing rejects inputs outside bcrypt byte limits', async () => {
  await assert.rejects(hashPassword('short'), /8 and 72 UTF-8 bytes/);
  await assert.rejects(hashPassword('x'.repeat(73)), /8 and 72 UTF-8 bytes/);
});

test('public user serialization never includes the password hash', () => {
  const user = toPublicUser({
    _id: TEST_USER_ID,
    name: 'Test Student',
    email: 'student@example.test',
    role: 'student',
    password: 'must-not-be-returned',
  });

  assert.deepEqual(user, {
    id: TEST_USER_ID,
    name: 'Test Student',
    email: 'student@example.test',
    role: 'student',
    createdAt: undefined,
  });
  assert.equal(Object.hasOwn(user, 'password'), false);
});

test('public registration rejects role assignment without contacting MongoDB', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Attempted Admin',
        email: 'attempted-admin@example.test',
        password: 'valid-test-password',
        role: 'admin',
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.errors.some((error) => error.field === 'role'), true);
  });
});

test('admin registration route is not publicly available', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/admin/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 404);
  });
});

test('invalid login input uses the shared validation error shape', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: 'valid-test-password' }),
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Validation failed.');
    assert.ok(Array.isArray(body.errors));
  });
});

test('authentication middleware rejects missing and invalid bearer tokens', async () => {
  const requireAuth = createRequireAuth({
    userModel: makeUserModel(null),
    secretProvider: () => TEST_SECRET,
  });

  const missing = await invokeMiddleware(requireAuth);
  const invalid = await invokeMiddleware(requireAuth, 'Bearer not-a-token');

  assert.equal(missing.res.statusCode, 401);
  assert.equal(invalid.res.statusCode, 401);
});

test('authentication middleware loads a safe active user from a valid token', async () => {
  const user = {
    _id: TEST_USER_ID,
    name: 'Test Student',
    email: 'student@example.test',
    role: 'student',
    isActive: true,
    password: 'must-not-be-attached',
  };
  const requireAuth = createRequireAuth({
    userModel: makeUserModel(user),
    secretProvider: () => TEST_SECRET,
  });

  const result = await invokeMiddleware(requireAuth, `Bearer ${makeToken()}`);

  assert.equal(result.nextCalled, true);
  assert.deepEqual(result.req.auth, {
    id: TEST_USER_ID,
    name: 'Test Student',
    email: 'student@example.test',
    role: 'student',
    createdAt: undefined,
  });
  assert.equal(Object.hasOwn(result.req.auth, 'password'), false);
});

test('authentication middleware rejects inactive users and expired tokens', async () => {
  const requireAuth = createRequireAuth({
    userModel: makeUserModel({
      _id: TEST_USER_ID,
      name: 'Inactive Student',
      email: 'inactive@example.test',
      role: 'student',
      isActive: false,
    }),
    secretProvider: () => TEST_SECRET,
  });
  const expiredToken = jwt.sign(
    { role: 'student' },
    TEST_SECRET,
    { algorithm: JWT_ALGORITHM, expiresIn: -1, subject: TEST_USER_ID },
  );

  const inactive = await invokeMiddleware(requireAuth, `Bearer ${makeToken()}`);
  const expired = await invokeMiddleware(requireAuth, `Bearer ${expiredToken}`);

  assert.equal(inactive.res.statusCode, 401);
  assert.equal(expired.res.statusCode, 401);
});

test('role authorization allows the matching role and rejects other roles', async () => {
  const adminOnly = authorizeRoles('admin');
  const studentOnly = authorizeRoles('student');
  const adminAllowed = await invokeMiddleware(adminOnly, undefined, { role: 'admin' });
  const studentBlockedFromAdmin = await invokeMiddleware(adminOnly, undefined, {
    role: 'student',
  });
  const studentAllowed = await invokeMiddleware(studentOnly, undefined, {
    role: 'student',
  });
  const adminBlockedFromStudent = await invokeMiddleware(studentOnly, undefined, {
    role: 'admin',
  });

  assert.equal(adminAllowed.nextCalled, true);
  assert.equal(studentBlockedFromAdmin.res.statusCode, 403);
  assert.equal(studentAllowed.nextCalled, true);
  assert.equal(adminBlockedFromStudent.res.statusCode, 403);
});

test('mounted student and admin routes enforce their respective roles', async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = TEST_SECRET;
  User.findById = (id) => ({
    select() {
      const users = {
        [TEST_USER_ID]: {
          _id: TEST_USER_ID,
          name: 'Test Student',
          email: 'student@example.test',
          role: 'student',
          isActive: true,
        },
        [TEST_ADMIN_ID]: {
          _id: TEST_ADMIN_ID,
          name: 'Test Admin',
          email: 'admin@example.test',
          role: 'admin',
          isActive: true,
        },
      };
      return Promise.resolve(users[id] || null);
    },
  });

  try {
    await withServer(async (baseUrl) => {
      const studentToken = makeToken();
      const adminToken = jwt.sign(
        { role: 'admin' },
        TEST_SECRET,
        {
          algorithm: JWT_ALGORITHM,
          expiresIn: '1h',
          subject: TEST_ADMIN_ID,
        },
      );
      const studentEndpoint = `${baseUrl}/api/student/me`;
      const adminEndpoint = `${baseUrl}/api/admin/me`;

      const studentAllowed = await fetch(studentEndpoint, {
        headers: { authorization: `Bearer ${studentToken}` },
      });
      const studentDenied = await fetch(adminEndpoint, {
        headers: { authorization: `Bearer ${studentToken}` },
      });
      const adminAllowed = await fetch(adminEndpoint, {
        headers: { authorization: `Bearer ${adminToken}` },
      });
      const adminDenied = await fetch(studentEndpoint, {
        headers: { authorization: `Bearer ${adminToken}` },
      });

      assert.equal(studentAllowed.status, 200);
      assert.equal(studentDenied.status, 403);
      assert.equal(adminAllowed.status, 200);
      assert.equal(adminDenied.status, 403);
    });
  } finally {
    User.findById = originalFindById;
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  }
});
