import React, { useState, useEffect, useCallback } from 'react';
import { Check, X, Ban, Search } from 'lucide-react';
import { apiRequest, formatDate } from '../api';
import { useAuth } from '../context/AuthContext';

export default function AdminLeavesPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [leaves, setLeaves] = useState([]);
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');

  const loadLeaves = useCallback(async () => {
    try {
      const res = await apiRequest(
        `/leaves?status=${status}&search=${encodeURIComponent(search)}`
      );
      setLeaves(res.leaves || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [status, search, notify]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleReview = async (id, decision) => {
    try {
      const res = await apiRequest(`/leaves/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: decision,
          admin_note: decision === 'Approved' ? 'Approved by HR Admin' : 'Declined by HR Admin',
        }),
      });
      notify(res.message);
      loadLeaves();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCancel = async (id) => {
    try {
      const res = await apiRequest(`/leaves/${id}/cancel`, { method: 'PATCH' });
      notify(res.message);
      loadLeaves();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Leave Management</h1>
          <p className="text-sm text-slate-500">
            Approving leave automatically schedules 11:00 AM and 3:00 PM parent email alerts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3.5 px-4">Student</th>
                <th className="py-3.5 px-4">Leave Date</th>
                <th className="py-3.5 px-4">Reason</th>
                <th className="py-3.5 px-4">Parent Email</th>
                <th className="py-3.5 px-4">Status</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {leaves.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{l.full_name}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {l.student_code} • {l.department}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-bold text-slate-800">
                    {formatDate(l.leave_date)}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">{l.reason}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-500">{l.parent_email}</td>
                  <td className="py-3.5 px-4">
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
                  </td>
                  {isAdmin && (
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {l.status === 'Pending' && (
                          <>
                            <button
                              onClick={() => handleReview(l.id, 'Approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              onClick={() => handleReview(l.id, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {['Pending', 'Approved'].includes(l.status) && (
                          <button
                            onClick={() => handleCancel(l.id)}
                            title="Cancel leave & stop scheduled parent emails"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )}
                      </div>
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
