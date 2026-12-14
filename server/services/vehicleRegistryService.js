import { getDb } from '../db.js';

export const INITIAL_VEHICLE_RECORDS = [
  { serial_no: 1, student_name: 'RINA', vehicle_number: 'GJ06-5413' },
  { serial_no: 2, student_name: 'PRITI', vehicle_number: 'GJ06-KJ-8965' },
  { serial_no: 3, student_name: 'JANVI', vehicle_number: 'GJ06-KJ--9105' },
  { serial_no: 4, student_name: 'ANKIT', vehicle_number: 'GJ06-QR-4515' },
  { serial_no: 5, student_name: 'CHANDRESH', vehicle_number: 'GJ06-HP-2019' },
  { serial_no: 6, student_name: 'MAYUR', vehicle_number: 'GJ06-QE-9784' },
  { serial_no: 7, student_name: 'MANAV', vehicle_number: 'GJ06-ND-2912' },
  { serial_no: 8, student_name: 'DHYAN', vehicle_number: 'GJ06-LC-8944' },
  { serial_no: 9, student_name: 'SANIYA', vehicle_number: 'GJ06-NP-8108' },
  { serial_no: 10, student_name: 'DISHA', vehicle_number: 'GJ06-UB-0536' },
  { serial_no: 11, student_name: 'DISHANT', vehicle_number: 'GJ23-CG-2676' },
  { serial_no: 12, student_name: 'DIPAK', vehicle_number: 'GJ06-QF-5344' },
  { serial_no: 13, student_name: 'RAJ PATANVADIYA', vehicle_number: 'GJ06LR2749' },
  { serial_no: 14, student_name: 'MANSAVI SOLNKI', vehicle_number: 'GJ06-UB-5482' },
  { serial_no: 15, student_name: 'VIJITA', vehicle_number: 'GJ06-KE-6230' },
  { serial_no: 16, student_name: 'DHANSHREE', vehicle_number: 'GJ06-JB-5580' },
  { serial_no: 17, student_name: 'DARSHANA', vehicle_number: 'GJ06-KC-3779' },
  { serial_no: 18, student_name: 'MEHUL', vehicle_number: 'GJ06-QR-4515' },
  { serial_no: 19, student_name: 'RAJ', vehicle_number: 'GJ06-QR-4515' },
];

export function isStandardPlateFormat(plate) {
  return /^[A-Z]{2}\d{2}-[A-Z]{1,2}-\d{4}$/.test(String(plate || '').trim());
}

export function normalizePlateKey(plate) {
  return String(plate || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Re-evaluates unusual format flags and duplicate vehicle number flags across all rows
 * WITHOUT altering the preserved vehicle_number strings.
 */
export async function recomputeVehicleFlags() {
  const db = getDb();
  const { rows } = await db.query('SELECT * FROM student_vehicles ORDER BY id ASC');

  const counts = {};
  for (const r of rows) {
    const key = normalizePlateKey(r.vehicle_number);
    counts[key] = (counts[key] || 0) + 1;
  }

  for (const r of rows) {
    const key = normalizePlateKey(r.vehicle_number);
    const formatFlag = !isStandardPlateFormat(r.vehicle_number);
    const dupFlag = counts[key] > 1;
    const reasons = [];
    if (formatFlag) reasons.push('Unusual vehicle number format');
    if (dupFlag) reasons.push(`Repeated vehicle number (${counts[key]} records share this plate)`);
    const flagReason = reasons.join(' • ');
    const regStatus =
      formatFlag || dupFlag
        ? r.registration_status === 'Verified'
          ? 'Verified'
          : 'Needs Verification'
        : r.registration_status === 'Suspended'
        ? 'Suspended'
        : 'Registered';

    await db.query(
      `UPDATE student_vehicles
       SET format_flag = $1,
           duplicate_vehicle_flag = $2,
           flag_reason = $3,
           registration_status = $4,
           updated_at = NOW()
       WHERE id = $5`,
      [formatFlag, dupFlag, flagReason, regStatus, r.id]
    );
  }
}

/**
 * Links unlinked vehicles to active students ONLY when the name match is unambiguous.
 * Ambiguous matches (multiple students matching the name) are flagged as 'Ambiguous'
 * so Admin selects the exact student manually.
 */
export async function autoLinkVehiclesToStudents() {
  const db = getDb();
  const [vehiclesRes, studentsRes] = await Promise.all([
    db.query('SELECT * FROM student_vehicles WHERE student_id IS NULL'),
    db.query('SELECT id, full_name FROM students WHERE is_active = TRUE'),
  ]);

  const students = studentsRes.rows;
  for (const v of vehiclesRes.rows) {
    const target = v.student_name.trim().toLowerCase();
    // Exact full-name match or unambiguous first-name match
    const exactMatches = students.filter((s) => s.full_name.trim().toLowerCase() === target);
    let matches = exactMatches;
    if (exactMatches.length === 0) {
      matches = students.filter((s) => {
        const parts = s.full_name.trim().toLowerCase().split(/\s+/);
        return parts[0] === target;
      });
    }

    if (matches.length === 1) {
      await db.query(
        `UPDATE student_vehicles
         SET student_id = $1, link_status = 'Linked', updated_at = NOW()
         WHERE id = $2`,
        [matches[0].id, v.id]
      );
      await db.query(
        `UPDATE students
         SET has_vehicle = TRUE,
             vehicle_number = CASE WHEN vehicle_number = '' THEN $1 ELSE vehicle_number END,
             updated_at = NOW()
         WHERE id = $2`,
        [v.vehicle_number, matches[0].id]
      );
    } else if (matches.length > 1) {
      await db.query(
        `UPDATE student_vehicles SET link_status = 'Ambiguous', updated_at = NOW() WHERE id = $1`,
        [v.id]
      );
    }
  }
}

export async function seedInitialVehiclesIfEmpty() {
  const db = getDb();
  const existing = await db.query('SELECT COUNT(*)::int AS cnt FROM student_vehicles');
  if (existing.rows[0].cnt > 0) return { seeded: false };

  for (const item of INITIAL_VEHICLE_RECORDS) {
    await db.query(
      `INSERT INTO student_vehicles (serial_no, student_name, vehicle_number)
       VALUES ($1, $2, $3)`,
      [item.serial_no, item.student_name, item.vehicle_number]
    );
  }

  await recomputeVehicleFlags();
  await autoLinkVehiclesToStudents();
  return { seeded: true, count: INITIAL_VEHICLE_RECORDS.length };
}
