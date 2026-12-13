const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const { Application } = require('../src/models');
const {
  APPLICATION_STATUS_TRANSITIONS,
  isStatusTransitionAllowed,
  isTransactionUnsupportedError,
} = require('../src/services/application-status.service');
const {
  buildApplicationFilter,
  serializeApplication,
} = require('../src/services/application.service');
const {
  APPLICATION_STATUSES,
} = require('../src/validators/application.validators');

const objectId = () => new mongoose.Types.ObjectId();

test('application API uses the existing status enum and history schema', async () => {
  const expectedStatuses = [
    'pending',
    'under_review',
    'shortlisted',
    'interview_scheduled',
    'selected',
    'rejected',
    'withdrawn',
  ];
  assert.deepEqual(APPLICATION_STATUSES, expectedStatuses);
  assert.deepEqual(Application.schema.path('status').enumValues, expectedStatuses);
  assert.equal(Application.schema.path('coverLetter').options.maxlength, 5000);

  const studentId = objectId();
  const application = new Application({
    student: studentId,
    opportunityType: 'job',
    job: objectId(),
    coverLetter: 'I am interested in this role.',
  });
  application.statusHistory.push({
    status: application.status,
    changedBy: studentId,
    note: 'Initial application',
  });
  await application.validate();

  assert.equal(application.status, 'pending');
  assert.equal(application.statusHistory[0].status, 'pending');
  assert.equal(application.statusHistory[0].changedBy.toString(), studentId.toString());
  assert.ok(application.statusHistory[0].changedAt instanceof Date);
});

test('application filters are scoped by the caller and ignore unapproved filters', () => {
  const studentId = objectId();
  const filter = buildApplicationFilter(
    {
      status: 'shortlisted',
      opportunityType: 'internship',
      student: objectId().toString(),
    },
    { studentId },
  );

  assert.deepEqual(filter, {
    student: studentId,
    status: 'shortlisted',
    opportunityType: 'internship',
  });
});

test('student application serialization omits the student reference', () => {
  const application = new Application({
    student: objectId(),
    opportunityType: 'internship',
    internship: objectId(),
  });

  const serialized = serializeApplication(application);
  assert.equal(Object.hasOwn(serialized, 'student'), false);
  assert.equal(serialized.status, 'pending');
});

test('admin status transitions match the approved graph and existing enum', () => {
  assert.deepEqual(
    Object.keys(APPLICATION_STATUS_TRANSITIONS),
    Application.schema.path('status').enumValues,
  );
  assert.deepEqual(APPLICATION_STATUS_TRANSITIONS, {
    pending: ['under_review', 'rejected', 'withdrawn'],
    under_review: ['shortlisted', 'interview_scheduled', 'rejected', 'withdrawn'],
    shortlisted: ['interview_scheduled', 'selected', 'rejected', 'withdrawn'],
    interview_scheduled: ['selected', 'rejected', 'withdrawn'],
    selected: [],
    rejected: [],
    withdrawn: [],
  });
  assert.equal(isStatusTransitionAllowed('pending', 'under_review'), true);
  assert.equal(isStatusTransitionAllowed('pending', 'selected'), false);
  assert.equal(isStatusTransitionAllowed('selected', 'rejected'), false);
});

test('transaction capability errors are distinguished from ordinary failures', () => {
  assert.equal(isTransactionUnsupportedError({
    code: 20,
    message: 'Transaction numbers are only allowed on a replica set member or mongos',
  }), true);
  assert.equal(isTransactionUnsupportedError({
    code: 11000,
    message: 'Duplicate key',
  }), false);
});

test('application review notes require a bounded non-empty note and actor', async () => {
  const { ApplicationReviewNote } = require('../src/models');
  const valid = new ApplicationReviewNote({
    application: objectId(),
    author: objectId(),
    note: 'Reviewed application.',
  });
  await valid.validate();

  const invalid = new ApplicationReviewNote({
    application: objectId(),
    author: objectId(),
    note: ' ',
  });
  await assert.rejects(invalid.validate(), (error) => {
    assert.ok(error.errors.note);
    return true;
  });
});
