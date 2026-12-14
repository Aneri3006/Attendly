import express from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getDb } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getCompanySettings, verifyGeolocation, RESTRICTED_WIFI_MESSAGE } from '../middleware/networkGuard.js';
import {
  evaluateNetworkAccess,
  getSimulateExternalNetwork,
  setSimulateExternalNetwork,
} from '../services/wifiDetector.js';
import { getDatePartsInTz, isWorkingDay } from '../services/attendanceRules.js';
import { config } from '../config.js';

const router = express.Router();

router.get('/status', async (req, res, next) => {
  try {
    const settings = await getCompanySettings();
    const network = await evaluateNetworkAccess(req, settings);
    const { lat, lng, accuracy } = req.query;
    const location = verifyGeolocation(lat, lng, accuracy, settings);
    const now = new Date();
    const parts = getDatePartsInTz(now, config.timezone);

    res.json({
      authorized: network.authorized,
      restrictedMessage: network.authorized ? null : RESTRICTED_WIFI_MESSAGE,
      network,
      simulateExternalNetwork: getSimulateExternalNetwork(),
      location,
      office: {
        companyName: settings.company_name,
        latitude: Number(settings.office_latitude),
        longitude: Number(settings.office_longitude),
        radiusMeters: Number(settings.office_radius_meters),
        requireLocationCheck: Boolean(settings.require_location_check),
        locationTrackIntervalSec: Number(settings.location_track_interval_sec || 60),
      },
      schedule: {
        workStartTime: settings.work_start_time,
        lateCutoffTime: settings.late_cutoff_time,
        workEndTime: settings.work_end_time,
        latePenaltyAmount: Number(settings.late_penalty_amount),
        workingDays: settings.working_days,
        isWorkingDay: isWorkingDay(parts.dayOfWeek, settings.working_days),
        serverTimeIso: now.toISOString(),
        serverDate: parts.dateStr,
        serverTime: parts.timeStr,
        weekday: parts.weekdayName,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requireAuth, requireRole('admin', 'management'), async (req, res, next) => {
  try {
    const settings = await getCompanySettings();
    res.json({
      settings,
      simulateExternalNetwork: getSimulateExternalNetwork(),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const current = await getCompanySettings();
    const b = req.body || {};
    const db = getDb();

    const { rows } = await db.query(
      `UPDATE company_settings SET
        company_name = $1,
        work_start_time = $2,
        late_cutoff_time = $3,
        work_end_time = $4,
        late_penalty_amount = $5,
        allowed_ip_ranges = $6,
        company_wifi_ssid = $7,
        enforce_ssid_match = $8,
        vpn_gateway_ip = $9,
        strict_wifi_check = $10,
        office_latitude = $11,
        office_longitude = $12,
        office_radius_meters = $13,
        require_location_check = $14,
        location_track_interval_sec = $15,
        smtp_host = $16,
        smtp_port = $17,
        smtp_user = $18,
        smtp_from = $19,
        updated_at = NOW()
      WHERE id = 1
      RETURNING *`,
      [
        b.company_name ?? current.company_name,
        b.work_start_time ?? current.work_start_time,
        b.late_cutoff_time ?? current.late_cutoff_time,
        b.work_end_time ?? current.work_end_time,
        Number(b.late_penalty_amount ?? current.late_penalty_amount),
        b.allowed_ip_ranges ?? current.allowed_ip_ranges,
        b.company_wifi_ssid ?? current.company_wifi_ssid,
        b.enforce_ssid_match !== undefined
          ? Boolean(b.enforce_ssid_match)
          : Boolean(current.enforce_ssid_match),
        b.vpn_gateway_ip ?? current.vpn_gateway_ip,
        b.strict_wifi_check !== undefined ? Boolean(b.strict_wifi_check) : current.strict_wifi_check,
        Number(b.office_latitude ?? current.office_latitude),
        Number(b.office_longitude ?? current.office_longitude),
        Number(b.office_radius_meters ?? current.office_radius_meters),
        b.require_location_check !== undefined
          ? Boolean(b.require_location_check)
          : current.require_location_check,
        Number(b.location_track_interval_sec ?? current.location_track_interval_sec ?? 60),
        b.smtp_host ?? current.smtp_host,
        Number(b.smtp_port ?? current.smtp_port ?? 587),
        b.smtp_user ?? current.smtp_user,
        b.smtp_from ?? current.smtp_from,
      ]
    );

    res.json({ message: 'Company network, geofence & schedule settings updated.', settings: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Verifies the server-configured Company Wi-Fi Passkey for authorized access
router.post('/verify-passkey', (req, res) => {
  const { passkey } = req.body || {};
  const expected = config.companyWifiPasskey;
  if (!expected) {
    return res.status(400).json({ error: 'Wi-Fi passkey gate is not configured on the server.' });
  }
  if (!passkey || typeof passkey !== 'string') {
    return res.status(400).json({ error: 'Wi-Fi access password is required.' });
  }

  const a = Buffer.from(passkey.trim());
  const b = Buffer.from(expected);
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(403).json({ error: 'Invalid Company Wi-Fi password. Access denied.' });
  }

  const wifiGateToken = jwt.sign({ purpose: 'company-wifi-gate' }, config.jwtSecret, {
    expiresIn: '8h',
  });
  res.json({
    authorized: true,
    wifiGateToken,
    message: 'Company Wi-Fi access verified.',
  });
});

// Allows Admin/QA to toggle simulated external IP mode for testing restricted Wi-Fi screen
router.post('/simulate-external', requireAuth, async (req, res) => {
  const { enabled } = req.body || {};
  setSimulateExternalNetwork(Boolean(enabled));
  res.json({
    simulateExternalNetwork: getSimulateExternalNetwork(),
    message: getSimulateExternalNetwork()
      ? 'Simulating external network (outside Company Wi-Fi).'
      : 'Restored real network detection.',
  });
});

export default router;
