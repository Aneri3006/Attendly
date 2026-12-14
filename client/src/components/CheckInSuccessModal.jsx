import React from 'react';
import { Wifi, MapPin, Clock, AlertTriangle, X, Sparkles } from 'lucide-react';
import { formatTime } from '../api';

export default function CheckInSuccessModal({ result, onClose }) {
  if (!result) return null;
  const isLate = result.punctuality === 'Late';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-100 relative animate-pop-in">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div
            className={`relative w-20 h-20 rounded-full flex items-center justify-center mb-5 ${
              isLate ? 'bg-amber-50' : 'bg-emerald-50'
            }`}
          >
            <span
              className={`absolute inset-0 rounded-full animate-pulse-ring ${
                isLate ? 'bg-amber-300/50' : 'bg-emerald-300/50'
              }`}
            />
            <svg className="w-11 h-11 relative z-10" viewBox="0 0 52 52" fill="none">
              <circle
                cx="26"
                cy="26"
                r="23"
                stroke={isLate ? '#f59e0b' : '#10b981'}
                strokeWidth="3"
                fill="none"
              />
              <path
                d="M15 27L22.5 34.5L37.5 18.5"
                stroke={isLate ? '#d97706' : '#059669'}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-check-draw"
              />
            </svg>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3 ${
              isLate
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isLate ? 'Present • Late Entry' : 'Present • On Time'}
          </div>

          <h2 className="text-2xl font-bold text-slate-900 mb-1">
            {isLate ? 'Attendance Marked (Late)' : 'Attendance Confirmed!'}
          </h2>
          <p className="text-sm text-slate-500 mb-5">{result.message}</p>

          <div className="w-full space-y-2.5 text-left mb-5">
            <div className="flex items-center justify-between bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Clock className="w-4 h-4 text-blue-500" />
                Server Check-In Time
              </span>
              <span className="text-sm font-bold text-slate-900">
                {formatTime(result.record?.check_in_time)}
              </span>
            </div>

            <div className="flex items-center justify-between bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Wifi className="w-4 h-4 text-emerald-500" />
                Company Wi-Fi
              </span>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                Verified ({result.network?.detectedSsid || 'Official Network'})
              </span>
            </div>

            <div className="flex items-center justify-between bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <MapPin className="w-4 h-4 text-purple-500" />
                Office Location
              </span>
              <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full">
                {result.location?.hasCoords
                  ? `${result.location.distanceMeters}m from office`
                  : 'Verified'}
              </span>
            </div>

            {isLate && (
              <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">₹200 Late Penalty Applied:</span> Check-in was recorded
                  after 10:50 AM. No parent email is sent for late arrivals.
                </div>
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            Continue to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
