import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz } from '../services/attendanceRules.js';
import { dispatchParentEmailsForSlot } from '../services/emailService.js';
import { syncApprovedLeavesForDate } from '../services/scheduler.js';

const router = express.Router();

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const { status = 'All', slot = 'All', date = '' } = req.query;
    const params = [];
    let where = 'WHERE 1=1';

    if (status && status !== 'All') {
      params.push(status);
      where += ` AND pel.status = $${params.length}`;
    }
    if (slot && slot !== 'All') {
      params.push(slot);
      where += ` AND pel.email_slot = $${params.length}`;
    }
    if (date) {
      params.push(date);
      where += ` AND pel.attendance_date = $${params.length}`;
    }

    const { rows } = await db.query(
      `SELECT
        pel.*,
        s.student_code,
        s.full_name AS student_name,
        s.parent_name,
        s.department
      FROM parent_email_logs pel
      JOIN students s ON s.id = pel.student_id
      ${where}
      ORDER BY pel.attendance_date DESC, pel.email_slot ASC, pel.created_at DESC
      LIMIT 200`,
      params
    );

    const summary = {
      total: rows.length,
      sent: rows.filter((r) => r.status === 'Sent').length,
      scheduled: rows.filter((r) => r.status === 'Scheduled').length,
      cancelled: rows.filter((r) => r.status === 'Cancelled').length,
      failed: rows.filter((r) => r.status === 'Failed').length,
    };

    res.json({ emails: rows, summary });
  } catch (err) {
    next(err);
  }
});

router.post('/trigger', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { slot = '11_00_AM', date } = req.body || {};
    if (!['11_00_AM', '03_00_PM'].includes(slot)) {
      return res.status(400).json({ error: 'slot must be 11_00_AM or 03_00_PM.' });
    }
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const targetDate = date || parts.dateStr;

    await syncApprovedLeavesForDate(targetDate);
    const result = await dispatchParentEmailsForSlot(slot, targetDate);

    res.json({
      message: result.skipped
        ? `Skipped: ${result.reason}`
        : `Processed ${slot.replace('_', ':').replace('_', ' ')} batch for ${targetDate}: ${result.sentCount} email(s) sent.`,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
