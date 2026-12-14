import bcrypt from 'bcryptjs';
import { getDb, initDb } from './db.js';
import { config } from './config.js';
import { getDatePartsInTz, isWorkingDay } from './services/attendanceRules.js';
import { scheduleParentEmailsForDate } from './services/emailService.js';
import { seedInitialVehiclesIfEmpty } from './services/vehicleRegistryService.js';

export async function seedDatabase() {
  const db = getDb();

  // Check if already seeded
  const existingUsers = await db.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (existingUsers.rows[0].cnt > 0) {
    await seedInitialVehiclesIfEmpty();
    return { seeded: false, message: 'Database already contains data.' };
  }

  const passwordHash = await bcrypt.hash('Password@123', 10);

  // 1. Admin / HR and Management users
  await db.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES
       ('admin@technova.in', $1, 'Ananya Mehta (HR Admin)', 'admin'),
       ('management@technova.in', $1, 'Vikram Desai (VP Operations)', 'management')`,
    [passwordHash]
  );

  // 2. Sample Students / Interns
  const sampleStudents = [
    {
      code: 'INT-101',
      name: 'Aarav Patel',
      email: 'aarav.patel@intern.technova.in',
      mobile: '+91 98765 11001',
      parentName: 'Rajesh Patel',
      parentEmail: 'rajesh.patel@example.com',
      parentMobile: '+91 98250 11001',
      dept: 'Full Stack Engineering',
      batch: 'Batch 2026-A',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aarav',
      qr: 'QR-INT-101-AARAV',
    },
    {
      code: 'INT-102',
      name: 'Priya Sharma',
      email: 'priya.sharma@intern.technova.in',
      mobile: '+91 98765 11002',
      parentName: 'Sunita Sharma',
      parentEmail: 'sunita.sharma@example.com',
      parentMobile: '+91 98250 11002',
      dept: 'AI & Data Science',
      batch: 'Batch 2026-A',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Priya',
      qr: 'QR-INT-102-PRIYA',
    },
    {
      code: 'INT-103',
      name: 'Rohan Verma',
      email: 'rohan.verma@intern.technova.in',
      mobile: '+91 98765 11003',
      parentName: 'Manoj Verma',
      parentEmail: 'manoj.verma@example.com',
      parentMobile: '+91 98250 11003',
      dept: 'Cloud & DevOps',
      batch: 'Batch 2026-B',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Rohan',
      qr: 'QR-INT-103-ROHAN',
    },
    {
      code: 'INT-104',
      name: 'Sneha Iyer',
      email: 'sneha.iyer@intern.technova.in',
      mobile: '+91 98765 11004',
      parentName: 'Karthik Iyer',
      parentEmail: 'karthik.iyer@example.com',
      parentMobile: '+91 98250 11004',
      dept: 'UI/UX Product Design',
      batch: 'Batch 2026-A',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sneha',
      qr: 'QR-INT-104-SNEHA',
    },
    {
      code: 'INT-105',
      name: 'Kabir Nair',
      email: 'kabir.nair@intern.technova.in',
      mobile: '+91 98765 11005',
      parentName: 'Meera Nair',
      parentEmail: 'meera.nair@example.com',
      parentMobile: '+91 98250 11005',
      dept: 'Full Stack Engineering',
      batch: 'Batch 2026-B',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Kabir',
      qr: 'QR-INT-105-KABIR',
    },
    {
      code: 'INT-106',
      name: 'Diya Joshi',
      email: 'diya.joshi@intern.technova.in',
      mobile: '+91 98765 11006',
      parentName: 'Nilesh Joshi',
      parentEmail: 'nilesh.joshi@example.com',
      parentMobile: '+91 98250 11006',
      dept: 'AI & Data Science',
      batch: 'Batch 2026-B',
      photo: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Diya',
      qr: 'QR-INT-106-DIYA',
    },
  ];

  const insertedStudents = [];
  for (const s of sampleStudents) {
    const uRes = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'student') RETURNING id`,
      [s.email, passwordHash, s.name]
    );
    const sRes = await db.query(
      `INSERT INTO students (
        user_id, student_code, full_name, email, mobile,
        parent_name, parent_email, parent_mobile, department, batch, profile_photo, qr_token
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        uRes.rows[0].id,
        s.code,
        s.name,
        s.email,
        s.mobile,
        s.parentName,
        s.parentEmail,
        s.parentMobile,
        s.dept,
        s.batch,
        s.photo,
        s.qr,
      ]
    );
    insertedStudents.push(sRes.rows[0]);
  }

  // 3. Generate realistic historical attendance for the past 10 working days (excluding today)
  const now = new Date();
  const todayParts = getDatePartsInTz(now, config.timezone);
  const workingDates = [];
  let cursor = new Date(now);
  cursor.setDate(cursor.getDate() - 1);

  while (workingDates.length < 8) {
    const p = getDatePartsInTz(cursor, config.timezone);
    if (isWorkingDay(p.dayOfWeek)) {
      workingDates.unshift(p.dateStr);
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  const adminRes = await db.query(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`);
  const adminId = adminRes.rows[0].id;

  for (let dIdx = 0; dIdx < workingDates.length; dIdx++) {
    const dStr = workingDates[dIdx];
    for (let sIdx = 0; sIdx < insertedStudents.length; sIdx++) {
      const stu = insertedStudents[sIdx];

      // Mix of On Time, Late, On Leave, and Absent
      if ((dIdx + sIdx) % 11 === 0) {
        // Approved Leave + sent emails
        await db.query(
          `INSERT INTO leave_requests (student_id, leave_date, reason, status, reviewed_by, reviewed_at, admin_note)
           VALUES ($1, $2, 'Family function out of town', 'Approved', $3, NOW(), 'Approved by HR')
           ON CONFLICT DO NOTHING`,
          [stu.id, dStr, adminId]
        );
        await db.query(
          `INSERT INTO attendance_records (student_id, attendance_date, status, punctuality, verification_method, notes)
           VALUES ($1, $2, 'On Leave', 'N/A', 'Leave System', 'Approved leave')
           ON CONFLICT DO NOTHING`,
          [stu.id, dStr]
        );
        await scheduleParentEmailsForDate(stu.id, dStr, 'On Leave');
        await db.query(
          `UPDATE parent_email_logs SET status = 'Sent', sent_at = $1, error_message = 'Delivered via Built-in SMTP Outbox'
           WHERE student_id = $2 AND attendance_date = $3`,
          [`${dStr}T11:00:05+05:30`, stu.id, dStr]
        );
      } else if (dIdx === workingDates.length - 1 && sIdx === 4) {
        // Marked Absent by Admin
        await db.query(
          `INSERT INTO attendance_records (student_id, attendance_date, status, punctuality, verification_method, marked_by, notes)
           VALUES ($1, $2, 'Absent', 'N/A', 'Admin', $3, 'Uninformed absence')`,
          [stu.id, dStr, adminId]
        );
        await scheduleParentEmailsForDate(stu.id, dStr, 'Absent');
        await db.query(
          `UPDATE parent_email_logs SET status = 'Sent', sent_at = $1, error_message = 'Delivered via Built-in SMTP Outbox'
           WHERE student_id = $2 AND attendance_date = $3`,
          [`${dStr}T15:00:04+05:30`, stu.id, dStr]
        );
      } else {
        const isLate = (dIdx + sIdx) % 4 === 1;
        const inTime = isLate ? `${dStr}T11:04:18+05:30` : `${dStr}T10:38:12+05:30`;
        const outTime = `${dStr}T17:06:40+05:30`;
        const latOffset = (sIdx - 2) * 0.0003;
        const lngOffset = (dIdx - 3) * 0.0002;
        const lat = config.officeLatitude + latOffset;
        const lng = config.officeLongitude + lngOffset;

        const attRes = await db.query(
          `INSERT INTO attendance_records (
            student_id, attendance_date, check_in_time, check_out_time,
            status, punctuality, wifi_verified, client_ip, wifi_ssid,
            location_verified, checkin_lat, checkin_lng, checkin_distance_m,
            checkout_lat, checkout_lng, checkout_distance_m, verification_method
          ) VALUES ($1, $2, $3, $4, 'Present', $5, TRUE, '192.168.1.45', $6, TRUE, $7, $8, 42.5, $7, $8, 45.0, 'Dashboard')
          RETURNING id`,
          [stu.id, dStr, inTime, outTime, isLate ? 'Late' : 'On Time', config.companyWifiSsid, lat, lng]
        );

        if (isLate) {
          const isPaid = dIdx < workingDates.length - 3;
          await db.query(
            `INSERT INTO penalties (
              student_id, attendance_id, penalty_date, check_in_time, amount, reason, status, paid_at
            ) VALUES ($1, $2, $3, $4, 200, 'Late entry after 10:50 AM', $5, $6)`,
            [stu.id, attRes.rows[0].id, dStr, inTime, isPaid ? 'Paid' : 'Unpaid', isPaid ? outTime : null]
          );
        }
      }
    }
  }

  // 4. Seed TODAY's live demonstration records (only if today is a working day, or still seed for Priya/Rohan/Sneha so dashboard looks alive!)
  // Leave Aarav (INT-101) NOT checked in yet so user can test Check-In button & Success Animation live!
  const todayStr = todayParts.dateStr;
  const priya = insertedStudents[1];
  const rohan = insertedStudents[2];
  const sneha = insertedStudents[3];
  const kabir = insertedStudents[4];

  // Priya checked in On Time today + location ping
  await db.query(
    `INSERT INTO attendance_records (
      student_id, attendance_date, check_in_time, status, punctuality,
      wifi_verified, client_ip, wifi_ssid, location_verified,
      checkin_lat, checkin_lng, checkin_distance_m, checkin_accuracy_m, verification_method
    ) VALUES ($1, $2, $3, 'Present', 'On Time', TRUE, '192.168.1.102', $4, TRUE, $5, $6, 28.4, 12, 'Dashboard')
    ON CONFLICT DO NOTHING`,
    [
      priya.id,
      todayStr,
      `${todayStr}T10:34:15+05:30`,
      config.companyWifiSsid,
      config.officeLatitude + 0.00018,
      config.officeLongitude - 0.00012,
    ]
  );

  // Rohan checked in Late today (₹200 penalty, NO parent email)
  const rohanAtt = await db.query(
    `INSERT INTO attendance_records (
      student_id, attendance_date, check_in_time, status, punctuality,
      wifi_verified, client_ip, wifi_ssid, location_verified,
      checkin_lat, checkin_lng, checkin_distance_m, checkin_accuracy_m, verification_method
    ) VALUES ($1, $2, $3, 'Present', 'Late', TRUE, '192.168.1.103', $4, TRUE, $5, $6, 64.2, 15, 'QR Kiosk')
    ON CONFLICT DO NOTHING
    RETURNING id`,
    [
      rohan.id,
      todayStr,
      `${todayStr}T11:02:09+05:30`,
      config.companyWifiSsid,
      config.officeLatitude - 0.00035,
      config.officeLongitude + 0.00025,
    ]
  );
  if (rohanAtt.rows.length) {
    await db.query(
      `INSERT INTO penalties (student_id, attendance_id, penalty_date, check_in_time, amount, reason, status)
       VALUES ($1, $2, $3, $4, 200, 'Late entry after 10:50 AM', 'Unpaid')
       ON CONFLICT DO NOTHING`,
      [rohan.id, rohanAtt.rows[0].id, todayStr, `${todayStr}T11:02:09+05:30`]
    );
  }

  // Sneha has Approved Leave today + scheduled 11 AM & 3 PM emails
  await db.query(
    `INSERT INTO leave_requests (student_id, leave_date, reason, status, reviewed_by, reviewed_at, admin_note)
     VALUES ($1, $2, 'Medical dental appointment', 'Approved', $3, NOW(), 'Approved')
     ON CONFLICT DO NOTHING`,
    [sneha.id, todayStr, adminId]
  );
  await db.query(
    `INSERT INTO attendance_records (student_id, attendance_date, status, punctuality, verification_method, notes)
     VALUES ($1, $2, 'On Leave', 'N/A', 'Leave System', 'Approved leave: Medical dental appointment')
     ON CONFLICT DO NOTHING`,
    [sneha.id, todayStr]
  );
  await scheduleParentEmailsForDate(sneha.id, todayStr, 'On Leave');

  // Kabir has a Pending leave request for next working day
  let nextWorkDate = new Date(now);
  nextWorkDate.setDate(nextWorkDate.getDate() + 1);
  while (!isWorkingDay(getDatePartsInTz(nextWorkDate, config.timezone).dayOfWeek)) {
    nextWorkDate.setDate(nextWorkDate.getDate() + 1);
  }
  const nextWorkStr = getDatePartsInTz(nextWorkDate, config.timezone).dateStr;
  await db.query(
    `INSERT INTO leave_requests (student_id, leave_date, reason, status)
     VALUES ($1, $2, 'University semester project presentation', 'Pending')
     ON CONFLICT DO NOTHING`,
    [kabir.id, nextWorkStr]
  );

  // Location logs for today's checked-in interns
  await db.query(
    `INSERT INTO location_logs (
      student_id, attendance_date, latitude, longitude, accuracy_m,
      distance_m, inside_geofence, wifi_verified, client_ip, source
    ) VALUES
      ($1, $2, $3, $4, 12, 28.4, TRUE, TRUE, '192.168.1.102', 'Live Tracker'),
      ($5, $2, $6, $7, 15, 64.2, TRUE, TRUE, '192.168.1.103', 'QR Kiosk Check-In')`,
    [
      priya.id,
      todayStr,
      config.officeLatitude + 0.00018,
      config.officeLongitude - 0.00012,
      rohan.id,
      config.officeLatitude - 0.00035,
      config.officeLongitude + 0.00025,
    ]
  );

  await seedInitialVehiclesIfEmpty();

  return { seeded: true, message: 'Sample data seeded successfully.' };
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  initDb()
    .then(() => seedDatabase())
    .then((res) => {
      console.log(res.message);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
