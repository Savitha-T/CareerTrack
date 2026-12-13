const path = require('node:path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { connectDatabase, formatDatabaseError } = require('../src/config/database');
const { User } = require('../src/models');

const TEST_DATABASE_NAME = 'careertrack_test';
const envPath = path.resolve(__dirname, '../.env');

function loadEnvironment() {
  const result = dotenv.config({ path: envPath, quiet: true });
  if (result.error) {
    throw new Error('Unable to load the server environment file.');
  }
  const parsed = result.parsed || {};
  return {
    ...parsed,
    MONGODB_URI: process.env.MONGODB_URI || parsed.MONGODB_URI,
  };
}

function getDatabaseTarget(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error('A configured MongoDB target is not a valid connection URI.');
  }
  if (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') {
    throw new Error('A configured target must use a MongoDB connection URI.');
  }

  const databasePath = parsed.pathname.replace(/\/+$/, '');
  return {
    databaseName: databasePath.slice(1),
    identity: `${parsed.hostname.toLowerCase()}${databasePath}`,
  };
}

function resolveTestUri(env) {
  if (env.USER_SEARCH_BACKFILL_TARGET !== 'test') {
    throw new Error(
      'Set USER_SEARCH_BACKFILL_TARGET=test to select the permitted backfill target.',
    );
  }
  if (env.CONFIRM_USER_SEARCH_BACKFILL !== 'true') {
    throw new Error(
      'Set CONFIRM_USER_SEARCH_BACKFILL=true to run the user search-name backfill.',
    );
  }
  if (typeof env.MONGODB_TEST_URI !== 'string' || !env.MONGODB_TEST_URI.trim()) {
    throw new Error('MONGODB_TEST_URI must be configured for test mode.');
  }

  const target = getDatabaseTarget(env.MONGODB_TEST_URI);
  if (target.databaseName !== TEST_DATABASE_NAME) {
    throw new Error('The backfill target must be the careertrack_test database.');
  }

  if (env.MONGODB_URI) {
    const productionTarget = getDatabaseTarget(env.MONGODB_URI);
    if (target.identity === productionTarget.identity) {
      throw new Error('The backfill target must differ from MONGODB_URI.');
    }
  }

  return env.MONGODB_TEST_URI;
}

async function backfillUserSearchName({
  env = loadEnvironment(),
  connect = connectDatabase,
  userModel = User,
} = {}) {
  const testUri = resolveTestUri(env);
  const connection = await connect(testUri);
  if (connection?.name !== TEST_DATABASE_NAME) {
    throw new Error('Connected database is not careertrack_test; no user records were changed.');
  }

  const cursor = userModel.find({})
    .select('_id name +nameSearch')
    .lean()
    .cursor({ batchSize: 500 });
  let operations = [];
  let updated = 0;

  for await (const user of cursor) {
    const nameSearch = user.name.trim().toLowerCase();
    if (user.nameSearch === nameSearch) {
      continue;
    }

    operations.push({
      updateOne: {
        filter: {
          _id: user._id,
          name: user.name,
          nameSearch: { $ne: nameSearch },
        },
        update: { $set: { nameSearch } },
      },
    });

    if (operations.length === 500) {
      const result = await userModel.bulkWrite(operations, {
        ordered: false,
        timestamps: false,
      });
      updated += result.modifiedCount;
      operations = [];
    }
  }

  if (operations.length > 0) {
    const result = await userModel.bulkWrite(operations, {
      ordered: false,
      timestamps: false,
    });
    updated += result.modifiedCount;
  }

  return updated;
}

if (require.main === module) {
  backfillUserSearchName()
    .then((updated) => console.log(`User search names updated: ${updated}.`))
    .catch((error) => {
      console.error(`User search-name backfill failed: ${formatDatabaseError(error)}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      try {
        await mongoose.disconnect();
      } catch (error) {
        console.error(`Database disconnect failed: ${formatDatabaseError(error)}`);
        process.exitCode = 1;
      }
    });
}

module.exports = {
  backfillUserSearchName,
  getDatabaseTarget,
  resolveTestUri,
};
