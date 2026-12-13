'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  clampNotificationTitle,
  NOTIFICATION_TITLE_MAX_LENGTH,
} = require('../src/services/notification-outbox.service');
const { NotificationOutbox, Notification } = require('../src/models');

const MAX = NOTIFICATION_TITLE_MAX_LENGTH; // 180 — mirrors both models' maxlength.

function composedTitle(kind, opportunityTitle) {
  // Mirrors opportunity.controller.js publish enqueue exactly.
  return `New ${kind} opportunity: ${opportunityTitle}`;
}

test('clamp leaves short titles untouched', () => {
  assert.equal(clampNotificationTitle('Hello'), 'Hello');
  const exactly = 'x'.repeat(MAX);
  assert.equal(clampNotificationTitle(exactly), exactly);
  assert.equal(clampNotificationTitle('  padded  '), 'padded');
});

test('clamp truncates long titles to the cap with an ellipsis', () => {
  const out = clampNotificationTitle('x'.repeat(MAX + 50));
  assert.equal(out.length, MAX);
  assert.ok(out.endsWith('...'), `expected ellipsis suffix, got: ${out.slice(-10)}`);
});

test('clamp handles degenerate max lengths', () => {
  assert.equal(clampNotificationTitle('abcdef', 3), 'abc');
  assert.equal(clampNotificationTitle('abcdef', 2), 'ab');
  assert.equal(clampNotificationTitle(''), '');
  assert.equal(clampNotificationTitle(undefined), '');
  assert.equal(clampNotificationTitle(null), '');
});

test('publish-composed titles for max-length opportunity titles fit the outbox cap (regression)', () => {
  // Opportunity titles may be 160 chars; composed publish titles were
  // 181 (job) / 188 (internship), exceeding the 180-char model cap and
  // rolling back the publish transaction.
  for (const kind of ['job', 'internship']) {
    const composed = composedTitle(kind, 'T'.repeat(160));
    assert.ok(composed.length > MAX, `precondition: composed ${kind} title ${composed.length} > cap ${MAX}`);
    const clamped = clampNotificationTitle(composed);
    assert.ok(clamped.length <= MAX, `${kind} clamped length ${clamped.length} <= ${MAX}`);
    assert.ok(clamped.startsWith(`New ${kind} opportunity:`), `${kind} keeps its prefix`);
  }
});

test('clamped titles validate against the NotificationOutbox and Notification models', async () => {
  const recipient = '507f1f77bcf86cd799439011';
  for (const kind of ['job', 'internship']) {
    const title = clampNotificationTitle(composedTitle(kind, 'T'.repeat(160)));

    const outbox = new NotificationOutbox({
      eventKey: `opportunity:${kind}:507f1f77bcf86cd799439011:published:test-${kind}`,
      type: 'opportunity_published',
      audience: 'students',
      title,
      message: 'A test company published a new opportunity.',
      relatedEntityType: kind,
      relatedEntityId: recipient,
    });
    const outboxError = outbox.validateSync();
    assert.equal(outboxError, undefined, `outbox ${kind} validation: ${outboxError?.message}`);

    const notification = new Notification({
      recipient,
      eventKey: outbox.eventKey,
      type: 'opportunity_published',
      title: outbox.title,
      message: outbox.message,
      relatedEntityType: kind,
      relatedEntityId: recipient,
    });
    const notificationError = notification.validateSync();
    assert.equal(notificationError, undefined, `notification ${kind} validation: ${notificationError?.message}`);
  }
});
