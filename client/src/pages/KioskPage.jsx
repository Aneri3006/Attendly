import React, { useState } from 'react';
import { QrCode, ScanLine, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import CheckInSuccessModal from '../components/CheckInSuccessModal';

export default function KioskPage({ notify }) {
  const { student, coords, requestLocation, networkStatus } = useAuth();
  const [inputCode, setInputCode] = useState(student?.student_code || '');
  const [loading, setLoading] = useState(false);
  const [successResult, setSuccessResult] = useState(null);

  const handleVerify = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let currentCoords = coords;
      if (!currentCoords) currentCoords = await requestLocation();

      // Accept raw JSON QR payload, QR token, or Student Code
      let payload = {
        latitude: currentCoords?.latitude ?? null,
        longitude: currentCoords?.longitude ?? null,
        accuracy: currentCoords?.accuracy ?? null,
      };
      const trimmed = inputCode.trim();
      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        payload.qrToken = parsed.qrToken;
        payload.studentCode = parsed.studentCode;
      } else if (trimmed.startsWith('QR-')) {
        payload.qrToken = trimmed;
      } else {
        payload.studentCode = trimmed;
      }

      const res = await apiRequest('/attendance/kiosk-verify', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.action === 'check-in') {
        setSuccessResult(res);
      } else {
        notify(res.message);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-6">
      <CheckInSuccessModal result={successResult} onClose={() => setSuccessResult(null)} />

      <div className="bg-white rounded-3xl border border-slate-200/80 p-7 sm:p-8 shadow-lg text-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-purple-600 text-white flex items-center justify-center mx-auto mb-4 shadow-md">
          <QrCode className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">Company Attendance Kiosk</h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Scan or enter Student QR Token / Student ID to record verified server-timestamp
          attendance on Company Wi-Fi.
        </p>

        <form onSubmit={handleVerify} className="space-y-4 text-left">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Student ID or QR Pass Token
            </label>
            <div className="relative">
              <ScanLine className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="e.g. INT-101 or QR-INT-101-AARAV"
                className="w-full pl-10 pr-4 py-3.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || networkStatus?.authorized === false}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Verifying Identity & Network...' : 'Verify & Mark Attendance'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Protected by Company Wi-Fi IP Guard & GPS Geofencing
        </div>
      </div>
    </div>
  );
}
