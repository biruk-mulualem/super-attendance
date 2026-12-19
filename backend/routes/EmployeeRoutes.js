'use strict';

const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { uploadSingleProfile } = require('../middleware/uploadMiddleware');

// ============================================================================
// EMPLOYEE ROUTES — mounted at /api/employees
// ============================================================================

/**
 * GET /api/employees
 * List all employees (admin)
 * Query: ?search= &active=true|false &supervisorId=
 * Access: admin
 */
router.get('/', authMiddleware('admin'), employeeController.list);

// ============================================================================
// PENDING SIGN-UP REQUESTS — must be declared BEFORE /:id so that
// "pending-requests" doesn't get interpreted as an employee id
// ============================================================================

/**
 * GET /api/employees/pending-requests
 * List pending sign-up requests (admin)
 * Access: admin
 */
router.get(
  '/pending-requests',
  authMiddleware('admin'),
  employeeController.listPendingRequests
);

/**
 * POST /api/employees/pending-requests/:id/approve
 * Approve a sign-up request — creates the User with Setting.defaultPassword
 * Access: admin
 */
router.post(
  '/pending-requests/:id/approve',
  authMiddleware('admin'),
  employeeController.approveRequest
);

/**
 * POST /api/employees/pending-requests/:id/reject
 * Reject a sign-up request
 * Body: { note? }
 * Access: admin
 */
router.post(
  '/pending-requests/:id/reject',
  authMiddleware('admin'),
  employeeController.rejectRequest
);

// ============================================================================
// Employee :id routes
// ============================================================================

/**
 * GET /api/employees/:id
 * Get one employee by id
 * Access: admin, supervisor
 */
router.get(
  '/:id',
  authMiddleware('admin', 'supervisor'),
  employeeController.getById
);

/**
 * POST /api/employees
 * Create a new employee
 * Body: { name, phone, supervisorId?, assignedCity?, assignedLat?, assignedLng? }
 * Access: admin
 */
router.post('/', authMiddleware('admin'), employeeController.create);

/**
 * PATCH /api/employees/:id
 * Update employee fields
 * Body: { name?, phone?, supervisorId?, assignedCity?, assignedLat?, assignedLng? }
 * Access: admin
 */
router.patch('/:id', authMiddleware('admin'), employeeController.update);

/**
 * POST /api/employees/:id/deactivate
 * Mark employee inactive
 * Access: admin
 */
router.post(
  '/:id/deactivate',
  authMiddleware('admin'),
  employeeController.deactivate
);

/**
 * POST /api/employees/:id/reactivate
 * Re-activate a deactivated employee
 * Access: admin
 */
router.post(
  '/:id/reactivate',
  authMiddleware('admin'),
  employeeController.reactivate
);

/**
 * DELETE /api/employees/:id
 * Permanently delete an employee (and their attendance)
 * Access: admin
 */
router.delete('/:id', authMiddleware('admin'), employeeController.destroy);

/**
 * PATCH /api/employees/:id/location
 * Set the employee's assigned location
 * Body: { assignedCity, assignedLat, assignedLng, assignedRadiusM? }
 * Access: admin
 */
router.patch(
  '/:id/location',
  authMiddleware('admin'),
  employeeController.setLocation
);

/**
 * POST /api/employees/:id/photo
 * Upload/replace employee profile photo
 * multipart/form-data: profilePicture (file)
 * Access: admin
 */
router.post(
  '/:id/photo',
  authMiddleware('admin'),
  uploadSingleProfile,
  employeeController.uploadPhoto
);

module.exports = router;