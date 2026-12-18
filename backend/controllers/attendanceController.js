'use strict';

const { Op } = require('sequelize');
const { Attendance, User, Setting } = require('../models');

// ================================================================
// HELPERS
// ================================================================

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function publicAttendance(row) {
  if (!row) return null;
  const p = row.toJSON ? row.toJSON() : row;
  return {
    id: p.id,
    userId: p.userId,
    employeeName: p.user?.name || null,
    employeeCode: p.user?.employeeCode || null,
    supervisorName: p.user?.supervisor?.name || null,
    date: p.date,
    clockIn: p.clockIn,
    clockOut: p.clockOut,
    hours: p.hours,
    status: p.status,
    checkinLat: p.checkinLat,
    checkinLng: p.checkinLng,
    checkinCity: p.checkinCity,
    mockedGps: p.mockedGps,
    distanceM: p.distanceM,
    selfieUrl: p.selfieUrl,
    deviceId: p.deviceId,
    // NEW — anti-spoofing metadata
    flags: Array.isArray(p.flags) ? p.flags : [],
    suspicious: !!p.suspicious,
  };
}

function localYmd(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getSetting() {
  return Setting.findByPk(1);
}

// Defensive HH:MM parser — accepts "8:30" or "08:30"; falls back safely
function parseHHMM(s, fallback) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((s || '').trim());
  if (!m) {
    if (fallback && fallback !== s) return parseHHMM(fallback, '00:00');
    return { h: 0, m: 0 };
  }
  return { h: Number(m[1]), m: Number(m[2]) };
}

function timeOnDay(ref, hhmm, fallback) {
  const { h, m } = parseHHMM(hhmm, fallback || '00:00');
  const d = new Date(ref);
  d.setHours(h, m, 0, 0);
  return d;
}

function graceEndFor(now, setting) {
  const start = timeOnDay(now, setting?.shiftStart, '08:30');
  const grace = Number.isFinite(Number(setting?.graceMinutes))
    ? Number(setting.graceMinutes)
    : 15;
  return new Date(start.getTime() + grace * 60000);
}

/**
 * Only called when check-in is allowed (now <= graceEnd):
 *   now <= shiftStart  -> 'present'
 *   shiftStart < now   -> 'late'
 */
function computeStatus(now, setting) {
  const start = timeOnDay(now, setting?.shiftStart, '08:30');
  if (now <= start) return 'present';
  return 'late';
}

/**
 * Auto check-out: rows on `date` with clockIn but no clockOut, after
 * shift end -> clockOut = shiftEnd, hours computed.
 */
async function applyAutoCheckout(date, setting) {
  if (!setting?.autoCheckout) return;
  const shiftEnd = timeOnDay(
    new Date(date + 'T00:00:00'),
    setting?.shiftEnd,
    '17:30'
  );
  if (new Date() < shiftEnd) return;

  const rows = await Attendance.findAll({
    where: { date, clockOut: null, clockIn: { [Op.ne]: null } },
  });

  for (const r of rows) {
    r.clockOut = shiftEnd;
    if (r.clockIn) {
      const ms = shiftEnd.getTime() - new Date(r.clockIn).getTime();
      if (ms > 0) {
        r.hours = Math.round((ms / 3600000) * 100) / 100;
      }
    }
    await r.save();
  }
}

/**
 * Fill 'absent' for active employees with no row on `date`, once the
 * check-in window has closed (graceEnd passed).
 */
async function fillAbsentForDate(date, setting) {
  const graceEnd = graceEndFor(new Date(date + 'T00:00:00'), setting);

  if (new Date() <= graceEnd) return;

  const employees = await User.findAll({
    where: { role: 'employee', active: true },
    attributes: ['id'],
  });
  const existing = await Attendance.findAll({
    where: { date },
    attributes: ['userId'],
  });
  const have = new Set(existing.map((r) => String(r.userId)));

  const missing = employees.filter((e) => !have.has(String(e.id)));
  if (missing.length === 0) return;

  await Attendance.bulkCreate(
    missing.map((e) => ({
      userId: e.id,
      date,
      status: 'absent',
    }))
  );
}

async function runLazyJobs(date) {
  const setting = await getSetting();
  await applyAutoCheckout(date, setting);
  await fillAbsentForDate(date, setting);
}

// ================================================================
// ANTI-SPOOFING ANALYSIS
// Returns { flags: string[], suspicious: boolean }
// ================================================================
async function analyzeLocation({
  user,
  latitude,
  longitude,
  now,
  setting,
  bodyDeviceId,
  headerDeviceId,
  bodyMockedGps,
  bodyVpnActive,
  bodyCanMockLocation,
  distanceM,
}) {
  const flags = [];

  // 1. Impossible speed vs. previous known location (last attendance row)
  try {
    const prev = await Attendance.findOne({
      where: {
        userId: user.id,
        checkinLat: { [Op.ne]: null },
        checkinLng: { [Op.ne]: null },
      },
      order: [
        ['date', 'DESC'],
        ['clockIn', 'DESC'],
      ],
      limit: 1,
    });
    if (prev && prev.clockIn) {
      const distKm =
        haversine(
          Number(latitude),
          Number(longitude),
          Number(prev.checkinLat),
          Number(prev.checkinLng)
        ) / 1000;
      const hours = (now - new Date(prev.clockIn)) / 3600000;
      const speedKmh = hours > 0 ? distKm / hours : Infinity;
      if (speedKmh > 900) {
        flags.push('IMPOSSIBLE_SPEED');
      }
    }
  } catch (e) {
    // Don't let the heuristic break check-in
    console.warn('Speed check failed:', e.message);
  }

  // 2. Coordinates exactly equal to assigned location (6 decimals)
  if (
    user.assignedLat != null &&
    user.assignedLng != null &&
    Number(latitude).toFixed(6) === Number(user.assignedLat).toFixed(6) &&
    Number(longitude).toFixed(6) === Number(user.assignedLng).toFixed(6)
  ) {
    flags.push('EXACT_ASSIGNED_COORDS');
  }

  // 3. Client-supplied mockedGps flag
  if (bodyMockedGps === true || bodyMockedGps === 'true') {
    flags.push('CLIENT_MOCKED_FLAG');
  }

  // 4. Android mock-location double-check (from jail-monkey on client)
  if (bodyCanMockLocation === true || bodyCanMockLocation === 'true') {
    flags.push('ANDROID_CAN_MOCK');
  }

  // 5. VPN active (client-reported via NetInfo)
  if (bodyVpnActive === true || bodyVpnActive === 'true') {
    flags.push('VPN_ACTIVE');
  }

  // 6. Device ID mismatch between body and header (client tampering signal)
  if (bodyDeviceId && headerDeviceId && String(bodyDeviceId) !== String(headerDeviceId)) {
    flags.push('DEVICE_ID_MISMATCH');
  }

  // 7. Geofence exceeded — optional, controlled by requireLocation
  if (setting?.requireLocation) {
    const radius = user.assignedRadiusM ?? setting.geofenceRadiusM ?? null;
    if (radius != null && distanceM != null && distanceM > radius) {
      flags.push('OUT_OF_RANGE');
    }
  }

  const suspicious =
    flags.length > 0 ||
    flags.includes('IMPOSSIBLE_SPEED') ||
    flags.includes('CLIENT_MOCKED_FLAG') ||
    flags.includes('ANDROID_CAN_MOCK') ||
    flags.includes('OUT_OF_RANGE');

  return { flags, suspicious };
}

// ================================================================
// POST /api/attendance/check-in
// ================================================================
exports.checkIn = async (req, res) => {
  try {
    const { latitude, longitude, city, deviceId, mockedGps, vpnActive, canMockLocation } =
      req.body;
    const headerDeviceId = req.headers['x-device-id'];

    if (latitude == null || longitude == null) {
      return res.status(400).json({
        success: false,
        message: 'latitude and longitude required',
      });
    }

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        message: 'deviceId required',
      });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const setting = await getSetting();
    const now = new Date();
    const today = localYmd(now);

    // Check-in window closed?
    const graceEnd = graceEndFor(now, setting);
    if (now > graceEnd) {
      const hh = String(graceEnd.getHours()).padStart(2, '0');
      const mm = String(graceEnd.getMinutes()).padStart(2, '0');
      return res.status(403).json({
        success: false,
        code: 'CHECKIN_CLOSED',
        message: `Check-in is closed. Grace period ended at ${hh}:${mm}. You are marked absent for today.`,
      });
    }

    // Already punched today?
    const existing = await Attendance.findOne({
      where: { userId: user.id, date: today },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Already checked in today',
      });
    }

    // device binding
    if (!user.deviceId) {
      user.deviceId = deviceId;
      user.deviceBoundAt = now;
    } else if (user.deviceId !== deviceId) {
      return res.status(403).json({
        success: false,
        code: 'DEVICE_MISMATCH',
        message: 'Device mismatch — use your registered phone',
      });
    }

    // distance from assigned location
    let distanceM = null;
    if (user.assignedLat != null && user.assignedLng != null) {
      distanceM = Math.round(
        haversine(
          Number(latitude),
          Number(longitude),
          user.assignedLat,
          user.assignedLng
        )
      );
    }

    // status — only present or late by the time we get here
    const status = computeStatus(now, setting);

    // selfie
    let selfieUrl = null;
    if (req.file) {
      selfieUrl = `/uploads/selfies/${req.file.filename}`;
    }

    // --- Anti-spoofing analysis ---
    const { flags, suspicious } = await analyzeLocation({
      user,
      latitude,
      longitude,
      now,
      setting,
      bodyDeviceId: deviceId,
      headerDeviceId,
      bodyMockedGps: mockedGps,
      bodyVpnActive: vpnActive,
      bodyCanMockLocation: canMockLocation,
      distanceM,
    });

    const record = await Attendance.create({
      userId: user.id,
      date: today,
      clockIn: now,
      status,
      checkinLat: latitude,
      checkinLng: longitude,
      checkinCity: city || null,
      mockedGps: mockedGps === true || mockedGps === 'true',
      distanceM,
      selfieUrl,
      deviceId,
      // NEW
      flags,
      suspicious,
    });

    await user.save();

    await applyAutoCheckout(today, setting);

    const fresh = await Attendance.findByPk(record.id);

    res.status(201).json({
      success: true,
      message: 'Checked in',
      data: publicAttendance({ ...fresh.toJSON(), user }),
    });
  } catch (error) {
    console.error('Error in check-in:', error);
    res
      .status(500)
      .json({ success: false, message: 'Check-in failed', error: error.message });
  }
};

// ================================================================
// GET /api/attendance/me
// ================================================================
exports.myHistory = async (req, res) => {
  try {
    const { from, to } = req.query;
    const where = { userId: req.user.id };
    if (from || to) {
      where.date = {};
      if (from) where.date[Op.gte] = from;
      if (to) where.date[Op.lte] = to;
    }

    const rows = await Attendance.findAll({
      where,
      order: [['date', 'DESC']],
    });

    res.status(200).json({ success: true, data: rows.map(publicAttendance) });
  } catch (error) {
    console.error('Error in myHistory:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to fetch history', error: error.message });
  }
};

// ================================================================
// GET /api/attendance
// ================================================================
exports.list = async (req, res) => {
  try {
    const { userId, status, supervisorId, from, to, search, suspicious } = req.query;

    const today = localYmd();
    const setting = await getSetting();
    await applyAutoCheckout(today, setting);
    await fillAbsentForDate(today, setting);

    const where = {};
    if (userId) where.userId = userId;
    if (status) where.status = status;
    if (suspicious === 'true') where.suspicious = true;
    if (from || to) {
      where.date = {};
      if (from) where.date[Op.gte] = from;
      if (to) where.date[Op.lte] = to;
    }

    const userWhere = { role: 'employee' };
    if (req.user.role === 'supervisor') {
      userWhere.supervisorId = req.user.id;
    } else if (supervisorId) {
      userWhere.supervisorId = supervisorId;
    }
    if (search) {
      userWhere[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { employeeCode: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const rows = await Attendance.findAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          where: userWhere,
          attributes: ['id', 'name', 'employeeCode', 'supervisorId'],
          include: [{ model: User, as: 'supervisor', attributes: ['id', 'name'] }],
        },
      ],
      order: [
        ['date', 'DESC'],
        ['clockIn', 'DESC'],
      ],
    });

    res.status(200).json({ success: true, data: rows.map(publicAttendance) });
  } catch (error) {
    console.error('Error in attendance list:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to fetch attendance', error: error.message });
  }
};

// ================================================================
// GET /api/attendance/summary/today
// ================================================================
exports.todaySummary = async (req, res) => {
  try {
    const today = localYmd();
    const setting = await getSetting();

    await applyAutoCheckout(today, setting);
    await fillAbsentForDate(today, setting);

    const rows = await Attendance.findAll({ where: { date: today } });

    const counts = { present: 0, late: 0, absent: 0, on_leave: 0 };
    let suspiciousCount = 0;
    rows.forEach((r) => {
      if (r.status in counts) counts[r.status]++;
      if (r.suspicious) suspiciousCount++;
    });

    const totalEmployees = await User.count({
      where: { role: 'employee', active: true },
    });

    res.status(200).json({
      success: true,
      data: {
        date: today,
        totalEmployees,
        ...counts,
        checkedIn: counts.present + counts.late,
        suspicious: suspiciousCount,
      },
    });
  } catch (error) {
    console.error('Error in todaySummary:', error);
    res
      .status(500)
      .json({ success: false, message: 'Failed to fetch summary', error: error.message });
  }
};

// ================================================================
// GET /api/attendance/count
// ================================================================
exports.totalCount = async (req, res) => {
  try {
    const count = await Attendance.count();
    res.status(200).json({ success: true, data: { total: count } });
  } catch (error) {
    console.error('Error in totalCount:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to count attendance',
      error: error.message,
    });
  }
};

exports._runLazyJobs = runLazyJobs;