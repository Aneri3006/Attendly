import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz, isWorkingDay } from '../services/attendanceRules.js';
import {
  cancelScheduledParentEmails,
  scheduleParentEmailsForDate,
} from '../services/emailService.js';

const router = express.Router();

router.get('/my', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query(
      `SELECT lr.*, u.full_name AS reviewed_by_name
       FROM leave_requests lr
       LEFT JOIN users u ON u.id = lr.reviewed_by
       WHERE lr.student_id = $1
       ORDER BY lr.leave_date DESC, lr.created_at DESC`,
      [req.student.id]
    );
    res.json({ leaves: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const { leave_date, reason } = req.body || {};
    if (!leave_date || !reason || !reason.trim()) {
      return res.status(400).json({ error: 'Leave date and reason are required.' });
    }

    const dateStr = String(leave_date).slice(0, 10);
    const dayObj = new Date(`${dateStr}T12:00:00+05:30`);
    if (Number.isNaN(dayObj.getTime())) {
      return res.status(400).json({ error: 'Invalid leave date.' });
    }
    const dayOfWeek = getDatePartsInTz(dayObj, config.timezone).dayOfWeek;
    if (!isWorkingDay(dayOfWeek)) {
      return res.status(400).json({
        error: 'Saturday and Sunday are weekly holidays. Leave can only be applied for Monday–Friday.',
      });
    }

    const db = getDb();
    const existing = await db.query(
      'SELECT * FROM leave_requests WHERE student_id = $1 AND leave_date = $2',
      [req.student.id, dateStr]
    );

    if (existing.rows.length && !['Rejected', 'Cancelled'].includes(existing.rows[0].status)) {
      return res.status(409).json({
        error: `A leave request already exists for ${dateStr} (${existing.rows[0].status}).`,
      });
    }

    const { rows } = await db.query(
      `INSERT INTO leave_requests (student_id, leave_date, reason, status)
       VALUES ($1, $2, $3, 'Pending')
       ON CONFLICT (student_id, leave_date)
       DO UPDATE SET
         reason = EXCLUDED.reason,
         status = 'Pending',
         reviewed_by = NULL,
         reviewed_at = NULL,
         admin_note = '',
         updated_at = NOW()
       RETURNING *`,
      [req.student.id, dateStr, reason.trim()]
    );

    res.status(201).json({
      message: 'Leave application submitted and awaiting Admin approval.',
      leave: rows[0],
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const leaveRes = await db.query('SELECT * FROM leave_requests WHERE id = $1', [req.params.id]);
    if (!leaveRes.rows.length) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }
    const leave = leaveRes.rows[0];

    if (req.user.role === 'student' && leave.student_id !== req.student?.id) {
      return res.status(403).json({ error: 'You can only cancel your own leave requests.' });
    }
    if (!['admin', 'student'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Not authorized to cancel leave.' });
    }

    const { rows } = await db.query(
      `UPDATE leave_requests
       SET status = 'Cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [leave.id]
    );

    const dateStr = String(leave.leave_date).slice(0, 10);

    // Remove auto-created 'On Leave' placeholder if student hasn't checked in
    await db.query(
      `DELETE FROM attendance_records
       WHERE student_id = $1 AND attendance_date = $2 AND status = 'On Leave' AND check_in_time IS NULL`,
      [leave.student_id, dateStr]
    );

    // CRITICAL REQUIREMENT: If leave is cancelled, stop future scheduled notifications
    const cancelledEmails = await cancelScheduledParentEmails(leave.student_id, dateStr);

    res.json({
      message: 'Leave cancelled. Any scheduled parent notifications for this leave have been stopped.',
      leave: rows[0],
      cancelledEmails,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const { status = 'All', date = '', search = '' } = req.query;
    const params = [];
    let where = 'WHERE 1=1';

    if (status && status !== 'All') {
      params.push(status);
      where += ` AND lr.status = $${params.length}`;
    }
    if (date) {
      params.push(date);
      where += ` AND lr.leave_date = $${params.length}`;
    }

    const { rows } = await db.query(
      `SELECT
        lr.*,
        s.student_code,
        s.full_name,
        s.email,
        s.department,
        s.batch,
        s.parent_name,
        s.parent_email,
        u.full_name AS reviewed_by_name
      FROM leave_requests lr
      JOIN students s ON s.id = lr.student_id
      LEFT JOIN users u ON u.id = lr.reviewed_by
      ${where}
      ORDER BY
        CASE WHEN lr.status = 'Pending' THEN 0 ELSE 1 END,
        lr.leave_date DESC,
        lr.created_at DESC`,
      params
    );

    const q = search.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.full_name.toLowerCase().includes(q) ||
            r.student_code.toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q)
        )
      : rows;

    res.json({ leaves: filtered });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/review', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { status, admin_note = '' } = req.body || {};
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ error: 'Review status must be Approved or Rejected.' });
    }

    const db = getDb();
    const leaveRes = await db.query('SELECT * FROM leave_requests WHERE id = $1', [req.params.id]);
    if (!leaveRes.rows.length) {
      return res.status(404).json({ error: 'Leave request not found.' });
    }

    const { rows } = await db.query(
      `UPDATE leave_requests
       SET status = $1,
           admin_note = $2,
           reviewed_by = $3,
           reviewed_at = NOW(),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, admin_note, req.user.id, req.params.id]
    );
    const updated = rows[0];
    const dateStr = String(updated.leave_date).slice(0, 10);

    let scheduledEmails = [];
    if (status === 'Approved') {
      // Create On Leave attendance record if student isn't already Present
      await db.query(
        `INSERT INTO attendance_records (
          student_id, attendance_date, status, punctuality, verification_method, marked_by, notes
        ) VALUES ($1, $2, 'On Leave', 'N/A', 'Leave System', $3, $4)
        ON CONFLICT (student_id, attendance_date)
        DO UPDATE SET
          status = CASE WHEN attendance_records.status = 'Present' THEN attendance_records.status ELSE 'On Leave' END,
          notes = CASE WHEN attendance_records.status = 'Present' THEN attendance_records.notes ELSE EXCLUDED.notes END,
          updated_at = NOW()`,
        [updated.student_id, dateStr, req.user.id, `Approved leave: ${updated.reason}`]
      );
      scheduledEmails = await scheduleParentEmailsForDate(updated.student_id, dateStr, 'On Leave');
    } else {
      await cancelScheduledParentEmails(updated.student_id, dateStr);
    }

    res.json({
      message:
        status === 'Approved'
          ? 'Leave approved and 11:00 AM / 3:00 PM parent notifications scheduled.'
          : 'Leave application rejected.',
      leave: updated,
      scheduledEmails,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
