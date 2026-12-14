import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import QRCode from 'qrcode';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { getDb } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  autoLinkVehiclesToStudents,
  recomputeVehicleFlags,
} from '../services/vehicleRegistryService.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

async function generateUniqueStudentCode(db, preferredCode = null) {
  if (preferredCode) {
    const check = await db.query('SELECT id FROM students WHERE UPPER(student_code) = UPPER($1)', [
      preferredCode.trim(),
    ]);
    if (check.rows.length === 0) return preferredCode.trim().toUpperCase();
  }
  const { rows } = await db.query('SELECT COUNT(*)::int AS cnt FROM students');
  let num = rows[0].cnt + 101;
  while (true) {
    const candidate = `INT-${num}`;
    const exists = await db.query('SELECT id FROM students WHERE student_code = $1', [candidate]);
    if (!exists.rows.length) return candidate;
    num++;
  }
}

router.get('/', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const {
      search = '',
      department = 'All',
      group = 'All',
      vehicleFilter = 'all',
      duplicatesOnly = 'false',
    } = req.query;

    const { rows } = await db.query(
      `SELECT
        s.*,
        u.is_active AS user_active,
        COUNT(ar.id) FILTER (WHERE ar.status = 'Present')::int AS present_days,
        COUNT(ar.id) FILTER (WHERE ar.status IN ('Present', 'Absent'))::int AS countable_days,
        COUNT(ar.id) FILTER (WHERE ar.punctuality = 'Late')::int AS late_count,
        COALESCE((SELECT SUM(p.amount) FROM penalties p WHERE p.student_id = s.id AND p.status = 'Unpaid'), 0)::numeric AS unpaid_fines,
        COALESCE((SELECT COUNT(*) FROM student_vehicles sv WHERE sv.student_id = s.id), 0)::int AS linked_vehicle_count
      FROM students s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN attendance_records ar ON ar.student_id = s.id
      WHERE s.is_active = TRUE
      GROUP BY s.id, u.is_active
      ORDER BY COALESCE(s.group_number, 999) ASC, COALESCE(s.serial_number, 9999) ASC, s.student_code ASC`
    );

    let list = rows.map((r) => ({
      ...r,
      has_vehicle: Boolean(r.has_vehicle || r.linked_vehicle_count > 0),
      unpaid_fines: Number(r.unpaid_fines),
      attendance_percentage:
        r.countable_days > 0 ? Math.round((r.present_days / r.countable_days) * 1000) / 10 : 100,
    }));

    const summary = {
      totalStudents: list.length,
      withVehicle: list.filter((s) => s.has_vehicle).length,
      withoutVehicle: list.filter((s) => !s.has_vehicle).length,
      duplicateCount: list.filter((s) => s.duplicate_flag).length,
      groups: [...new Set(list.map((s) => s.group_number).filter((g) => g != null))].sort(
        (a, b) => a - b
      ),
    };

    if (department && department !== 'All') {
      list = list.filter((s) => s.department === department);
    }
    if (group && group !== 'All') {
      list = list.filter((s) => String(s.group_number) === String(group));
    }
    if (vehicleFilter === 'with_vehicle') {
      list = list.filter((s) => s.has_vehicle);
    } else if (vehicleFilter === 'without_vehicle') {
      list = list.filter((s) => !s.has_vehicle);
    }
    if (duplicatesOnly === 'true') {
      list = list.filter((s) => s.duplicate_flag);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.full_name.toLowerCase().includes(q) ||
          s.student_code.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.parent_name.toLowerCase().includes(q) ||
          (s.vehicle_number || '').toLowerCase().includes(q) ||
          (s.work_position || '').toLowerCase().includes(q)
      );
    }

    res.json({ students: list, summary });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const {
      student_code,
      full_name,
      email,
      mobile,
      parent_name,
      parent_email,
      parent_mobile,
      department = 'Engineering',
      batch = 'Batch 2026',
      group_number = null,
      serial_number = null,
      assigned_weekdays = 'Mon, Tue, Wed, Thu, Fri',
      work_position = 'Intern',
      has_vehicle = false,
      vehicle_number = '',
      profile_photo = '',
      password = 'Password@123',
    } = req.body || {};

    if (!full_name || !full_name.trim()) {
      return res.status(400).json({ error: 'Student name is required.' });
    }

    const db = getDb();
    const resolvedCode = await generateUniqueStudentCode(db, student_code || null);
    const resolvedEmail =
      email && email.trim()
        ? email.trim().toLowerCase()
        : `${resolvedCode.toLowerCase()}@intern.technova.in`;

    const dupEmailCheck = await db.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [
      resolvedEmail,
    ]);
    if (dupEmailCheck.rows.length > 0) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    // Check duplicate name WITHOUT blocking or removing
    const norm = normalizeName(full_name);
    const existingNames = await db.query(
      'SELECT id, full_name FROM students WHERE is_active = TRUE'
    );
    const matchingNames = existingNames.rows.filter((s) => normalizeName(s.full_name) === norm);
    const isDuplicateName = matchingNames.length > 0;
    const duplicateNote = isDuplicateName
      ? `Possible duplicate name (${matchingNames.length + 1} records named "${full_name.trim()}")`
      : '';

    const passwordHash = await bcrypt.hash(password || 'Password@123', 10);
    const qrToken = `QR-${resolvedCode}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const userRes = await db.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'student')
       RETURNING id`,
      [resolvedEmail, passwordHash, full_name.trim()]
    );

    const hasVeh = Boolean(has_vehicle) && Boolean(vehicle_number && vehicle_number.trim());
    const studentRes = await db.query(
      `INSERT INTO students (
        user_id, student_code, full_name, email, mobile,
        parent_name, parent_email, parent_mobile, department, batch,
        group_number, serial_number, assigned_weekdays, work_position,
        has_vehicle, vehicle_number, duplicate_flag, duplicate_note, import_source,
        profile_photo, qr_token
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'Manual', $19, $20)
      RETURNING *`,
      [
        userRes.rows[0].id,
        resolvedCode,
        full_name.trim(),
        resolvedEmail,
        (mobile || 'Not Provided').trim(),
        (parent_name || 'Parent / Guardian').trim(),
        (parent_email || `parent.${resolvedCode.toLowerCase()}@example.com`).trim().toLowerCase(),
        (parent_mobile || 'Not Provided').trim(),
        department.trim(),
        batch.trim(),
        group_number ? Number(group_number) : null,
        serial_number ? Number(serial_number) : null,
        assigned_weekdays.trim(),
        work_position.trim(),
        hasVeh,
        hasVeh ? vehicle_number.trim() : '',
        isDuplicateName,
        duplicateNote,
        profile_photo,
        qrToken,
      ]
    );

    const createdStudent = studentRes.rows[0];

    if (isDuplicateName) {
      for (const m of matchingNames) {
        await db.query(
          `UPDATE students SET duplicate_flag = TRUE, duplicate_note = $1 WHERE id = $2`,
          [duplicateNote, m.id]
        );
      }
    }

    // If vehicle ownership = Yes, also register in student_vehicles
    if (hasVeh) {
      const maxS = await db.query(
        'SELECT COALESCE(MAX(serial_no), 0)::int AS max_s FROM student_vehicles'
      );
      await db.query(
        `INSERT INTO student_vehicles (serial_no, student_id, student_name, vehicle_number, link_status)
         VALUES ($1, $2, $3, $4, 'Linked')`,
        [maxS.rows[0].max_s + 1, createdStudent.id, createdStudent.full_name, vehicle_number.trim()]
      );
      await recomputeVehicleFlags();
    } else {
      await autoLinkVehiclesToStudents();
    }

    res.status(201).json({
      message: isDuplicateName
        ? 'Student registered with unique ID (flagged as possible duplicate name for Admin review).'
        : 'Student registered successfully with unique QR badge.',
      student: createdStudent,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Import Excel (.xlsx / .csv) or JSON rows into Student Register.
 * Preserves duplicate names with separate unique IDs and flags them.
 * Never overwrites existing attendance_records.
 */
router.post(
  '/import',
  requireAuth,
  requireRole('admin'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      let parsedRows = [];

      if (req.file) {
        const ext = (req.file.originalname || '').toLowerCase();
        if (ext.endsWith('.csv')) {
          const text = req.file.buffer.toString('utf8');
          const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          if (lines.length < 2) {
            return res.status(400).json({ error: 'CSV file appears empty.' });
          }
          const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim().toLowerCase());
          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
            const obj = {};
            headers.forEach((h, idx) => {
              obj[h] = cols[idx] || '';
            });
            parsedRows.push(obj);
          }
        } else {
          const workbook = new ExcelJS.Workbook();
          await workbook.xlsx.load(req.file.buffer);
          const sheet = workbook.worksheets[0];
          if (!sheet) {
            return res.status(400).json({ error: 'No worksheet found in Excel file.' });
          }

          let headerRowIdx = null;
          let headers = [];
          let currentGroup = null;

          sheet.eachRow((row, rowNumber) => {
            const values = row.values.slice(1).map((v) => {
              if (v && typeof v === 'object' && v.text) return String(v.text).trim();
              if (v && typeof v === 'object' && v.result !== undefined) return String(v.result).trim();
              return v !== null && v !== undefined ? String(v).trim() : '';
            });

            const nonEmpty = values.filter(Boolean);
            if (!nonEmpty.length) return;

            // Detect header row
            const joined = nonEmpty.join(' ').toLowerCase();
            if (
              !headerRowIdx &&
              (joined.includes('name') || joined.includes('student')) &&
              (joined.includes('group') || joined.includes('sr') || joined.includes('no') || joined.includes('day'))
            ) {
              headerRowIdx = rowNumber;
              headers = values.map((h) => h.toLowerCase());
              return;
            }

            // Detect group section header like "Group 1" or "Group-1"
            if (nonEmpty.length === 1 && /^group\s*[-:]?\s*\d+/i.test(nonEmpty[0])) {
              const m = nonEmpty[0].match(/(\d+)/);
              if (m) currentGroup = Number(m[1]);
              return;
            }

            if (headerRowIdx && rowNumber > headerRowIdx) {
              const obj = {};
              headers.forEach((h, idx) => {
                if (h) obj[h] = values[idx] || '';
              });
              if (!obj.group && !obj['group no'] && !obj['group_number'] && currentGroup) {
                obj.group = String(currentGroup);
              }
              parsedRows.push(obj);
            } else if (!headerRowIdx && nonEmpty.length >= 2) {
              // Fallback positional row if sheet has no explicit header
              parsedRows.push({
                serial: values[0] || '',
                name: values[1] || '',
                group: values[2] || currentGroup || '',
                weekdays: values[3] || '',
                position: values[4] || '',
              });
            }
          });
        }
      } else if (Array.isArray(req.body?.rows)) {
        parsedRows = req.body.rows;
      } else {
        return res.status(400).json({ error: 'Upload an Excel (.xlsx / .csv) file or provide rows.' });
      }

      const db = getDb();
      const existingRes = await db.query('SELECT id, full_name FROM students WHERE is_active = TRUE');
      const nameCounts = {};
      for (const s of existingRes.rows) {
        const k = normalizeName(s.full_name);
        nameCounts[k] = (nameCounts[k] || 0) + 1;
      }

      const pick = (obj, keys) => {
        for (const k of keys) {
          for (const objKey of Object.keys(obj)) {
            if (objKey.toLowerCase().includes(k)) {
              const v = String(obj[objKey] || '').trim();
              if (v) return v;
            }
          }
        }
        return '';
      };

      // Pre-count names in incoming batch too so duplicates within import are flagged
      const normalizedEntries = parsedRows
        .map((r, idx) => {
          const fullName = pick(r, ['student name', 'full_name', 'full name', 'name']);
          if (!fullName || /^group\s*\d+/i.test(fullName)) return null;
          const groupRaw = pick(r, ['group_number', 'group no', 'group']);
          const groupNumMatch = groupRaw.match(/\d+/);
          const serialRaw = pick(r, ['serial_number', 'serial', 'sr', 's.no', 'no']);
          const serialNum = serialRaw && !Number.isNaN(Number(serialRaw)) ? Number(serialRaw) : idx + 1;
          return {
            fullName,
            groupNumber: groupNumMatch ? Number(groupNumMatch[0]) : null,
            serialNumber: serialNum,
            weekdays: pick(r, ['weekday', 'assigned_weekdays', 'days', 'day']) || 'Mon, Tue, Wed, Thu, Fri',
            position: pick(r, ['work_position', 'position', 'role', 'department', 'dept']) || 'Intern',
            email: pick(r, ['student email', 'email']),
            mobile: pick(r, ['mobile', 'phone', 'contact']) || 'Not Provided',
            parentName: pick(r, ['parent name', 'guardian']) || 'Parent / Guardian',
            parentEmail: pick(r, ['parent email']),
            parentMobile: pick(r, ['parent mobile', 'parent phone']) || 'Not Provided',
            vehicleNumber: pick(r, ['vehicle']),
            studentCode: pick(r, ['student_code', 'student id', 'id']),
          };
        })
        .filter(Boolean);

      for (const e of normalizedEntries) {
        const k = normalizeName(e.fullName);
        nameCounts[k] = (nameCounts[k] || 0) + 1;
      }

      const passwordHash = await bcrypt.hash('Password@123', 10);
      const imported = [];

      for (const item of normalizedEntries) {
        const code = await generateUniqueStudentCode(db, item.studentCode || null);
        const email =
          item.email && item.email.includes('@')
            ? item.email.toLowerCase()
            : `${code.toLowerCase()}.${crypto.randomBytes(2).toString('hex')}@intern.technova.in`;
        const parentEmail =
          item.parentEmail && item.parentEmail.includes('@')
            ? item.parentEmail.toLowerCase()
            : `parent.${code.toLowerCase()}@example.com`;
        const qrToken = `QR-${code}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const norm = normalizeName(item.fullName);
        const isDup = nameCounts[norm] > 1;
        const dupNote = isDup
          ? `Possible duplicate name (${nameCounts[norm]} records named "${item.fullName}")`
          : '';

        const uRes = await db.query(
          `INSERT INTO users (email, password_hash, full_name, role)
           VALUES ($1, $2, $3, 'student') RETURNING id`,
          [email, passwordHash, item.fullName]
        );

        const hasVeh = Boolean(item.vehicleNumber);
        const sRes = await db.query(
          `INSERT INTO students (
            user_id, student_code, full_name, email, mobile,
            parent_name, parent_email, parent_mobile, department, batch,
            group_number, serial_number, assigned_weekdays, work_position,
            has_vehicle, vehicle_number, duplicate_flag, duplicate_note, import_source,
            profile_photo, qr_token
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'Excel Import', $19, $20)
          RETURNING *`,
          [
            uRes.rows[0].id,
            code,
            item.fullName,
            email,
            item.mobile,
            item.parentName,
            parentEmail,
            item.parentMobile,
            item.position,
            item.groupNumber ? `Group ${item.groupNumber}` : 'Batch 2026',
            item.groupNumber,
            item.serialNumber,
            item.weekdays,
            item.position,
            hasVeh,
            item.vehicleNumber,
            isDup,
            dupNote,
            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(item.fullName + code)}`,
            qrToken,
          ]
        );
        imported.push(sRes.rows[0]);
      }

      // Flag existing students if a new duplicate was imported
      for (const [normName, cnt] of Object.entries(nameCounts)) {
        if (cnt > 1) {
          await db.query(
            `UPDATE students
             SET duplicate_flag = TRUE,
                 duplicate_note = $1
             WHERE LOWER(TRIM(REGEXP_REPLACE(full_name, '\\s+', ' ', 'g'))) = $2`,
            [`Possible duplicate name (${cnt} matching records)`, normName]
          );
        }
      }

      await autoLinkVehiclesToStudents();

      res.status(201).json({
        message: `Imported ${imported.length} student record(s) with unique Student IDs. Existing attendance records preserved.`,
        importedCount: imported.length,
        duplicateFlaggedCount: imported.filter((s) => s.duplicate_flag).length,
        students: imported,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/export/excel', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query(
      `SELECT * FROM students WHERE is_active = TRUE
       ORDER BY COALESCE(group_number, 999) ASC, COALESCE(serial_number, 9999) ASC, student_code ASC`
    );

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Student Register');
    sheet.columns = [
      { header: 'Serial No', key: 'serial_number', width: 10 },
      { header: 'Student ID', key: 'student_code', width: 14 },
      { header: 'Student Name', key: 'full_name', width: 24 },
      { header: 'Group', key: 'group_number', width: 10 },
      { header: 'Assigned Weekdays', key: 'assigned_weekdays', width: 24 },
      { header: 'Work Position', key: 'work_position', width: 22 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Mobile', key: 'mobile', width: 16 },
      { header: 'Parent Name', key: 'parent_name', width: 20 },
      { header: 'Parent Email', key: 'parent_email', width: 26 },
      { header: 'Parent Mobile', key: 'parent_mobile', width: 16 },
      { header: 'Vehicle Ownership', key: 'has_vehicle', width: 16 },
      { header: 'Vehicle Number', key: 'vehicle_number', width: 18 },
      { header: 'Duplicate Review Flag', key: 'duplicate_flag', width: 18 },
    ];
    sheet.getRow(1).font = { bold: true };

    for (const s of rows) {
      sheet.addRow({
        serial_number: s.serial_number ?? '',
        student_code: s.student_code,
        full_name: s.full_name,
        group_number: s.group_number ?? '',
        assigned_weekdays: s.assigned_weekdays,
        work_position: s.work_position || s.department,
        email: s.email,
        mobile: s.mobile,
        parent_name: s.parent_name,
        parent_email: s.parent_email,
        parent_mobile: s.parent_mobile,
        has_vehicle: s.has_vehicle ? 'Yes' : 'No',
        vehicle_number: s.vehicle_number || '',
        duplicate_flag: s.duplicate_flag ? s.duplicate_note || 'Possible Duplicate' : 'Clear',
      });
    }

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="student-register.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const db = getDb();
    const existing = await db.query('SELECT * FROM students WHERE id = $1', [req.params.id]);
    if (!existing.rows.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const cur = existing.rows[0];
    const b = req.body || {};

    const nextHasVeh =
      b.has_vehicle !== undefined ? Boolean(b.has_vehicle) : Boolean(cur.has_vehicle);
    const nextVehNum =
      b.vehicle_number !== undefined ? b.vehicle_number.trim() : cur.vehicle_number || '';

    const { rows } = await db.query(
      `UPDATE students SET
        full_name = $1,
        mobile = $2,
        parent_name = $3,
        parent_email = $4,
        parent_mobile = $5,
        department = $6,
        batch = $7,
        group_number = $8,
        serial_number = $9,
        assigned_weekdays = $10,
        work_position = $11,
        has_vehicle = $12,
        vehicle_number = $13,
        duplicate_flag = $14,
        duplicate_note = $15,
        profile_photo = $16,
        updated_at = NOW()
      WHERE id = $17
      RETURNING *`,
      [
        b.full_name ?? cur.full_name,
        b.mobile ?? cur.mobile,
        b.parent_name ?? cur.parent_name,
        b.parent_email ?? cur.parent_email,
        b.parent_mobile ?? cur.parent_mobile,
        b.department ?? cur.department,
        b.batch ?? cur.batch,
        b.group_number !== undefined ? (b.group_number ? Number(b.group_number) : null) : cur.group_number,
        b.serial_number !== undefined ? (b.serial_number ? Number(b.serial_number) : null) : cur.serial_number,
        b.assigned_weekdays ?? cur.assigned_weekdays,
        b.work_position ?? cur.work_position,
        nextHasVeh,
        nextHasVeh ? nextVehNum : '',
        b.duplicate_flag !== undefined ? Boolean(b.duplicate_flag) : cur.duplicate_flag,
        b.duplicate_note !== undefined ? b.duplicate_note : cur.duplicate_note,
        b.profile_photo ?? cur.profile_photo,
        req.params.id,
      ]
    );

    await db.query('UPDATE users SET full_name = $1, updated_at = NOW() WHERE id = $2', [
      rows[0].full_name,
      cur.user_id,
    ]);

    res.json({ message: 'Student profile updated.', student: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query(
      'UPDATE students SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    await db.query('UPDATE users SET is_active = FALSE WHERE id = $1', [rows[0].user_id]);
    res.json({ message: 'Student deactivated.' });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/qr', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const { rows } = await db.query('SELECT * FROM students WHERE id = $1', [req.params.id]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Student not found.' });
    }
    const student = rows[0];
    if (req.user.role === 'student' && req.student?.id !== student.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const dataUrl = await QRCode.toDataURL(
      JSON.stringify({ qrToken: student.qr_token, studentCode: student.student_code }),
      { width: 280, margin: 2, color: { dark: '#1e293b', light: '#ffffff' } }
    );
    res.json({ qrToken: student.qr_token, studentCode: student.student_code, dataUrl });
  } catch (err) {
    next(err);
  }
});

export default router;
