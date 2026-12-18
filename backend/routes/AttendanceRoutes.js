'use strict';

const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { uploadSingleSelfie } = require('../middleware/uploadMiddleware');

// ============================================================================
// ATTENDANCE ROUTES — mounted at /api/attendance
// ============================================================================

/**
 * POST /api/attendance/check-in
 * Employee checks in with selfie + GPS
 * multipart/form-data:
 *   selfie    (file)
 *   latitude  (number)
 *   longitude (number)
 *   city?     (string)
 *   deviceId  (string)
 *   mockedGps? (boolean)
 * Access: employee
 */
router.post(
  '/check-in',
  authMiddleware('employee'),
  uploadSingleSelfie,
  attendanceController.checkIn
);


/**
 * GET /api/attendance/count
 * Total attendance records (admin / supervisor)
 * Access: admin, supervisor
 */
router.get(
  '/count',
  authMiddleware(),
  attendanceController.totalCount
);

/**
 * GET /api/attendance/me
 * Employee's own attendance history
 * Query: ?from=YYYY-MM-DD &to=YYYY-MM-DD
 * Access: employee
 */
router.get(
  '/me',
  authMiddleware(),
  attendanceController.myHistory
);

/**
 * GET /api/attendance
 * List attendance records (admin / supervisor)
 * Query: ?userId= &status= &supervisorId= &from= &to= &search=
 * Access: admin, supervisor
 */
router.get(
  '/',
  authMiddleware(),
  attendanceController.list
);

/**
 * GET /api/attendance/summary/today
 * Today's attendance summary (counts by status)
 * Access: admin, supervisor
 */
router.get(
  '/summary/today',
  authMiddleware(),
  attendanceController.todaySummary
);

module.exports = router;