export function getDatePartsInTz(date = new Date(), timezone = 'Asia/Kolkata') {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value;
  }
  const hourNum = Number(parts.hour === '24' ? '0' : parts.hour);
  const minuteNum = Number(parts.minute);
  const secondNum = Number(parts.second);
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = weekdayMap[parts.weekday] ?? date.getDay();

  return {
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    timeStr: `${String(hourNum).padStart(2, '0')}:${parts.minute}:${parts.second}`,
    hhmm: `${String(hourNum).padStart(2, '0')}:${parts.minute}`,
    hour: hourNum,
    minute: minuteNum,
    second: secondNum,
    dayOfWeek,
    weekdayName: parts.weekday,
  };
}

export function isWorkingDay(dayOfWeek, workingDays = [1, 2, 3, 4, 5]) {
  const days = Array.isArray(workingDays) ? workingDays.map(Number) : [1, 2, 3, 4, 5];
  return days.includes(Number(dayOfWeek));
}

export function parseTimeToMinutes(hhmm = '10:50') {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Attendance rule:
 * - Check-in before or at 10:50 AM = Present / On Time
 * - Check-in after 10:50 AM = Present / Late (generates ₹200 penalty)
 */
export function evaluatePunctuality(checkInDate, lateCutoffTime = '10:50', timezone = 'Asia/Kolkata') {
  const parts = getDatePartsInTz(checkInDate, timezone);
  const checkInMinutes = parts.hour * 60 + parts.minute;
  const cutoffMinutes = parseTimeToMinutes(lateCutoffTime);
  return checkInMinutes <= cutoffMinutes ? 'On Time' : 'Late';
}

export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatTimeDisplay(isoOrDate, timezone = 'Asia/Kolkata') {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d);
}
