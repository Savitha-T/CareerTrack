const jwt = require('jsonwebtoken');

const JWT_ALGORITHM = 'HS256';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }

  return secret;
}

function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN || '1h';
}

function validateAuthConfig() {
  jwt.sign(
    { configurationCheck: true },
    getJwtSecret(),
    { algorithm: JWT_ALGORITHM, expiresIn: getJwtExpiresIn() },
  );
}

module.exports = {
  JWT_ALGORITHM,
  getJwtExpiresIn,
  getJwtSecret,
  validateAuthConfig,
};
