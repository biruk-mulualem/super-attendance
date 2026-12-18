'use strict';

const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authMiddleware } = require('../middleware/authMiddleware');

// ============================================================================
// AUTH ROUTES — mounted at /api/auth
// ============================================================================

/**
 * POST /api/auth/login
 * Login with phone + password
 * Body: { phone, password }
 * Returns: { accessToken, refreshToken, user }
 * Access: public
 */
router.post('/login', authController.login);

/**
 * POST /api/auth/refresh
 * Exchange refresh token for a new access token
 * Body: { refreshToken }
 * Access: public
 */
router.post('/refresh', authController.refresh);

/**
 * GET /api/auth/me
 * Get the currently logged-in user
 * Access: any authenticated user
 */
router.get('/me', authMiddleware(), authController.me);

module.exports = router;