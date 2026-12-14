import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight, Wifi, MapPin, Sparkles } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';

export default function LoginPage({ notify }) {
  const { login, networkStatus } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);

  useEffect(() => {
    apiRequest('/auth/demo-accounts')
      .then((d) => setDemoAccounts(d.accounts || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      notify('Welcome back! Signed in successfully.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = async (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setLoading(true);
    try {
      await login(acc.email, acc.password);
      notify(`Signed in as ${acc.label}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const wifiOk = networkStatus?.authorized !== false;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fffaf5] via-orange-50/60 to-amber-50/50 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Branding Panel */}
        <div className="lg:col-span-6 bg-gradient-to-br from-orange-500 via-orange-400 to-amber-500 rounded-3xl p-8 text-white flex flex-col justify-between shadow-xl shadow-orange-500/20">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              Company Student Attendance Portal
            </div>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                <ShieldCheck className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">AttendPulse</h1>
                <p className="text-orange-50 text-sm">Smart Wi-Fi & Geofence Attendance</p>
              </div>
            </div>

            <p className="text-orange-50/95 text-sm leading-relaxed mt-4 mb-6">
              Automated Monday–Friday intern & student attendance with instant late-penalty
              tracking, leave workflows, live office GPS tracking, and scheduled 11:00 AM / 3:00 PM
              parent email alerts.
            </p>

            <div className="space-y-3">
              <div className="flex items-start gap-3 bg-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
                <Wifi className="w-5 h-5 text-white shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold">Official Company Wi-Fi Guard</div>
                  <div className="text-xs text-orange-50">
                    Backend-verified IP/CIDR & network check ({wifiOk ? 'Connected' : 'Not Connected'})
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3 bg-white/15 rounded-2xl p-3.5 backdrop-blur-xs">
                <MapPin className="w-5 h-5 text-white shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold">Live Office Location Tracking</div>
                  <div className="text-xs text-orange-50">
                    GPS geofence verification & live distance tracking from company HQ
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-white/20 text-xs text-orange-50 flex flex-wrap justify-between gap-2">
            <span>Schedule: Mon–Fri • 10:30 AM – 5:00 PM</span>
            <span>On-Time Cutoff: 10:50 AM</span>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-orange-100 p-7 sm:p-9 shadow-xl shadow-orange-100/40 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">Sign in to your account</h2>
            <p className="text-sm text-slate-500 mt-1">
              Access your Student, HR Admin, or Management workspace
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@technova.in"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-orange-100 bg-orange-50/20 focus:bg-white focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 outline-none text-sm transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-orange-100 bg-orange-50/20 focus:bg-white focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 outline-none text-sm transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold text-sm shadow-lg shadow-orange-500/25 hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {demoAccounts.length > 0 && (
            <div className="mt-7 pt-6 border-t border-orange-100">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                Quick Demo Access (Password: Password@123)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => quickFill(acc)}
                    className="text-left p-3 rounded-2xl border border-orange-100 hover:border-orange-300 hover:bg-orange-50/50 transition-all cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-900 group-hover:text-orange-700">
                      {acc.label}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{acc.email}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
