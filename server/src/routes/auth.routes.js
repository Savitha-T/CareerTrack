const express = require('express');
const {
  getCurrentUser,
  loginAdmin,
  loginStudent,
  registerStudent,
} = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const {
  loginValidators,
  registrationValidators,
} = require('../validators/auth.validators');

const router = express.Router();

router.post('/register', registrationValidators, registerStudent);
router.post('/login', loginValidators, loginStudent);
router.post('/admin/login', loginValidators, loginAdmin);
router.get('/me', requireAuth, getCurrentUser);

module.exports = router;
