import express from 'express';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireCompanyNetwork, verifyGeolocation } from '../middleware/networkGuard.js';
import {
  evaluatePunctuality,
  getDatePartsInTz,
  isWorkingDay,
} from '../services/attendanceRules.js';
import {
  cancelScheduledParentEmails,
  scheduleParentEmailsForDate,
} from '../services/emailService.js';

const router = express.Router();

async function performStudentCheckIn({
  student,
  now,
  settings,
  networkStatus,
  locationResult,
  verificationMethod = 'Dashboard',
}) {
  const db = getDb();
  const parts = getDatePartsInTz(now, config.timezone);

  if (!isWorkingDay(parts.dayOfWeek, settings.working_days)) {
    const err = new Error('Today is a weekly holiday (Saturday/Sunday). Check-in is closed.');
    err.status = 400;
    throw err;
  }

  if (settings.require_location_check && !locationResult.verified) {
    const err = new Error(locationResult.reason);
    err.status = 403;
    err.code = 'LOCATION_OUT_OF_GEOFENCE';
    err.location = locationResult;
    throw err;
  }

  // Prevent duplicate check-ins on the same working day
  const existingRes = await db.query(
    'SELECT * FROM attendance_records WHERE student_id = $1 AND attendance_date = $2',
    [student.id, parts.dateStr]
  );
  if (existingRes.rows.length > 0 && existingRes.rows[0].check_in_time) {
    const err = new Error('Duplicate check-in prevented. You have already checked in today.');
    err.status = 409;
    err.code = 'DUPLICATE_CHECK_IN';
    throw err;
  }

  const punctuality = evaluatePunctuality(now, settings.late_cutoff_time, config.timezone);

  let record;
  if (existingRes.rows.length > 0) {
    // Edge case: student had On Leave / Absent row earlier, now physically checks in on company Wi-Fi
    const upd = await db.query(
      `UPDATE attendance_records SET
        check_in_time = $1,
        status = 'Present',
        punctuality = $2,
        wifi_verified = $3,
        client_ip = $4,
        wifi_ssid = $5,
        location_verified = $6,
        checkin_lat = $7,
        checkin_lng = $8,
        checkin_distance_m = $9,
        checkin_accuracy_m = $10,
        verification_method = $11,
        notes = '',
        updated_at = NOW()
      WHERE id = $12
      RETURNING *`,
      [
        now.toISOString(),
        punctuality,
        networkStatus.authorized,
        networkStatus.clientIp,
        networkStatus.detectedSsid,
        locationResult.verified,
        locationResult.latitude,
        locationResult.longitude,
        locationResult.distanceMeters,
        locationResult.accuracy,
        verificationMethod,
        existingRes.rows[0].id,
      ]
    );
    record = upd.rows[0];
    // Cancel any scheduled leave/absent parent emails since student is actually Present
    await cancelScheduledParentEmails(student.id, parts.dateStr);
  } else {
    const ins = await db.query(
      `INSERT INTO attendance_records (
        student_id, attendance_date, check_in_time, status, punctuality,
        wifi_verified, client_ip, wifi_ssid,
        location_verified, checkin_lat, checkin_lng, checkin_distance_m, checkin_accuracy_m,
        verification_method
      ) VALUES ($1, $2, $3, 'Present', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        student.id,
        parts.dateStr,
        now.toISOString(),
        punctuality,
        networkStatus.authorized,
        networkStatus.clientIp,
        networkStatus.detectedSsid,
        locationResult.verified,
        locationResult.latitude,
        locationResult.longitude,
        locationResult.distanceMeters,
        locationResult.accuracy,
        verificationMethod,
      ]
    );
    record = ins.rows[0];
  }

  // IMPORTANT RULE: Late entry (> 10:50 AM) automatically generates ₹200 penalty
  // and NEVER triggers any parent email.
  let penalty = null;
  if (punctuality === 'Late') {
    const penaltyRes = await db.query(
      `INSERT INTO penalties (
        student_id, attendance_id, penalty_date, check_in_time, amount, reason, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'Unpaid')
      ON CONFLICT (attendance_id) DO NOTHING
      RETURNING *`,
      [
        student.id,
        record.id,
        parts.dateStr,
        now.toISOString(),
        Number(settings.late_penalty_amount || 200),
        `Late entry after ${settings.late_cutoff_time} AM`,
      ]
    );
    penalty = penaltyRes.rows[0] || null;
  }

  // Record initial location tracking log if coordinates were provided
  if (locationResult.hasCoords) {
    await db.query(
      `INSERT INTO location_logs (
        student_id, attendance_date, latitude, longitude, accuracy_m,
        distance_m, inside_geofence, wifi_verified, client_ip, source
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        student.id,
        parts.dateStr,
        locationResult.latitude,
        locationResult.longitude,
        locationResult.accuracy,
        locationResult.distanceMeters,
        Boolean(locationResult.insideGeofence),
        networkStatus.authorized,
        networkStatus.clientIp,
        `${verificationMethod} Check-In`,
      ]
    );
  }

  return { record, penalty, punctuality };
}

router.post(
  '/check-in',
  requireAuth,
  requireRole('student'),
  requireCompanyNetwork,
  async (req, res, next) => {
    try {
      if (!req.student) {
        return res.status(404).json({ error: 'Student profile not found.' });
      }
      const { latitude, longitude, accuracy, simulatedNow } = req.body || {};
      const settings = req.companySettings;
      const locationResult = verifyGeolocation(latitude, longitude, accuracy, settings);

      // Allow deterministic server timestamp override ONLY in test environment
      const now =
        process.env.NODE_ENV === 'test' && simulatedNow ? new Date(simulatedNow) : new Date();

      const result = await performStudentCheckIn({
        student: req.student,
        now,
        settings,
        networkStatus: req.networkStatus,
        locationResult,
        verificationMethod: 'Dashboard',
      });

      res.status(201).json({
        message:
          result.punctuality === 'Late'
            ? `Checked in as Present (Late). Automatic ₹${settings.late_penalty_amount} penalty recorded.`
            : 'Checked in successfully! You are On Time.',
        ...result,
        network: req.networkStatus,
        location: locationResult,
      });
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({
          error: err.message,
          code: err.code,
          location: err.location,
        });
      }
      next(err);
    }
  }
);

router.post(
  '/check-out',
  requireAuth,
  requireRole('student'),
  requireCompanyNetwork,
  async (req, res, next) => {
    try {
      const db = getDb();
      const settings = req.companySettings;
      const { latitude, longitude, accuracy } = req.body || {};
      const locationResult = verifyGeolocation(latitude, longitude, accuracy, settings);

      if (settings.require_location_check && !locationResult.verified) {
        return res.status(403).json({
          error: locationResult.reason,
          code: 'LOCATION_OUT_OF_GEOFENCE',
          location: locationResult,
        });
      }

      const now = new Date();
      const parts = getDatePartsInTz(now, config.timezone);

      const existingRes = await db.query(
        'SELECT * FROM attendance_records WHERE student_id = $1 AND attendance_date = $2',
        [req.student.id, parts.dateStr]
      );

      if (!existingRes.rows.length || !existingRes.rows[0].check_in_time) {
        return res.status(400).json({ error: 'You must check in before checking out.' });
      }
      if (existingRes.rows[0].check_out_time) {
        return res.status(409).json({
          error: 'You have already checked out today.',
          code: 'DUPLICATE_CHECK_OUT',
        });
      }

      const upd = await db.query(
        `UPDATE attendance_records SET
          check_out_time = $1,
          checkout_lat = $2,
          checkout_lng = $3,
          checkout_distance_m = $4,
          updated_at = NOW()
        WHERE id = $5
        RETURNING *`,
        [
          now.toISOString(),
          locationResult.latitude,
          locationResult.longitude,
          locationResult.distanceMeters,
          existingRes.rows[0].id,
        ]
      );

      if (locationResult.hasCoords) {
        await db.query(
          `INSERT INTO location_logs (
            student_id, attendance_date, latitude, longitude, accuracy_m,
            distance_m, inside_geofence, wifi_verified, client_ip, source
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Dashboard Check-Out')`,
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
          ]
        );
      }

      res.json({
        message: 'Checked out successfully. Have a great evening!',
        record: upd.rows[0],
        location: locationResult,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/kiosk-verify',
  requireAuth,
  requireRole('admin', 'student'),
  requireCompanyNetwork,
  async (req, res, next) => {
    try {
      const { qrToken, studentCode, latitude, longitude, accuracy } = req.body || {};
      if (!qrToken && !studentCode) {
        return res.status(400).json({ error: 'Student QR token or Student ID is required.' });
      }

      const db = getDb();
      const studentRes = await db.query(
        `SELECT * FROM students WHERE is_active = TRUE AND (qr_token = $1 OR UPPER(student_code) = UPPER($2))`,
        [qrToken || '', studentCode || '']
      );

      if (!studentRes.rows.length) {
        return res.status(404).json({ error: 'Student not found or QR code invalid.' });
      }
      const student = studentRes.rows[0];

      // If a student calls kiosk verify, ensure it matches their own identity
      if (req.user.role === 'student' && req.student?.id !== student.id) {
        return res.status(403).json({ error: 'QR token does not match your logged-in student account.' });
      }

      const settings = req.companySettings;
      // Kiosk may sit at office reception with optional browser geolocation or office defaults if admin kiosk
      const useLat = latitude ?? (req.user.role === 'admin' ? settings.office_latitude : null);
      const useLng = longitude ?? (req.user.role === 'admin' ? settings.office_longitude : null);
      const locationResult = verifyGeolocation(useLat, useLng, accuracy, settings);

      const now = new Date();
      const parts = getDatePartsInTz(now, config.timezone);

      const existing = await db.query(
        'SELECT * FROM attendance_records WHERE student_id = $1 AND attendance_date = $2',
        [student.id, parts.dateStr]
      );

      if (existing.rows.length && existing.rows[0].check_in_time && !existing.rows[0].check_out_time) {
        // Kiosk Check-Out
        const upd = await db.query(
          `UPDATE attendance_records SET
            check_out_time = $1,
            checkout_lat = $2,
            checkout_lng = $3,
            checkout_distance_m = $4,
            updated_at = NOW()
          WHERE id = $5
          RETURNING *`,
          [
            now.toISOString(),
            locationResult.latitude,
            locationResult.longitude,
            locationResult.distanceMeters,
            existing.rows[0].id,
          ]
        );
        return res.json({
          action: 'check-out',
          student: { id: student.id, full_name: student.full_name, student_code: student.student_code },
          record: upd.rows[0],
          message: `${student.full_name} checked out via Kiosk.`,
        });
      }

      const result = await performStudentCheckIn({
        student,
        now,
        settings,
        networkStatus: req.networkStatus,
        locationResult,
        verificationMethod: 'QR Kiosk',
      });

      res.status(201).json({
        action: 'check-in',
        student: { id: student.id, full_name: student.full_name, student_code: student.student_code },
        ...result,
        message: `${student.full_name} checked in via QR Kiosk (${result.punctuality}).`,
      });
    } catch (err) {
      if (err.status) {
        return res.status(err.status).json({ error: err.message, code: err.code });
      }
      next(err);
    }
  }
);

router.get('/my', requireAuth, requireRole('student'), async (req, res, next) => {
  try {
    const db = getDb();
    const studentId = req.student.id;
    const now = new Date();
    const parts = getDatePartsInTz(now, config.timezone);
    const monthPrefix = req.query.month || parts.dateStr.slice(0, 7); // YYYY-MM

    const [todayRes, historyRes, monthRes, penaltyRes, leavesRes, settingsRes, locRes] =
      await Promise.all([
        db.query(
          'SELECT * FROM attendance_records WHERE student_id = $1 AND attendance_date = $2',
          [studentId, parts.dateStr]
        ),
        db.query(
          `SELECT * FROM attendance_records
           WHERE student_id = $1
           ORDER BY attendance_date DESC
           LIMIT 30`,
          [studentId]
        ),
        db.query(
          `SELECT * FROM attendance_records
           WHERE student_id = $1 AND TO_CHAR(attendance_date, 'YYYY-MM') = $2
           ORDER BY attendance_date ASC`,
          [studentId, monthPrefix]
        ),
        db.query(
          `SELECT
            COUNT(*)::int AS total_late_entries,
            COALESCE(SUM(amount), 0)::numeric AS total_penalty_amount,
            COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0)::numeric AS paid_amount,
            COALESCE(SUM(CASE WHEN status = 'Unpaid' THEN amount ELSE 0 END), 0)::numeric AS unpaid_amount
          FROM penalties WHERE student_id = $1`,
          [studentId]
        ),
        db.query(
          `SELECT * FROM leave_requests WHERE student_id = $1 ORDER BY leave_date DESC LIMIT 20`,
          [studentId]
        ),
        db.query('SELECT * FROM company_settings WHERE id = 1'),
        db.query(
          `SELECT * FROM location_logs
           WHERE student_id = $1 AND attendance_date = $2
           ORDER BY recorded_at DESC LIMIT 20`,
          [studentId, parts.dateStr]
        ),
      ]);

    const statsAll = await db.query(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'Present')::int AS present_days,
        COUNT(*) FILTER (WHERE status IN ('Present', 'Absent'))::int AS countable_days,
        COUNT(*) FILTER (WHERE status = 'On Leave')::int AS leave_days,
        COUNT(*) FILTER (WHERE status = 'Absent')::int AS absent_days
      FROM attendance_records WHERE student_id = $1`,
      [studentId]
    );
    const s = statsAll.rows[0];
    const attendancePercentage =
      s.countable_days > 0 ? Math.round((s.present_days / s.countable_days) * 1000) / 10 : 100;

    const settings = settingsRes.rows[0];
    const todayRecord = todayRes.rows[0] || null;
    const todayLeave = leavesRes.rows.find(
      (l) => String(l.leave_date).slice(0, 10) === parts.dateStr && l.status === 'Approved'
    );

    res.json({
      student: req.student,
      today: {
        date: parts.dateStr,
        weekday: parts.weekdayName,
        isWorkingDay: isWorkingDay(parts.dayOfWeek, settings.working_days),
        record: todayRecord,
        approvedLeave: todayLeave || null,
      },
      summary: {
        attendancePercentage,
        presentDays: s.present_days,
        absentDays: s.absent_days,
        leaveDays: s.leave_days,
        totalLateEntries: penaltyRes.rows[0].total_late_entries,
        totalPenaltyAmount: Number(penaltyRes.rows[0].total_penalty_amount),
        paidPenaltyAmount: Number(penaltyRes.rows[0].paid_amount),
        unpaidPenaltyAmount: Number(penaltyRes.rows[0].unpaid_amount),
      },
      history: historyRes.rows,
      monthRecords: monthRes.rows,
      leaves: leavesRes.rows,
      locationLogs: locRes.rows,
      schedule: settings,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const dateStr = req.query.date || parts.dateStr;
    const search = (req.query.search || '').trim().toLowerCase();
    const statusFilter = req.query.status || 'All';

    const studentsRes = await db.query(
      `SELECT
        s.id AS student_id,
        s.student_code,
        s.full_name,
        s.email,
        s.department,
        s.batch,
        s.profile_photo,
        s.parent_name,
        s.parent_email,
        ar.id AS attendance_id,
        ar.attendance_date,
        ar.check_in_time,
        ar.check_out_time,
        COALESCE(ar.status, CASE WHEN lr.status = 'Approved' THEN 'On Leave' ELSE 'Not Marked' END) AS status,
        COALESCE(ar.punctuality, 'N/A') AS punctuality,
        ar.wifi_verified,
        ar.client_ip,
        ar.wifi_ssid,
        ar.location_verified,
        ar.checkin_lat,
        ar.checkin_lng,
        ar.checkin_distance_m,
        ar.verification_method,
        p.amount AS penalty_amount,
        p.status AS penalty_status
      FROM students s
      LEFT JOIN attendance_records ar
        ON ar.student_id = s.id AND ar.attendance_date = $1
      LEFT JOIN leave_requests lr
        ON lr.student_id = s.id AND lr.leave_date = $1 AND lr.status = 'Approved'
      LEFT JOIN penalties p
        ON p.attendance_id = ar.id
      WHERE s.is_active = TRUE
      ORDER BY s.student_code ASC`,
      [dateStr]
    );

    let rows = studentsRes.rows;
    if (search) {
      rows = rows.filter(
        (r) =>
          r.full_name.toLowerCase().includes(search) ||
          r.student_code.toLowerCase().includes(search) ||
          r.department.toLowerCase().includes(search)
      );
    }
    if (statusFilter && statusFilter !== 'All') {
      if (statusFilter === 'Late') {
        rows = rows.filter((r) => r.punctuality === 'Late');
      } else if (statusFilter === 'On Time') {
        rows = rows.filter((r) => r.punctuality === 'On Time');
      } else {
        rows = rows.filter((r) => r.status === statusFilter);
      }
    }

    res.json({ date: dateStr, records: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/sheet', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const month = req.query.month || parts.dateStr.slice(0, 7); // YYYY-MM
    const search = (req.query.search || '').trim().toLowerCase();

    const [studentsRes, recordsRes, leavesRes, penaltiesRes] = await Promise.all([
      db.query(
        `SELECT id, student_code, full_name, department, batch, profile_photo
         FROM students WHERE is_active = TRUE ORDER BY student_code ASC`
      ),
      db.query(
        `SELECT student_id, attendance_date, status, punctuality, check_in_time, check_out_time
         FROM attendance_records
         WHERE TO_CHAR(attendance_date, 'YYYY-MM') = $1`,
        [month]
      ),
      db.query(
        `SELECT student_id, leave_date
         FROM leave_requests
         WHERE TO_CHAR(leave_date, 'YYYY-MM') = $1 AND status = 'Approved'`,
        [month]
      ),
      db.query(
        `SELECT student_id,
          COALESCE(SUM(CASE WHEN status = 'Unpaid' THEN amount ELSE 0 END), 0)::numeric AS unpaid_fines
         FROM penalties
         GROUP BY student_id`
      ),
    ]);

    const fineMap = {};
    for (const p of penaltiesRes.rows) {
      fineMap[p.student_id] = Number(p.unpaid_fines);
    }

    const recordMap = {};
    for (const r of recordsRes.rows) {
      const d = String(r.attendance_date).slice(0, 10);
      if (!recordMap[r.student_id]) recordMap[r.student_id] = {};
      recordMap[r.student_id][d] = r;
    }
    for (const l of leavesRes.rows) {
      const d = String(l.leave_date).slice(0, 10);
      if (!recordMap[l.student_id]) recordMap[l.student_id] = {};
      if (!recordMap[l.student_id][d]) {
        recordMap[l.student_id][d] = { status: 'On Leave', punctuality: 'N/A' };
      }
    }

    let rows = studentsRes.rows.map((s) => {
      const days = recordMap[s.id] || {};
      const entries = Object.values(days);
      const presentCount = entries.filter((e) => e.status === 'Present').length;
      const lateCount = entries.filter((e) => e.punctuality === 'Late').length;
      const leaveCount = entries.filter((e) => e.status === 'On Leave').length;
      const absentCount = entries.filter((e) => e.status === 'Absent').length;
      const countable = presentCount + absentCount;
      const attendancePercentage =
        countable > 0 ? Math.round((presentCount / countable) * 1000) / 10 : 100;

      return {
        ...s,
        days,
        presentCount,
        lateCount,
        leaveCount,
        absentCount,
        attendancePercentage,
        unpaidFines: fineMap[s.id] || 0,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          r.full_name.toLowerCase().includes(search) ||
          r.student_code.toLowerCase().includes(search) ||
          r.department.toLowerCase().includes(search)
      );
    }

    res.json({ month, students: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/mark-absent', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { studentId, date } = req.body || {};
    if (!studentId) {
      return res.status(400).json({ error: 'studentId is required.' });
    }
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const dateStr = date || parts.dateStr;

    const existing = await db.query(
      'SELECT * FROM attendance_records WHERE student_id = $1 AND attendance_date = $2',
      [studentId, dateStr]
    );
    if (existing.rows.length && existing.rows[0].status === 'Present') {
      return res.status(409).json({
        error: 'Student is already marked Present for this date and cannot be marked Absent.',
      });
    }

    const resRecord = await db.query(
      `INSERT INTO attendance_records (
        student_id, attendance_date, status, punctuality, verification_method, marked_by, notes
      ) VALUES ($1, $2, 'Absent', 'N/A', 'Admin', $3, 'Explicitly marked Absent by Admin')
      ON CONFLICT (student_id, attendance_date)
      DO UPDATE SET
        status = 'Absent',
        punctuality = 'N/A',
        marked_by = $3,
        notes = 'Explicitly marked Absent by Admin',
        updated_at = NOW()
      RETURNING *`,
      [studentId, dateStr, req.user.id]
    );

    // Schedule 11:00 AM and 3:00 PM parent email notifications for explicit Absent
    const scheduledEmails = await scheduleParentEmailsForDate(studentId, dateStr, 'Absent');

    res.json({
      message: 'Student marked Absent and parent notifications (11:00 AM & 3:00 PM) scheduled.',
      record: resRecord.rows[0],
      scheduledEmails,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
