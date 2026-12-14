import React, { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import { apiRequest } from '../api';

export default function QrBadge({ studentId, studentCode, fullName }) {
  const [qr, setQr] = useState(null);

  useEffect(() => {
    if (!studentId) return;
    apiRequest(`/students/${studentId}/qr`)
      .then(setQr)
      .catch(() => {});
  }, [studentId]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm flex flex-col items-center text-center">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-3">
        <QrCode className="w-4 h-4 text-blue-600" />
        Company Attendance QR Pass
      </div>
      {qr?.dataUrl ? (
        <div className="p-2.5 rounded-2xl border border-slate-200 bg-white shadow-inner mb-3">
          <img src={qr.dataUrl} alt="Student QR Badge" className="w-36 h-36" />
        </div>
      ) : (
        <div className="w-40 h-40 rounded-2xl bg-slate-100 animate-pulse mb-3" />
      )}
      <div className="text-sm font-bold text-slate-900">{fullName}</div>
      <div className="text-xs font-mono text-blue-600 font-semibold mt-0.5">{studentCode}</div>
      {qr?.qrToken && (
        <div className="text-[11px] font-mono text-slate-400 mt-1 break-all">{qr.qrToken}</div>
      )}
    </div>
  );
}
