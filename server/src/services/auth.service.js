const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const {
  JWT_ALGORITHM,
  getJwtExpiresIn,
  getJwtSecret,
} = require('../config/auth');

const BCRYPT_ROUNDS = 12;

function validatePasswordLength(password) {
  if (
    typeof password !== 'string' ||
    Buffer.byteLength(password, 'utf8') < 8 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error('Password must be between 8 and 72 UTF-8 bytes.');
  }
}

async function hashPassword(password) {
  validatePasswordLength(password);
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

function createAccessToken(user) {
  return jwt.sign(
    { role: user.role },
    getJwtSecret(),
    {
      algorithm: JWT_ALGORITHM,
      expiresIn: getJwtExpiresIn(),
      subject: user._id.toString(),
    },
  );
}

function toPublicUser(user) {
  return {
    id: user._id ? user._id.toString() : String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

module.exports = {
  createAccessToken,
  hashPassword,
  toPublicUser,
  validatePasswordLength,
  verifyPassword,
};
