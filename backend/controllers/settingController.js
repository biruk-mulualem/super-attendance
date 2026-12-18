'use strict';

const { Setting } = require('../models');

// ================================================================
// GET /api/settings
// ================================================================
exports.get = async (req, res) => {
  try {
    let setting = await Setting.findByPk(1);
    if (!setting) {
      setting = await Setting.create({ id: 1 });
    }
    res.status(200).json({ success: true, data: setting });
  } catch (error) {
    console.error('Error in get settings:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch settings', error: error.message });
  }
};

// ================================================================
// PATCH /api/settings
// Accepts any subset of fields
// ================================================================
exports.update = async (req, res) => {
  try {
    let setting = await Setting.findByPk(1);
    if (!setting) setting = await Setting.create({ id: 1 });

    const allowed = [
      'companyName', 'contactPhone', 'geofenceRadiusM',
      'shiftStart', 'shiftEnd', 'graceMinutes', 'defaultPassword',
      'autoCheckout', 'requireSelfie', 'requireLocation',
      'autoAssignSupervisor', 'lateAlerts', 'leaveNotifications',
    ];

    const patch = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) patch[k] = req.body[k];
    });

    await setting.update(patch);

    res.status(200).json({ success: true, message: 'Settings updated', data: setting });
  } catch (error) {
    console.error('Error in update settings:', error);
    res.status(500).json({ success: false, message: 'Failed to update settings', error: error.message });
  }
};