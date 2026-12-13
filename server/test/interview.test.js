const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const { Interview } = require('../src/models');
const { serializeInterview } = require('../src/services/interview.service');

const objectId = () => new mongoose.Types.ObjectId();

function makeInterview(overrides = {}) {
  return new Interview({
    application: objectId(),
    round: 1,
    type: 'technical',
    scheduledAt: new Date('2030-01-01T10:00:00.000Z'),
    format: 'online',
    meetingUrl: 'https://meet.example.test/phase9',
    scheduledBy: objectId(),
    ...overrides,
  });
}

test('interview schema retains its rounds, formats, outcomes, and query indexes', () => {
  assert.deepEqual(Interview.schema.path('type').enumValues, [
    'screening',
    'technical',
    'hr',
    'assessment',
    'other',
  ]);
  assert.deepEqual(Interview.schema.path('format').enumValues, [
    'online',
    'in_person',
    'phone',
  ]);
  assert.deepEqual(Interview.schema.path('result').enumValues, [
    'pending',
    'passed',
    'failed',
    'no_show',
  ]);

  const indexes = Interview.schema.indexes();
  assert.ok(indexes.some(([fields, options]) => (
    fields.application === 1 &&
    fields.round === 1 &&
    options.unique === true
  )));
  assert.ok(indexes.some(([fields]) => (
    fields.application === 1 &&
    fields.scheduledAt === 1 &&
    fields._id === 1
  )));
});

test('online and in-person interviews require their meeting destination', async () => {
  const validOnline = makeInterview();
  await validOnline.validate();

  const missingOnlineUrl = makeInterview({ meetingUrl: undefined });
  await assert.rejects(missingOnlineUrl.validate(), (error) => {
    assert.ok(error.errors.meetingUrl);
    return true;
  });

  const missingLocation = makeInterview({
    format: 'in_person',
    meetingUrl: undefined,
  });
  await assert.rejects(missingLocation.validate(), (error) => {
    assert.ok(error.errors.location);
    return true;
  });

  const validPhone = makeInterview({
    format: 'phone',
    meetingUrl: undefined,
    meetingDetails: 'Call the candidate at the agreed time.',
  });
  await validPhone.validate();
});

test('interview status, outcome, and audit metadata remain consistent', async () => {
  const completed = makeInterview({
    status: 'completed',
    result: 'passed',
    resultRecordedBy: objectId(),
    resultRecordedAt: new Date('2030-01-01T11:00:00.000Z'),
    score: 88,
    feedback: 'Strong technical fundamentals.',
  });
  await completed.validate();

  const scheduledWithOutcome = makeInterview({
    result: 'passed',
    resultRecordedBy: objectId(),
    resultRecordedAt: new Date(),
  });
  await assert.rejects(scheduledWithOutcome.validate(), (error) => {
    assert.ok(error.errors.result);
    return true;
  });

  const completedWithoutOutcome = makeInterview({ status: 'completed' });
  await assert.rejects(completedWithoutOutcome.validate(), (error) => {
    assert.ok(error.errors.result);
    return true;
  });

  const cancelledWithoutActor = makeInterview({ status: 'cancelled' });
  await assert.rejects(cancelledWithoutActor.validate(), (error) => {
    assert.ok(error.errors.cancelledBy);
    return true;
  });
});

test('student interview serialization omits admin actor fields and review-note data', () => {
  const applicationId = objectId();
  const serialized = serializeInterview({
    _id: objectId(),
    application: applicationId,
    round: 1,
    type: 'hr',
    scheduledBy: objectId(),
    updatedBy: objectId(),
    resultRecordedBy: objectId(),
    cancelledBy: objectId(),
    result: 'passed',
    feedback: 'Clear communication.',
    score: 90,
    reviewNotes: ['must not be included'],
  }, {
    _id: applicationId,
    status: 'interview_scheduled',
    opportunityType: 'job',
  });

  assert.equal(serialized.application._id, applicationId);
  assert.equal(serialized.result, 'passed');
  assert.equal(serialized.feedback, 'Clear communication.');
  assert.equal(Object.hasOwn(serialized, 'scheduledBy'), false);
  assert.equal(Object.hasOwn(serialized, 'resultRecordedBy'), false);
  assert.equal(Object.hasOwn(serialized, 'reviewNotes'), false);
});
