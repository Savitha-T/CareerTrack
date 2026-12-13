const express = require('express');
const {
  getCurrentUser,
  loginAdmin,
  loginStudent,
  registerStudent,
} = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { authRateLimiter } = require('../middleware/auth-rate-limit.middleware');
const {
  loginValidators,
  registrationValidators,
} = require('../validators/auth.validators');

const router = express.Router();

router.post('/register', registrationValidators, registerStudent);
router.post('/login', authRateLimiter, loginValidators, loginStudent);
router.post('/admin/login', authRateLimiter, loginValidators, loginAdmin);
router.get('/me', requireAuth, getCurrentUser);

module.exports = router;
