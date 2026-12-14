import { getDb } from '../db.js';
import { evaluateNetworkAccess } from '../services/wifiDetector.js';
import { haversineDistanceMeters } from '../services/attendanceRules.js';

export const RESTRICTED_WIFI_MESSAGE =
  'Company Wi-Fi Not Connected. Please connect to the official company network to access attendance.';

export async function getCompanySettings() {
  const db = getDb();
  const { rows } = await db.query('SELECT * FROM company_settings WHERE id = 1');
  return rows[0];
}

export async function requireCompanyNetwork(req, res, next) {
  try {
    const settings = await getCompanySettings();
    const network = await evaluateNetworkAccess(req, settings);
    req.networkStatus = network;
    req.companySettings = settings;

    if (!network.authorized) {
      return res.status(403).json({
        error: RESTRICTED_WIFI_MESSAGE,
        code: 'COMPANY_WIFI_REQUIRED',
        network,
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function verifyGeolocation(latRaw, lngRaw, accuracyRaw, settings) {
  const requireLocation = settings.require_location_check !== false;
  const hasCoords =
    latRaw !== undefined &&
    lngRaw !== undefined &&
    latRaw !== null &&
    lngRaw !== null &&
    !Number.isNaN(Number(latRaw)) &&
    !Number.isNaN(Number(lngRaw));

  if (!hasCoords) {
    return {
      verified: !requireLocation,
      hasCoords: false,
      latitude: null,
      longitude: null,
      accuracy: null,
      distanceMeters: null,
      allowedRadiusMeters: settings.office_radius_meters,
      reason: requireLocation
        ? 'Location access is required. Please enable GPS/Location tracking to verify you are at the company premises.'
        : 'Location check optional',
    };
  }

  const latitude = Number(latRaw);
  const longitude = Number(lngRaw);
  const accuracy = accuracyRaw !== undefined && accuracyRaw !== null ? Number(accuracyRaw) : null;
  const distanceMeters = haversineDistanceMeters(
    latitude,
    longitude,
    Number(settings.office_latitude),
    Number(settings.office_longitude)
  );
  const insideGeofence = distanceMeters <= Number(settings.office_radius_meters);

  return {
    verified: requireLocation ? insideGeofence : true,
    hasCoords: true,
    insideGeofence,
    latitude,
    longitude,
    accuracy,
    distanceMeters,
    allowedRadiusMeters: Number(settings.office_radius_meters),
    reason: insideGeofence
      ? `Inside company geofence (${distanceMeters}m from office)`
      : `Outside company office radius (${distanceMeters}m away, max allowed ${settings.office_radius_meters}m)`,
  };
}
