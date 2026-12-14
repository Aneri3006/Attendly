import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Download, FileSpreadsheet, TrendingUp } from 'lucide-react';
import { apiRequest, getDownloadUrl } from '../api';

export default function ReportsAnalyticsPage({ notify }) {
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    apiRequest('/reports/overview')
      .then(setOverview)
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  const k = overview?.kpis || {};
  const pieData = [
    { name: 'On Time', value: k.onTimeToday || 0, color: '#10b981' },
    { name: 'Late', value: k.lateToday || 0, color: '#f59e0b' },
    { name: 'On Leave', value: k.onLeaveToday || 0, color: '#8b5cf6' },
    { name: 'Absent', value: k.absentToday || 0, color: '#ef4444' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Attendance Reports & Analytics
          </h1>
          <p className="text-sm text-slate-500">
            Daily, weekly & monthly attendance trends, department metrics, and fine collection
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={getDownloadUrl('/reports/export/excel')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </a>
          <a
            href={getDownloadUrl('/reports/export/pdf')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm"
          >
            <Download className="w-4 h-4" /> Export PDF
          </a>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-900 mb-4">
            <TrendingUp className="w-4 h-4 text-blue-600" />
            Daily Attendance & Punctuality Trend
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.dailyTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="on_time" name="On Time" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="late" name="Late" stackId="a" fill="#f59e0b" />
                <Bar dataKey="on_leave" name="On Leave" stackId="a" fill="#8b5cf6" />
                <Bar dataKey="absent" name="Absent" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 mb-4">Today&apos;s Distribution</h3>
          <div className="h-72">
            {pieData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No attendance marked yet today
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Department Breakdown Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
        <h3 className="font-bold text-slate-900 mb-4">Department-wise Attendance & Late Report</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Students</th>
                <th className="py-3 px-4">Total Present Days</th>
                <th className="py-3 px-4">Total Late Entries</th>
                <th className="py-3 px-4">Attendance Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview?.departmentBreakdown || []).map((d) => (
                <tr key={d.department}>
                  <td className="py-3 px-4 font-bold text-slate-900">{d.department}</td>
                  <td className="py-3 px-4">{d.student_count}</td>
                  <td className="py-3 px-4 text-emerald-700 font-semibold">{d.present_count}</td>
                  <td className="py-3 px-4 text-amber-700 font-semibold">{d.late_count}</td>
                  <td className="py-3 px-4 font-extrabold text-blue-700">{d.attendance_rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
