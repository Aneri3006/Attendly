import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  IndianRupee,
  CalendarDays,
  Mail,
  MapPin,
  Wifi,
  WifiOff,
  QrCode,
  BarChart3,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Navigation,
  Bike,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({ activeTab, setActiveTab, children }) {
  const { user, student, logout, networkStatus, coords, requestLocation, refreshNetworkStatus } =
    useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const wifiOk = networkStatus?.authorized !== false;
  const locationOk = networkStatus?.location?.verified;

  const navItemsByRole = {
    student: [
      { id: 'student-dashboard', label: 'My Dashboard', icon: LayoutDashboard },
      { id: 'student-leave', label: 'Apply Leave', icon: CalendarDays },
      { id: 'kiosk', label: 'QR Kiosk Check-In', icon: QrCode },
    ],
    admin: [
      { id: 'admin-dashboard', label: 'Live Attendance', icon: LayoutDashboard },
      { id: 'admin-students', label: 'Student Register', icon: Users },
      { id: 'admin-vehicles', label: 'STUDENT VEHICLE REGISTER', icon: Bike },
      { id: 'admin-helmets', label: 'Helmet Safety', icon: ShieldCheck },
      { id: 'admin-penalties', label: 'Late Penalties', icon: IndianRupee },
      { id: 'admin-leaves', label: 'Leave Approvals', icon: CalendarDays },
      { id: 'admin-emails', label: 'Parent Emails', icon: Mail },
      { id: 'admin-location', label: 'Location Tracking', icon: MapPin },
      { id: 'admin-network', label: 'Wi-Fi & Geofence', icon: Wifi },
      { id: 'kiosk', label: 'QR Kiosk Mode', icon: QrCode },
      { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    ],
    management: [
      { id: 'management-dashboard', label: 'Executive Overview', icon: LayoutDashboard },
      { id: 'admin-dashboard', label: 'Attendance Sheet', icon: Users },
      { id: 'admin-vehicles', label: 'STUDENT VEHICLE REGISTER', icon: Bike },
      { id: 'admin-helmets', label: 'Helmet Safety', icon: ShieldCheck },
      { id: 'reports', label: 'Analytics & Exports', icon: BarChart3 },
      { id: 'admin-location', label: 'Location Compliance', icon: MapPin },
      { id: 'admin-penalties', label: 'Penalty Reports', icon: IndianRupee },
      { id: 'admin-leaves', label: 'Leave Records', icon: CalendarDays },
      { id: 'admin-emails', label: 'Parent Email Audit', icon: Mail },
    ],
  };

  const navItems = navItemsByRole[user?.role] || [];

  const handleRefreshChecks = async () => {
    const c = await requestLocation();
    await refreshNetworkStatus(c);
  };

  return (
    <div className="min-h-screen bg-[#fffaf5] flex flex-col lg:flex-row">
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-72 bg-white border-r border-orange-100 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-orange-100/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 via-orange-400 to-amber-500 flex items-center justify-center text-white shadow-md shadow-orange-500/25">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-slate-900 text-base leading-tight">
                AttendPulse
              </div>
              <div className="text-[11px] font-medium text-orange-600">
                Smart Attendance & Wi-Fi
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-orange-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-orange-50 to-amber-50 text-orange-700 font-semibold border border-orange-200/80 shadow-xs'
                    : 'text-slate-600 hover:bg-orange-50/50 hover:text-orange-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-orange-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-orange-100/80 bg-orange-50/40">
          <div className="flex items-center gap-3 mb-3">
            {student?.profile_photo ? (
              <img
                src={student.profile_photo}
                alt={user?.full_name}
                className="w-10 h-10 rounded-full border border-orange-200 bg-white"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                {user?.full_name?.[0] || 'U'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 truncate">{user?.full_name}</div>
              <div className="text-xs text-slate-500 capitalize">
                {user?.role === 'admin'
                  ? 'HR / Admin'
                  : user?.role === 'management'
                  ? 'Management'
                  : student?.student_code || 'Student'}
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-xs font-medium text-slate-500">
                {networkStatus?.office?.companyName || 'TechNova Solutions Pvt. Ltd.'}
              </div>
              <div className="text-sm font-bold text-slate-900">
                Mon–Fri • 10:30 AM – 5:00 PM (Cutoff: 10:50 AM)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Company Wi-Fi Live Pill */}
            <button
              onClick={handleRefreshChecks}
              title="Click to re-verify Company Wi-Fi & GPS Location"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                wifiOk
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {wifiOk ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {wifiOk
                ? `Wi-Fi: ${networkStatus?.network?.detectedSsid || 'Connected'}`
                : 'Wi-Fi Not Connected'}
            </button>

            {/* GPS Location Live Pill */}
            <button
              onClick={handleRefreshChecks}
              title="Click to refresh GPS location"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                coords
                  ? locationOk
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              {coords
                ? locationOk
                  ? `GPS: Inside (${networkStatus?.location?.distanceMeters ?? 0}m)`
                  : `GPS: ${networkStatus?.location?.distanceMeters ?? '?'}m away`
                : 'Enable GPS Location'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
