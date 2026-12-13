import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLICATION_STATUSES,
  getAllowedStatusTransitions,
  getBulkStatusOptions,
} from '../src/utils/applicationStatus.js';

test('exposes only the approved next statuses and keeps terminal states closed', () => {
  assert.deepEqual(getAllowedStatusTransitions('pending'), [
    'under_review',
    'rejected',
    'withdrawn',
  ]);
  assert.deepEqual(getAllowedStatusTransitions('shortlisted'), [
    'interview_scheduled',
    'selected',
    'rejected',
    'withdrawn',
  ]);
  assert.deepEqual(getAllowedStatusTransitions('selected'), []);
  assert.deepEqual(getAllowedStatusTransitions('rejected'), []);
  assert.deepEqual(getAllowedStatusTransitions('withdrawn'), []);
  assert.deepEqual(getAllowedStatusTransitions('not-a-status'), []);
});

test('offers only bulk statuses valid for every selected application', () => {
  assert.deepEqual(
    getBulkStatusOptions([
      { status: 'pending' },
      { status: 'under_review' },
    ]),
    ['under_review', 'rejected', 'withdrawn'],
  );
});

test('allows an unchanged status for bulk no-op rows without opening terminal states', () => {
  assert.deepEqual(
    getBulkStatusOptions([
      { status: 'selected' },
      { status: 'selected' },
    ]),
    ['selected'],
  );
  assert.deepEqual(
    getBulkStatusOptions([
      { status: 'pending' },
      { status: 'selected' },
    ]),
    [],
  );
});

test('uses the existing application status names without introducing alternatives', () => {
  assert.deepEqual(APPLICATION_STATUSES, [
    'pending',
    'under_review',
    'shortlisted',
    'interview_scheduled',
    'selected',
    'rejected',
    'withdrawn',
  ]);
});
