const mongoose = require('mongoose');

async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (!uri || !uri.trim()) {
    throw new Error('MONGODB_URI must be configured before starting the server.');
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log('MongoDB connection established.');
  return mongoose.connection;
}

function formatDatabaseError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(
    /mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi,
    '[MongoDB connection string redacted]',
  );
}

module.exports = { connectDatabase, formatDatabaseError };
