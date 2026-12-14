import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const config = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'smart-company-attendance-dev-secret-2026',
  timezone: process.env.COMPANY_TIMEZONE || 'Asia/Kolkata',
  databaseUrl: process.env.DATABASE_URL || '',
  dataDir: path.resolve(__dirname, '../data/pglite'),
  uploadsDir: path.resolve(__dirname, '../uploads'),
  workStartTime: process.env.WORK_START_TIME || '10:30',
  lateCutoffTime: process.env.LATE_CUTOFF_TIME || '10:50',
  workEndTime: process.env.WORK_END_TIME || '17:00',
  latePenaltyAmount: Number(process.env.LATE_PENALTY_AMOUNT || 200),
  allowedIpRanges:
    process.env.ALLOWED_IP_RANGES ||
    '127.0.0.1/32,::1/128,192.168.0.0/16,10.0.0.0/8,172.16.0.0/12',
  companyWifiSsid: process.env.COMPANY_WIFI_SSID || 'Company-Official-WiFi',
  companyWifiPasskey: process.env.COMPANY_WIFI_PASSKEY || '',
  strictWifiCheck: process.env.STRICT_WIFI_CHECK !== 'false',
  officeLatitude: Number(process.env.OFFICE_LATITUDE || 23.0225),
  officeLongitude: Number(process.env.OFFICE_LONGITUDE || 72.5714),
  officeRadiusMeters: Number(process.env.OFFICE_RADIUS_METERS || 250),
  requireLocationCheck: process.env.REQUIRE_LOCATION_CHECK !== 'false',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from:
      process.env.SMTP_FROM ||
      'Company Attendance Management System <no-reply@company-attendance.local>',
  },
};
