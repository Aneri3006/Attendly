import React, { useState, useEffect } from 'react';
import { Wifi, MapPin, Save, ShieldAlert, Clock } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

export default function NetworkSettingsPage({ notify }) {
  const { networkStatus, refreshNetworkStatus, coords, requestLocation } = useAuth();
  const [settings, setSettings] = useState(null);
  const [simExternal, setSimExternal] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/network/settings')
      .then((res) => {
        setSettings(res.settings);
        setSimExternal(res.simulateExternalNetwork);
      })
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/network/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      await refreshNetworkStatus();
      notify(res.message);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleSimulateExternal = async () => {
    try {
      const res = await apiRequest('/network/simulate-external', {
        method: 'POST',
        body: JSON.stringify({ enabled: !simExternal }),
      });
      setSimExternal(res.simulateExternalNetwork);
      await refreshNetworkStatus();
      notify(res.message, 'info');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const useMyCurrentGpsAsOffice = async () => {
    const c = coords || (await requestLocation());
    if (!c) {
      notify('Unable to read current GPS coordinates. Please allow location access.', 'error');
      return;
    }
    setSettings((prev) => ({
      ...prev,
      office_latitude: c.latitude,
      office_longitude: c.longitude,
    }));
    notify('Filled Office Coordinates from your current GPS position! Click Save to apply.');
  };

  if (!settings) {
    return <div className="h-48 bg-white rounded-3xl border border-slate-200 animate-pulse" />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Company Wi-Fi, Geofence & Schedule Settings
          </h1>
          <p className="text-sm text-slate-500">
            Configure authorized office network CIDRs, GPS geofence radius, and attendance schedule
          </p>
        </div>

        <button
          onClick={toggleSimulateExternal}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
            simExternal
              ? 'bg-rose-600 text-white shadow-md'
              : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          {simExternal ? 'Disable External Network Test' : 'Test Restricted Wi-Fi Screen'}
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Wi-Fi Settings */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 font-bold text-slate-900 text-base">
            <Wifi className="w-5 h-5 text-blue-600" />
            Company Wi-Fi & IP Security
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Official Company Wi-Fi SSID
                </label>
                {networkStatus?.network?.hostWifiSsid && (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        company_wifi_ssid: networkStatus.network.hostWifiSsid,
                      })
                    }
                    className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                  >
                    Use Detected ({networkStatus.network.hostWifiSsid})
                  </button>
                )}
              </div>
              <input
                type="text"
                value={settings.company_wifi_ssid}
                onChange={(e) => setSettings({ ...settings, company_wifi_ssid: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                VPN Gateway IP (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 203.0.113.10"
                value={settings.vpn_gateway_ip || ''}
                onChange={(e) => setSettings({ ...settings, vpn_gateway_ip: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-orange-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Authorized Company IP / CIDR Subnets (comma-separated)
              </label>
              <input
                type="text"
                value={settings.allowed_ip_ranges}
                onChange={(e) => setSettings({ ...settings, allowed_ip_ranges: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs outline-none focus:border-orange-500"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.strict_wifi_check)}
                onChange={(e) => setSettings({ ...settings, strict_wifi_check: e.target.checked })}
                className="w-4 h-4 rounded accent-orange-600"
              />
              Enforce Strict Backend Company Wi-Fi Verification
            </label>

            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.enforce_ssid_match)}
                onChange={(e) => setSettings({ ...settings, enforce_ssid_match: e.target.checked })}
                className="w-4 h-4 rounded accent-orange-600"
              />
              Require Exact Official Wi-Fi SSID Match
            </label>
          </div>
        </div>

        {/* Location Geofence Settings */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 font-bold text-slate-900 text-base">
              <MapPin className="w-5 h-5 text-purple-600" />
              Office Location & Geofence Tracking
            </div>
            <button
              type="button"
              onClick={useMyCurrentGpsAsOffice}
              className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold cursor-pointer"
            >
              Use My Current GPS as Office HQ
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Latitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={settings.office_latitude}
                onChange={(e) => setSettings({ ...settings, office_latitude: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Longitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={settings.office_longitude}
                onChange={(e) => setSettings({ ...settings, office_longitude: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Allowed Radius (Meters)
              </label>
              <input
                type="number"
                min="25"
                value={settings.office_radius_meters}
                onChange={(e) => setSettings({ ...settings, office_radius_meters: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.require_location_check)}
              onChange={(e) =>
                setSettings({ ...settings, require_location_check: e.target.checked })
              }
              className="w-4 h-4 rounded accent-purple-600"
            />
            Require GPS Geofence Verification Alongside Company Wi-Fi
          </label>
        </div>

        {/* Schedule Settings */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 font-bold text-slate-900 text-base">
            <Clock className="w-5 h-5 text-emerald-600" />
            Working Schedule & Penalty Rules
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time</label>
              <input
                type="time"
                value={settings.work_start_time}
                onChange={(e) => setSettings({ ...settings, work_start_time: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                On-Time Cutoff
              </label>
              <input
                type="time"
                value={settings.late_cutoff_time}
                onChange={(e) => setSettings({ ...settings, late_cutoff_time: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Closing Time</label>
              <input
                type="time"
                value={settings.work_end_time}
                onChange={(e) => setSettings({ ...settings, work_end_time: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Late Fine (₹)
              </label>
              <input
                type="number"
                value={settings.late_penalty_amount}
                onChange={(e) => setSettings({ ...settings, late_penalty_amount: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </form>
    </div>
  );
}
