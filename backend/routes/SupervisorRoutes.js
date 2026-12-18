'use strict';

const express = require('express');
const router = express.Router();
const supervisorController = require('../controllers/supervisorController');
const { authMiddleware } = require('../middleware/authMiddleware');

// ============================================================================
// SUPERVISOR ROUTES — mounted at /api/supervisors
// ============================================================================

/**
 * GET /api/supervisors
 * List all supervisors with their teams
 * Access: admin
 */
router.get('/', authMiddleware('admin'), supervisorController.list);

/**
 * GET /api/supervisors/:id/team
 * Get one supervisor + their employee team
 * Access: admin, supervisor
 */
router.get(
  '/:id/team',
  authMiddleware('admin', 'supervisor'),
  supervisorController.getTeam
);

module.exports = router;