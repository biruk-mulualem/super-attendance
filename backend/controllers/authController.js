'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Setting } = require('../models');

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
    // NEW: resolved supervisor name (null if unassigned)
    supervisorName: user.supervisor?.name ?? null,
    salesRegion: user.salesRegion,
    assignedCity: user.assignedCity,
    assignedLat: user.assignedLat,
    assignedLng: user.assignedLng,
    assignedRadiusM: user.assignedRadiusM,
    photoUrl: user.photoUrl,
    active: user.active,
    // NEW: shift info from Setting (so the employee dashboard doesn't need /settings)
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