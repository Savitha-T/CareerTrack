const path = require('node:path');
const mongoose = require('mongoose');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const { connectDatabase, formatDatabaseError } = require('./config/database');
const { validateAuthConfig } = require('./config/auth');
const {
  startNotificationOutboxWorker,
} = require('./workers/notification-outbox.worker');

function getPort() {
  const port = Number(process.env.PORT || 5000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return port;
}

async function startServer() {
  const port = getPort();
  validateAuthConfig();
  await connectDatabase();

  const server = await new Promise((resolve, reject) => {
    const listeningServer = app.listen(port);
    listeningServer.once('error', reject);
    listeningServer.once('listening', () => resolve(listeningServer));
  });
  const stopNotificationOutboxWorker = startNotificationOutboxWorker();

  console.log(`CareerTrack API listening on port ${port}.`);

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`${signal} received; closing the API server.`);

    server.close(async (error) => {
      if (error) {
        console.error('Failed to close the API server cleanly.', error);
        process.exitCode = 1;
      }

      try {
        await stopNotificationOutboxWorker();
      } catch (workerError) {
        console.error('Failed to stop the notification worker cleanly.', workerError);
        process.exitCode = 1;
      }

      try {
        await mongoose.disconnect();
      } catch (disconnectError) {
        console.error('Failed to disconnect from MongoDB cleanly.', disconnectError);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Unable to start the API: ${formatDatabaseError(error)}`);
    process.exitCode = 1;
  });
}

module.exports = { startServer };
