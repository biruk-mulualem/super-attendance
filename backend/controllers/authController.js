'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Setting, SignupRequest } = require('../models');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

function signAccess(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h' }
  );
}

function signRefresh(user) {
  return jwt.sign(
    { id: user.id },
    JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );
}

function publicUser(user, setting) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    department: user.department,
    employeeCode: user.employeeCode,
    supervisorId: user.supervisorId,
    supervisorName: user.supervisor?.name ?? null,
    salesRegion: user.salesRegion,
    assignedCity: user.assignedCity,
    assignedLat: user.assignedLat,
    assignedLng: user.assignedLng,
    assignedRadiusM: user.assignedRadiusM,
    photoUrl: user.photoUrl,
    active: user.active,
    shiftStart: setting?.shiftStart ?? null,
    shiftEnd: setting?.shiftEnd ?? null,
    graceMinutes: setting?.graceMinutes ?? null,
    autoCheckout: setting?.autoCheckout ?? true,
  };
}

// ================================================================
// POST /api/auth/login
// ================================================================
exports.login = async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      return res.status(400).json({
        success: false,
        message: 'Phone and password are required',
      });
    }

    const user = await User.findOne({
      where: { phone },
      include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
    });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid phone or password',
      });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({
        success: false,
        message: 'Invalid phone or password',
      });
    }

    if (!user.active) {
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_DEACTIVATED',
        message: 'Your account has been deactivated',
      });
    }

    const setting = await Setting.findByPk(1);
    const accessToken = signAccess(user);
    const refreshToken = signRefresh(user);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        accessToken,
        refreshToken,
        user: publicUser(user, setting),
      },
    });
  } catch (error) {
    console.error('Error in login:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      error: error.message,
    });
  }
};

// ================================================================
// POST /api/auth/refresh
// ================================================================
exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'refreshToken is required',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET);
    } catch (e) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token',
      });
    }

    const user = await User.findByPk(decoded.id);
    if (!user || !user.active) {
      return res.status(401).json({
        success: false,
        message: 'User not found or deactivated',
      });
    }

    res.status(200).json({
      success: true,
      data: { accessToken: signAccess(user) },
    });
  } catch (error) {
    console.error('Error in refresh:', error);
    res.status(500).json({
      success: false,
      message: 'Refresh failed',
      error: error.message,
    });
  }
};

// ================================================================
// GET /api/auth/me
// ================================================================
exports.me = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['passwordHash'] },
      include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const setting = await Setting.findByPk(1);
    res.status(200).json({
      success: true,
      data: publicUser(user, setting),
    });
  } catch (error) {
    console.error('Error in me:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user',
      error: error.message,
    });
  }
};

// ================================================================
// POST /api/auth/signup-request
// Public — multipart/form-data: name, phone, profilePicture (file, optional)
// Creates a pending SignupRequest. Admin approves via
// POST /api/employees/pending-requests/:id/approve
// ================================================================
exports.signupRequest = async (req, res) => {
  try {
    console.log('=== SIGNUP REQUEST ===');
    console.log('content-type:', req.headers['content-type']);
    console.log('body:', req.body);
    console.log('file:', req.file);
    console.log('files:', req.files);

    const { name, phone } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (!phone || !phone.trim()) {
      return res.status(400).json({ success: false, message: 'Phone is required' });
    }

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    // Phone already belongs to an existing user?
    const existingUser = await User.findOne({ where: { phone: trimmedPhone } });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'This phone number is already registered.',
      });
    }

    // Pending request for the same phone already exists?
    const pending = await SignupRequest.findOne({
      where: { phone: trimmedPhone, status: 'pending' },
    });
    if (pending) {
      return res.status(409).json({
        success: false,
        message: 'A sign-up request for this phone number is already pending.',
      });
    }

    const photoUrl = req.file ? `/uploads/profiles/${req.file.filename}` : null;
    console.log('computed photoUrl:', photoUrl);

    const rec = await SignupRequest.create({
      name: trimmedName,
      phone: trimmedPhone,
      photoUrl,
      status: 'pending',
    });

    console.log('saved SignupRequest.photoUrl:', rec.photoUrl);

    res.status(201).json({
      success: true,
      message: 'Sign-up request submitted. An admin will review it shortly.',
      data: { id: rec.id },
    });
  } catch (error) {
    console.error('Error in signupRequest:', error);
    res.status(500).json({
      success: false,
      message: 'Could not submit sign-up request',
      error: error.message,
    });
  }
};