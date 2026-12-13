const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { JWT_ALGORITHM, getJwtSecret } = require('../config/auth');
const { toPublicUser } = require('../services/auth.service');

function sendUnauthorized(res) {
  return res.status(401).json({
    success: false,
    message: 'Authentication required.',
  });
}

function createRequireAuth({
  userModel = User,
  secretProvider = getJwtSecret,
} = {}) {
  return async function requireAuth(req, res, next) {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);

    if (!match) {
      return sendUnauthorized(res);
    }

    let payload;
    try {
      payload = jwt.verify(match[1], secretProvider(), {
        algorithms: [JWT_ALGORITHM],
      });
    } catch {
      return sendUnauthorized(res);
    }

    if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') {
      return sendUnauthorized(res);
    }

    const user = await userModel
      .findById(payload.sub)
      .select('_id name email role isActive createdAt');

    if (!user || !user.isActive || !['student', 'admin'].includes(user.role)) {
      return sendUnauthorized(res);
    }

    req.auth = toPublicUser(user);
    return next();
  };
}

const requireAuth = createRequireAuth();

module.exports = { createRequireAuth, requireAuth, sendUnauthorized };
