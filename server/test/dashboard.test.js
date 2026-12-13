const assert = require('node:assert/strict');
const test = require('node:test');
const {
  APPLICATION_STATUSES,
  dateBucketStart,
  fillTrendBuckets,
  getPagination,
  getStatusCounts,
  summarizeApplicationCounts,
} = require('../src/services/dashboard.service');

test('dashboard application counts include every status and derive active progress', () => {
  const byStatus = getStatusCounts(APPLICATION_STATUSES, [
    { _id: 'pending', count: 2 },
    { _id: 'selected', count: 1 },
  ]);

  assert.equal(byStatus.length, APPLICATION_STATUSES.length);
  assert.deepEqual(
    byStatus.find((row) => row.status === 'under_review'),
    { status: 'under_review', count: 0 },
  );
  assert.deepEqual(summarizeApplicationCounts(byStatus), {
    total: 3,
    active: 2,
  });
});

test('dashboard trend buckets fill missing days and align weekly and monthly periods', () => {
  const from = new Date('2026-03-02T12:00:00.000Z');
  const to = new Date('2026-03-04T12:00:00.000Z');
  const daily = fillTrendBuckets(
    [{ _id: new Date('2026-03-02T00:00:00.000Z'), count: 2 }],
    from,
    to,
    'day',
  );

  assert.deepEqual(daily.map((bucket) => bucket.applications), [2, 0, 0]);
  assert.equal(
    dateBucketStart(new Date('2026-03-04T12:00:00.000Z'), 'week').toISOString(),
    '2026-03-02T00:00:00.000Z',
  );
  assert.equal(
    dateBucketStart(new Date('2026-03-04T12:00:00.000Z'), 'month').toISOString(),
    '2026-03-01T00:00:00.000Z',
  );
});

test('dashboard pagination defaults and reflects validated query values', () => {
  assert.deepEqual(getPagination(), { page: 1, limit: 5, skip: 0 });
  assert.deepEqual(getPagination({ page: 3, limit: 10 }), {
    page: 3,
    limit: 10,
    skip: 20,
  });
});
