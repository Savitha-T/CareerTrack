'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const app = require('../src/app');
const { maxPayload, parseLimit, configuredLimit } = require('../scripts/check-body-limit');

const LIMIT_BYTES = parseLimit(configuredLimit());
const MAX_PAYLOAD_BYTES = Buffer.byteLength(JSON.stringify(maxPayload()), 'utf8');

function listen() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve({ server, port: server.address().port }));
  });
}

async function postJson(port, path, body) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep raw text */ }
  return { status: res.status, json, text };
}

test('configured JSON body limit covers the largest validator-legal payload', () => {
  assert.ok(
    LIMIT_BYTES >= MAX_PAYLOAD_BYTES,
    `limit ${LIMIT_BYTES} bytes must be >= max validator-legal payload ${MAX_PAYLOAD_BYTES} bytes ` +
      `(was 20kb=20480 before the fix, which rejected legal payloads with 413)`
  );
  // The limit must still be a real bound, not effectively unlimited.
  assert.ok(LIMIT_BYTES <= 1024 * 1024, `limit ${LIMIT_BYTES} bytes should stay <= 1MB`);
});

test('validator-legal max-size payload is not rejected with 413 (regression: was 413 at 20kb)', async (t) => {
  const { server, port } = await listen();
  t.after(() => server.close());

  // Unauthenticated on purpose: reaching route validation/auth (401) proves
  // the body parser accepted the payload; a 413 here is the regression.
  const res = await postJson(port, '/api/admin/jobs', maxPayload());
  assert.notEqual(res.status, 413, `expected body parser to accept payload, got 413: ${res.text}`);
  assert.equal(res.status, 401, `expected 401 (past body parser, auth required), got ${res.status}: ${res.text}`);
});

test('a body far beyond the limit is still rejected with 413', async (t) => {
  const { server, port } = await listen();
  t.after(() => server.close());

  const bloated = { ...maxPayload(), description: 'x'.repeat(LIMIT_BYTES + 1024) };
  const res = await postJson(port, '/api/admin/jobs', bloated);
  assert.equal(res.status, 413, `expected 413 for oversize body, got ${res.status}: ${res.text}`);
});

test('a normal small payload still passes through the body parser', async (t) => {
  const { server, port } = await listen();
  t.after(() => server.close());

  const res = await postJson(port, '/api/auth/login', {});
  assert.equal(res.status, 400, `expected validation 400, got ${res.status}: ${res.text}`);
});
