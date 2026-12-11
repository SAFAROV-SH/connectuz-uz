import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { api, setUnauthorizedHandler } from './api';

const AuthContext = createContext(null);

/**
 * Ilovada ikkita mustaqil sessiya turi bor:
 *   `admin`   — xodimlar paneli (SuperAdmin / Admin / Manager)
 *   `partner` — hamkor kabineti (o'z mahsulotlari va hisob-kitobi)
 *
 * Ikkalasi ham alohida HttpOnly cookie'da saqlanadi va serverda bir-birini
 * qabul qilmaydi. Kim kirganini `GET /auth/session` aytadi — shuning uchun
 * ilova ochilganda holatni doim serverdan so'raymiz.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null); // { kind, user }
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/auth/session');
      const next = res.kind ? { kind: res.kind, user: res.user } : null;
      setSession(next);
      return next;
    } catch {
      setSession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Token muddati tugasa yoki bekor qilinsa — darhol login ekraniga
  useEffect(() => {
    setUnauthorizedHandler(() => setSession(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (username, password, kind = 'admin') => {
    const path = kind === 'partner' ? '/portal/auth/login' : '/auth/login';
    const res = await api.post(path, { username, password });
    setSession({ kind, user: res.user });
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    const path = session?.kind === 'partner' ? '/portal/auth/logout' : '/auth/logout';
    try { await api.post(path); } finally { setSession(null); }
  }, [session?.kind]);

  const value = useMemo(() => {
    const isAdmin = session?.kind === 'admin';
    const role = session?.user?.role;
    return {
      kind: session?.kind ?? null,
      user: session?.user ?? null,
      loading,
      login,
      logout,
      refresh,
      isPartner: session?.kind === 'partner',
      // Rol huquqlari faqat xodim sessiyasida ma'noga ega — hamkorning
      // `role` maydoni butunlay boshqa jadvaldagi boshqa narsa.
      //
      // Bu bayroqlar faqat KO'RINISHNI boshqaradi; haqiqiy himoya serverda
      // (`auth.js` dagi superOnly / canSell). Brauzerdagi qiymatni
      // o'zgartirish hech qanday qo'shimcha huquq bermaydi.
      isSuper: isAdmin && role === 'SuperAdmin',
      isManager: isAdmin && role === 'Manager',
      /** Kundalik boshqaruv — katalog, hamkorlar, xodimlar (SuperAdmin va Admin) */
      canManage: isAdmin && (role === 'SuperAdmin' || role === 'Admin'),
      /** Sotuv jarayoni — buyurtma, mijoz, zalog. Uchala xodim roli ham qiladi */
      canSell: isAdmin,
      /** Kompaniyaning umumiy manzarasi: statistika, hisob-kitob, sozlamalar, jurnal */
      seesCompany: isAdmin && role === 'SuperAdmin',
    };
  }, [session, loading, login, logout, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilishi kerak');
  return ctx;
};
