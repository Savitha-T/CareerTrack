const assert = require('node:assert/strict');
const test = require('node:test');
const {
  backfillUserSearchName,
  resolveTestUri,
} = require('../scripts/backfill-user-search-name');

const testUri = 'mongodb://127.0.0.1:27017/careertrack_test';
const validEnv = {
  USER_SEARCH_BACKFILL_TARGET: 'test',
  CONFIRM_USER_SEARCH_BACKFILL: 'true',
  MONGODB_TEST_URI: testUri,
  MONGODB_URI: 'mongodb://127.0.0.1:27017/careertrack',
};

function createMockUserModel(users) {
  let bulkWriteCount = 0;
  const model = {
    find(filter) {
      assert.deepEqual(filter, {});
      return {
        select(fields) {
          assert.equal(fields, '_id name +nameSearch');
          return this;
        },
        lean() {
          return this;
        },
        cursor() {
          return {
            async *[Symbol.asyncIterator]() {
              for (const user of users) {
                yield user;
              }
            },
          };
        },
      };
    },
    async bulkWrite(operations, options) {
      bulkWriteCount += 1;
      assert.deepEqual(options, { ordered: false, timestamps: false });

      let modifiedCount = 0;
      for (const operation of operations) {
        const { filter, update } = operation.updateOne;
        const user = users.find((candidate) => (
          candidate._id === filter._id &&
          candidate.name === filter.name &&
          candidate.nameSearch !== filter.nameSearch.$ne
        ));
        if (user) {
          assert.deepEqual(Object.keys(update.$set), ['nameSearch']);
          user.nameSearch = update.$set.nameSearch;
          modifiedCount += 1;
        }
      }

      return { modifiedCount };
    },
    get bulkWriteCount() {
      return bulkWriteCount;
    },
  };
  return model;
}

test('backfill requires explicit test target and confirmation', () => {
  assert.throws(
    () => resolveTestUri({ ...validEnv, USER_SEARCH_BACKFILL_TARGET: undefined }),
    /USER_SEARCH_BACKFILL_TARGET=test/,
  );
  assert.throws(
    () => resolveTestUri({ ...validEnv, CONFIRM_USER_SEARCH_BACKFILL: undefined }),
    /CONFIRM_USER_SEARCH_BACKFILL=true/,
  );
  assert.throws(
    () => resolveTestUri({ ...validEnv, MONGODB_TEST_URI: undefined }),
    /MONGODB_TEST_URI must be configured/,
  );
});

test('backfill rejects unexpected and production-equivalent database targets', () => {
  assert.throws(
    () => resolveTestUri({
      ...validEnv,
      MONGODB_TEST_URI: 'mongodb://127.0.0.1:27017/careertrack',
    }),
    /must be the careertrack_test database/,
  );
  assert.throws(
    () => resolveTestUri({ ...validEnv, MONGODB_URI: testUri }),
    /must differ from MONGODB_URI/,
  );
  assert.throws(
    () => resolveTestUri({
      ...validEnv,
      MONGODB_TEST_URI: 'https://127.0.0.1/careertrack_test',
    }),
    /must use a MongoDB connection URI/,
  );
});

test('a connected database-name mismatch is rejected before reading or writing users', async () => {
  let findCalled = false;
  let bulkWriteCalled = false;
  const userModel = {
    find() {
      findCalled = true;
      throw new Error('User query must not start.');
    },
    bulkWrite() {
      bulkWriteCalled = true;
    },
  };

  await assert.rejects(
    backfillUserSearchName({
      env: validEnv,
      connect: async () => ({ name: 'careertrack' }),
      userModel,
    }),
    /Connected database is not careertrack_test/,
  );
  assert.equal(findCalled, false);
  assert.equal(bulkWriteCalled, false);
});

test('backfill changes only nameSearch, preserves updatedAt, and is safe to rerun', async () => {
  const updatedAt = new Date('2026-01-01T00:00:00.000Z');
  const users = [
    {
      _id: 'student-1',
      name: 'Alice Student',
      nameSearch: undefined,
      updatedAt,
      email: 'alice@example.invalid',
    },
    {
      _id: 'admin-1',
      name: 'Bob Admin',
      nameSearch: 'bob admin',
      updatedAt,
      email: 'bob@example.invalid',
    },
  ];
  const userModel = createMockUserModel(users);
  const connect = async (uri) => {
    assert.equal(uri, testUri);
    return { name: 'careertrack_test' };
  };

  assert.equal(
    await backfillUserSearchName({ env: validEnv, connect, userModel }),
    1,
  );
  assert.equal(users[0].nameSearch, 'alice student');
  assert.equal(users[0].updatedAt, updatedAt);
  assert.equal(users[0].email, 'alice@example.invalid');
  assert.equal(users[1].nameSearch, 'bob admin');
  assert.equal(userModel.bulkWriteCount, 1);

  assert.equal(
    await backfillUserSearchName({ env: validEnv, connect, userModel }),
    0,
  );
  assert.equal(userModel.bulkWriteCount, 1);
  assert.equal(users[0].updatedAt, updatedAt);
});
