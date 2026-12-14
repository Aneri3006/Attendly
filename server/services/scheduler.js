import cron from 'node-cron';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { getDatePartsInTz, isWorkingDay } from './attendanceRules.js';
import { dispatchParentEmailsForSlot, scheduleParentEmailsForDate } from './emailService.js';

let scheduledTasks = [];

/**
 * Syncs approved leaves for today into attendance_records ('On Leave')
 * and creates scheduled email placeholders so admin can view pending notifications.
 */
export async function syncApprovedLeavesForDate(targetDateStr = null) {
  const db = getDb();
  const nowParts = getDatePartsInTz(new Date(), config.timezone);
  const dateStr = targetDateStr || nowParts.dateStr;

  const settingsRes = await db.query('SELECT working_days FROM company_settings WHERE id = 1');
  const workingDays = settingsRes.rows[0]?.working_days || [1, 2, 3, 4, 5];
  const dayOfWeek = getDatePartsInTz(new Date(`${dateStr}T12:00:00+05:30`), config.timezone).dayOfWeek;

  if (!isWorkingDay(dayOfWeek, workingDays)) return [];

  const leavesRes = await db.query(
    `SELECT lr.student_id, lr.leave_date
     FROM leave_requests lr
     JOIN students s ON s.id = lr.student_id
     WHERE lr.leave_date = $1 AND lr.status = 'Approved' AND s.is_active = TRUE`,
    [dateStr]
  );

  const synced = [];
  for (const leave of leavesRes.rows) {
    await db.query(
      `INSERT INTO attendance_records (student_id, attendance_date, status, punctuality, verification_method, notes)
       VALUES ($1, $2, 'On Leave', 'N/A', 'Leave System', 'Approved leave')
       ON CONFLICT (student_id, attendance_date) DO NOTHING`,
      [leave.student_id, dateStr]
    );
    const logs = await scheduleParentEmailsForDate(leave.student_id, dateStr, 'On Leave');
    synced.push(...logs);
  }
  return synced;
}

export function startSchedulers() {
  stopSchedulers();

  // 10:55 AM Mon-Fri: Sync approved leaves ahead of 11:00 AM email batch
  const prepJob = cron.schedule(
    '55 10 * * 1-5',
    async () => {
      try {
        await syncApprovedLeavesForDate();
      } catch (err) {
        console.error('[Scheduler] Leave sync error:', err.message);
      }
    },
    { timezone: config.timezone }
  );

  // 11:00 AM Mon-Fri: First parent email notification
  const morningJob = cron.schedule(
    '0 11 * * 1-5',
    async () => {
      try {
        await syncApprovedLeavesForDate();
        const res = await dispatchParentEmailsForSlot('11_00_AM');
        console.log(`[Scheduler 11:00 AM] Processed ${res.sentCount} parent notifications.`);
      } catch (err) {
        console.error('[Scheduler 11:00 AM] Error:', err.message);
      }
    },
    { timezone: config.timezone }
  );

  // 3:00 PM Mon-Fri: Second parent reminder email notification
  const afternoonJob = cron.schedule(
    '0 15 * * 1-5',
    async () => {
      try {
        const res = await dispatchParentEmailsForSlot('03_00_PM');
        console.log(`[Scheduler 03:00 PM] Processed ${res.sentCount} parent reminder notifications.`);
      } catch (err) {
        console.error('[Scheduler 03:00 PM] Error:', err.message);
      }
    },
    { timezone: config.timezone }
  );

  scheduledTasks = [prepJob, morningJob, afternoonJob];
  return scheduledTasks;
}

export function stopSchedulers() {
  for (const task of scheduledTasks) {
    task.stop();
  }
  scheduledTasks = [];
}
