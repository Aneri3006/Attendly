import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, ShieldAlert, Clock, CheckCircle2, Bike, Settings } from 'lucide-react';
import { apiRequest, formatDate, formatTime } from '../api';
import { useAuth } from '../context/AuthContext';

export default function HelmetSafetyPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState({
    logs: [],
    pendingVehicles: [],
    failedLogs: [],
    policy: { helmet_fine_policy_enabled: false, helmet_fine_amount: 0 },
    summary: {},
  });
  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [helmetConfirmed, setHelmetConfirmed] = useState(false);
  const [notes, setNotes] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [hRes, vRes] = await Promise.all([
        apiRequest(`/helmets?date=${date}`),
        apiRequest('/vehicles'),
      ]);
      setData(hRes);
      setVehicles(vRes.vehicles || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [date, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitEntry = async (e) => {
    e.preventDefault();
    if (!selectedVehicleId) {
      notify('Please select a registered vehicle.', 'error');
      return;
    }
    try {
      const res = await apiRequest('/helmets/entry', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: Number(selectedVehicleId),
          helmetConfirmed,
          notes,
          date,
        }),
      });
      notify(res.message);
      setSelectedVehicleId('');
      setHelmetConfirmed(false);
      setNotes('');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
      setHelmetConfirmed(false);
      loadData();
    }
  };

  const handleReverify = async (id) => {
    try {
      const res = await apiRequest(`/helmets/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ helmetConfirmed: true }),
      });
      notify(res.message);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handlePolicySave = async () => {
    try {
      const res = await apiRequest('/helmets/policy', {
        method: 'PUT',
        body: JSON.stringify(data.policy),
      });
      notify(res.message);
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 rounded-3xl p-6 text-white shadow-lg shadow-orange-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-semibold mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            STRICT HELMET SAFETY MANAGEMENT
          </div>
          <h1 className="text-2xl font-extrabold">Helmet Safety & Vehicle Entry Control</h1>
          <p className="text-orange-50 text-sm mt-1">
            Compulsory staff helmet confirmation — unverified entries are blocked until safety passes
          </p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl bg-white text-slate-900 text-xs font-bold outline-none"
        />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Registered Vehicles</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {data.summary?.totalRegisteredVehicles ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Helmet Verified Entries</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {data.summary?.verifiedEntries ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Pending Verification</div>
          <div className="text-2xl font-extrabold text-orange-600 mt-1">
            {data.summary?.pendingVerification ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">NOT VERIFIED (Blocked)</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">
            {data.summary?.notVerifiedBlocked ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Vehicle Entry Check-In Form */}
        {isAdmin && (
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-base mb-4">
                <Bike className="w-5 h-5 text-orange-600" />
                Vehicle Gate Check-In & Helmet Verification
              </div>

              <form onSubmit={handleSubmitEntry} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Select Registered Two-Wheeler
                  </label>
                  <select
                    required
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                  >
                    <option value="">-- Choose Student & Vehicle --</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vehicle_number} — {v.student_name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-2xl border border-orange-200 bg-orange-50/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={helmetConfirmed}
                    onChange={(e) => setHelmetConfirmed(e.target.checked)}
                    className="w-5 h-5 mt-0.5 accent-emerald-600"
                  />
                  <span className="text-sm font-semibold text-slate-800">
                    Confirm Student is Wearing a Helmet
                    <span className="block text-xs font-normal text-slate-500 mt-0.5">
                      Never auto-checked. Submitting unchecked blocks entry as NOT VERIFIED.
                    </span>
                  </span>
                </label>

                <input
                  type="text"
                  placeholder="Security gate notes (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-orange-200 text-sm outline-none"
                />

                <button
                  type="submit"
                  className={`w-full py-3 rounded-2xl text-white font-bold text-sm shadow-md cursor-pointer transition-all ${
                    helmetConfirmed
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-gradient-to-r from-orange-500 to-rose-600'
                  }`}
                >
                  {helmetConfirmed
                    ? 'Confirm Helmet & Approve Vehicle Entry'
                    : 'Submit Gate Check (Blocks if Unconfirmed)'}
                </button>
              </form>
            </div>

            {/* Optional Fine Policy Config (disabled by default) */}
            <div className="bg-white rounded-3xl border border-orange-100 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Settings className="w-4 h-4 text-orange-600" />
                Helmet Fine Policy (Optional — Off by Default)
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(data.policy?.helmet_fine_policy_enabled)}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      policy: { ...prev.policy, helmet_fine_policy_enabled: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-orange-600"
                />
                Enable monetary fine for unverified helmet entries
              </label>
              {data.policy?.helmet_fine_policy_enabled && (
                <input
                  type="number"
                  min="0"
                  value={data.policy?.helmet_fine_amount || 0}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      policy: { ...prev.policy, helmet_fine_amount: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-orange-200 text-xs"
                  placeholder="Fine amount in ₹"
                />
              )}
              <button
                onClick={handlePolicySave}
                className="px-4 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold cursor-pointer"
              >
                Save Policy
              </button>
            </div>
          </div>
        )}

        {/* Right: Blocked & Pending Helmet Safety Report */}
        <div className={`${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
          {/* Failed / Blocked Entries */}
          <div className="bg-white rounded-3xl border border-rose-200/80 p-5 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-rose-800 text-base mb-3">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              Blocked / NOT VERIFIED Vehicle Entries ({data.failedLogs.length})
            </div>
            {data.failedLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No blocked entries recorded on {date}.</p>
            ) : (
              <div className="space-y-2.5">
                {data.failedLogs.map((l) => (
                  <div
                    key={l.id}
                    className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {l.linked_student_name || l.vehicle_student_name} •{' '}
                        <span className="font-mono text-rose-700">{l.vehicle_number}</span>
                      </div>
                      <div className="text-xs text-rose-700">
                        {formatTime(l.entry_time)} • {l.notes}
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        onClick={() => handleReverify(l.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm Helmet Now
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Vehicles */}
          <div className="bg-white rounded-3xl border border-orange-100 p-5 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-base mb-3">
              <Clock className="w-5 h-5 text-orange-500" />
              Pending Helmet Verification Today ({data.pendingVehicles.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {data.pendingVehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-2xl bg-orange-50/40 border border-orange-100 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">{v.student_name}</div>
                    <div className="font-mono text-orange-700 font-semibold">{v.vehicle_number}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-bold text-[10px]">
                    Pending
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Full Helmet Verification Audit Log */}
      <div className="bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
        <div className="p-5 bg-orange-50/40 border-b border-orange-100 font-bold text-slate-900">
          Helmet Safety Compliance Audit Log ({formatDate(date)})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-orange-50/70 border-b border-orange-100 text-[11px] font-bold text-orange-950/70 uppercase tracking-wider">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Vehicle No.</th>
                <th className="py-3 px-4">Helmet Status</th>
                <th className="py-3 px-4">Gate Entry</th>
                <th className="py-3 px-4">Time</th>
                <th className="py-3 px-4">Verified By Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-orange-100/60 text-xs">
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {l.linked_student_name || l.vehicle_student_name}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-orange-700">
                    {l.vehicle_number}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold ${
                        l.helmet_status === 'Verified'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {l.helmet_status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold">
                    {l.entry_allowed ? (
                      <span className="text-emerald-700">Allowed</span>
                    ) : (
                      <span className="text-rose-700">Blocked</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{formatTime(l.entry_time)}</td>
                  <td className="py-3 px-4 text-slate-700 font-medium">
                    {l.verified_by_name || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
