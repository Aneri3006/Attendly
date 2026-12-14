import express from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { getDb } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getDatePartsInTz, formatTimeDisplay } from '../services/attendanceRules.js';

const router = express.Router();

router.get('/overview', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);
    const todayStr = req.query.date || parts.dateStr;

    const [
      totalStudentsRes,
      todayStatsRes,
      penaltiesRes,
      pendingLeavesRes,
      dailyTrendRes,
      deptBreakdownRes,
      emailStatsRes,
      vehicleStatsRes,
      helmetStatsRes,
    ] = await Promise.all([
      db.query('SELECT COUNT(*)::int AS total FROM students WHERE is_active = TRUE'),
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE ar.status = 'Present')::int AS present_today,
          COUNT(*) FILTER (WHERE ar.status = 'Absent')::int AS absent_today,
          COUNT(*) FILTER (WHERE ar.status = 'On Leave' OR (ar.id IS NULL AND lr.status = 'Approved'))::int AS on_leave_today,
          COUNT(*) FILTER (WHERE ar.punctuality = 'Late')::int AS late_today,
          COUNT(*) FILTER (WHERE ar.punctuality = 'On Time')::int AS on_time_today
        FROM students s
        LEFT JOIN attendance_records ar ON ar.student_id = s.id AND ar.attendance_date = $1
        LEFT JOIN leave_requests lr ON lr.student_id = s.id AND lr.leave_date = $1 AND lr.status = 'Approved'
        WHERE s.is_active = TRUE`,
        [todayStr]
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS total_penalties,
          COALESCE(SUM(amount), 0)::numeric AS total_amount,
          COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0)::numeric AS collected_amount,
          COALESCE(SUM(CASE WHEN status = 'Unpaid' THEN amount ELSE 0 END), 0)::numeric AS unpaid_amount
        FROM penalties`
      ),
      db.query(`SELECT COUNT(*)::int AS pending_leaves FROM leave_requests WHERE status = 'Pending'`),
      db.query(
        `SELECT
          TO_CHAR(attendance_date, 'YYYY-MM-DD') AS date,
          COUNT(*) FILTER (WHERE status = 'Present' AND punctuality = 'On Time')::int AS on_time,
          COUNT(*) FILTER (WHERE status = 'Present' AND punctuality = 'Late')::int AS late,
          COUNT(*) FILTER (WHERE status = 'On Leave')::int AS on_leave,
          COUNT(*) FILTER (WHERE status = 'Absent')::int AS absent
        FROM attendance_records
        GROUP BY attendance_date
        ORDER BY attendance_date DESC
        LIMIT 14`
      ),
      db.query(
        `SELECT
          s.department,
          COUNT(DISTINCT s.id)::int AS student_count,
          COUNT(ar.id) FILTER (WHERE ar.status = 'Present')::int AS present_count,
          COUNT(ar.id) FILTER (WHERE ar.punctuality = 'Late')::int AS late_count,
          COUNT(ar.id) FILTER (WHERE ar.status IN ('Present', 'Absent'))::int AS countable_count
        FROM students s
        LEFT JOIN attendance_records ar ON ar.student_id = s.id
        WHERE s.is_active = TRUE
        GROUP BY s.department
        ORDER BY s.department ASC`
      ),
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE status = 'Sent')::int AS sent,
          COUNT(*) FILTER (WHERE status = 'Scheduled')::int AS scheduled,
          COUNT(*) FILTER (WHERE status = 'Cancelled')::int AS cancelled
        FROM parent_email_logs`
      ),
      db.query(
        `SELECT
          (SELECT COUNT(*)::int FROM student_vehicles) AS total_vehicles,
          (SELECT COUNT(*)::int FROM students s WHERE s.is_active = TRUE AND (s.has_vehicle = TRUE OR EXISTS (SELECT 1 FROM student_vehicles sv WHERE sv.student_id = s.id))) AS students_with_vehicle`
      ),
      db.query(
        `SELECT
          COUNT(*) FILTER (WHERE helmet_status = 'Verified')::int AS verified_today,
          COUNT(*) FILTER (WHERE helmet_status = 'Not Verified')::int AS blocked_today
        FROM helmet_verifications
        WHERE entry_date = $1`,
        [todayStr]
      ),
    ]);

    const totalStudents = totalStudentsRes.rows[0].total;
    const t = todayStatsRes.rows[0];
    const vStats = vehicleStatsRes.rows[0];
    const hStats = helmetStatsRes.rows[0];
    const attendanceRateToday =
      totalStudents > 0 ? Math.round((t.present_today / totalStudents) * 1000) / 10 : 0;
    const totalVehicles = vStats.total_vehicles;
    const studentsWithVehicle = vStats.students_with_vehicle;
    const studentsWithoutVehicle = Math.max(0, totalStudents - studentsWithVehicle);
    const helmetPendingToday = Math.max(
      0,
      totalVehicles - (hStats.verified_today + hStats.blocked_today)
    );

    res.json({
      date: todayStr,
      kpis: {
        totalStudents,
        totalVehicles,
        studentsWithVehicle,
        studentsWithoutVehicle,
        helmetVerifiedToday: hStats.verified_today,
        helmetNotVerifiedToday: hStats.blocked_today,
        helmetPendingToday,
        presentToday: t.present_today,
        absentToday: t.absent_today,
        onLeaveToday: t.on_leave_today,
        lateToday: t.late_today,
        onTimeToday: t.on_time_today,
        attendancePercentage: attendanceRateToday,
        totalPenaltiesCollected: Number(penaltiesRes.rows[0].collected_amount),
        totalUnpaidPenalties: Number(penaltiesRes.rows[0].unpaid_amount),
        totalPenaltyAmount: Number(penaltiesRes.rows[0].total_amount),
        totalLateEntries: penaltiesRes.rows[0].total_penalties,
        pendingLeaves: pendingLeavesRes.rows[0].pending_leaves,
        emailsSent: emailStatsRes.rows[0].sent,
        emailsScheduled: emailStatsRes.rows[0].scheduled,
      },
      dailyTrend: dailyTrendRes.rows.reverse(),
      departmentBreakdown: deptBreakdownRes.rows.map((d) => ({
        ...d,
        attendance_rate:
          d.countable_count > 0 ? Math.round((d.present_count / d.countable_count) * 1000) / 10 : 100,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export/excel', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Smart Company Attendance System';

    // Sheet 1: Attendance
    const attSheet = workbook.addWorksheet('Attendance Records');
    attSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Student ID', key: 'student_code', width: 14 },
      { header: 'Student Name', key: 'full_name', width: 24 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Punctuality', key: 'punctuality', width: 14 },
      { header: 'Check-In', key: 'check_in', width: 16 },
      { header: 'Check-Out', key: 'check_out', width: 16 },
      { header: 'Wi-Fi Verified', key: 'wifi', width: 14 },
      { header: 'Location Verified', key: 'location', width: 16 },
      { header: 'Distance (m)', key: 'distance', width: 14 },
    ];
    attSheet.getRow(1).font = { bold: true };

    const attRes = await db.query(
      `SELECT ar.*, s.student_code, s.full_name, s.department
       FROM attendance_records ar
       JOIN students s ON s.id = ar.student_id
       ORDER BY ar.attendance_date DESC, s.student_code ASC`
    );
    for (const r of attRes.rows) {
      attSheet.addRow({
        date: String(r.attendance_date).slice(0, 10),
        student_code: r.student_code,
        full_name: r.full_name,
        department: r.department,
        status: r.status,
        punctuality: r.punctuality,
        check_in: formatTimeDisplay(r.check_in_time, config.timezone),
        check_out: formatTimeDisplay(r.check_out_time, config.timezone),
        wifi: r.wifi_verified ? 'Yes' : 'No',
        location: r.location_verified ? 'Yes' : 'No',
        distance: r.checkin_distance_m ?? '—',
      });
    }

    // Sheet 2: Penalties
    const penSheet = workbook.addWorksheet('Late Penalties');
    penSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Student ID', key: 'student_code', width: 14 },
      { header: 'Student Name', key: 'full_name', width: 24 },
      { header: 'Check-In Time', key: 'check_in', width: 16 },
      { header: 'Fine (INR)', key: 'amount', width: 14 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Reason', key: 'reason', width: 30 },
    ];
    penSheet.getRow(1).font = { bold: true };
    const penRes = await db.query(
      `SELECT p.*, s.student_code, s.full_name
       FROM penalties p JOIN students s ON s.id = p.student_id
       ORDER BY p.penalty_date DESC`
    );
    for (const r of penRes.rows) {
      penSheet.addRow({
        date: String(r.penalty_date).slice(0, 10),
        student_code: r.student_code,
        full_name: r.full_name,
        check_in: formatTimeDisplay(r.check_in_time, config.timezone),
        amount: Number(r.amount),
        status: r.status,
        reason: r.reason,
      });
    }

    // Sheet 3: Leaves
    const leaveSheet = workbook.addWorksheet('Leave Requests');
    leaveSheet.columns = [
      { header: 'Leave Date', key: 'date', width: 14 },
      { header: 'Student ID', key: 'student_code', width: 14 },
      { header: 'Student Name', key: 'full_name', width: 24 },
      { header: 'Reason', key: 'reason', width: 32 },
      { header: 'Status', key: 'status', width: 14 },
    ];
    leaveSheet.getRow(1).font = { bold: true };
    const leaveRes = await db.query(
      `SELECT lr.*, s.student_code, s.full_name
       FROM leave_requests lr JOIN students s ON s.id = lr.student_id
       ORDER BY lr.leave_date DESC`
    );
    for (const r of leaveRes.rows) {
      leaveSheet.addRow({
        date: String(r.leave_date).slice(0, 10),
        student_code: r.student_code,
        full_name: r.full_name,
        reason: r.reason,
        status: r.status,
      });
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="attendance-report.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

router.get('/export/pdf', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const parts = getDatePartsInTz(new Date(), config.timezone);

    const [attRes, penRes] = await Promise.all([
      db.query(
        `SELECT ar.*, s.student_code, s.full_name, s.department
         FROM attendance_records ar
         JOIN students s ON s.id = ar.student_id
         ORDER BY ar.attendance_date DESC, s.student_code ASC
         LIMIT 60`
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS count,
          COALESCE(SUM(amount), 0)::numeric AS total,
          COALESCE(SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END), 0)::numeric AS paid,
          COALESCE(SUM(CASE WHEN status = 'Unpaid' THEN amount ELSE 0 END), 0)::numeric AS unpaid
         FROM penalties`
      ),
    ]);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance-report.pdf"');

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    doc.pipe(res);

    doc.fontSize(18).fillColor('#1e293b').text('Smart Company Attendance Management Report');
    doc.fontSize(10).fillColor('#64748b').text(`Generated on: ${parts.dateStr} ${parts.timeStr} (${config.timezone})`);
    doc.moveDown(0.8);

    const p = penRes.rows[0];
    doc
      .fontSize(11)
      .fillColor('#0f172a')
      .text(
        `Penalty Summary: ${p.count} Late Entries | Total INR ${Number(p.total)} | Collected INR ${Number(
          p.paid
        )} | Unpaid INR ${Number(p.unpaid)}`
      );
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#2563eb').text('Recent Attendance Records');
    doc.moveDown(0.4);

    doc.fontSize(9).fillColor('#334155');
    for (const r of attRes.rows) {
      const dateTxt = String(r.attendance_date).slice(0, 10);
      const inTxt = formatTimeDisplay(r.check_in_time, config.timezone);
      const outTxt = formatTimeDisplay(r.check_out_time, config.timezone);
      const line = `${dateTxt} | ${r.student_code} ${r.full_name} (${r.department}) | ${r.status} (${r.punctuality}) | In: ${inTxt} | Out: ${outTxt}`;
      doc.text(line);
    }

    doc.end();
  } catch (err) {
    next(err);
  }
});

export default router;
