import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireCompanyNetwork, verifyGeolocation } from '../middleware/networkGuard.js';
import { getDatePartsInTz } from '../services/attendanceRules.js';

const router = express.Router();

// Student periodic location ping while on company Wi-Fi & tracking enabled
router.post(
  '/ping',
  requireAuth,
  requireRole('student'),
  requireCompanyNetwork,
  async (req, res, next) => {
    try {
      const { latitude, longitude, accuracy, source } = req.body || {};
      const settings = req.companySettings;
      const locationResult = verifyGeolocation(latitude, longitude, accuracy, settings);

      if (!locationResult.hasCoords) {
        return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      }

      const db = getDb();
      const parts = getDatePartsInTz(new Date(), config.timezone);

      const { rows } = await db.query(
        `INSERT INTO location_logs (
          student_id, attendance_date, latitude, longitude, accuracy_m,
          distance_m, inside_geofence, wifi_verified, client_ip, source
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *`,
        [
          req.student.id,
          parts.dateStr,
          locationResult.latitude,
          locationResult.longitude,
          locationResult.accuracy,
          locationResult.distanceMeters,
          Boolean(locationResult.insideGeofence),
          req.networkStatus.authorized,
          req.networkStatus.clientIp,
          source || 'Live Tracker',
        ]
      );

      res.status(201).json({
        log: rows[0],
        location: locationResult,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/my-history', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const dateStr = req.query.date || parts.dateStr;

    const { rows } = await db.query(
      `SELECT * FROM location_logs
       WHERE student_id = $1 AND attendance_date = $2
       ORDER BY recorded_at DESC
       LIMIT 50`,
      [req.student.id, dateStr]
    );
    res.json({ date: dateStr, logs: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/live', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const dateStr = req.query.date || parts.dateStr;

    const [settingsRes, latestRes, trailRes] = await Promise.all([
      db.query('SELECT * FROM company_settings WHERE id = 1'),
      db.query(
        `SELECT DISTINCT ON (s.id)
          s.id AS student_id,
          s.student_code,
          s.full_name,
          s.department,
          s.batch,
          ar.status AS attendance_status,
          ar.punctuality,
          ll.latitude,
          ll.longitude,
          ll.distance_m,
          ll.accuracy_m,
          ll.inside_geofence,
          ll.wifi_verified,
          ll.client_ip,
          ll.source,
          ll.recorded_at
        FROM students s
        LEFT JOIN attendance_records ar
          ON ar.student_id = s.id AND ar.attendance_date = $1
        LEFT JOIN location_logs ll
          ON ll.student_id = s.id AND ll.attendance_date = $1
        WHERE s.is_active = TRUE
        ORDER BY s.id, ll.recorded_at DESC NULLS LAST`,
        [dateStr]
      ),
      db.query(
        `SELECT ll.*, s.full_name, s.student_code
         FROM location_logs ll
         JOIN students s ON s.id = ll.student_id
         WHERE ll.attendance_date = $1
         ORDER BY ll.recorded_at DESC
         LIMIT 100`,
        [dateStr]
      ),
    ]);

    const settings = settingsRes.rows[0];
    res.json({
      date: dateStr,
      office: {
        companyName: settings.company_name,
        latitude: Number(settings.office_latitude),
        longitude: Number(settings.office_longitude),
        radiusMeters: Number(settings.office_radius_meters),
      },
      students: latestRes.rows,
      recentPings: trailRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
