'use strict';

const { User, Attendance } = require('../models');

// ================================================================
// GET /api/supervisors
// Returns all supervisors + their teams
// ================================================================
exports.list = async (req, res) => {
  try {
    const supervisors = await User.findAll({
      where: { role: 'supervisor' },
      include: [
        {
          model: User,
          as: 'team',
          where: { role: 'employee' },
          required: false,
          attributes: ['id', 'name', 'phone', 'employeeCode', 'assignedCity', 'photoUrl', 'active'],
        },
      ],
      order: [['name', 'ASC']],
    });

    const data = supervisors.map((sup) => ({
      id: sup.id,
      name: sup.name,
      phone: sup.phone,
      salesRegion: sup.salesRegion,
      department: sup.department,
      team: (sup.team || []).map((e) => ({
        id: e.id,
        name: e.name,
        phone: e.phone,
        employeeCode: e.employeeCode,
        assignedCity: e.assignedCity,
        photoUrl: e.photoUrl,
        active: e.active,
      })),
      teamCount: (sup.team || []).length,
    }));

    res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Error in supervisor list:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch supervisors', error: error.message });
  }
};

// ================================================================
// GET /api/supervisors/:id/team
// ================================================================
exports.getTeam = async (req, res) => {
  try {
    const sup = await User.findOne({ where: { id: req.params.id, role: 'supervisor' } });
    if (!sup) return res.status(404).json({ success: false, message: 'Supervisor not found' });

    const team = await User.findAll({
      where: { supervisorId: sup.id, role: 'employee' },
      attributes: ['id', 'name', 'phone', 'employeeCode', 'assignedCity', 'photoUrl', 'active'],
      order: [['name', 'ASC']],
    });

    res.status(200).json({
      success: true,
      data: {
        supervisor: { id: sup.id, name: sup.name, phone: sup.phone, salesRegion: sup.salesRegion },
        team,
      },
    });
  } catch (error) {
    console.error('Error in getTeam:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch team', error: error.message });
  }
};