import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const { user: u } = await api.get('/auth/me'); setUser(u); return u; } catch { setUser(null); return null; } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (!location.pathname.endsWith('/sso')) refresh(); else setLoading(false); }, [refresh]);
  const logout = async () => { await api.post('/auth/logout').catch(() => {}); setUser(null); };
  const can = {
    edit: user?.role === 'asoschi' || user?.role === 'buxgalter',
    founder: user?.role === 'asoschi',
    full: user?.role === 'asoschi' || user?.role === 'buxgalter',
  };
  return <Ctx.Provider value={{ user, setUser, loading, refresh, logout, can }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('cm-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); localStorage.setItem('cm-theme', theme); }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}
