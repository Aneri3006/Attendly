import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Wifi, RefreshCw } from 'lucide-react';
import { apiRequest, formatTime } from '../api';
import GeofenceMap from '../components/GeofenceMap';

export default function LocationTrackingPage({ notify }) {
  const [data, setData] = useState(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const loadLive = useCallback(async () => {
    try {
      const res = await apiRequest(`/location/live?date=${date}`);
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [date, notify]);

  useEffect(() => {
    loadLive();
    const timer = setInterval(loadLive, 15000);
    return () => clearInterval(timer);
  }, [loadLive]);

  const activeMarkers = (data?.students || []).filter(
    (s) => s.latitude != null && s.longitude != null
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Live Location Tracking & Geofence Compliance
          </h1>
          <p className="text-sm text-slate-500">
            Track real-time GPS coordinates, distance from Company HQ, and Company Wi-Fi status
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
          />
          <button
            onClick={loadLive}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6">
          <GeofenceMap office={data?.office} markers={activeMarkers} height={360} />
        </div>

        <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 text-base mb-4">
            Student Latest Location Pings ({activeMarkers.length} tracked)
          </h3>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {(data?.students || []).map((s) => (
              <div
                key={s.student_id}
                className="p-3.5 rounded-2xl border border-slate-200/70 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {s.full_name}{' '}
                    <span className="font-mono text-xs text-blue-600">({s.student_code})</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {s.latitude != null
                      ? `${Number(s.latitude).toFixed(5)}, ${Number(s.longitude).toFixed(5)} • ${
                          s.source
                        }`
                      : 'No location ping recorded today'}
                  </div>
                </div>

                {s.latitude != null ? (
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                        s.inside_geofence
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      {s.distance_m}m
                    </span>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {formatTime(s.recorded_at)}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Location Ping Audit Trail */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
        <h3 className="font-bold text-slate-900 text-base mb-3">Location Ping Audit Trail</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Coordinates</th>
                <th className="py-2.5 px-3">Distance</th>
                <th className="py-2.5 px-3">Geofence</th>
                <th className="py-2.5 px-3">Wi-Fi</th>
                <th className="py-2.5 px-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recentPings || []).map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-3 font-medium">{formatTime(p.recorded_at)}</td>
                  <td className="py-2.5 px-3 font-bold text-slate-800">
                    {p.full_name} ({p.student_code})
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">
                    {Number(p.latitude).toFixed(5)}, {Number(p.longitude).toFixed(5)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{p.distance_m}m</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        p.inside_geofence
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {p.inside_geofence ? 'Inside' : 'Outside'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <Wifi className="w-3 h-3" /> {p.client_ip}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">{p.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
