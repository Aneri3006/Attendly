import React, { useState, useEffect, useCallback } from 'react';
import { IndianRupee, CheckCircle2, Clock, Search } from 'lucide-react';
import { apiRequest, formatDate, formatTime } from '../api';
import { useAuth } from '../context/AuthContext';

export default function PenaltiesPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [period, setPeriod] = useState('all');
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [data, setData] = useState({ penalties: [], studentTotals: [], summary: {} });

  const loadPenalties = useCallback(async () => {
    try {
      const res = await apiRequest(
        `/penalties?period=${period}&status=${status}&search=${encodeURIComponent(search)}`
      );
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [period, status, search, notify]);

  useEffect(() => {
    loadPenalties();
  }, [loadPenalties]);

  const toggleStatus = async (id, currentStatus) => {
    const next = currentStatus === 'Paid' ? 'Unpaid' : 'Paid';
    try {
      const res = await apiRequest(`/penalties/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      notify(res.message);
      loadPenalties();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Late Entry Penalty Management</h1>
          <p className="text-sm text-slate-500">
            Automatic ₹200 penalty per late check-in after 10:50 AM (no parent emails sent)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['all', 'daily', 'weekly', 'monthly'].map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                period === p
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p === 'all' ? 'All Time' : p}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Fines ({period})</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            ₹{data.summary?.totalAmount || 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">{data.summary?.count || 0} late entries</div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Collected (Paid)</div>
          <div className="text-3xl font-extrabold text-emerald-600 mt-1">
            ₹{data.summary?.paidAmount || 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Pending (Unpaid)</div>
          <div className="text-3xl font-extrabold text-rose-600 mt-1">
            ₹{data.summary?.unpaidAmount || 0}
          </div>
        </div>
      </div>

      {/* Accumulated Fines per Student */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm">
        <h2 className="font-bold text-slate-900 text-base mb-3">Accumulated Fines by Student</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.studentTotals.map((st) => (
            <div
              key={st.student_id}
              className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-sm text-slate-900">{st.full_name}</div>
                <div className="text-xs text-slate-500">
                  {st.student_code} • {st.late_count} late entries
                </div>
              </div>
              <div className="text-right">
                <div className="font-extrabold text-slate-900">₹{st.total_fine}</div>
                <div className="text-[11px] font-semibold text-rose-600">
                  Unpaid: ₹{st.unpaid_fine}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Individual Penalty Records */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-900 text-base">Penalty Ledger</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search student..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Check-In Time</th>
                <th className="py-3 px-4">Fine Amount</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.penalties.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{p.full_name}</div>
                    <div className="text-xs font-mono text-slate-500">{p.student_code}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-700">
                    {formatDate(p.penalty_date)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-amber-700">
                    {formatTime(p.check_in_time)}
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    <span className="inline-flex items-center">
                      <IndianRupee className="w-3.5 h-3.5" />
                      {Number(p.amount)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                        p.status === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {p.status === 'Paid' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {p.status}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => toggleStatus(p.id, p.status)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          p.status === 'Paid'
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {p.status === 'Paid' ? 'Mark Unpaid' : 'Mark Paid'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
