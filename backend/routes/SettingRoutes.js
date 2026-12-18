'use strict';

const express = require('express');
const router = express.Router();
const settingController = require('../controllers/settingController');
const { authMiddleware } = require('../middleware/authMiddleware');

// ============================================================================
// SETTINGS ROUTES — mounted at /api/settings
// ============================================================================

/**
 * GET /api/settings
 * Get global settings (shift, grace, geofence radius, toggles…)
 * Access: admin
 */
router.get('/', authMiddleware(), settingController.get);

/**
 * PATCH /api/settings
 * Update global settings
 * Body: any subset of {
 *   companyName, contactPhone, geofenceRadiusM,
 *   shiftStart, shiftEnd, graceMinutes, defaultPassword,
 *   autoCheckout, requireSelfie, requireLocation,
 *   autoAssignSupervisor, lateAlerts, leaveNotifications
 * }
 * Access: admin
 */
router.patch('/', authMiddleware('admin'), settingController.update);

module.exports = router;