// backend/app.js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const app = express();

// ============================================================================
// ENV DEBUG (remove before production)
// ============================================================================
console.log('=== ENVIRONMENT VARIABLES ===');
console.log('JWT_SECRET loaded:', process.env.JWT_SECRET ? 'YES' : 'NO');
console.log(
  'JWT_SECRET value:',
  process.env.JWT_SECRET
    ? process.env.JWT_SECRET.substring(0, 10) + '...'
    : 'MISSING'
);
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('PORT:', process.env.PORT);
console.log('PUBLIC_BASE_URL:', process.env.PUBLIC_BASE_URL);
console.log('===============================');

// ============================================================================
// UPLOAD DIRECTORIES
// ============================================================================
const uploadDirs = [
  'uploads/profiles', // employee profile photos
  'uploads/selfies',  // check-in selfies
  'uploads/temp',     // temp uploads
];

uploadDirs.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`Created directory: ${dir}`);
  }
});

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ============================================================================
// IMPORT ROUTES
// ============================================================================
const AuthRoutes       = require('./routes/AuthRoutes');
const EmployeeRoutes   = require('./routes/EmployeeRoutes');
const SupervisorRoutes = require('./routes/SupervisorRoutes');
const AttendanceRoutes = require('./routes/AttendanceRoutes');
const SettingRoutes    = require('./routes/SettingRoutes');

// ============================================================================
// GLOBAL MIDDLEWARE
// ============================================================================
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Simple request logger
app.use((req, res, next) => {
  console.log(`📤 ${req.method} ${req.url}`);
  next();
});

// ============================================================================
// ROUTES
// ============================================================================
app.use('/api/auth',        AuthRoutes);
app.use('/api/employees',   EmployeeRoutes);
app.use('/api/supervisors', SupervisorRoutes);
app.use('/api/attendance',  AttendanceRoutes);
app.use('/api/settings',    SettingRoutes);

// ============================================================================
// HEALTH CHECK ENDPOINT
// ============================================================================
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Super Attendance API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// ============================================================================
// GLOBAL ERROR HANDLER
// ============================================================================
app.use((err, req, res, next) => {
  console.error('Global error:', err);

  // Multer — file too large
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      success: false,
      error: 'File too large. Max size is 5MB.',
    });
  }

  // Multer — wrong file type
  if (err.message && err.message.includes('Only image files')) {
    return res.status(400).json({
      success: false,
      error: err.message,
    });
  }

  // Sequelize — unique constraint
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      success: false,
      error: 'Duplicate value — a record with this value already exists.',
      fields: err.fields,
    });
  }

  // Sequelize — validation error
  if (err.name === 'SequelizeValidationError') {
    return res.status(400).json({
      success: false,
      error: err.errors?.[0]?.message || 'Validation error',
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      error: 'Invalid token.',
    });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: 'Token expired.',
    });
  }

  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Something went wrong!',
  });
});

// ============================================================================
// START CRON JOBS — auto check-out at shift end
// ============================================================================
if (process.env.NODE_ENV !== 'test') {
  try {
    const { startAutoCheckoutJob } = require('./jobs');
    startAutoCheckoutJob();
  } catch (error) {
    console.error('Failed to start cron jobs:', error.message);
  }
}

// ============================================================================
// 404 HANDLER
// ============================================================================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Endpoint not found: ${req.method} ${req.url}`,
  });
});

module.exports = app;