import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz } from '../services/attendanceRules.js';
import {
  recomputeVehicleFlags,
  autoLinkVehiclesToStudents,
} from '../services/vehicleRegistryService.js';

const router = express.Router();

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const { search = '', status = 'All', flaggedOnly = 'false' } = req.query;
    const parts = getDatePartsInTz(new Date(), config.timezone);

    const { rows } = await db.query(
      `SELECT
        sv.*,
        s.student_code,
        s.full_name AS linked_student_name,
        s.group_number,
        s.department,
        (
          SELECT hv.helmet_status
          FROM helmet_verifications hv
          WHERE hv.vehicle_id = sv.id AND hv.entry_date = $1
          ORDER BY hv.entry_time DESC
          LIMIT 1
        ) AS today_helmet_status,
        (
          SELECT hv.entry_allowed
          FROM helmet_verifications hv
          WHERE hv.vehicle_id = sv.id AND hv.entry_date = $1
          ORDER BY hv.entry_time DESC
          LIMIT 1
        ) AS today_entry_allowed,
        (
          SELECT hv.id
          FROM helmet_verifications hv
          WHERE hv.vehicle_id = sv.id AND hv.entry_date = $1
          ORDER BY hv.entry_time DESC
          LIMIT 1
        ) AS today_verification_id
      FROM student_vehicles sv
      LEFT JOIN students s ON s.id = sv.student_id
      ORDER BY COALESCE(sv.serial_no, sv.id) ASC, sv.id ASC`,
      [parts.dateStr]
    );

    const q = search.trim().toLowerCase();
    let list = rows;
    if (q) {
      list = list.filter(
        (v) =>
          v.student_name.toLowerCase().includes(q) ||
          v.vehicle_number.toLowerCase().includes(q) ||
          (v.student_code || '').toLowerCase().includes(q)
      );
    }
    if (status && status !== 'All') {
      list = list.filter((v) => v.registration_status === status);
    }
    if (flaggedOnly === 'true') {
      list = list.filter((v) => v.format_flag || v.duplicate_vehicle_flag || v.link_status === 'Ambiguous');
    }

    res.json({
      vehicles: list,
      summary: {
        totalVehicles: rows.length,
        flaggedCount: rows.filter((v) => v.format_flag || v.duplicate_vehicle_flag).length,
        linkedCount: rows.filter((v) => v.student_id != null).length,
        ambiguousCount: rows.filter((v) => v.link_status === 'Ambiguous').length,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { serial_no, student_id, student_name, vehicle_number } = req.body || {};
    if (!vehicle_number || (!student_name && !student_id)) {
      return res.status(400).json({ error: 'Student name (or ID) and vehicle number are required.' });
    }

    const db = getDb();
    let resolvedName = (student_name || '').trim();
    let resolvedStudentId = student_id ? Number(student_id) : null;
    let linkStatus = 'Unlinked';

    if (resolvedStudentId) {
      const sRes = await db.query('SELECT id, full_name FROM students WHERE id = $1', [
        resolvedStudentId,
      ]);
      if (!sRes.rows.length) {
        return res.status(404).json({ error: 'Selected student not found.' });
      }
      if (!resolvedName) resolvedName = sRes.rows[0].full_name;
      linkStatus = 'Linked';
    }

    let nextSerial = serial_no ? Number(serial_no) : null;
    if (!nextSerial) {
      const maxRes = await db.query('SELECT COALESCE(MAX(serial_no), 0)::int AS max_s FROM student_vehicles');
      nextSerial = maxRes.rows[0].max_s + 1;
    }

    const { rows } = await db.query(
      `INSERT INTO student_vehicles (serial_no, student_id, student_name, vehicle_number, link_status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [nextSerial, resolvedStudentId, resolvedName, vehicle_number.trim(), linkStatus]
    );

    if (resolvedStudentId) {
      await db.query(
        `UPDATE students SET has_vehicle = TRUE, vehicle_number = $1, updated_at = NOW() WHERE id = $2`,
        [vehicle_number.trim(), resolvedStudentId]
      );
    }

    await recomputeVehicleFlags();
    if (!resolvedStudentId) {
      await autoLinkVehiclesToStudents();
    }

    const updatedRes = await db.query('SELECT * FROM student_vehicles WHERE id = $1', [rows[0].id]);
    res.status(201).json({
      message: 'Vehicle registration saved.',
      vehicle: updatedRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const db = getDb();
    const existing = await db.query('SELECT * FROM student_vehicles WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) {
      return res.status(404).json({ error: 'Vehicle record not found.' });
    }
    const cur = existing.rows[0];
    const b = req.body || {};

    const nextStudentId =
      b.student_id !== undefined ? (b.student_id ? Number(b.student_id) : null) : cur.student_id;
    const nextLinkStatus = nextStudentId ? 'Linked' : 'Unlinked';

    await db.query(
      `UPDATE student_vehicles
       SET serial_no = $1,
           student_id = $2,
           student_name = $3,
           vehicle_number = $4,
           registration_status = $5,
           link_status = $6,
           updated_at = NOW()
       WHERE id = $7`,
      [
        b.serial_no !== undefined ? Number(b.serial_no) : cur.serial_no,
        nextStudentId,
        b.student_name !== undefined ? b.student_name.trim() : cur.student_name,
        b.vehicle_number !== undefined ? b.vehicle_number.trim() : cur.vehicle_number,
        b.registration_status || cur.registration_status,
        nextLinkStatus,
        req.params.id,
      ]
    );

    if (nextStudentId) {
      await db.query(
        `UPDATE students SET has_vehicle = TRUE, vehicle_number = $1, updated_at = NOW() WHERE id = $2`,
        [b.vehicle_number !== undefined ? b.vehicle_number.trim() : cur.vehicle_number, nextStudentId]
      );
    }

    await recomputeVehicleFlags();
    const updatedRes = await db.query('SELECT * FROM student_vehicles WHERE id = $1', [req.params.id]);
    res.json({ message: 'Vehicle details updated.', vehicle: updatedRes.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/link-student', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { studentId } = req.body || {};
    if (!studentId) {
      return res.status(400).json({ error: 'Please select a student to link.' });
    }
    const db = getDb();
    const [vehRes, stuRes] = await Promise.all([
      db.query('SELECT * FROM student_vehicles WHERE id = $1', [req.params.id]),
      db.query('SELECT * FROM students WHERE id = $1 AND is_active = TRUE', [studentId]),
    ]);
    if (!vehRes.rows.length) return res.status(404).json({ error: 'Vehicle not found.' });
    if (!stuRes.rows.length) return res.status(404).json({ error: 'Student not found.' });

    const { rows } = await db.query(
      `UPDATE student_vehicles
       SET student_id = $1, link_status = 'Linked', updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [studentId, req.params.id]
    );
    await db.query(
      `UPDATE students SET has_vehicle = TRUE, vehicle_number = $1, updated_at = NOW() WHERE id = $2`,
      [vehRes.rows[0].vehicle_number, studentId]
    );

    res.json({ message: `Linked vehicle to ${stuRes.rows[0].full_name}.`, vehicle: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query(
      'DELETE FROM student_vehicles WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Vehicle record not found.' });
    }
    await recomputeVehicleFlags();
    res.json({ message: 'Vehicle removed from register.' });
  } catch (err) {
    next(err);
  }
});

export default router;
