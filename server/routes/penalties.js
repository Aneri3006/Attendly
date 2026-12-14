import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz } from '../services/attendanceRules.js';

const router = express.Router();

router.get('/my', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query(
      `SELECT p.*, s.full_name, s.student_code
       FROM penalties p
       JOIN students s ON s.id = p.student_id
       WHERE p.student_id = $1
       ORDER BY p.penalty_date DESC, p.created_at DESC`,
      [req.student.id]
    );
    res.json({ penalties: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const { period = 'all', status = 'All', search = '', date } = req.query;
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const refDate = date || parts.dateStr;

    let dateCondition = '';
    const params = [];

    if (period === 'daily') {
      params.push(refDate);
      dateCondition = `AND p.penalty_date = $${params.length}`;
    } else if (period === 'weekly') {
      params.push(refDate);
      dateCondition = `AND p.penalty_date >= ($${params.length}::date - INTERVAL '6 days') AND p.penalty_date <= $${params.length}::date`;
    } else if (period === 'monthly') {
      params.push(refDate.slice(0, 7));
      dateCondition = `AND TO_CHAR(p.penalty_date, 'YYYY-MM') = $${params.length}`;
    }

    if (status && status !== 'All') {
      params.push(status);
      dateCondition += ` AND p.status = $${params.length}`;
    }

    const { rows } = await db.query(
      `SELECT
        p.*,
        s.full_name,
        s.student_code,
        s.department,
        s.batch
      FROM penalties p
      JOIN students s ON s.id = p.student_id
      WHERE 1=1 ${dateCondition}
      ORDER BY p.penalty_date DESC, p.check_in_time DESC`,
      params
    );

    const searchLower = search.trim().toLowerCase();
    const filtered = searchLower
      ? rows.filter(
          (r) =>
            r.full_name.toLowerCase().includes(searchLower) ||
            r.student_code.toLowerCase().includes(searchLower)
        )
      : rows;

    const studentTotalsRes = await db.query(
      `SELECT
        s.id AS student_id,
        s.student_code,
        s.full_name,
        s.department,
        COUNT(p.id)::int AS late_count,
        COALESCE(SUM(p.amount), 0)::numeric AS total_fine,
        COALESCE(SUM(CASE WHEN p.status = 'Paid' THEN p.amount ELSE 0 END), 0)::numeric AS paid_fine,
        COALESCE(SUM(CASE WHEN p.status = 'Unpaid' THEN p.amount ELSE 0 END), 0)::numeric AS unpaid_fine
      FROM students s
      LEFT JOIN penalties p ON p.student_id = s.id
      WHERE s.is_active = TRUE
      GROUP BY s.id, s.student_code, s.full_name, s.department
      HAVING COUNT(p.id) > 0
      ORDER BY unpaid_fine DESC, total_fine DESC`
    );

    const totalAmount = filtered.reduce((sum, r) => sum + Number(r.amount), 0);
    const paidAmount = filtered
      .filter((r) => r.status === 'Paid')
      .reduce((sum, r) => sum + Number(r.amount), 0);
    const unpaidAmount = filtered
      .filter((r) => r.status === 'Unpaid')
      .reduce((sum, r) => sum + Number(r.amount), 0);

    res.json({
      penalties: filtered,
      studentTotals: studentTotalsRes.rows.map((r) => ({
        ...r,
        total_fine: Number(r.total_fine),
        paid_fine: Number(r.paid_fine),
        unpaid_fine: Number(r.unpaid_fine),
      })),
      summary: {
        count: filtered.length,
        totalAmount,
        paidAmount,
        unpaidAmount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!['Paid', 'Unpaid'].includes(status)) {
      return res.status(400).json({ error: 'Status must be Paid or Unpaid.' });
    }
    const db = getDb();
    const paidAt = status === 'Paid' ? new Date().toISOString() : null;
    const { rows } = await db.query(
      `UPDATE penalties
       SET status = $1,
           paid_at = $2,
           marked_by = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, paidAt, req.user.id, req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Penalty record not found.' });
    }
    res.json({ message: `Penalty marked as ${status}.`, penalty: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
