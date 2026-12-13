const assert = require('node:assert/strict');
const express = require('express');
const test = require('node:test');
const { createAuthRateLimiter } = require('../src/middleware/auth-rate-limit.middleware');

test('authentication rate limiting returns the standard API error shape after repeated failures', async (t) => {
  const app = express();
  app.post('/login', createAuthRateLimiter({ limit: 1, windowMs: 60_000 }), (_request, response) => {
    response.status(401).json({ success: false, message: 'Invalid credentials.' });
  });
  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(0, '127.0.0.1');
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const endpoint = `http://127.0.0.1:${server.address().port}/login`;
  const first = await fetch(endpoint, { method: 'POST' });
  const second = await fetch(endpoint, { method: 'POST' });
  const secondBody = await second.json();

  assert.equal(first.status, 401);
  assert.equal(second.status, 429);
  assert.deepEqual(Object.keys(secondBody).sort(), ['message', 'success']);
  assert.equal(secondBody.success, false);
  assert.match(secondBody.message, /Too many unsuccessful authentication attempts/);
});
