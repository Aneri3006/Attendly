import React, { useState } from 'react';
import { WifiOff, ShieldAlert, RefreshCw, Radio, Globe, KeyRound } from 'lucide-react';

export default function RestrictedWifiScreen({
  networkStatus,
  onRetry,
  onUnlockPasskey,
  onRestoreSimulation,
  canRestoreSimulation,
}) {
  const net = networkStatus?.network || {};
  const [passkey, setPasskey] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const handlePasskeySubmit = async (e) => {
    e.preventDefault();
    if (!onUnlockPasskey || !passkey.trim()) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      await onUnlockPasskey(passkey.trim());
    } catch (err) {
      setUnlockError(err.message || 'Invalid Wi-Fi password');
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4 w-full">
      <div className="max-w-xl w-full bg-white rounded-3xl border border-orange-200 shadow-xl shadow-orange-100/60 p-8 text-center animate-pop-in">
        <div className="relative mx-auto w-20 h-20 rounded-full bg-rose-50 flex items-center justify-center mb-6">
          <span className="absolute inset-0 rounded-full bg-rose-200/50 animate-pulse-ring" />
          <WifiOff className="w-10 h-10 text-rose-600 relative z-10" />
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold uppercase tracking-wider mb-4">
          <ShieldAlert className="w-3.5 h-3.5" />
          Network Access Restricted
        </div>

        <h1 className="text-2xl font-bold text-slate-900 mb-3">
          Company Wi-Fi Verification Required
        </h1>

        <p className="text-base text-slate-700 bg-rose-50/60 border border-rose-100 rounded-2xl p-4 font-medium leading-relaxed mb-6">
          Company Wi-Fi Not Connected. Please connect to the official company network to access
          attendance.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left mb-6">
          <div className="rounded-2xl bg-orange-50/40 border border-orange-100 p-3.5">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mb-1">
              <Globe className="w-3.5 h-3.5 text-orange-400" />
              Detected Client IP / Wi-Fi
            </div>
            <div className="text-sm font-semibold text-slate-800 font-mono truncate">
              {net.clientIp || 'Unknown'}
            </div>
            {net.hostWifiSsid && (
              <div className="text-xs text-slate-500 mt-0.5 truncate">
                Current Wi-Fi: {net.hostWifiSsid}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-orange-50/40 border border-orange-100 p-3.5">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mb-1">
              <Radio className="w-3.5 h-3.5 text-orange-500" />
              Required Official Wi-Fi
            </div>
            <div className="text-sm font-semibold text-orange-700 truncate">
              {net.expectedSsid || 'Company-Official-WiFi'}
            </div>
          </div>
        </div>

        {onUnlockPasskey && (
          <form
            onSubmit={handlePasskeySubmit}
            className="mb-6 bg-orange-50/50 border border-orange-100 rounded-2xl p-4 text-left"
          >
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
              <KeyRound className="w-3.5 h-3.5 text-orange-600" />
              Or Verify with Official Company Wi-Fi Access Password
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                placeholder="Enter Company Wi-Fi password..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-orange-200 bg-white text-sm outline-none focus:border-orange-500"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {unlocking ? 'Verifying...' : 'Unlock'}
              </button>
            </div>
            {unlockError && <p className="text-xs text-rose-600 font-medium mt-2">{unlockError}</p>}
          </form>
        )}

        <p className="text-xs text-slate-500 mb-6">
          This system opens only when connected to the official company network. All network checks
          are enforced securely on the backend.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Re-verify Company Wi-Fi
          </button>

          {canRestoreSimulation && networkStatus?.simulateExternalNetwork && (
            <button
              onClick={onRestoreSimulation}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-all cursor-pointer"
            >
              Exit External Network Simulation
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
