import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, getToken, setToken } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [student, setStudent] = useState(null);
  const [networkStatus, setNetworkStatus] = useState(null);
  const [coords, setCoords] = useState(null);
  const [geoError, setGeoError] = useState(null);
  const [loading, setLoading] = useState(true);

  const requestLocation = useCallback(() => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        const msg = 'Geolocation is not supported by this browser.';
        setGeoError(msg);
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            updatedAt: new Date().toISOString(),
          };
          setCoords(next);
          setGeoError(null);
          resolve(next);
        },
        (err) => {
          setGeoError(err.message || 'Location permission denied');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  }, []);

  const refreshNetworkStatus = useCallback(
    async (overrideCoords = null) => {
      try {
        const c = overrideCoords || coords;
        const qs = c ? `?lat=${c.latitude}&lng=${c.longitude}&accuracy=${c.accuracy || 10}` : '';
        const status = await apiRequest(`/network/status${qs}`);
        setNetworkStatus(status);
        return status;
      } catch {
        return null;
      }
    },
    [coords]
  );

  const loadSession = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setStudent(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest('/auth/me');
      setUser(me.user);
      setStudent(me.student);
    } catch {
      setToken(null);
      setUser(null);
      setStudent(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
    requestLocation().then((c) => refreshNetworkStatus(c));
  }, []);

  // Refresh network status every 20s
  useEffect(() => {
    const timer = setInterval(() => {
      refreshNetworkStatus();
    }, 20000);
    return () => clearInterval(timer);
  }, [refreshNetworkStatus]);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    setStudent(data.student);
    await refreshNetworkStatus();
    return data;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setStudent(null);
  };

  const setOfficeTestCoords = async () => {
    // Helper when browser blocks GPS on HTTP or headless browser during testing:
    // uses the office's configured coordinates ONLY if office allows or for demo preview?
    // Wait: real GPS is always preferred; this simply fetches current browser location again.
    const c = await requestLocation();
    await refreshNetworkStatus(c);
    return c;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        student,
        loading,
        networkStatus,
        coords,
        setCoords,
        geoError,
        login,
        logout,
        requestLocation,
        refreshNetworkStatus,
        setOfficeTestCoords,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
