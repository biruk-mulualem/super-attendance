// middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const { User } = require('../models');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// ============================================================================
// AUTH MIDDLEWARE
// Verifies JWT, checks user exists + active, optionally checks roles.
// Usage:
//   router.get('/', authMiddleware(), handler)                  // any logged-in
//   router.get('/', authMiddleware('admin'), handler)           // admin only
//   router.get('/', authMiddleware('admin','supervisor'), ...)  // both
// ============================================================================
const authMiddleware = (...allowedRoles) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided. Please log in.' });
      }

      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);

      // decoded = { id, role, iat, exp }
      req.user = decoded;

      // Make sure the user still exists and is active
      const dbUser = await User.findByPk(decoded.id, {
        attributes: ['id', 'active', 'role'],
      });

      if (!dbUser) {
        return res.status(401).json({ success: false, error: 'User no longer exists.' });
      }

      if (!dbUser.active) {
        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_DEACTIVATED',
          error: 'Your account has been deactivated. Please contact an administrator.',
        });
      }

      // Role check
      if (allowedRoles.length > 0 && !allowedRoles.includes(decoded.role)) {
        return res.status(403).json({
          error: `Access denied. Required: ${allowedRoles.join(', ')}. Your role: ${decoded.role}`,
        });
      }

      next();
    } catch (error) {
      if (error.name === 'JsonWebTokenError') {
        return res.status(401).json({ error: 'Invalid token. Please log in again.' });
      }
      if (error.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Token expired. Please log in again.' });
      }
      return res.status(401).json({ error: 'Authentication failed.' });
    }
  };
};

// ============================================================================
// GENERATE TOKENS
// ============================================================================
const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h' }
  );
};

const generateRefreshToken = (user) => {
  return jwt.sign(
    { id: user.id },
    process.env.JWT_REFRESH_SECRET || 'refresh-secret-key',
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );
};

module.exports = {
  authMiddleware,
  generateAccessToken,
  generateRefreshToken,
};