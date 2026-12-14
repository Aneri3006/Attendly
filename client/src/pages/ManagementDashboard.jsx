import React, { useState, useEffect } from 'react';
import { Users, Percent, IndianRupee, Mail, CalendarCheck, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api';
import ReportsAnalyticsPage from './ReportsAnalyticsPage';

export default function ManagementDashboard({ notify }) {
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    apiRequest('/reports/overview')
      .then(setOverview)
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  const k = overview?.kpis || {};

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 rounded-3xl p-6 text-white shadow-xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold mb-3">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Executive Management Governance View
        </div>
        <h1 className="text-2xl font-extrabold">Company Attendance & Discipline Summary</h1>
        <p className="text-slate-300 text-sm mt-1">
          High-level KPIs across departments, fine recovery, leave approvals, and parent email audit
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5">
          {[
            { label: 'Active Interns', val: k.totalStudents ?? 0, icon: Users },
            { label: 'Today Attendance', val: `${k.attendancePercentage ?? 0}%`, icon: Percent },
            { label: 'Fines Collected', val: `₹${k.totalPenaltiesCollected ?? 0}`, icon: IndianRupee },
            { label: 'Pending Leaves', val: k.pendingLeaves ?? 0, icon: CalendarCheck },
            { label: 'Parent Emails Sent', val: k.emailsSent ?? 0, icon: Mail },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="bg-white/10 rounded-2xl p-3.5 backdrop-blur-xs">
                <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
                  <span>{item.label}</span>
                  <Icon className="w-3.5 h-3.5 text-blue-300" />
                </div>
                <div className="text-xl font-extrabold">{item.val}</div>
              </div>
            );
          })}
        </div>
      </div>

      <ReportsAnalyticsPage notify={notify} />
    </div>
  );
}
