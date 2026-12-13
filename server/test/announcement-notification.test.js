const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const {
  Announcement,
  Notification,
  NotificationOutbox,
} = require('../src/models');
const {
  notificationFromEvent,
  retryDelay,
} = require('../src/workers/notification-outbox.worker');
const {
  serializeNotification,
} = require('../src/services/notification.service');

const objectId = () => new mongoose.Types.ObjectId();

test('announcement schema retains categories, audiences, lifecycle, expiry, and query indexes', async () => {
  assert.deepEqual(Announcement.schema.path('category').enumValues, [
    'general',
    'placement',
    'event',
    'deadline',
  ]);
  assert.deepEqual(Announcement.schema.path('targetAudience').enumValues, [
    'all',
    'students',
  ]);
  assert.deepEqual(Announcement.schema.path('status').enumValues, [
    'draft',
    'published',
    'archived',
  ]);
  assert.ok(Announcement.schema.indexes().some(([fields]) => (
    fields.status === 1 &&
    fields.targetAudience === 1 &&
    fields.publishedAt === -1
  )));

  const valid = new Announcement({
    title: 'Placement event',
    content: 'Registration is now open.',
    status: 'published',
    publishedAt: new Date('2030-01-01T00:00:00Z'),
    expiresAt: new Date('2030-02-01T00:00:00Z'),
    createdBy: objectId(),
  });
  await valid.validate();

  const missingPublishedAt = new Announcement({
    title: 'Unpublished timestamp',
    content: 'Announcement content.',
    status: 'published',
    createdBy: objectId(),
  });
  await assert.rejects(missingPublishedAt.validate(), (error) => {
    assert.ok(error.errors.publishedAt);
    return true;
  });

  const expiredBeforePublication = new Announcement({
    title: 'Invalid expiry',
    content: 'Announcement content.',
    status: 'published',
    publishedAt: new Date('2030-02-01T00:00:00Z'),
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    createdBy: objectId(),
  });
  await assert.rejects(expiredBeforePublication.validate(), (error) => {
    assert.ok(error.errors.expiresAt);
    return true;
  });
});

test('notification and outbox models have recipient deduplication and delivery indexes', async () => {
  const indexes = Notification.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => (
    fields.recipient === 1 &&
    fields.eventKey === 1 &&
    options.unique === true
  )));
  assert.ok(indexes.some(([fields]) => (
    fields.recipient === 1 &&
    fields.readAt === 1 &&
    fields.createdAt === -1
  )));
  assert.ok(indexes.some(([fields]) => (
    fields.recipient === 1 &&
    fields.readAt === undefined &&
    fields.createdAt === -1 &&
    fields._id === -1
  )));
  assert.ok(NotificationOutbox.schema.indexes().some(([fields, options]) => (
    fields.eventKey === 1 &&
    options.unique === true
  )));
  assert.ok(NotificationOutbox.schema.indexes().some(([fields]) => (
    fields.status === 1 &&
    fields.nextAttemptAt === 1
  )));

  const invalidOutbox = new NotificationOutbox({
    eventKey: 'invalid-target',
    type: 'application_status_changed',
    title: 'Status changed',
    message: 'Your status changed.',
    relatedEntityType: 'application',
    relatedEntityId: objectId(),
  });
  await assert.rejects(invalidOutbox.validate(), (error) => {
    assert.ok(error.errors.recipient);
    return true;
  });
});

test('notification serialization omits recipient and internal idempotency key', () => {
  const notification = new Notification({
    recipient: objectId(),
    eventKey: 'private-idempotency-key',
    type: 'interview_result',
    title: 'Interview result available',
    message: 'Your interview result is passed.',
    relatedEntityType: 'interview',
    relatedEntityId: objectId(),
  });

  const result = serializeNotification(notification);
  assert.equal(Object.hasOwn(result, 'recipient'), false);
  assert.equal(Object.hasOwn(result, 'eventKey'), false);
  assert.equal(Object.hasOwn(result, '__v'), false);
});

test('outbox delivery records are recipient-scoped and retries use capped backoff', () => {
  const recipient = objectId();
  const event = {
    createdAt: new Date('2030-01-01T00:00:00Z'),
    eventKey: 'event-1',
    type: 'opportunity_published',
    title: 'New job',
    message: 'A new job is available.',
    relatedEntityType: 'job',
    relatedEntityId: objectId(),
  };
  assert.deepEqual(notificationFromEvent(event, recipient), {
    recipient,
    eventKey: 'event-1',
    type: 'opportunity_published',
    title: 'New job',
    message: 'A new job is available.',
    relatedEntityType: 'job',
    relatedEntityId: event.relatedEntityId,
    createdAt: event.createdAt,
    updatedAt: event.createdAt,
  });
  assert.equal(retryDelay(1), 1000);
  assert.equal(retryDelay(4), 8000);
  assert.equal(retryDelay(30), 60 * 60 * 1000);
});
