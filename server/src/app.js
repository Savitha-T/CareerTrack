const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
const adminRoutes = require('./routes/admin.routes');
const authRoutes = require('./routes/auth.routes');
const studentRoutes = require('./routes/student.routes');

const app = express();
const configuredOrigins = process.env.CLIENT_URL;
const allowedOrigins = (configuredOrigins || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// JSON body ceiling. Must stay >= the largest payload the validators accept
// (opportunity description 10k + requirements/responsibilities 50x500 each +
// skills 50x80, plus JSON overhead ~ 70KB); 128kb leaves headroom while still
// bounding abuse. See server/test/body-limit.test.js (regression) and
// server/scripts/check-body-limit.js (budget audit).
const JSON_BODY_LIMIT = '128kb';

app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(null, false);
  },
}));
app.use(express.json({ limit: JSON_BODY_LIMIT }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    data: { status: 'ok', service: 'careertrack-api' },
  });
});

app.get('/api/ready', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const ready = mongoose.connection.readyState === 1;
  const database = states[mongoose.connection.readyState] || 'unknown';

  res.status(ready ? 200 : 503).json({
    success: ready,
    data: { status: ready ? 'ready' : 'not_ready', database },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res, next) => {
  const error = new Error('Route not found.');
  error.status = 404;
  next(error);
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const status =
    Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;

  if (error.code === 11000) {
    const message = error.keyPattern?.email
      ? 'An account with this email already exists.'
      : 'A record with the provided unique value already exists.';
    return res.status(409).json({ success: false, message });
  }

  if (status >= 500) {
    console.error(error);
  }

  const message =
    error.type === 'entity.parse.failed'
      ? 'Invalid JSON request body.'
      : status >= 500
        ? 'Internal server error.'
        : error.message;

  res.status(status).json({ success: false, message });
});

module.exports = app;
module.exports.JSON_BODY_LIMIT = JSON_BODY_LIMIT;
