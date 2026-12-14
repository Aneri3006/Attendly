import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../database/schema.sql');

let dbInstance = null;
let dbMode = 'pglite';

export async function initDb(customDataDir = null) {
  if (dbInstance) return dbInstance;

  if (config.databaseUrl) {
    pg.types.setTypeParser(1082, (val) => val);
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl:
        config.databaseUrl.includes('supabase') ||
        config.databaseUrl.includes('neon') ||
        process.env.PGSSL === 'true'
          ? { rejectUnauthorized: false }
          : false,
    });
    dbMode = 'postgres';
    dbInstance = {
      mode: 'postgres',
      query: (text, params = []) => pool.query(text, params),
      exec: (sql) => pool.query(sql),
      close: () => pool.end(),
    };
  } else {
    const dataDir = customDataDir || config.dataDir;
    if (dataDir !== ':memory:' && !dataDir.startsWith('memory://')) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const pglite = new PGlite(dataDir === ':memory:' ? undefined : dataDir);
    await pglite.waitReady;
    dbMode = 'pglite';
    dbInstance = {
      mode: 'pglite',
      query: async (text, params = []) => {
        const res = await pglite.query(text, params, {
          parsers: { 1082: (val) => val },
        });
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
      exec: async (sql) => {
        await pglite.exec(sql);
      },
      close: async () => {
        await pglite.close();
      },
    };
  }

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await dbInstance.exec(schemaSql);

  // Ensure newer schema columns exist for existing local databases
  await dbInstance.exec(`
    ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS enforce_ssid_match BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS helmet_fine_policy_enabled BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS helmet_fine_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS group_number INTEGER;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS serial_number INTEGER;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS assigned_weekdays VARCHAR(120) DEFAULT 'Mon, Tue, Wed, Thu, Fri';
    ALTER TABLE students ADD COLUMN IF NOT EXISTS work_position VARCHAR(120) DEFAULT 'Intern';
    ALTER TABLE students ADD COLUMN IF NOT EXISTS has_vehicle BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS vehicle_number VARCHAR(60) DEFAULT '';
    ALTER TABLE students ADD COLUMN IF NOT EXISTS duplicate_flag BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE students ADD COLUMN IF NOT EXISTS duplicate_note TEXT DEFAULT '';
    ALTER TABLE students ADD COLUMN IF NOT EXISTS import_source VARCHAR(40) DEFAULT 'Manual';
  `);

  // Ensure default company_settings row exists
  await dbInstance.query(
    `INSERT INTO company_settings (
      id, work_start_time, late_cutoff_time, work_end_time, late_penalty_amount,
      allowed_ip_ranges, company_wifi_ssid, strict_wifi_check,
      office_latitude, office_longitude, office_radius_meters, require_location_check
    ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (id) DO NOTHING`,
    [
      config.workStartTime,
      config.lateCutoffTime,
      config.workEndTime,
      config.latePenaltyAmount,
      config.allowedIpRanges,
      config.companyWifiSsid,
      config.strictWifiCheck,
      config.officeLatitude,
      config.officeLongitude,
      config.officeRadiusMeters,
      config.requireLocationCheck,
    ]
  );

  return dbInstance;
}

export function getDb() {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return dbInstance;
}

export async function closeDb() {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
}

export function getDbMode() {
  return dbMode;
}
