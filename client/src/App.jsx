import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiRequest, setWifiGateToken } from './api';
import Toast from './components/Toast';
import Layout from './components/Layout';
import RestrictedWifiScreen from './components/RestrictedWifiScreen';
import LoginPage from './pages/LoginPage';
import StudentDashboard from './pages/StudentDashboard';
import LeavePage from './pages/LeavePage';
import AdminDashboard from './pages/AdminDashboard';
import StudentsManagementPage from './pages/StudentsManagementPage';
import PenaltiesPage from './pages/PenaltiesPage';
import AdminLeavesPage from './pages/AdminLeavesPage';
import ParentEmailsPage from './pages/ParentEmailsPage';
import LocationTrackingPage from './pages/LocationTrackingPage';
import NetworkSettingsPage from './pages/NetworkSettingsPage';
import KioskPage from './pages/KioskPage';
import ReportsAnalyticsPage from './pages/ReportsAnalyticsPage';
import ManagementDashboard from './pages/ManagementDashboard';
import VehicleRegisterPage from './pages/VehicleRegisterPage';
import HelmetSafetyPage from './pages/HelmetSafetyPage';

function AppShell() {
  const { user, loading, networkStatus, refreshNetworkStatus, requestLocation } = useAuth();
  const [toasts, setToasts] = useState([]);
  const [activeTab, setActiveTab] = useState('student-dashboard');

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') setActiveTab('admin-dashboard');
    else if (user.role === 'management') setActiveTab('management-dashboard');
    else setActiveTab('student-dashboard');
  }, [user]);

  const handleRetryWifi = async () => {
    const c = await requestLocation();
    const st = await refreshNetworkStatus(c);
    if (st?.authorized) notify('Company Wi-Fi verified!');
    else notify('Still not connected to authorized Company Wi-Fi.', 'error');
  };

  const handleRestoreSimulation = async () => {
    try {
      await apiRequest('/network/simulate-external', {
        method: 'POST',
        body: JSON.stringify({ enabled: false }),
      });
      await refreshNetworkStatus();
      notify('Company Wi-Fi connection restored.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleUnlockPasskey = async (passkey) => {
    const res = await apiRequest('/network/verify-passkey', {
      method: 'POST',
      body: JSON.stringify({ passkey }),
    });
    if (res.wifiGateToken) {
      setWifiGateToken(res.wifiGateToken);
      await refreshNetworkStatus();
      notify('Company Wi-Fi passkey verified! Access unlocked.');
    }
  };

  if (loading || !networkStatus) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fffaf5]">
        <div className="text-sm font-semibold text-orange-600 animate-pulse">
          Verifying Company Wi-Fi & Attendance System...
        </div>
      </div>
    );
  }

  // Enforce Company Wi-Fi Gate BEFORE login (unless Admin is on Network Settings to exit simulation)
  const wifiBlocked = networkStatus.authorized === false;
  if (wifiBlocked && (!user || (user.role !== 'admin' && activeTab !== 'admin-network'))) {
    return (
      <div className="min-h-screen bg-[#fffaf5] flex items-center justify-center p-4">
        <Toast toasts={toasts} onRemove={removeToast} />
        <RestrictedWifiScreen
          networkStatus={networkStatus}
          onRetry={handleRetryWifi}
          onUnlockPasskey={handleUnlockPasskey}
          canRestoreSimulation={Boolean(user)}
          onRestoreSimulation={handleRestoreSimulation}
        />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Toast toasts={toasts} onRemove={removeToast} />
        <LoginPage notify={notify} />
      </>
    );
  }

  const isAttendanceTab = ['student-dashboard', 'kiosk'].includes(activeTab);

  // Enforce Restricted Access screen for students (or kiosk) when Company Wi-Fi is not connected
  const showRestrictedScreen =
    wifiBlocked && (user.role === 'student' || activeTab === 'kiosk');

  const renderContent = () => {
    if (showRestrictedScreen && (user.role === 'student' ? isAttendanceTab || activeTab === 'student-leave' : isAttendanceTab)) {
      return (
        <RestrictedWifiScreen
          networkStatus={networkStatus}
          onRetry={handleRetryWifi}
          canRestoreSimulation={true}
          onRestoreSimulation={handleRestoreSimulation}
        />
      );
    }

    switch (activeTab) {
      case 'student-dashboard':
        return <StudentDashboard notify={notify} />;
      case 'student-leave':
        return <LeavePage notify={notify} />;
      case 'admin-dashboard':
        return <AdminDashboard notify={notify} />;
      case 'admin-students':
        return <StudentsManagementPage notify={notify} />;
      case 'admin-vehicles':
        return <VehicleRegisterPage notify={notify} />;
      case 'admin-helmets':
        return <HelmetSafetyPage notify={notify} />;
      case 'admin-penalties':
        return <PenaltiesPage notify={notify} />;
      case 'admin-leaves':
        return <AdminLeavesPage notify={notify} />;
      case 'admin-emails':
        return <ParentEmailsPage notify={notify} />;
      case 'admin-location':
        return <LocationTrackingPage notify={notify} />;
      case 'admin-network':
        return <NetworkSettingsPage notify={notify} />;
      case 'kiosk':
        return <KioskPage notify={notify} />;
      case 'reports':
        return <ReportsAnalyticsPage notify={notify} />;
      case 'management-dashboard':
        return <ManagementDashboard notify={notify} />;
      default:
        return <StudentDashboard notify={notify} />;
    }
  };

  return (
    <>
      <Toast toasts={toasts} onRemove={removeToast} />
      <Layout activeTab={activeTab} setActiveTab={setActiveTab}>
        {renderContent()}
      </Layout>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
