'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export type User = { id: string; email: string; username: string; name?: string | null; role: 'ADMIN' | 'MOD' | 'MEMBER' };
type AuthCtx = {
  user: User | null;
  token: string | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (v: { email: string; username: string; password: string; name?: string }) => Promise<void>;
  logout: () => void;
};

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const store = (t: string, u: User) => {
    localStorage.setItem('token', t);
    setToken(t);
    setUser(u);
  };

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const t = localStorage.getItem('token');
    if (!t) return setReady(true);
    api<User>('/auth/me')
      .then((u) => { setToken(t); setUser(u); })
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setReady(true));
  }, []);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', json: { email, password } });
    store(r.token, r.user);
  };
  const register = async (v: { email: string; username: string; password: string; name?: string }) => {
    const r = await api<{ token: string; user: User }>('/auth/register', { method: 'POST', json: v });
    store(r.token, r.user);
  };

  return <Ctx.Provider value={{ user, token, ready, login, register, logout }}>{children}</Ctx.Provider>;
}
