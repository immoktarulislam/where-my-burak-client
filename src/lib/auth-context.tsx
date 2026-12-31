'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, getToken, setToken } from './api';
import { disconnectSocket } from './socket';
import type { User } from './types';

interface AuthContextValue {
  user: User | null;
  driverProfile: Record<string, unknown> | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface MeResponse {
  user: User;
  driver?: Record<string, unknown> | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [driverProfile, setDriverProfile] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setDriverProfile(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api<MeResponse>('/auth/me');
      setUser(data.user);
      setDriverProfile(data.driver ?? null);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        setToken(null);
        disconnectSocket();
      }
      setUser(null);
      setDriverProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    setToken(data.token);
    setUser(data.user);
    await refresh();
    return data.user;
  }, [refresh]);

  const register = useCallback(
    async (input: { name: string; email: string; password: string; phone?: string }) => {
      const data = await api<{ user: User; token: string }>('/auth/register', {
        method: 'POST',
        body: input,
        auth: false,
      });
      setToken(data.token);
      setUser(data.user);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // local logout should still succeed when the API is offline
    }
    setToken(null);
    setUser(null);
    setDriverProfile(null);
    disconnectSocket();
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, driverProfile, loading, login, register, logout, refresh }),
    [user, driverProfile, loading, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
