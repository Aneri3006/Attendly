import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  CalendarOff,
  ClockAlert,
  IndianRupee,
  Percent,
  Search,
  Download,
  FileSpreadsheet,
  Wifi,
  MapPin,
  UserMinus,
  Table2,
  CalendarRange,
  Bike,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, formatTime, getDownloadUrl } from '../api';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboard({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'monthly'
  const [overview, setOverview] = useState(null);
  const [records, setRecords] = useState([]);
  const [sheetData, setSheetData] = useState({ month: '', students: [] });
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [ov, att, sheet] = await Promise.all([
        apiRequest(`/reports/overview?date=${date}`),
        apiRequest(
          `/attendance?date=${date}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(
            statusFilter
          )}`
        ),
        apiRequest(`/attendance/sheet?month=${month}&search=${encodeURIComponent(search)}`),
      ]);
      setOverview(ov);
      setRecords(att.records || []);
      setSheetData(sheet);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [date, month, search, statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkAbsent = async (studentId, fullName) => {
    try {
      const res = await apiRequest('/attendance/mark-absent', {
        method: 'POST',
        body: JSON.stringify({ studentId, date }),
      });
      notify(`${fullName}: ${res.message}`);
      await loadData();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Build day columns for the Monthly Attendance Sheet
  const monthDays = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m) return [];
    const total = new Date(y, m, 0).getDate();
    const arr = [];
    for (let d = 1; d <= total; d++) {
      const dt = new Date(y, m - 1, d);
      const dow = dt.getDay();
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      arr.push({
        day: d,
        dateStr,
        weekday: dt.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2),
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return arr;
  }, [month]);

  const k = overview?.kpis || {};
  const kpiCards = [
    { label: 'Total Registered Students', value: k.totalStudents ?? 0, icon: Users },
    { label: 'Total Registered Vehicles', value: k.totalVehicles ?? 0, icon: Bike },
    { label: 'Present Today', value: k.presentToday ?? 0, icon: UserCheck },
    { label: 'Absent Today', value: k.absentToday ?? 0, icon: UserX },
    { label: 'On Leave', value: k.onLeaveToday ?? 0, icon: CalendarOff },
    { label: 'Late Students', value: k.lateToday ?? 0, icon: ClockAlert },
    { label: 'Fines Collected', value: `₹${k.totalPenaltiesCollected ?? 0}`, icon: IndianRupee },
    { label: 'Attendance %', value: `${k.attendancePercentage ?? 0}%`, icon: Percent },
  ];

  return (
    <div className="space-y-6">
      {/* Light Orange & White Header Banner */}
      <div className="bg-gradient-to-r from-orange-500 via-orange-400 to-amber-400 rounded-3xl p-6 sm:p-7 text-white shadow-lg shadow-orange-500/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-xs text-xs font-semibold mb-2">
              <Table2 className="w-3.5 h-3.5" />
              Company Attendance Sheet Dashboard
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Attendance Sheet & Live Register
            </h1>
            <p className="text-orange-50 text-sm mt-1">
              Monday–Friday (10:30 AM – 5:00 PM) • On-Time Cutoff: 10:50 AM • ₹200 Late Fine
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={getDownloadUrl('/reports/export/excel')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white text-orange-700 hover:bg-orange-50 text-xs font-bold shadow-sm transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel (.xlsx)
            </a>
            <a
              href={getDownloadUrl('/reports/export/pdf')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-orange-950/25 hover:bg-orange-950/35 text-white border border-white/25 text-xs font-bold shadow-sm transition-all"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </a>
          </div>
        </div>
      </div>

      {/* 8 Crisp White + Light Orange KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-3xl border border-orange-100 p-4 sm:p-5 shadow-xs hover:border-orange-300 transition-all"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                <div className="w-9 h-9 rounded-2xl bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-slate-900">{c.value}</div>
            </div>
          );
        })}
      </div>

      {/* Vehicle & Helmet Safety Compliance Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Students With Vehicles</div>
            <div className="text-xl font-extrabold text-orange-700 mt-0.5">
              {k.studentsWithVehicle ?? 0}
            </div>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <Bike className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Students Without Vehicles</div>
            <div className="text-xl font-extrabold text-slate-700 mt-0.5">
              {k.studentsWithoutVehicle ?? 0}
            </div>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <Users className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-emerald-200/70 p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Helmet Verified Entries</div>
            <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
              {k.helmetVerifiedToday ?? 0}
            </div>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-amber-200/70 p-4 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Pending Helmet Verification</div>
            <div className="text-xl font-extrabold text-amber-700 mt-0.5">
              {k.helmetPendingToday ?? 0}
            </div>
          </div>
          <div className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <ClockAlert className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Attendance Sheet Main Card */}
      <div className="bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">
        {/* Toolbar with Daily vs Monthly Attendance Sheet Switcher */}
        <div className="p-5 bg-gradient-to-r from-orange-50/60 via-white to-amber-50/40 border-b border-orange-100 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-2xl bg-orange-100/70 p-1 border border-orange-200/60">
              <button
                onClick={() => setViewMode('daily')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'daily'
                    ? 'bg-white text-orange-700 shadow-xs'
                    : 'text-orange-900/70 hover:text-orange-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Daily Attendance Sheet
              </button>
              <button
                onClick={() => setViewMode('monthly')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'monthly'
                    ? 'bg-white text-orange-700 shadow-xs'
                    : 'text-orange-900/70 hover:text-orange-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                Monthly Sheet Grid
              </button>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              {viewMode === 'daily'
                ? `${records.length} student(s) on ${date}`
                : `${sheetData.students?.length || 0} student(s) • ${month}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-orange-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name, ID, dept..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-3 py-2 rounded-xl border border-orange-200/80 text-xs bg-white focus:border-orange-400 outline-none w-48"
              />
            </div>

            {viewMode === 'daily' ? (
              <>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-orange-200/80 text-xs bg-white outline-none focus:border-orange-400"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-orange-200/80 text-xs bg-white outline-none focus:border-orange-400"
                >
                  <option value="All">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="On Time">On Time</option>
                  <option value="Late">Late</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Absent">Absent</option>
                  <option value="Not Marked">Not Marked</option>
                </select>
              </>
            ) : (
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-orange-200/80 text-xs bg-white outline-none focus:border-orange-400"
              />
            )}
          </div>
        </div>

        {/* DAILY ATTENDANCE SHEET TABLE */}
        {viewMode === 'daily' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-orange-50/70 border-b border-orange-100 text-[11px] font-bold text-orange-900/70 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Check-In</th>
                  <th className="py-3.5 px-4">Check-Out</th>
                  <th className="py-3.5 px-4">Wi-Fi & GPS</th>
                  <th className="py-3.5 px-4">Penalty</th>
                  {isAdmin && <th className="py-3.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100/60 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Loading attendance sheet...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  records.map((r) => (
                    <tr key={r.student_id} className="hover:bg-orange-50/35 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              r.profile_photo ||
                              `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                                r.full_name
                              )}`
                            }
                            alt={r.full_name}
                            className="w-9 h-9 rounded-xl border border-orange-100 bg-orange-50/40 shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{r.full_name}</div>
                            <div className="text-xs font-mono text-orange-600 font-semibold">
                              {r.student_code}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-medium text-slate-800">{r.department}</div>
                        <div className="text-slate-400">{r.batch}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                            r.status === 'Present' && r.punctuality === 'On Time'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : r.status === 'Present' && r.punctuality === 'Late'
                              ? 'bg-orange-100 text-orange-800 border border-orange-200'
                              : r.status === 'On Leave'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : r.status === 'Absent'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {r.status === 'Present' ? `Present • ${r.punctuality}` : r.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                        {formatTime(r.check_in_time)}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                        {formatTime(r.check_out_time)}
                      </td>
                      <td className="py-3.5 px-4">
                        {r.status === 'Present' ? (
                          <div className="flex flex-col gap-1 text-[11px]">
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <Wifi className="w-3 h-3" /> {r.client_ip || 'Verified'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-orange-700 font-medium">
                              <MapPin className="w-3 h-3" />
                              {r.checkin_distance_m != null ? `${r.checkin_distance_m}m` : 'Verified'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {r.penalty_amount ? (
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                              r.penalty_status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-orange-100 text-orange-800'
                            }`}
                          >
                            ₹{Number(r.penalty_amount)} ({r.penalty_status})
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-right">
                          {r.status === 'Not Marked' ? (
                            <button
                              onClick={() => handleMarkAbsent(r.student_id, r.full_name)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-all cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              Mark Absent
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Recorded</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* MONTHLY ATTENDANCE SHEET MATRIX */
          <div>
            <div className="px-5 py-3 bg-orange-50/30 border-b border-orange-100 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="text-slate-500">Legend:</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">P = On Time</span>
              <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800">L = Late (₹200)</span>
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">LV = On Leave</span>
              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800">A = Absent</span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500">Off = Sat/Sun</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-orange-50/70 border-b border-orange-100 text-[10px] font-bold text-orange-950/70">
                    <th className="py-3 px-4 sticky left-0 bg-orange-50 z-10 min-w-[190px] border-r border-orange-100">
                      Student
                    </th>
                    {monthDays.map((d) => (
                      <th
                        key={d.dateStr}
                        className={`py-2 px-1.5 text-center min-w-[34px] ${
                          d.isWeekend ? 'bg-orange-100/40 text-slate-400' : ''
                        }`}
                      >
                        <div>{d.day}</div>
                        <div className="text-[9px] font-medium">{d.weekday}</div>
                      </th>
                    ))}
                    <th className="py-3 px-3 text-center bg-orange-50 border-l border-orange-100">P</th>
                    <th className="py-3 px-3 text-center bg-orange-50">L</th>
                    <th className="py-3 px-3 text-center bg-orange-50">Att%</th>
                    <th className="py-3 px-3 text-right bg-orange-50">Unpaid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-orange-100/60">
                  {(sheetData.students || []).map((s) => (
                    <tr key={s.id} className="hover:bg-orange-50/30">
                      <td className="py-2.5 px-4 sticky left-0 bg-white z-10 border-r border-orange-100">
                        <div className="font-bold text-slate-900 truncate">{s.full_name}</div>
                        <div className="text-[10px] font-mono text-orange-600">{s.student_code}</div>
                      </td>
                      {monthDays.map((d) => {
                        const rec = s.days?.[d.dateStr];
                        let cell = '—';
                        let cls = 'text-slate-300';
                        let tip = d.dateStr;

                        if (d.isWeekend) {
                          cell = '·';
                          cls = 'bg-orange-50/50 text-slate-300';
                          tip = `${d.dateStr} (Weekly Holiday)`;
                        } else if (rec) {
                          if (rec.status === 'Present' && rec.punctuality === 'On Time') {
                            cell = 'P';
                            cls = 'bg-emerald-100 text-emerald-800 font-bold';
                            tip = `${d.dateStr}: On Time (${formatTime(rec.check_in_time)})`;
                          } else if (rec.status === 'Present' && rec.punctuality === 'Late') {
                            cell = 'L';
                            cls = 'bg-orange-200/80 text-orange-900 font-bold';
                            tip = `${d.dateStr}: Late (${formatTime(rec.check_in_time)})`;
                          } else if (rec.status === 'On Leave') {
                            cell = 'LV';
                            cls = 'bg-amber-100 text-amber-800 font-bold';
                            tip = `${d.dateStr}: Approved Leave`;
                          } else if (rec.status === 'Absent') {
                            cell = 'A';
                            cls = 'bg-rose-100 text-rose-800 font-bold';
                            tip = `${d.dateStr}: Absent`;
                          }
                        }

                        return (
                          <td
                            key={d.dateStr}
                            title={tip}
                            className={`py-2 px-1 text-center border-l border-orange-50 ${
                              d.isWeekend ? 'bg-orange-50/30' : ''
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[10px] ${cls}`}
                            >
                              {cell}
                            </span>
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-center font-bold text-emerald-700 border-l border-orange-100">
                        {s.presentCount}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-orange-700">
                        {s.lateCount}
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold text-slate-900">
                        {s.attendancePercentage}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-600">
                        ₹{s.unpaidFines}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
