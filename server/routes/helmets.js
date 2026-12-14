import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz } from '../services/attendanceRules.js';

const router = express.Router();

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const dateStr = req.query.date || parts.dateStr;

    const [logsRes, vehiclesRes, settingsRes] = await Promise.all([
      db.query(
        `SELECT
          hv.*,
          sv.serial_no,
          sv.student_name AS vehicle_student_name,
          sv.vehicle_number,
          s.student_code,
          s.full_name AS linked_student_name,
          s.group_number
        FROM helmet_verifications hv
        JOIN student_vehicles sv ON sv.id = hv.vehicle_id
        LEFT JOIN students s ON s.id = COALESCE(hv.student_id, sv.student_id)
        WHERE hv.entry_date = $1
        ORDER BY hv.entry_time DESC`,
        [dateStr]
      ),
      db.query(
        `SELECT sv.*, s.student_code, s.full_name AS linked_student_name
         FROM student_vehicles sv
         LEFT JOIN students s ON s.id = sv.student_id
         ORDER BY COALESCE(sv.serial_no, sv.id) ASC`
      ),
      db.query('SELECT helmet_fine_policy_enabled, helmet_fine_amount FROM company_settings WHERE id = 1'),
    ]);

    const logs = logsRes.rows;
    const verifiedVehicleIds = new Set(
      logs.filter((l) => l.helmet_status === 'Verified').map((l) => l.vehicle_id)
    );
    const notVerifiedVehicleIds = new Set(
      logs.filter((l) => l.helmet_status === 'Not Verified').map((l) => l.vehicle_id)
    );

    const pendingVehicles = vehiclesRes.rows.filter(
      (v) => !verifiedVehicleIds.has(v.id) && !notVerifiedVehicleIds.has(v.id)
    );
    const failedLogs = logs.filter((l) => l.helmet_status === 'Not Verified');

    res.json({
      date: dateStr,
      logs,
      pendingVehicles,
      failedLogs,
      policy: settingsRes.rows[0] || { helmet_fine_policy_enabled: false, helmet_fine_amount: 0 },
      summary: {
        totalRegisteredVehicles: vehiclesRes.rows.length,
        verifiedEntries: logs.filter((l) => l.helmet_status === 'Verified').length,
        notVerifiedBlocked: failedLogs.length,
        pendingVerification: pendingVehicles.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Strict Helmet Safety Vehicle Entry Check-In:
 * - Admin/Security must explicitly pass helmetConfirmed === true.
 * - Never auto-marks anyone as wearing a helmet.
 * - If not confirmed, logs NOT VERIFIED and blocks entry (entry_allowed = false).
 * - Never applies a monetary fine unless helmet_fine_policy_enabled is explicitly true.
 */
router.post('/entry', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { vehicleId, helmetConfirmed, notes = '', date } = req.body || {};
    if (!vehicleId) {
      return res.status(400).json({ error: 'vehicleId is required.' });
    }

    const db = getDb();
    const [vehRes, settingsRes] = await Promise.all([
      db.query('SELECT * FROM student_vehicles WHERE id = $1', [vehicleId]),
      db.query('SELECT * FROM company_settings WHERE id = 1'),
    ]);

    if (!vehRes.rows.length) {
      return res.status(404).json({ error: 'Registered vehicle not found.' });
    }
    const vehicle = vehRes.rows[0];
    const settings = settingsRes.rows[0];
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const entryDate = date || parts.dateStr;

    const isVerified = helmetConfirmed === true;
    const helmetStatus = isVerified ? 'Verified' : 'Not Verified';
    const entryAllowed = isVerified;
    const fineAmount =
      !isVerified && settings.helmet_fine_policy_enabled
        ? Number(settings.helmet_fine_amount || 0)
        : 0;

    const { rows } = await db.query(
      `INSERT INTO helmet_verifications (
        vehicle_id, student_id, entry_date, entry_time, helmet_status,
        entry_allowed, verified_by, verified_by_name, verified_at, notes, fine_amount
      ) VALUES ($1, $2, $3, NOW(), $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        vehicle.id,
        vehicle.student_id,
        entryDate,
        helmetStatus,
        entryAllowed,
        req.user.id,
        req.user.full_name,
        isVerified ? new Date().toISOString() : null,
        notes || (isVerified ? 'Helmet verified by authorized staff' : 'Blocked: Helmet not confirmed'),
        fineAmount,
      ]
    );

    if (!isVerified) {
      return res.status(403).json({
        error: `NOT VERIFIED: Helmet safety check failed for ${vehicle.vehicle_number} (${vehicle.student_name}). Vehicle entry is blocked until helmet is confirmed.`,
        code: 'HELMET_NOT_VERIFIED',
        verification: rows[0],
      });
    }

    res.status(201).json({
      message: `Helmet verified for ${vehicle.vehicle_number} (${vehicle.student_name}). Vehicle entry approved.`,
      verification: rows[0],
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/verify', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { helmetConfirmed, notes = '' } = req.body || {};
    if (helmetConfirmed !== true) {
      return res.status(400).json({
        error: 'Explicit helmet confirmation (helmetConfirmed: true) is required to approve entry.',
      });
    }
    const db = getDb();
    const { rows } = await db.query(
      `UPDATE helmet_verifications
       SET helmet_status = 'Verified',
           entry_allowed = TRUE,
           verified_by = $1,
           verified_by_name = $2,
           verified_at = NOW(),
           notes = CASE WHEN $3 <> '' THEN $3 ELSE 'Helmet verified on re-check' END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [req.user.id, req.user.full_name, notes, req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Helmet verification record not found.' });
    }
    res.json({ message: 'Helmet confirmed and vehicle entry approved.', verification: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/policy', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { helmet_fine_policy_enabled, helmet_fine_amount = 0 } = req.body || {};
    const db = getDb();
    const { rows } = await db.query(
      `UPDATE company_settings
       SET helmet_fine_policy_enabled = $1,
           helmet_fine_amount = $2,
           updated_at = NOW()
       WHERE id = 1
       RETURNING helmet_fine_policy_enabled, helmet_fine_amount`,
      [Boolean(helmet_fine_policy_enabled), Number(helmet_fine_amount || 0)]
    );
    res.json({ message: 'Helmet safety policy updated.', policy: rows[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
