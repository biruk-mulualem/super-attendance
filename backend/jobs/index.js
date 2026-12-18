// backend/jobs/index.js
'use strict';

const cron = require('node-cron');
const db = require('../models');
const { Attendance, Setting } = db;

// ============================================================================
// AUTO CHECK-OUT JOB
// ----------------------------------------------------------------------------
// Every day at 23:59 (server local time) we close any attendance records that
// were opened (clockIn set) but never closed (clockOut is null).
// For each row:
//   - clockOut = today's shiftEnd (from settings, default 17:30)
//   - hours    = (clockOut - clockIn) / 3600000, rounded to 2 decimals
//
// The job is skipped if:
//   - settings.autoCheckout === false
//   - a record already has a clockOut
//   - the record has no clockIn (absent / on_leave rows)
// ============================================================================

async function runAutoCheckout() {
  try {
    const setting = await Setting.findByPk(1);
    if (!setting) {
      console.log('[autoCheckout] settings row missing — skipping');
      return;
    }
    if (!setting.autoCheckout) {
      console.log('[autoCheckout] disabled in settings — skipping');
      return;
    }

    const now = new Date();
    const today = now.toISOString().slice(0, 10); // YYYY-MM-DD

    // Build the shift-end Date for today
    const [sh, sm] = (setting.shiftEnd || '17:30').split(':').map(Number);
    const shiftEnd = new Date(now);
    shiftEnd.setHours(sh, sm, 0, 0);

    // Find today's open rows
    const openRows = await Attendance.findAll({
      where: {
        date: today,
        clockIn: { [db.Sequelize.Op.ne]: null },
        clockOut: null,
      },
    });

    let updated = 0;

    for (const row of openRows) {
      const clockIn = new Date(row.clockIn);

      // If they checked in AFTER shift end, just close at clockIn (0 hours)
      const clockOut = clockIn > shiftEnd ? clockIn : shiftEnd;

      const hours =
        Math.round(((clockOut.getTime() - clockIn.getTime()) / 3600000) * 100) / 100;

      await row.update({
        clockOut,
        hours: Math.max(0, hours),
      });
      updated++;
    }

    console.log(
      `[autoCheckout] ${today}: updated ${updated} of ${openRows.length} open record(s)`
    );
  } catch (err) {
    console.error('[autoCheckout] failed:', err.message);
  }
}

// ============================================================================
// SCHEDULER
// ============================================================================

function startAutoCheckoutJob() {
  // Cron expression: "59 23 * * *" = 23:59 every day
  // Format: minute hour day-of-month month day-of-week
  cron.schedule('59 23 * * *', () => {
    runAutoCheckout();
  });

  console.log('🕒 Auto check-out cron job scheduled (23:59 daily)');
}

// Export both so you can also trigger it manually if needed
module.exports = {
  startAutoCheckoutJob,
  runAutoCheckout,
};