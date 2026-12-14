import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  CheckCircle2,
  LogOut as CheckOutIcon,
  IndianRupee,
  AlertTriangle,
  Percent,
  Wifi,
  MapPin,
  Navigation,
  CalendarDays,
  ShieldCheck,
  Radio,
} from 'lucide-react';
import { apiRequest, formatTime, formatDate } from '../api';
import { useAuth } from '../context/AuthContext';
import AttendanceCalendar from '../components/AttendanceCalendar';
import QrBadge from '../components/QrBadge';
import GeofenceMap from '../components/GeofenceMap';
import CheckInSuccessModal from '../components/CheckInSuccessModal';

export default function StudentDashboard({ notify }) {
  const {
    student,
    networkStatus,
    coords,
    geoError,
    requestLocation,
    refreshNetworkStatus,
  } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [clock, setClock] = useState(new Date());
  const [successResult, setSuccessResult] = useState(null);
  const [liveTracking, setLiveTracking] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiRequest('/attendance/my');
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Live digital clock
  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Continuous live location tracking while checked in & connected to Company Wi-Fi
  useEffect(() => {
    const checkedInNotOut =
      data?.today?.record?.check_in_time && !data?.today?.record?.check_out_time;
    if (!checkedInNotOut || !liveTracking || !networkStatus?.authorized) return;

    const intervalMs = Math.max(
      15000,
      Number(data?.schedule?.location_track_interval_sec || 60) * 1000
    );

    const sendPing = async () => {
      const latest = await requestLocation();
      if (!latest) return;
      try {
        await apiRequest('/location/ping', {
          method: 'POST',
          body: JSON.stringify({
            latitude: latest.latitude,
            longitude: latest.longitude,
            accuracy: latest.accuracy,
            source: 'Auto Live Tracker',
          }),
        });
        loadDashboard();
      } catch {
        // Ignore silent background ping errors
      }
    };

    const timer = setInterval(sendPing, intervalMs);
    return () => clearInterval(timer);
  }, [data?.today?.record, data?.schedule, liveTracking, networkStatus?.authorized, requestLocation, loadDashboard]);

  const handleCheckIn = async () => {
    setSubmitting(true);
    try {
      let currentCoords = coords;
      if (!currentCoords) {
        currentCoords = await requestLocation();
      }
      await refreshNetworkStatus(currentCoords);

      const res = await apiRequest('/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({
          latitude: currentCoords?.latitude ?? null,
          longitude: currentCoords?.longitude ?? null,
          accuracy: currentCoords?.accuracy ?? null,
        }),
      });
      setSuccessResult(res);
      await loadDashboard();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    setSubmitting(true);
    try {
      let currentCoords = coords;
      if (!currentCoords) {
        currentCoords = await requestLocation();
      }
      const res = await apiRequest('/attendance/check-out', {
        method: 'POST',
        body: JSON.stringify({
          latitude: currentCoords?.latitude ?? null,
          longitude: currentCoords?.longitude ?? null,
          accuracy: currentCoords?.accuracy ?? null,
        }),
      });
      notify(res.message);
      await loadDashboard();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualLocationPing = async () => {
    const latest = await requestLocation();
    if (!latest) {
      notify('Please allow browser Location permission to track your position.', 'error');
      return;
    }
    try {
      await apiRequest('/location/ping', {
        method: 'POST',
        body: JSON.stringify({
          latitude: latest.latitude,
          longitude: latest.longitude,
          accuracy: latest.accuracy,
          source: 'Manual Ping',
        }),
      });
      await refreshNetworkStatus(latest);
      await loadDashboard();
      notify('Location verified & logged successfully!');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 bg-white rounded-3xl border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  }

  const todayRecord = data?.today?.record;
  const isWorking = data?.today?.isWorkingDay;
  const hasCheckedIn = Boolean(todayRecord?.check_in_time);
  const hasCheckedOut = Boolean(todayRecord?.check_out_time);
  const wifiAuthorized = networkStatus?.authorized !== false;

  let currentStatusLabel = 'Not Checked In';
  let statusBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
  if (!isWorking) {
    currentStatusLabel = 'Weekly Holiday (Sat/Sun)';
    statusBadgeClass = 'bg-slate-100 text-slate-600 border-slate-200';
  } else if (todayRecord?.status === 'On Leave') {
    currentStatusLabel = 'On Approved Leave';
    statusBadgeClass = 'bg-purple-50 text-purple-700 border-purple-200';
  } else if (todayRecord?.status === 'Absent') {
    currentStatusLabel = 'Marked Absent';
    statusBadgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (hasCheckedOut) {
    currentStatusLabel = `Checked Out (${todayRecord.punctuality})`;
    statusBadgeClass = 'bg-blue-50 text-blue-700 border-blue-200';
  } else if (hasCheckedIn) {
    currentStatusLabel = `Present • ${todayRecord.punctuality}`;
    statusBadgeClass =
      todayRecord.punctuality === 'Late'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }

  const studentPins = (data?.locationLogs || []).slice(0, 5).map((l, idx) => ({
    ...l,
    student_code: idx === 0 ? 'You (Now)' : `#${idx + 1}`,
    full_name: student?.full_name,
    punctuality: todayRecord?.punctuality,
  }));

  return (
    <div className="space-y-6">
      <CheckInSuccessModal result={successResult} onClose={() => setSuccessResult(null)} />

      {/* Welcome & Live Clock Banner */}
      <div className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 rounded-3xl p-6 sm:p-7 text-white shadow-xl shadow-orange-500/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold mb-3">
              <CalendarDays className="w-3.5 h-3.5" />
              {formatDate(data?.today?.date)} • {data?.today?.weekday} •{' '}
              {isWorking ? 'Working Day' : 'Weekly Holiday'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {student?.full_name || 'Student'}!
            </h1>
            <p className="text-orange-50 text-sm mt-1">
              {student?.student_code} • {student?.department} ({student?.batch})
            </p>

            {/* Wi-Fi & Location Verification Pills */}
            <div className="flex flex-wrap items-center gap-2.5 mt-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 text-xs font-semibold">
                <Wifi className="w-3.5 h-3.5 text-white" />
                Company Wi-Fi: {wifiAuthorized ? 'Verified' : 'Blocked'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 text-xs font-semibold">
                <MapPin className="w-3.5 h-3.5 text-white" />
                {coords
                  ? `GPS Locked (${networkStatus?.location?.distanceMeters ?? 0}m from office)`
                  : geoError || 'Waiting for GPS...'}
              </span>
              <button
                onClick={handleManualLocationPing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-orange-700 hover:bg-orange-50 text-xs font-bold transition-all cursor-pointer shadow-xs"
              >
                <Navigation className="w-3.5 h-3.5" />
                Track Location Now
              </button>
            </div>
          </div>

          {/* Live Digital Clock + Check-In / Out Buttons */}
          <div className="bg-white/15 backdrop-blur-md rounded-2xl p-5 border border-white/20 min-w-[280px] flex flex-col items-center text-center">
            <div className="text-xs uppercase tracking-widest text-orange-50 font-semibold mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Live Office Clock (IST)
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight mb-4">
              {clock.toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata',
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              <button
                onClick={handleCheckIn}
                disabled={submitting || !wifiAuthorized || !isWorking || hasCheckedIn}
                className="py-3.5 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/20 disabled:text-white/50 text-white font-bold text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                Check In
              </button>
              <button
                onClick={handleCheckOut}
                disabled={submitting || !wifiAuthorized || !hasCheckedIn || hasCheckedOut}
                className="py-3.5 px-4 rounded-2xl bg-white text-orange-700 hover:bg-orange-50 disabled:bg-white/20 disabled:text-white/50 font-bold text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckOutIcon className="w-4 h-4" />
                Check Out
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
            Today&apos;s Status
          </div>
          <div
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeClass}`}
          >
            {currentStatusLabel}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 block">Check-In</span>
              <span className="font-bold text-slate-800">{formatTime(todayRecord?.check_in_time)}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Check-Out</span>
              <span className="font-bold text-slate-800">{formatTime(todayRecord?.check_out_time)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Attendance Rate
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            {data?.summary?.attendancePercentage ?? 100}%
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {data?.summary?.presentDays || 0} Present • {data?.summary?.leaveDays || 0} Leave •{' '}
            {data?.summary?.absentDays || 0} Absent
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Late Entries & Fines
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900">
            ₹{data?.summary?.totalPenaltyAmount || 0}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {data?.summary?.totalLateEntries || 0} Late entries (₹200 each after 10:50 AM)
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Fine Breakdown
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-4 mt-1">
            <div>
              <div className="text-xl font-extrabold text-rose-600">
                ₹{data?.summary?.unpaidPenaltyAmount || 0}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">Unpaid</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-emerald-600">
                ₹{data?.summary?.paidPenaltyAmount || 0}
              </div>
              <div className="text-[11px] text-slate-500 font-medium">Paid</div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2">Managed by HR / Admin</div>
        </div>
      </div>

      {/* Main Content Grid: Calendar + Geofence Tracker + QR Badge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <AttendanceCalendar monthRecords={data?.monthRecords || []} />

          {/* Recent Attendance & Leave History */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
            <h3 className="font-bold text-slate-900 text-base mb-3">Recent Leave History</h3>
            {data?.leaves?.length ? (
              <div className="space-y-2.5">
                {data.leaves.slice(0, 5).map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {formatDate(l.leave_date)}
                      </div>
                      <div className="text-xs text-slate-500">{l.reason}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        l.status === 'Approved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : l.status === 'Pending'
                          ? 'bg-amber-50 text-amber-700'
                          : l.status === 'Cancelled'
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No leave requests submitted yet.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <GeofenceMap
            office={networkStatus?.office}
            markers={studentPins}
            height={260}
          />

          {/* Live Location Tracking Toggle */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-blue-600" />
                <span className="font-bold text-sm text-slate-900">
                  Continuous Office Location Tracking
                </span>
              </div>
              <button
                onClick={() => setLiveTracking((v) => !v)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  liveTracking
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {liveTracking ? 'Active' : 'Paused'}
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              While connected to Company Wi-Fi and checked in, your location pings verify ongoing
              presence inside the {networkStatus?.office?.radiusMeters || 250}m office geofence.
            </p>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {(data?.locationLogs || []).slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl"
                >
                  <span className="text-slate-600 font-medium">{log.source}</span>
                  <span className="text-slate-500">
                    {log.distance_m}m • {formatTime(log.recorded_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <QrBadge
            studentId={student?.id}
            studentCode={student?.student_code}
            fullName={student?.full_name}
          />
        </div>
      </div>

      {/* Security Reminder Footer */}
      <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 flex items-center gap-3 text-xs text-blue-900">
        <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
        <span>
          <strong>Policy Note:</strong> Check-in by 10:50 AM is On Time. Check-in after 10:50 AM is
          marked Late with an automatic ₹200 penalty (no parent email is sent for late arrival).
        </span>
      </div>
    </div>
  );
}
