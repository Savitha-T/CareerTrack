const mongoose = require('mongoose');

function isTransactionUnsupportedError(error) {
  const message = String(error?.message || '').toLowerCase();
  return [20, 303].includes(error?.code) ||
    error?.codeName === 'IllegalOperation' ||
    /transaction numbers are only allowed|transactions are not supported|replica set member or mongos/.test(message);
}

function createTransactionError(message) {
  const error = new Error(message);
  error.status = 503;
  return error;
}

async function withMongoTransaction(handler, unavailableMessage) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await handler(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      throw createTransactionError(unavailableMessage);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  isTransactionUnsupportedError,
  withMongoTransaction,
};
