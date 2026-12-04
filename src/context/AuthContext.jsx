import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authConfig, setAuthConfig] = useState({
    googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
    demoLoginEnabled: import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true',
    allowedDomain: '@my.cspc.edu.ph',
    demoPersonas: [],
  });

  const bootstrap = useCallback(async () => {
    try {
      const [cfg, me] = await Promise.all([
        apiFetch('/api/auth/config').catch(() => null),
        apiFetch('/api/auth/me').catch(() => ({ user: null })),
      ]);

      if (cfg) {
        setAuthConfig({
          googleClientId: cfg.googleClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
          demoLoginEnabled:
            Boolean(cfg.demoLoginEnabled) || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true',
          allowedDomain: cfg.allowedDomain || '@my.cspc.edu.ph',
          demoPersonas: cfg.demoPersonas || [],
        });
      }
      setUser(me?.user || null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const loginWithGoogle = useCallback(async (credential) => {
    const res = await apiFetch('/api/auth/google', {
      method: 'POST',
      body: { credential },
    });
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithDemo = useCallback(async (email) => {
    const res = await apiFetch('/api/auth/demo', {
      method: 'POST',
      body: { email },
    });
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  }, []);

  const isTeacherLike = user?.role === 'teacher' || user?.role === 'programHead';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authConfig,
        isTeacherLike,
        loginWithGoogle,
        loginWithDemo,
        logout,
        refreshAuth: bootstrap,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
