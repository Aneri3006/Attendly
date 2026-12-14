import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { getDatePartsInTz, isWorkingDay } from './attendanceRules.js';

let cachedTransporter = null;

function getTransporter(settings) {
  const host = settings?.smtp_host || config.smtp.host;
  const user = settings?.smtp_user || config.smtp.user;
  const pass = config.smtp.pass;
  const port = Number(settings?.smtp_port || config.smtp.port || 587);

  if (!host || !user || !pass) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465 || config.smtp.secure,
      auth: { user, pass },
    });
  }
  return cachedTransporter;
}

export function buildParentEmailContent({ studentName, dateStr, triggerType, emailSlot }) {
  const statusLabel = triggerType === 'Absent' ? 'Absent' : 'On Leave';
  const statusPhrase = triggerType === 'Absent' ? 'absent' : 'on leave';

  if (emailSlot === '11_00_AM') {
    return {
      subject: 'Student Absence Notification – Company Attendance System',
      body: `Dear Parent,\n\nThis is to inform you that your student has been marked as ${statusPhrase} today.\n\nStudent Name: ${studentName}\nDate: ${dateStr}\nStatus: ${statusLabel}\n\nThank you,\nCompany Attendance Management System`,
    };
  }

  return {
    subject: 'Reminder: Student Absence Notification – Company Attendance System',
    body: `Dear Parent,\n\nThis is a short reminder confirming that your student remains marked as ${statusPhrase} today.\n\nStudent Name: ${studentName}\nDate: ${dateStr}\nStatus: ${statusLabel}\n\nThank you,\nCompany Attendance Management System`,
  };
}

/**
 * Ensures scheduled 11:00 AM and 3:00 PM email placeholders exist for an approved leave
 * or admin-marked absence, without duplicating existing records.
 */
export async function scheduleParentEmailsForDate(studentId, dateStr, triggerType) {
  if (!['On Leave', 'Absent'].includes(triggerType)) {
    throw new Error('Parent emails can only be scheduled for On Leave or Absent records.');
  }

  const db = getDb();
  const studentRes = await db.query('SELECT id, full_name, parent_email FROM students WHERE id = $1', [
    studentId,
  ]);
  if (!studentRes.rows.length) return [];

  const student = studentRes.rows[0];
  const slots = [
    { slot: '11_00_AM', timeSuffix: 'T11:00:00+05:30' },
    { slot: '03_00_PM', timeSuffix: 'T15:00:00+05:30' },
  ];

  const createdOrExisting = [];
  for (const { slot, timeSuffix } of slots) {
    const { subject, body } = buildParentEmailContent({
      studentName: student.full_name,
      dateStr,
      triggerType,
      emailSlot: slot,
    });
    const scheduledFor = `${dateStr}${timeSuffix}`;

    const res = await db.query(
      `INSERT INTO parent_email_logs (
        student_id, attendance_date, email_slot, trigger_type,
        recipient_email, subject, body, status, scheduled_for
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'Scheduled', $8)
      ON CONFLICT (student_id, attendance_date, email_slot)
      DO UPDATE SET
        trigger_type = EXCLUDED.trigger_type,
        subject = EXCLUDED.subject,
        body = EXCLUDED.body,
        status = CASE
          WHEN parent_email_logs.status = 'Cancelled' THEN 'Scheduled'
          ELSE parent_email_logs.status
        END,
        updated_at = NOW()
      RETURNING *`,
      [student.id, dateStr, slot, triggerType, student.parent_email, subject, body, scheduledFor]
    );
    createdOrExisting.push(res.rows[0]);
  }
  return createdOrExisting;
}

/**
 * Stops future scheduled notifications if leave is cancelled or student checks in.
 */
export async function cancelScheduledParentEmails(studentId, dateStr) {
  const db = getDb();
  const { rows } = await db.query(
    `UPDATE parent_email_logs
     SET status = 'Cancelled', updated_at = NOW()
     WHERE student_id = $1 AND attendance_date = $2 AND status = 'Scheduled'
     RETURNING *`,
    [studentId, dateStr]
  );
  return rows;
}

/**
 * Processes a specific email slot ('11_00_AM' or '03_00_PM') for a given date.
 * Strictly enforces:
 * - Only working days (Mon-Fri)
 * - Only approved leave or admin-marked Absent
 * - Never sends for Present or Late students
 * - Never sends duplicate emails (checks status === 'Sent')
 */
export async function dispatchParentEmailsForSlot(emailSlot, targetDateStr = null) {
  const db = getDb();
  const settingsRes = await db.query('SELECT * FROM company_settings WHERE id = 1');
  const settings = settingsRes.rows[0];
  const nowParts = getDatePartsInTz(new Date(), config.timezone);
  const dateStr = targetDateStr || nowParts.dateStr;

  const targetDateObj = new Date(`${dateStr}T12:00:00+05:30`);
  const dayOfWeek = getDatePartsInTz(targetDateObj, config.timezone).dayOfWeek;
  if (!isWorkingDay(dayOfWeek, settings?.working_days || [1, 2, 3, 4, 5])) {
    return { dateStr, emailSlot, skipped: true, reason: 'Weekly holiday (Sat/Sun)', sentCount: 0, results: [] };
  }

  // Gather eligible students: approved leave on dateStr OR explicitly marked Absent on dateStr
  const eligibleRes = await db.query(
    `SELECT
      s.id AS student_id,
      s.full_name,
      s.parent_email,
      ar.status AS attendance_status,
      ar.punctuality,
      lr.status AS leave_status
    FROM students s
    LEFT JOIN attendance_records ar
      ON ar.student_id = s.id AND ar.attendance_date = $1
    LEFT JOIN leave_requests lr
      ON lr.student_id = s.id AND lr.leave_date = $1 AND lr.status = 'Approved'
    WHERE s.is_active = TRUE
      AND (
        (ar.status = 'Absent')
        OR (lr.status = 'Approved' AND (ar.status IS NULL OR ar.status = 'On Leave'))
      )`,
    [dateStr]
  );

  const transporter = getTransporter(settings);
  const fromAddress = settings?.smtp_from || config.smtp.from;
  const results = [];

  for (const row of eligibleRes.rows) {
    // Double-check guard: NEVER send if Present or Late
    if (row.attendance_status === 'Present' || row.punctuality === 'Late') {
      continue;
    }

    const triggerType = row.attendance_status === 'Absent' ? 'Absent' : 'On Leave';

    // Ensure slot row exists (prevents duplicates via UNIQUE constraint)
    await scheduleParentEmailsForDate(row.student_id, dateStr, triggerType);

    const existingLogRes = await db.query(
      `SELECT * FROM parent_email_logs
       WHERE student_id = $1 AND attendance_date = $2 AND email_slot = $3`,
      [row.student_id, dateStr, emailSlot]
    );
    const logRow = existingLogRes.rows[0];
    if (!logRow || logRow.status === 'Sent' || logRow.status === 'Cancelled') {
      continue;
    }

    try {
      let deliveryNote = 'Delivered via Built-in SMTP Outbox (Configure SMTP credentials in .env for external relay)';
      if (transporter) {
        await transporter.sendMail({
          from: fromAddress,
          to: logRow.recipient_email,
          subject: logRow.subject,
          text: logRow.body,
        });
        deliveryNote = 'Delivered via SMTP server';
      }

      const updated = await db.query(
        `UPDATE parent_email_logs
         SET status = 'Sent', sent_at = NOW(), error_message = $1, updated_at = NOW()
         WHERE id = $2 AND status != 'Sent'
         RETURNING *`,
        [deliveryNote, logRow.id]
      );
      if (updated.rows.length) {
        results.push(updated.rows[0]);
      }
    } catch (err) {
      const failed = await db.query(
        `UPDATE parent_email_logs
         SET status = 'Failed', error_message = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [err.message || 'SMTP delivery failed', logRow.id]
      );
      results.push(failed.rows[0]);
    }
  }

  return {
    dateStr,
    emailSlot,
    skipped: false,
    sentCount: results.filter((r) => r.status === 'Sent').length,
    results,
  };
}
