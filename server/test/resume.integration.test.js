const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const test = require('node:test');
const app = require('../src/app');
const { JWT_ALGORITHM } = require('../src/config/auth');
const { resolveStoragePath } = require('../src/config/resume-storage');
const { Application, Resume, StudentProfile, User } = require('../src/models');

const TEST_SECRET = 'resume-integration-test-secret-with-sufficient-length';
const envConfig = dotenv.config({
  path: path.resolve(__dirname, '../.env'),
  quiet: true,
});
const testUri = envConfig.parsed?.MONGODB_TEST_URI;

if (typeof testUri !== 'string' || !testUri.trim()) {
  throw new Error('MONGODB_TEST_URI must be configured for resume integration tests.');
}

function assertDedicatedTestDatabase(uri) {
  const parsed = new URL(uri);
  if (parsed.pathname.replace(/\/$/, '') !== '/careertrack_test') {
    throw new Error('Resume integration tests require careertrack_test.');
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

async function requestJson(baseUrl, route, { method = 'GET', token, body } = {}) {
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

async function uploadPdf(baseUrl, route, token, { filename = 'candidate.pdf', bytes = Buffer.from('%PDF-1.7\nCareerTrack test file\n%%EOF'), title, setAsPrimary } = {}) {
  const formData = new FormData();
  formData.append('file', new Blob([bytes], { type: 'application/pdf' }), filename);
  if (title !== undefined) formData.append('title', title);
  if (setAsPrimary !== undefined) formData.append('setAsPrimary', String(setAsPrimary));
  return fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: formData,
  });
}

test('resume APIs keep PDF files private, enforce ownership, and clean replaced/deleted files', async (t) => {
  const previousJwtSecret = process.env.JWT_SECRET;
  const previousStorageDir = process.env.RESUME_STORAGE_DIR;
  const runId = randomUUID();
  const storageDir = path.resolve(__dirname, '../../.runtime-cache/resume-test-storage', runId);
  const userIds = [];
  const profileIds = [];
  const resumeIds = [];
  let server;

  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        if (profileIds.length) {
          await Resume.deleteMany({ studentProfile: { $in: profileIds } });
          await StudentProfile.deleteMany({ _id: { $in: profileIds } });
        }
        if (userIds.length) {
          await Application.deleteMany({ student: { $in: userIds } });
          await User.deleteMany({ _id: { $in: userIds } });
        }
      }
    } finally {
      if (server) {
        await new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
      await fs.rm(storageDir, { recursive: true, force: true });
      if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousJwtSecret;
      if (previousStorageDir === undefined) delete process.env.RESUME_STORAGE_DIR;
      else process.env.RESUME_STORAGE_DIR = previousStorageDir;
    }
  });

  assertDedicatedTestDatabase(testUri);
  process.env.JWT_SECRET = TEST_SECRET;
  process.env.RESUME_STORAGE_DIR = storageDir;
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), StudentProfile.init(), Resume.init()]);

  const [admin, student, otherStudent] = await Promise.all([
    User.create({
      name: `Resume Admin ${runId.slice(0, 8)}`,
      email: `resume-admin-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'admin',
    }),
    User.create({
      name: `Resume Student ${runId.slice(0, 8)}`,
      email: `resume-student-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'student',
    }),
    User.create({
      name: `Other Resume Student ${runId.slice(0, 8)}`,
      email: `resume-other-${runId}@example.invalid`,
      password: 'hashed-test-password',
      role: 'student',
    }),
  ]);
  userIds.push(admin._id, student._id, otherStudent._id);
  const [profile, otherProfile] = await Promise.all([
    StudentProfile.create({ user: student._id }),
    StudentProfile.create({ user: otherStudent._id }),
  ]);
  profileIds.push(profile._id, otherProfile._id);

  const adminToken = makeToken(admin._id, 'admin');
  const studentToken = makeToken(student._id, 'student');
  const otherStudentToken = makeToken(otherStudent._id, 'student');
  const listeningServer = await startTestServer();
  server = listeningServer.server;

  const unauthenticated = await requestJson(listeningServer.baseUrl, '/api/student/resumes');
  const adminStudentAccess = await requestJson(listeningServer.baseUrl, '/api/student/resumes', { token: adminToken });
  assert.equal(unauthenticated.response.status, 401);
  assert.equal(adminStudentAccess.response.status, 403);

  const invalidPdfResponse = await uploadPdf(
    listeningServer.baseUrl,
    '/api/student/resumes',
    studentToken,
    { bytes: Buffer.from('not a PDF') },
  );
  assert.equal(invalidPdfResponse.status, 400);

  const firstUploadResponse = await uploadPdf(
    listeningServer.baseUrl,
    '/api/student/resumes',
    studentToken,
    { filename: 'first.pdf', title: 'First resume' },
  );
  assert.equal(firstUploadResponse.status, 201);
  const firstUpload = (await firstUploadResponse.json()).data.resume;
  resumeIds.push(firstUpload._id);
  assert.equal(firstUpload.isPrimary, true);
  assert.equal(firstUpload.downloadAvailable, true);
  assert.equal(Object.hasOwn(firstUpload, 'storageKey'), false);
  assert.equal(Object.hasOwn(firstUpload, 'fileUrl'), false);

  const firstDocument = await Resume.findById(firstUpload._id).select('+storageKey');
  const firstStorageKey = firstDocument.storageKey;
  assert.ok(await fs.stat(resolveStoragePath(firstStorageKey)));

  const secondUploadResponse = await uploadPdf(
    listeningServer.baseUrl,
    '/api/student/resumes',
    studentToken,
    { filename: 'second.pdf', title: 'Technical resume', setAsPrimary: true },
  );
  assert.equal(secondUploadResponse.status, 201);
  const secondUpload = (await secondUploadResponse.json()).data.resume;
  resumeIds.push(secondUpload._id);
  assert.equal(secondUpload.isPrimary, true);
  assert.equal(await Resume.countDocuments({ studentProfile: profile._id, isPrimary: true }), 1);

  const listResponse = await requestJson(listeningServer.baseUrl, '/api/student/resumes', { token: studentToken });
  assert.equal(listResponse.response.status, 200);
  assert.equal(listResponse.body.data.resumes.length, 2);
  assert.equal(JSON.stringify(listResponse.body).includes('storageKey'), false);
  assert.equal(JSON.stringify(listResponse.body).includes('fileUrl'), false);

  const foreignDownload = await requestJson(
    listeningServer.baseUrl,
    `/api/student/resumes/${secondUpload._id}/file`,
    { token: otherStudentToken },
  );
  assert.equal(foreignDownload.response.status, 404);

  const adminDownload = await fetch(
    `${listeningServer.baseUrl}/api/admin/students/${student._id}/resumes/${secondUpload._id}/file`,
    { headers: { authorization: `Bearer ${adminToken}` } },
  );
  if (adminDownload.status !== 200) {
    assert.fail(`Admin resume download returned ${adminDownload.status}: ${await adminDownload.text()}`);
  }
  assert.match(adminDownload.headers.get('content-type'), /application\/pdf/i);
  assert.equal((await adminDownload.arrayBuffer()).byteLength > 0, true);

  const replacedResponse = await fetch(
    `${listeningServer.baseUrl}/api/student/resumes/${firstUpload._id}/file`,
    {
      method: 'PATCH',
      headers: { authorization: `Bearer ${studentToken}` },
      body: (() => {
        const formData = new FormData();
        formData.append('file', new Blob([Buffer.from('%PDF-1.7\nReplacement\n%%EOF')], { type: 'application/pdf' }), 'replacement.pdf');
        formData.append('title', 'Updated resume');
        return formData;
      })(),
    },
  );
  assert.equal(replacedResponse.status, 200);
  const replacementData = (await replacedResponse.json()).data.resume;
  assert.equal(replacementData.title, 'Updated resume');
  assert.equal(replacementData.fileName, 'replacement.pdf');
  assert.equal(await fs.stat(resolveStoragePath(firstStorageKey)).then(() => true, () => false), false);

  const secondDocument = await Resume.findById(secondUpload._id).select('+storageKey');
  const secondStorageKey = secondDocument.storageKey;
  const deleteResponse = await requestJson(
    listeningServer.baseUrl,
    `/api/student/resumes/${secondUpload._id}`,
    { method: 'DELETE', token: studentToken },
  );
  assert.equal(deleteResponse.response.status, 200);
  assert.equal(await Resume.exists({ _id: secondUpload._id }), null);
  assert.equal(await fs.stat(resolveStoragePath(secondStorageKey)).then(() => true, () => false), false);
  assert.ok(await Resume.exists({ _id: firstUpload._id, isPrimary: true }));

  const legacyResume = await Resume.create({
    studentProfile: profile._id,
    title: 'Legacy external resume',
    fileName: 'legacy.pdf',
    fileUrl: 'https://files.example.invalid/legacy.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1200,
    isPrimary: false,
  });
  resumeIds.push(legacyResume._id);
  const legacyDownload = await requestJson(
    listeningServer.baseUrl,
    `/api/student/resumes/${legacyResume._id}/file`,
    { token: studentToken },
  );
  assert.equal(legacyDownload.response.status, 404);
  assert.equal(JSON.stringify(legacyDownload.body).includes('files.example.invalid'), false);

  const studentAdminAccess = await requestJson(
    listeningServer.baseUrl,
    `/api/admin/students/${student._id}`,
    { token: studentToken },
  );
  assert.equal(studentAdminAccess.response.status, 403);
});
