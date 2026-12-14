import React, { useState, useEffect, useCallback } from 'react';
import { CalendarDays, Send, XCircle, Clock, CheckCircle2, Info } from 'lucide-react';
import { apiRequest, formatDate } from '../api';

export default function LeavePage({ notify }) {
  const [leaves, setLeaves] = useState([]);
  const [leaveDate, setLeaveDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadLeaves = useCallback(async () => {
    try {
      const res = await apiRequest('/leaves/my');
      setLeaves(res.leaves || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleApply = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest('/leaves', {
        method: 'POST',
        body: JSON.stringify({ leave_date: leaveDate, reason }),
      });
      notify(res.message);
      setLeaveDate('');
      setReason('');
      await loadLeaves();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      const res = await apiRequest(`/leaves/${id}/cancel`, { method: 'PATCH' });
      notify(res.message);
      await loadLeaves();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Apply Leave Form */}
      <div className="lg:col-span-5">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Apply for Leave</h2>
              <p className="text-xs text-slate-500">Working days: Monday to Friday</p>
            </div>
          </div>

          <form onSubmit={handleApply} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Leave Date
              </label>
              <input
                type="date"
                required
                value={leaveDate}
                onChange={(e) => setLeaveDate(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-purple-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Reason for Leave
              </label>
              <textarea
                rows={4}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe the reason for your leave..."
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-purple-500 outline-none text-sm resize-none"
              />
            </div>

            <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                Once approved by Admin, your parent receives automatic notification emails at 11:00 AM
                and 3:00 PM on the leave date. Cancelling the leave stops future scheduled emails.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Submit Leave Application'}
            </button>
          </form>
        </div>
      </div>

      {/* Leave History */}
      <div className="lg:col-span-7">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Your Leave History & Status</h2>

          {loading ? (
            <div className="h-40 bg-slate-100 rounded-2xl animate-pulse" />
          ) : leaves.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-sm">
              No leave applications yet.
            </div>
          ) : (
            <div className="space-y-3">
              {leaves.map((l) => (
                <div
                  key={l.id}
                  className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-slate-900 text-sm">
                        {formatDate(l.leave_date)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          l.status === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : l.status === 'Pending'
                            ? 'bg-amber-50 text-amber-700'
                            : l.status === 'Cancelled'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {l.status === 'Approved' && <CheckCircle2 className="w-3 h-3" />}
                        {l.status === 'Pending' && <Clock className="w-3 h-3" />}
                        {l.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-1">{l.reason}</p>
                    {l.admin_note && (
                      <p className="text-xs text-slate-500 mt-1">Admin note: {l.admin_note}</p>
                    )}
                  </div>

                  {['Pending', 'Approved'].includes(l.status) && (
                    <button
                      onClick={() => handleCancel(l.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-all cursor-pointer shrink-0"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel Leave
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
