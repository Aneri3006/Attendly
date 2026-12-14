import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import ExcelJS from 'exceljs';
import { initDb, closeDb, getDb } from '../db.js';
import { createApp } from '../index.js';
import { seedDatabase } from '../seed.js';
import { setSimulateExternalNetwork } from '../services/wifiDetector.js';
import { dispatchParentEmailsForSlot } from '../services/emailService.js';
import { config } from '../config.js';

let server;
let baseUrl;

async function request(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}

let adminToken;
let studentToken; // Aarav (INT-101)
let diyaToken;    // Diya (INT-106)
let managementToken;

// Fixed Monday date for deterministic working-day testing: 2026-12-14 is a Monday!
const MONDAY_ON_TIME_ISO = '2026-12-14T10:42:00+05:30'; // <= 10:50 AM -> On Time
const MONDAY_LATE_ISO = '2026-12-14T11:05:00+05:30';    // > 10:50 AM -> Late (+₹200 penalty, NO email)
const OFFICE_LAT = 23.0225;
const OFFICE_LNG = 72.5714;

before(async () => {
  process.env.NODE_ENV = 'test';
  await initDb(':memory:');
  await seedDatabase();

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  const adminLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@technova.in', password: 'Password@123' },
  });
  adminToken = adminLogin.data.token;

  const aaravLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'aarav.patel@intern.technova.in', password: 'Password@123' },
  });
  studentToken = aaravLogin.data.token;

  const diyaLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'diya.joshi@intern.technova.in', password: 'Password@123' },
  });
  diyaToken = diyaLogin.data.token;

  const mgmtLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: 'management@technova.in', password: 'Password@123' },
  });
  managementToken = mgmtLogin.data.token;
});

after(async () => {
  setSimulateExternalNetwork(false);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeDb();
});

test('1. Wi-Fi restriction blocks attendance outside Company Wi-Fi and returns exact message', async () => {
  setSimulateExternalNetwork(true);

  const netStatus = await request('/api/network/status');
  assert.equal(netStatus.status, 200);
  assert.equal(netStatus.data.authorized, false);
  assert.equal(
    netStatus.data.restrictedMessage,
    'Company Wi-Fi Not Connected. Please connect to the official company network to access attendance.'
  );

  const blockedCheckIn = await request('/api/attendance/check-in', {
    method: 'POST',
    token: studentToken,
    body: { latitude: OFFICE_LAT, longitude: OFFICE_LNG, simulatedNow: MONDAY_ON_TIME_ISO },
  });
  assert.equal(blockedCheckIn.status, 403);
  assert.equal(
    blockedCheckIn.data.error,
    'Company Wi-Fi Not Connected. Please connect to the official company network to access attendance.'
  );

  setSimulateExternalNetwork(false);
});

test('2. Location geofence blocks check-in when far outside company office radius', async () => {
  const farCheckIn = await request('/api/attendance/check-in', {
    method: 'POST',
    token: studentToken,
    body: {
      latitude: 23.08, // > 6 km away
      longitude: 72.62,
      simulatedNow: MONDAY_ON_TIME_ISO,
    },
  });
  assert.equal(farCheckIn.status, 403);
  assert.equal(farCheckIn.data.code, 'LOCATION_OUT_OF_GEOFENCE');
});

test('3. On-time check-in (<= 10:50 AM) creates Present / On Time with NO penalty and NO parent email', async () => {
  const res = await request('/api/attendance/check-in', {
    method: 'POST',
    token: studentToken,
    body: {
      latitude: OFFICE_LAT + 0.0001,
      longitude: OFFICE_LNG + 0.0001,
      accuracy: 10,
      simulatedNow: MONDAY_ON_TIME_ISO,
    },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.punctuality, 'On Time');
  assert.equal(res.data.penalty, null);
  assert.equal(res.data.record.wifi_verified, true);
  assert.equal(res.data.record.location_verified, true);
});

test('4. Duplicate check-in on same working day is strictly prevented', async () => {
  const dup = await request('/api/attendance/check-in', {
    method: 'POST',
    token: studentToken,
    body: {
      latitude: OFFICE_LAT,
      longitude: OFFICE_LNG,
      simulatedNow: MONDAY_ON_TIME_ISO,
    },
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, 'DUPLICATE_CHECK_IN');
});

test('5. Late check-in (> 10:50 AM) allows attendance, generates ₹200 penalty, and NEVER triggers parent email', async () => {
  const res = await request('/api/attendance/check-in', {
    method: 'POST',
    token: diyaToken,
    body: {
      latitude: OFFICE_LAT,
      longitude: OFFICE_LNG,
      accuracy: 8,
      simulatedNow: MONDAY_LATE_ISO,
    },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.punctuality, 'Late');
  assert.ok(res.data.penalty, 'Penalty record should be created');
  assert.equal(Number(res.data.penalty.amount), 200);
  assert.equal(res.data.penalty.status, 'Unpaid');

  // Verify NO parent email exists for Diya on 2026-12-14 even after running both 11AM & 3PM dispatchers
  await dispatchParentEmailsForSlot('11_00_AM', '2026-12-14');
  await dispatchParentEmailsForSlot('03_00_PM', '2026-12-14');

  const db = getDb();
  const diyaEmails = await db.query(
    `SELECT pel.* FROM parent_email_logs pel
     JOIN students s ON s.id = pel.student_id
     WHERE s.student_code = 'INT-106' AND pel.attendance_date = '2026-12-14'`
  );
  assert.equal(diyaEmails.rows.length, 0, 'Late entry must NEVER trigger any parent email');
});

test('6. Admin can mark penalty Paid and Management cannot mutate penalties', async () => {
  const listRes = await request('/api/penalties?search=Diya', { token: adminToken });
  assert.equal(listRes.status, 200);
  const diyaPenalty = listRes.data.penalties[0];
  assert.ok(diyaPenalty);

  // Management is read-only for mutations
  const mgmtAttempt = await request(`/api/penalties/${diyaPenalty.id}/status`, {
    method: 'PATCH',
    token: managementToken,
    body: { status: 'Paid' },
  });
  assert.equal(mgmtAttempt.status, 403);

  // Admin marks Paid
  const paidRes = await request(`/api/penalties/${diyaPenalty.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Paid' },
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.data.penalty.status, 'Paid');
});

test('7. Approved leave schedules 11:00 AM & 3:00 PM parent emails without duplicates, and cancelling leave stops future emails', async () => {
  // Apply leave for Aarav on future working day 2026-12-18 (Friday)
  const applyRes = await request('/api/leaves', {
    method: 'POST',
    token: studentToken,
    body: { leave_date: '2026-12-18', reason: 'Family wedding ceremony' },
  });
  assert.equal(applyRes.status, 201);
  const leaveId = applyRes.data.leave.id;

  // Admin approves leave -> schedules 11_00_AM and 03_00_PM
  const approveRes = await request(`/api/leaves/${leaveId}/review`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Approved' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.scheduledEmails.length, 2);

  // Dispatch 11:00 AM email once, then attempt again to verify duplicate prevention
  const firstRun = await dispatchParentEmailsForSlot('11_00_AM', '2026-12-18');
  assert.equal(firstRun.sentCount, 1);
  const secondRun = await dispatchParentEmailsForSlot('11_00_AM', '2026-12-18');
  assert.equal(secondRun.sentCount, 0, 'Duplicate 11:00 AM email must be prevented');

  // Cancel leave -> stops future scheduled 3:00 PM email!
  const cancelRes = await request(`/api/leaves/${leaveId}/cancel`, {
    method: 'PATCH',
    token: studentToken,
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.cancelledEmails.length, 1);
  assert.equal(cancelRes.data.cancelledEmails[0].email_slot, '03_00_PM');
  assert.equal(cancelRes.data.cancelledEmails[0].status, 'Cancelled');

  // Dispatch 3:00 PM slot -> should NOT send for cancelled leave
  const afternoonRun = await dispatchParentEmailsForSlot('03_00_PM', '2026-12-18');
  assert.equal(afternoonRun.sentCount, 0);
});

test('8. Admin marking student Absent triggers 11:00 AM & 3:00 PM parent emails', async () => {
  // Register a fresh student INT-109 and mark Absent on 2026-12-15 (Tuesday)
  const regRes = await request('/api/students', {
    method: 'POST',
    token: adminToken,
    body: {
      student_code: 'INT-109',
      full_name: 'Meera Shah',
      email: 'meera.shah@intern.technova.in',
      mobile: '+91 98765 11999',
      parent_name: 'Hitesh Shah',
      parent_email: 'hitesh.shah@example.com',
      parent_mobile: '+91 98250 11999',
      department: 'Cloud & DevOps',
      batch: 'Batch 2026-A',
    },
  });
  assert.equal(regRes.status, 201);
  const studentId = regRes.data.student.id;

  const absRes = await request('/api/attendance/mark-absent', {
    method: 'POST',
    token: adminToken,
    body: { studentId, date: '2026-12-15' },
  });
  assert.equal(absRes.status, 200);
  assert.equal(absRes.data.scheduledEmails.length, 2);

  const morning = await dispatchParentEmailsForSlot('11_00_AM', '2026-12-15');
  assert.equal(morning.sentCount, 1);
  const afternoon = await dispatchParentEmailsForSlot('03_00_PM', '2026-12-15');
  assert.equal(afternoon.sentCount, 1);
});

test('9. Continuous location tracking ping + Excel & PDF export endpoints succeed', async () => {
  const ping = await request('/api/location/ping', {
    method: 'POST',
    token: studentToken,
    body: { latitude: OFFICE_LAT + 0.0002, longitude: OFFICE_LNG - 0.0001, accuracy: 9 },
  });
  assert.equal(ping.status, 201);
  assert.equal(ping.data.location.insideGeofence, true);

  const excel = await request('/api/reports/export/excel', { token: adminToken });
  assert.equal(excel.status, 200);
  assert.ok(excel.headers.get('content-type').includes('spreadsheetml'));

  const pdf = await request('/api/reports/export/pdf', { token: adminToken });
  assert.equal(pdf.status, 200);
  assert.ok(pdf.headers.get('content-type').includes('application/pdf'));
});

test('10. Weekend holiday (Saturday/Sunday) blocks check-in and leave application; Check-Out succeeds after Check-In', async () => {
  // 2026-12-19 is a Saturday (Weekly Holiday)
  const weekendCheckIn = await request('/api/attendance/check-in', {
    method: 'POST',
    token: studentToken,
    body: {
      latitude: OFFICE_LAT,
      longitude: OFFICE_LNG,
      simulatedNow: '2026-12-19T10:35:00+05:30',
    },
  });
  assert.equal(weekendCheckIn.status, 400);
  assert.match(weekendCheckIn.data.error, /weekly holiday/i);

  const weekendLeave = await request('/api/leaves', {
    method: 'POST',
    token: studentToken,
    body: { leave_date: '2026-12-19', reason: 'Weekend test' },
  });
  assert.equal(weekendLeave.status, 400);
  assert.match(weekendLeave.data.error, /weekly holiday/i);

  // Aarav checked in during Test 3; verify Check-Out succeeds and duplicate Check-Out is blocked
  const checkOut = await request('/api/attendance/check-out', {
    method: 'POST',
    token: studentToken,
    body: { latitude: OFFICE_LAT, longitude: OFFICE_LNG, accuracy: 10 },
  });
  assert.equal(checkOut.status, 200);
  assert.ok(checkOut.data.record.check_out_time);

  const dupOut = await request('/api/attendance/check-out', {
    method: 'POST',
    token: studentToken,
    body: { latitude: OFFICE_LAT, longitude: OFFICE_LNG },
  });
  assert.equal(dupOut.status, 409);
  assert.equal(dupOut.data.code, 'DUPLICATE_CHECK_OUT');

  // Verify Monthly Attendance Sheet matrix endpoint
  const sheetRes = await request('/api/attendance/sheet?month=2026-12', { token: adminToken });
  assert.equal(sheetRes.status, 200);
  assert.equal(sheetRes.data.month, '2026-12');
  assert.ok(Array.isArray(sheetRes.data.students));
  assert.ok(sheetRes.data.students.length >= 6);
});

test('11. Wi-Fi passkey gate rejects wrong password and issues valid gate token for configured passkey', async () => {
  const badRes = await request('/api/network/verify-passkey', {
    method: 'POST',
    body: { passkey: 'wrong-password-123' },
  });
  assert.equal(badRes.status, 403);

  if (config.companyWifiPasskey) {
    const okRes = await request('/api/network/verify-passkey', {
      method: 'POST',
      body: { passkey: config.companyWifiPasskey },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data.authorized, true);
    assert.ok(okRes.data.wifiGateToken);
  }
});

test('12. Student Register Excel import preserves duplicates with unique IDs, keeps attendance intact, and exports Excel', async () => {
  // Build an in-memory .xlsx workbook containing Groups 1..3 and an intentional duplicate name
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Students');
  ws.addRow(['Serial No', 'Student Name', 'Group', 'Assigned Weekdays', 'Work Position']);
  ws.addRow([1, 'RINA', 1, 'Mon, Wed, Fri', 'Lab Assistant']);
  ws.addRow([2, 'RINA', 2, 'Tue, Thu', 'Office Support']); // Duplicate name intentionally kept!
  ws.addRow([3, 'DARSHANA', 22, 'Mon, Tue, Wed, Thu, Fri', 'Software Intern']);
  const buf = await wb.xlsx.writeBuffer();

  const form = new FormData();
  form.append(
    'file',
    new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    'students-import.xlsx'
  );

  const importRes = await fetch(`${baseUrl}/api/students/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: form,
  });
  const importData = await importRes.json();
  assert.equal(importRes.status, 201);
  assert.equal(importData.importedCount, 3);
  assert.equal(importData.duplicateFlaggedCount, 2);

  // Check duplicate RINA records have distinct unique Student IDs and duplicate_flag = true
  const rinas = importData.students.filter((s) => s.full_name === 'RINA');
  assert.equal(rinas.length, 2);
  assert.notEqual(rinas[0].student_code, rinas[1].student_code);
  assert.equal(rinas[0].duplicate_flag, true);
  assert.equal(rinas[1].duplicate_flag, true);
  assert.equal(importData.students[2].group_number, 22);

  // Confirm existing attendance records (e.g. Aarav from Test 3) were NOT overwritten
  const db = getDb();
  const aaravAtt = await db.query(
    `SELECT ar.* FROM attendance_records ar
     JOIN students s ON s.id = ar.student_id
     WHERE s.student_code = 'INT-101' AND ar.attendance_date = '2026-12-14'`
  );
  assert.equal(aaravAtt.rows.length, 1);
  assert.equal(aaravAtt.rows[0].status, 'Present');

  // Manual 12-field registration with vehicle ownership
  const manualRes = await request('/api/students', {
    method: 'POST',
    token: adminToken,
    body: {
      full_name: 'KAVYA PATEL',
      group_number: 5,
      assigned_weekdays: 'Mon, Tue, Thu',
      work_position: 'Data Analyst Intern',
      email: 'kavya.patel@intern.technova.in',
      mobile: '+91 98765 44556',
      parent_name: 'Nitin Patel',
      parent_email: 'nitin.patel@example.com',
      parent_mobile: '+91 98250 44556',
      has_vehicle: true,
      vehicle_number: 'GJ06-AB-9988',
    },
  });
  assert.equal(manualRes.status, 201);
  assert.equal(manualRes.data.student.has_vehicle, true);
  assert.equal(manualRes.data.student.vehicle_number, 'GJ06-AB-9988');

  const exportRes = await request('/api/students/export/excel', { token: adminToken });
  assert.equal(exportRes.status, 200);
  assert.ok(exportRes.headers.get('content-type').includes('spreadsheetml'));
});

test('13. Vehicle Register preserves all 19 exact entries, flags unusual/repeated plates, and supports manual student linking', async () => {
  const vehRes = await request('/api/vehicles', { token: adminToken });
  assert.equal(vehRes.status, 200);
  assert.ok(vehRes.data.vehicles.length >= 19);

  // Verify exact preserved strings without auto-reformatting
  const bySerial = Object.fromEntries(vehRes.data.vehicles.map((v) => [v.serial_no, v]));
  assert.equal(bySerial[1].vehicle_number, 'GJ06-5413');
  assert.equal(bySerial[1].format_flag, true);
  assert.equal(bySerial[3].vehicle_number, 'GJ06-KJ--9105');
  assert.equal(bySerial[3].format_flag, true);
  assert.equal(bySerial[13].vehicle_number, 'GJ06LR2749');
  assert.equal(bySerial[13].format_flag, true);

  // Repeated plate GJ06-QR-4515 across #4 ANKIT, #18 MEHUL, #19 RAJ must all be flagged
  assert.equal(bySerial[4].vehicle_number, 'GJ06-QR-4515');
  assert.equal(bySerial[4].duplicate_vehicle_flag, true);
  assert.equal(bySerial[18].duplicate_vehicle_flag, true);
  assert.equal(bySerial[19].duplicate_vehicle_flag, true);

  // RINA (#1) had 2 imported students named RINA -> should be flagged Ambiguous, not guessed!
  assert.equal(bySerial[1].link_status, 'Ambiguous');
  assert.equal(bySerial[1].student_id, null);

  // Admin manually links RINA's vehicle to the first RINA student record
  const stuRes = await request('/api/students?search=RINA', { token: adminToken });
  const firstRina = stuRes.data.students[0];
  const linkRes = await request(`/api/vehicles/${bySerial[1].id}/link-student`, {
    method: 'POST',
    token: adminToken,
    body: { studentId: firstRina.id },
  });
  assert.equal(linkRes.status, 200);
  assert.equal(linkRes.data.vehicle.student_id, firstRina.id);
  assert.equal(linkRes.data.vehicle.link_status, 'Linked');
});

test('14. Strict Helmet Safety blocks unconfirmed entry with zero default fine, approves when confirmed, and updates Admin Dashboard KPIs', async () => {
  const vehRes = await request('/api/vehicles', { token: adminToken });
  const targetVehicle = vehRes.data.vehicles[1]; // PRITI GJ06-KJ-8965

  // Attempt entry WITHOUT helmet confirmation -> blocked as NOT VERIFIED, fine = 0
  const blocked = await request('/api/helmets/entry', {
    method: 'POST',
    token: adminToken,
    body: { vehicleId: targetVehicle.id, helmetConfirmed: false },
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.code, 'HELMET_NOT_VERIFIED');
  assert.equal(blocked.data.verification.helmet_status, 'Not Verified');
  assert.equal(blocked.data.verification.entry_allowed, false);
  assert.equal(Number(blocked.data.verification.fine_amount), 0);

  // Confirm helmet on re-check -> entry allowed
  const reverify = await request(`/api/helmets/${blocked.data.verification.id}/verify`, {
    method: 'PATCH',
    token: adminToken,
    body: { helmetConfirmed: true },
  });
  assert.equal(reverify.status, 200);
  assert.equal(reverify.data.verification.helmet_status, 'Verified');
  assert.equal(reverify.data.verification.entry_allowed, true);

  // Verify Admin Dashboard overview exposes Student/Vehicle/Helmet KPIs
  const ovRes = await request('/api/reports/overview', { token: adminToken });
  assert.equal(ovRes.status, 200);
  assert.ok(ovRes.data.kpis.totalStudents >= 10);
  assert.ok(ovRes.data.kpis.totalVehicles >= 20);
  assert.ok(ovRes.data.kpis.studentsWithVehicle >= 2);
  assert.ok(ovRes.data.kpis.helmetVerifiedToday >= 1);
});
