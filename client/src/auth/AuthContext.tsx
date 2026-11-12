import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicUser } from '@night-swarm/shared';
import { ApiError, api } from '../api';

const TOKEN_KEY = 'night-swarm-token';

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode) – stay logged in for this tab only */
  }
}

export interface AuthState {
  user: PublicUser | null;
  token: string | null;
  personalBest: number | null;
  /** True until the stored token has been checked with the server. */
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(readToken);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [personalBest, setPersonalBest] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(token !== null);

  const logout = useCallback(() => {
    writeToken(null);
    setToken(null);
    setUser(null);
    setPersonalBest(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const me = await api.me(token);
      setUser(me.user);
      setPersonalBest(me.personalBest);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) logout();
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const accept = useCallback((t: string, u: PublicUser) => {
    writeToken(t);
    setToken(t);
    setUser(u);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      token: user ? token : null,
      personalBest,
      loading,
      login: async (username, password) => {
        const res = await api.login(username, password);
        accept(res.token, res.user);
      },
      register: async (username, password) => {
        const res = await api.register(username, password);
        accept(res.token, res.user);
      },
      logout,
      refresh,
    }),
    [user, token, personalBest, loading, accept, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For tests and previews: provides a fixed auth state. */
export function StaticAuthProvider({ value, children }: { value: AuthState; children: ReactNode }) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
