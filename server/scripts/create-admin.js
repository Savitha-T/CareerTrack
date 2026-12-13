const path = require('node:path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { connectDatabase, formatDatabaseError } = require('../src/config/database');
const { User } = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

async function createAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Set a valid ADMIN_EMAIL before provisioning an admin.');
  }

  if (
    !password ||
    Buffer.byteLength(password, 'utf8') < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error('ADMIN_PASSWORD must be between 12 and 72 UTF-8 bytes.');
  }

  await connectDatabase();

  if (await User.exists({ email })) {
    throw new Error('An account with ADMIN_EMAIL already exists.');
  }

  await User.create({
    name: process.env.ADMIN_NAME?.trim() || 'CareerTrack Administrator',
    email,
    password: await hashPassword(password),
    role: 'admin',
  });
}

if (require.main === module) {
  createAdmin()
    .then(() => console.log('Admin account provisioned.'))
    .catch((error) => {
      console.error(`Admin provisioning failed: ${formatDatabaseError(error)}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      try {
        await mongoose.disconnect();
      } catch {
        process.exitCode = 1;
      }
    });
}

module.exports = { createAdmin };
