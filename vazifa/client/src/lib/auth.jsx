import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setLoading(false); return null; }
    try { const { user } = await api.get('/auth/me'); setUser(user); return user; }
    catch { setUser(null); return null; }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const login = async (username, password) => {
    const { token, user } = await api.post('/auth/login', { username, password });
    setToken(token); setUser(user); return user;
  };

  const logout = () => { setToken(null); setUser(null); };

  // Bo'lim boshlig'i alohida rol emas — bo'limga mas'ul qilingan xodim.
  // `led` — u boshqaradigan bo'limlar id'lari (serverdan keladi).
  const isAdmin = user?.role === 'admin';
  // `led` har render'da yangi massiv bo'lib qolmasin — useMemo/useEffect bog'liqliklari uchun
  const led = useMemo(() => user?.led || [], [user?.led]);
  const isDirector = !isAdmin && led.length > 0;
  // Chiqimlar — admin va moliya (buxgalteriya) bo'limi a'zolari.
  // Belgi serverdan keladi (`can_expenses`), chunki qaysi bo'lim moliya ekanini
  // faqat server biladi; bu yerdagisi menyu va sahifani ko'rsatish uchun.
  const canExpenses = isAdmin || user?.can_expenses === true;
  // Kuryer balansi — buxgalteriya (moliya bo'limi) va kuryerlarning o'zi.
  // Belgilar serverdan keladi: `can_courier` bo'limni umuman ko'radimi,
  // `is_courier` esa shu odamning o'z hamyoni bormi.
  const canCourier = isAdmin || user?.can_courier === true;
  // Maoshlar — admin va buxgalteriya barcha xodimlar oyligini yuritadi
  const canSalary = isAdmin || user?.can_salary === true;
  const isCourier = user?.is_courier === true;
  // iPad do'koni — buxgalteriya va iPad bo'limi a'zolari (`can_ipad` serverdan)
  const canIpad = isAdmin || user?.can_ipad === true;

  return (
    <Ctx.Provider value={{
      user, setUser, loading, login, logout, refresh,
      isAdmin, isDirector, led, canExpenses, canCourier, isCourier, canSalary, canIpad,
      // Vazifa, ogohlantirish va e'lon bera oladiganlar
      canAssign: isAdmin || isDirector,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('cm-theme')
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('cm-theme', theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}
