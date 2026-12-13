const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('../src/app');
const {
  connectDatabase,
  formatDatabaseError,
} = require('../src/config/database');

async function withServer(run) {
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });

  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('database connection requires an explicit MongoDB URI', async () => {
  await assert.rejects(
    connectDatabase(''),
    /MONGODB_URI must be configured before starting the server\./,
  );
});

test('database connection errors redact MongoDB connection strings', () => {
  const error = new Error(
    'Connection failed for mongodb+srv://sample-user:sample-password@cluster.example.test/careertrack',
  );

  assert.equal(
    formatDatabaseError(error),
    'Connection failed for [MongoDB connection string redacted]',
  );
});

test('health endpoint reports that the API is alive', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, {
      success: true,
      data: { status: 'ok', service: 'careertrack-api' },
    });
  });
});

test('readiness endpoint reports an unavailable database as not ready', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ready`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.data.status, 'not_ready');
    assert.equal(body.data.database, 'disconnected');
  });
});

test('unknown routes return a structured 404 response', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/not-implemented`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, { success: false, message: 'Route not found.' });
  });
});

test('malformed JSON receives a client error response', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/example`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.deepEqual(body, {
      success: false,
      message: 'Invalid JSON request body.',
    });
  });
});
