import React, { useMemo } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';

export default function AttendanceCalendar({ monthRecords = [], yearMonth }) {
  const now = new Date();
  const [yearStr, monthStr] = (
    yearMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  ).split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;

  const { days, monthLabel } = useMemo(() => {
    const firstDay = new Date(year, monthIdx, 1);
    const lastDay = new Date(year, monthIdx + 1, 0);
    const startOffset = firstDay.getDay(); // 0=Sun
    const totalDays = lastDay.getDate();

    const recordMap = {};
    for (const r of monthRecords) {
      const key = String(r.attendance_date).slice(0, 10);
      recordMap[key] = r;
    }

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ empty: true, key: `empty-${i}` });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(year, monthIdx, d).getDay();
      const isWeekend = dow === 0 || dow === 6;
      cells.push({
        empty: false,
        day: d,
        dateStr,
        isWeekend,
        record: recordMap[dateStr] || null,
      });
    }
    return {
      days: cells,
      monthLabel: firstDay.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    };
  }, [year, monthIdx, monthRecords]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Monthly Attendance Calendar</h3>
            <p className="text-xs text-slate-500">{monthLabel} (Mon–Fri Working Days)</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> On Time
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Late
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> On Leave
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Absent
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            <span className="w-2 h-2 rounded-full bg-slate-400" /> Holiday
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-400 mb-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((c) => {
          if (c.empty) {
            return <div key={c.key} className="h-12 rounded-xl" />;
          }
          let style = 'bg-slate-50/70 text-slate-600 border-slate-100';
          let badge = '';

          if (c.isWeekend) {
            style = 'bg-slate-100/80 text-slate-400 border-slate-200/60';
            badge = 'Off';
          } else if (c.record) {
            if (c.record.status === 'Present' && c.record.punctuality === 'On Time') {
              style = 'bg-emerald-50 text-emerald-800 border-emerald-200';
              badge = 'On Time';
            } else if (c.record.status === 'Present' && c.record.punctuality === 'Late') {
              style = 'bg-amber-50 text-amber-800 border-amber-200';
              badge = 'Late';
            } else if (c.record.status === 'On Leave') {
              style = 'bg-purple-50 text-purple-800 border-purple-200';
              badge = 'Leave';
            } else if (c.record.status === 'Absent') {
              style = 'bg-rose-50 text-rose-800 border-rose-200';
              badge = 'Absent';
            }
          }

          return (
            <div
              key={c.dateStr}
              title={`${c.dateStr}${badge ? ` — ${badge}` : ''}`}
              className={`h-12 rounded-xl border flex flex-col items-center justify-center transition-all ${style}`}
            >
              <span className="text-xs font-bold leading-none">{c.day}</span>
              {badge && <span className="text-[9px] font-semibold mt-1 leading-none">{badge}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
