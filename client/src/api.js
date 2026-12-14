const API_BASE = '/api';

export function getToken() {
  return localStorage.getItem('attendance_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('attendance_token', token);
  else localStorage.removeItem('attendance_token');
}

export function getWifiGateToken() {
  return sessionStorage.getItem('wifi_gate_token');
}

export function setWifiGateToken(token) {
  if (token) sessionStorage.setItem('wifi_gate_token', token);
  else sessionStorage.removeItem('wifi_gate_token');
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const wifiGateToken = getWifiGateToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (wifiGateToken) {
    headers['x-wifi-gate-token'] = wifiGateToken;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res;
}

export function getDownloadUrl(path) {
  const token = getToken();
  const sep = path.includes('?') ? '&' : '?';
  return `${API_BASE}${path}${token ? `${sep}token=${encodeURIComponent(token)}` : ''}`;
}

export function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  const d = new Date(`${clean}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return clean;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}
