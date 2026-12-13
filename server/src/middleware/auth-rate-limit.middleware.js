const { rateLimit } = require('express-rate-limit');

function createAuthRateLimiter({ limit = 10, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler(_request, response) {
      response.status(429).json({
        success: false,
        message: 'Too many unsuccessful authentication attempts. Try again later.',
      });
    },
  });
}

const authRateLimiter = createAuthRateLimiter();

module.exports = { authRateLimiter, createAuthRateLimiter };
