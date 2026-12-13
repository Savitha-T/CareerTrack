const { User } = require('../models');
const {
  createAccessToken,
  hashPassword,
  toPublicUser,
  verifyPassword,
} = require('../services/auth.service');

function sendAuthenticationFailure(res) {
  return res.status(401).json({
    success: false,
    message: 'Invalid email or password.',
  });
}

function isDuplicateEmailError(error) {
  return (
    error.code === 11000 &&
    (error.keyPattern?.email || error.keyValue?.email)
  );
}

async function registerStudent(req, res, next) {
  try {
    const password = await hashPassword(req.body.password);
    const user = await User.create({
      name: req.body.name,
      email: req.body.email,
      password,
      role: 'student',
    });

    return res.status(201).json({
      success: true,
      data: {
        user: toPublicUser(user),
        token: createAccessToken(user),
      },
    });
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    return next(error);
  }
}

async function loginWithRole(req, res, next, requiredRole) {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password');

    if (!user || !user.isActive) {
      return sendAuthenticationFailure(res);
    }

    const passwordMatches = await verifyPassword(req.body.password, user.password);
    if (!passwordMatches || user.role !== requiredRole) {
      return sendAuthenticationFailure(res);
    }

    return res.status(200).json({
      success: true,
      data: {
        user: toPublicUser(user),
        token: createAccessToken(user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

function loginStudent(req, res, next) {
  return loginWithRole(req, res, next, 'student');
}

function loginAdmin(req, res, next) {
  return loginWithRole(req, res, next, 'admin');
}

function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    data: { user: req.auth },
  });
}

module.exports = {
  getCurrentUser,
  loginAdmin,
  loginStudent,
  registerStudent,
};
