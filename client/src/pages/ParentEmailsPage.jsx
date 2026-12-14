import React, { useState, useEffect, useCallback } from 'react';
import { Mail, Send, CheckCircle2, Clock, Ban, AlertCircle, Eye, X } from 'lucide-react';
import { apiRequest, formatDate, formatTime } from '../api';
import { useAuth } from '../context/AuthContext';

export default function ParentEmailsPage({ notify }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [data, setData] = useState({ emails: [], summary: {} });
  const [status, setStatus] = useState('All');
  const [slot, setSlot] = useState('All');
  const [preview, setPreview] = useState(null);

  const loadEmails = useCallback(async () => {
    try {
      const res = await apiRequest(`/emails?status=${status}&slot=${slot}`);
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [status, slot, notify]);

  useEffect(() => {
    loadEmails();
  }, [loadEmails]);

  const triggerBatch = async (batchSlot) => {
    try {
      const res = await apiRequest('/emails/trigger', {
        method: 'POST',
        body: JSON.stringify({ slot: batchSlot }),
      });
      notify(res.message);
      loadEmails();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Automatic Parent Email Notifications
          </h1>
          <p className="text-sm text-slate-500">
            Scheduled at 11:00 AM & 3:00 PM ONLY for Approved Leave or Admin-marked Absence (never
            for Late entries)
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => triggerBatch('11_00_AM')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Run 11:00 AM Batch Now
            </button>
            <button
              onClick={() => triggerBatch('03_00_PM')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Run 3:00 PM Reminder Now
            </button>
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Sent Emails</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {data.summary?.sent || 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Scheduled Queue</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">
            {data.summary?.scheduled || 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Cancelled (Stopped)</div>
          <div className="text-2xl font-extrabold text-slate-600 mt-1">
            {data.summary?.cancelled || 0}
          </div>
        </div>
        <div className="bg-white rounded-3xl border border-slate-200/80 p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Failed</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">
            {data.summary?.failed || 0}
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Mail className="w-4 h-4 text-blue-600" />
            Email Delivery Log & Timestamps
          </div>
          <div className="flex items-center gap-2.5">
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none"
            >
              <option value="All">All Slots</option>
              <option value="11_00_AM">11:00 AM (First Notice)</option>
              <option value="03_00_PM">3:00 PM (Reminder)</option>
            </select>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Sent">Sent</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Failed">Failed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Parent Recipient</th>
                <th className="py-3 px-4">Date & Slot</th>
                <th className="py-3 px-4">Trigger Reason</th>
                <th className="py-3 px-4">Delivery Status</th>
                <th className="py-3 px-4">Sent Timestamp</th>
                <th className="py-3 px-4 text-right">Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.emails.map((em) => (
                <tr key={em.id} className="hover:bg-slate-50/50">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{em.student_name}</div>
                    <div className="text-xs font-mono text-slate-500">{em.student_code}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-semibold text-slate-800">{em.parent_name}</div>
                    <div className="text-slate-500">{em.recipient_email}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-bold text-slate-800">{formatDate(em.attendance_date)}</div>
                    <div className="text-blue-600 font-semibold">
                      {em.email_slot === '11_00_AM' ? '11:00 AM' : '3:00 PM Reminder'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        em.trigger_type === 'On Leave'
                          ? 'bg-purple-50 text-purple-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {em.trigger_type}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                        em.status === 'Sent'
                          ? 'bg-emerald-50 text-emerald-700'
                          : em.status === 'Scheduled'
                          ? 'bg-blue-50 text-blue-700'
                          : em.status === 'Cancelled'
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {em.status === 'Sent' && <CheckCircle2 className="w-3 h-3" />}
                      {em.status === 'Scheduled' && <Clock className="w-3 h-3" />}
                      {em.status === 'Cancelled' && <Ban className="w-3 h-3" />}
                      {em.status === 'Failed' && <AlertCircle className="w-3 h-3" />}
                      {em.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {em.sent_at ? formatTime(em.sent_at) : 'Pending schedule'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => setPreview(em)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Email Body Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 text-base">Parent Email Content</h3>
              <button
                onClick={() => setPreview(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-500 mb-2">
              To: <strong className="text-slate-800">{preview.recipient_email}</strong>
            </div>
            <div className="text-xs text-slate-500 mb-4">
              Subject: <strong className="text-slate-800">{preview.subject}</strong>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm bg-slate-50 border border-slate-200 rounded-2xl p-4 text-slate-800 leading-relaxed">
              {preview.body}
            </pre>
            {preview.error_message && (
              <div className="mt-3 text-xs text-slate-500">{preview.error_message}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
