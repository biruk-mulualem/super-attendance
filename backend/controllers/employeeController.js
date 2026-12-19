'use strict';

const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  User,
  Attendance,
  Setting,
  AuditLog,
  SignupRequest,
  sequelize,
} = require('../models');

// ================================================================
// HELPERS
// ================================================================

function publicEmployee(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    phone: u.phone,
    role: u.role,
    department: u.department,
    employeeCode: u.employeeCode,
    supervisorId: u.supervisorId,
    supervisorName: u.supervisor?.name || null,
    salesRegion: u.salesRegion,
    assignedCity: u.assignedCity,
    assignedLat: u.assignedLat,
    assignedLng: u.assignedLng,
    assignedRadiusM: u.assignedRadiusM,
    photoUrl: u.photoUrl,
    active: u.active,
  };
}

async function generateEmployeeCode() {
  const last = await User.findOne({
    where: { employeeCode: { [Op.ne]: null } },
    order: [['employeeCode', 'DESC']],
  });
  let next = 1;
  if (last && last.employeeCode) {
    const m = last.employeeCode.match(/EMP-(\d+)/);
    if (m) next = parseInt(m[1], 10) + 1;
  }
  return `EMP-${String(next).padStart(3, '0')}`;
}

async function logAudit(adminId, action, targetId, details) {
  try {
    await AuditLog.create({ adminId, action, targetId, details });
  } catch (e) {
    console.warn('Audit log failed:', e.message);
  }
}

// ================================================================
// GET /api/employees
// Filters: active, search, supervisorId
// ================================================================
exports.list = async (req, res) => {
  try {
    const { search = '', active, supervisorId } = req.query;
    const where = { role: 'employee' };

    if (active === 'true') where.active = true;
    if (active === 'false') where.active = false;
    if (supervisorId) where.supervisorId = supervisorId;

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { phone: { [Op.iLike]: `%${search}%` } },
        { employeeCode: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const employees = await User.findAll({
      where,
      include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
      order: [['name', 'ASC']],
    });

    res.status(200).json({
      success: true,
      data: employees.map(publicEmployee),
    });
  } catch (error) {
    console.error('Error in list employees:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch employees',
      error: error.message,
    });
  }
};

// ================================================================
// GET /api/employees/:id
// ================================================================
exports.getById = async (req, res) => {
  try {
    const emp = await User.findOne({
      where: { id: req.params.id, role: 'employee' },
      include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
    });
    if (!emp) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    res.status(200).json({ success: true, data: publicEmployee(emp) });
  } catch (error) {
    console.error('Error in get employee:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch employee', error: error.message });
  }
};

// ================================================================
// POST /api/employees
// Body: name, phone, supervisorId?, assignedCity?, assignedLat?, assignedLng?
// ================================================================
exports.create = async (req, res) => {
  try {
    const { name, phone, supervisorId, assignedCity, assignedLat, assignedLng } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        message: 'Name and phone are required',
      });
    }

    const existing = await User.findOne({ where: { phone } });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Phone already in use',
      });
    }

    const setting = await Setting.findByPk(1);
    const defaultPassword = setting?.defaultPassword || '1234';
    const passwordHash = await bcrypt.hash(defaultPassword, 10);
    const employeeCode = await generateEmployeeCode();

    if (supervisorId) {
      const sup = await User.findByPk(supervisorId);
      if (!sup || sup.role !== 'supervisor') {
        return res.status(400).json({ success: false, message: 'Invalid supervisor' });
      }
    }

    const created = await User.create({
      name,
      phone,
      passwordHash,
      role: 'employee',
      department: 'Sales',
      employeeCode,
      supervisorId: supervisorId || null,
      salesRegion: assignedCity || null,
      assignedCity: assignedCity || null,
      assignedLat: assignedLat ?? null,
      assignedLng: assignedLng ?? null,
    });

    res.status(201).json({
      success: true,
      message: 'Employee created',
      data: publicEmployee(created),
    });
  } catch (error) {
    console.error('Error in create employee:', error);
    res.status(500).json({ success: false, message: 'Failed to create employee', error: error.message });
  }
};

// ================================================================
// PATCH /api/employees/:id
// Body: name?, phone?, supervisorId?, assignedCity?, assignedLat?, assignedLng?
// ================================================================
exports.update = async (req, res) => {
  try {
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const { name, phone, supervisorId, assignedCity, assignedLat, assignedLng } = req.body;

    if (phone && phone !== emp.phone) {
      const dup = await User.findOne({ where: { phone } });
      if (dup) return res.status(400).json({ success: false, message: 'Phone already in use' });
    }

    const patch = {};
    if (name !== undefined) patch.name = name;
    if (phone !== undefined) patch.phone = phone;
    if (assignedCity !== undefined) {
      patch.assignedCity = assignedCity;
      patch.salesRegion = assignedCity;
    }
    if (assignedLat !== undefined) patch.assignedLat = assignedLat;
    if (assignedLng !== undefined) patch.assignedLng = assignedLng;

    if (supervisorId !== undefined) {
      if (supervisorId) {
        const sup = await User.findByPk(supervisorId);
        if (!sup || sup.role !== 'supervisor') {
          return res.status(400).json({ success: false, message: 'Invalid supervisor' });
        }
        patch.supervisorId = supervisorId;
      } else {
        patch.supervisorId = null;
      }
    }

    await emp.update(patch);

    const updated = await User.findByPk(emp.id, {
      include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
    });

    await logAudit(req.user.id, 'edit_employee', emp.id, patch);

    res.status(200).json({
      success: true,
      message: 'Employee updated',
      data: publicEmployee(updated),
    });
  } catch (error) {
    console.error('Error in update employee:', error);
    res.status(500).json({ success: false, message: 'Failed to update employee', error: error.message });
  }
};

// ================================================================
// POST /api/employees/:id/deactivate
// ================================================================
exports.deactivate = async (req, res) => {
  try {
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
    await emp.update({ active: false });
    await logAudit(req.user.id, 'deactivate_employee', emp.id, null);
    res.status(200).json({ success: true, message: 'Employee deactivated', data: publicEmployee(emp) });
  } catch (error) {
    console.error('Error in deactivate:', error);
    res.status(500).json({ success: false, message: 'Failed to deactivate', error: error.message });
  }
};

// ================================================================
// POST /api/employees/:id/reactivate
// ================================================================
exports.reactivate = async (req, res) => {
  try {
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
    await emp.update({ active: true });
    await logAudit(req.user.id, 'reactivate_employee', emp.id, null);
    res.status(200).json({ success: true, message: 'Employee reactivated', data: publicEmployee(emp) });
  } catch (error) {
    console.error('Error in reactivate:', error);
    res.status(500).json({ success: false, message: 'Failed to reactivate', error: error.message });
  }
};

// ================================================================
// DELETE /api/employees/:id  (permanent)
// ================================================================
exports.destroy = async (req, res) => {
  try {
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });

    const empId = emp.id;
    await emp.destroy();
    await logAudit(req.user.id, 'delete_employee', empId, null);

    res.status(200).json({ success: true, message: 'Employee deleted permanently' });
  } catch (error) {
    console.error('Error in delete employee:', error);
    res.status(500).json({ success: false, message: 'Failed to delete employee', error: error.message });
  }
};

// ================================================================
// PATCH /api/employees/:id/location
// Body: assignedCity, assignedLat, assignedLng, assignedRadiusM?
// ================================================================
exports.setLocation = async (req, res) => {
  try {
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });

    const { assignedCity, assignedLat, assignedLng, assignedRadiusM } = req.body;
    if (assignedLat == null || assignedLng == null) {
      return res.status(400).json({ success: false, message: 'assignedLat and assignedLng required' });
    }

    await emp.update({
      assignedCity: assignedCity ?? emp.assignedCity,
      assignedLat,
      assignedLng,
      assignedRadiusM: assignedRadiusM ?? emp.assignedRadiusM,
    });

    res.status(200).json({ success: true, message: 'Location updated', data: publicEmployee(emp) });
  } catch (error) {
    console.error('Error in setLocation:', error);
    res.status(500).json({ success: false, message: 'Failed to set location', error: error.message });
  }
};

// ================================================================
// POST /api/employees/:id/photo
// Middleware: uploadSingleProfile  (field: profilePicture)
// ================================================================
exports.uploadPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    const emp = await User.findOne({ where: { id: req.params.id, role: 'employee' } });
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });

    const photoUrl = `/uploads/profiles/${req.file.filename}`;
    await emp.update({ photoUrl });

    res.status(200).json({ success: true, message: 'Photo uploaded', data: { photoUrl } });
  } catch (error) {
    console.error('Error in uploadPhoto:', error);
    res.status(500).json({ success: false, message: 'Failed to upload photo', error: error.message });
  }
};

// ================================================================
// GET /api/employees/pending-requests
// Access: admin
// ================================================================
exports.listPendingRequests = async (req, res) => {
  try {
  const rows = await SignupRequest.findAll({
  where: { status: 'pending' },
  order: [[sequelize.literal('created_at'), 'ASC']],
});

    res.status(200).json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        photoUrl: r.photoUrl,
        status: r.status,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    console.error('Error in listPendingRequests:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load pending requests',
      error: error.message,
    });
  }
};

// POST /api/employees/pending-requests/:id/approve
// Marks the request approved. User is created by the Add Employee page.
// Body: { userId? }
// POST /api/employees/pending-requests/:id/approve
// Deletes the signup request after the employee has been created
// (the User is created by the Add Employee page before this is called).
// Body: { userId? }  — optional; if present, links audit only.
exports.approveRequest = async (req, res) => {
  try {
    const request = await SignupRequest.findByPk(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }

    const { userId } = req.body || {};

    await request.destroy();

    try {
      await AuditLog.create({
        adminId: req.user.id,
        action: 'approve_signup',
        targetId: null,
        details: {
          requestId: request.id,
          phone: request.phone,
          name: request.name,
          createdUserId: userId || null,
        },
      });
    } catch (auditErr) {
      console.warn('Audit log failed (non-fatal):', auditErr.message);
    }

    res.status(200).json({
      success: true,
      message: 'Request approved and removed',
    });
  } catch (error) {
    console.error('Error in approveRequest:', error);
    res.status(500).json({
      success: false,
      message: 'Approval failed',
      error: error.message,
    });
  }
};

// ================================================================
// POST /api/employees/pending-requests/:id/reject
// Access: admin
// Body: { note? }
// ================================================================
exports.rejectRequest = async (req, res) => {
  try {
    const request = await SignupRequest.findByPk(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: 'Request not found' });
    }
    if (request.status !== 'pending') {
      return res
        .status(409)
        .json({ success: false, message: `Request already ${request.status}` });
    }

    request.status = 'rejected';
    await request.save();

    res.status(200).json({ success: true, message: 'Request rejected' });
  } catch (error) {
    console.error('Error in rejectRequest:', error);
    res.status(500).json({
      success: false,
      message: 'Reject failed',
      error: error.message,
    });
  }
};