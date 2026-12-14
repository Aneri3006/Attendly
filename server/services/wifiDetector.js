import ipaddr from 'ipaddr.js';
import jwt from 'jsonwebtoken';
import { exec } from 'child_process';
import { promisify } from 'util';
import { config } from '../config.js';

const execAsync = promisify(exec);

let cachedWifiInfo = { ssid: null, bssid: null, checkedAt: 0 };
let simulateExternalNetwork = false;

export function verifyWifiGateToken(req) {
  const token = req.headers['x-wifi-gate-token'] || req.query?.wifiGateToken;
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    return decoded?.purpose === 'company-wifi-gate';
  } catch {
    return false;
  }
}

export function setSimulateExternalNetwork(flag) {
  simulateExternalNetwork = Boolean(flag);
}

export function getSimulateExternalNetwork() {
  return simulateExternalNetwork;
}

export function extractClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  let raw = '';
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    raw = forwarded.split(',')[0].trim();
  } else {
    raw = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  }
  if (raw.startsWith('::ffff:')) {
    raw = raw.slice(7);
  }
  return raw;
}

export function isIpInAllowedRanges(clientIp, allowedRangesStr = '', vpnGatewayIp = '') {
  if (!clientIp) return false;
  const ranges = String(allowedRangesStr)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (vpnGatewayIp && clientIp === vpnGatewayIp.trim()) {
    return true;
  }

  let parsedClient;
  try {
    parsedClient = ipaddr.parse(clientIp);
  } catch {
    return false;
  }

  for (const entry of ranges) {
    try {
      if (entry.includes('/')) {
        const cidr = ipaddr.parseCIDR(entry);
        if (parsedClient.kind() === cidr[0].kind() && parsedClient.match(cidr)) {
          return true;
        }
      } else {
        const single = ipaddr.parse(entry);
        if (parsedClient.kind() === single.kind() && parsedClient.toString() === single.toString()) {
          return true;
        }
      }
    } catch {
      // Skip malformed entry
    }
  }
  return false;
}

export async function detectHostWifiSsid() {
  const now = Date.now();
  if (now - cachedWifiInfo.checkedAt < 10000) {
    return cachedWifiInfo;
  }
  if (process.platform !== 'win32') {
    cachedWifiInfo = { ssid: null, bssid: null, checkedAt: now };
    return cachedWifiInfo;
  }
  try {
    const { stdout } = await execAsync('netsh wlan show interfaces', { timeout: 2000 });
    const ssidMatch = stdout.match(/^\s*SSID\s*:\s*(.+)$/m);
    const bssidMatch = stdout.match(/^\s*BSSID\s*:\s*(.+)$/m);
    const stateMatch = stdout.match(/^\s*State\s*:\s*(.+)$/m);
    const connected = stateMatch && stateMatch[1].trim().toLowerCase() === 'connected';
    cachedWifiInfo = {
      ssid: connected && ssidMatch ? ssidMatch[1].trim() : null,
      bssid: connected && bssidMatch ? bssidMatch[1].trim() : null,
      checkedAt: now,
    };
  } catch {
    cachedWifiInfo = { ssid: null, bssid: null, checkedAt: now };
  }
  return cachedWifiInfo;
}

export async function evaluateNetworkAccess(req, settings) {
  const clientIp = simulateExternalNetwork ? '203.0.113.45' : extractClientIp(req);
  const hostWifi = await detectHostWifiSsid();

  if (simulateExternalNetwork) {
    return {
      authorized: false,
      clientIp,
      detectedSsid: 'Public-Mobile-Hotspot',
      expectedSsid: settings.company_wifi_ssid,
      reason: 'External/Unauthorized network detected (Simulated Mobile Data / Personal Wi-Fi)',
    };
  }

  const strictCheck = settings.strict_wifi_check !== false;
  if (!strictCheck) {
    return {
      authorized: true,
      clientIp,
      detectedSsid: hostWifi.ssid || settings.company_wifi_ssid,
      expectedSsid: settings.company_wifi_ssid,
      reason: 'Network check in permissive mode',
    };
  }

  const ipAllowed = isIpInAllowedRanges(
    clientIp,
    settings.allowed_ip_ranges,
    settings.vpn_gateway_ip
  );

  // If the client connects from localhost (same machine), also show host Wi-Fi SSID if present
  const isLoopback = clientIp === '127.0.0.1' || clientIp === '::1';
  const detectedSsid = hostWifi.ssid || (ipAllowed ? settings.company_wifi_ssid : 'Unknown Network');

  const enforceSsid = Boolean(settings.enforce_ssid_match);
  const ssidMatched =
    !enforceSsid ||
    !settings.company_wifi_ssid ||
    (hostWifi.ssid &&
      hostWifi.ssid.trim().toLowerCase() === settings.company_wifi_ssid.trim().toLowerCase());

  const passkeyAuthorized = verifyWifiGateToken(req);
  const authorized = (ipAllowed && ssidMatched) || passkeyAuthorized;

  return {
    authorized,
    clientIp,
    detectedSsid,
    hostWifiSsid: hostWifi.ssid,
    isLoopback,
    expectedSsid: settings.company_wifi_ssid,
    enforceSsidMatch: enforceSsid,
    ssidMatched,
    passkeyAuthorized,
    reason: authorized
      ? passkeyAuthorized && !(ipAllowed && ssidMatched)
        ? 'Authorized via Company Wi-Fi Passkey'
        : 'Authorized company network verified'
      : 'Company Wi-Fi Not Connected. Please connect to the official company network to access attendance.',
  };
}
