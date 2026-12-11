/**
 * Kirish holati.
 *
 * Uch holat bor va ular ATAYLAB ajratilgan:
 *
 *   `checking` — hali ma'lum emas (birinchi so'rov ketmoqda). Bu paytda
 *                na panel, na kirish oynasi ko'rsatiladi: aks holda
 *                kirgan odam ham har yangilashda kirish oynasini bir
 *                lahza ko'rib qolardi.
 *   `anon`     — kirilmagan → kirish oynasi.
 *   `authed`   — kirilgan → panel.
 *
 * Seans HttpOnly cookie'da turadi, ya'ni bu yerda hech qanday token
 * saqlanmaydi. Vazifamiz — server nima deyishini bilib olish.
 */
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as api from '../lib/api.js';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState('checking');   // checking | anon | authed
  const [user, setUser] = useState(null);
  // Server umuman javob bermayotgan holat parol xatosidan boshqa narsa —
  // kirish oynasi buni ochiq aytishi kerak, aks holda odam parolini
  // qayta-qayta terib o'tiraveradi.
  const [offline, setOffline] = useState(false);

  const check = useCallback(async () => {
    try {
      const { user: u, required } = await api.getMe();
      setOffline(false);
      // `required: false` — server tomonda kirish o'chirilgan (ishlab
      // chiqish rejimi). Unda hech kimni to'smaymiz.
      if (u || required === false) { setUser(u); setState('authed'); }
      else { setUser(null); setState('anon'); }
    } catch {
      setOffline(true);
      setState('anon');
    }
  }, []);

  useEffect(() => { check(); }, [check]);

  // Seans muddati ish o'rtasida tugasa — 401 javobi shu yerga yetib keladi
  // va ilova kirish oynasiga qaytadi (`api.js` dagi `onAuthLost`).
  useEffect(() => api.onAuthLost(() => {
    setUser(null);
    setState('anon');
  }), []);

  const signIn = useCallback(async (username, password) => {
    const u = await api.login(username, password);
    setUser(u);
    setOffline(false);
    setState('authed');
    return u;
  }, []);

  const signOut = useCallback(async () => {
    // Server javob bermasa ham mijoz tomonda chiqamiz: cookie muddati
    // baribir o'tadi, foydalanuvchini esa ekranda ushlab turmaymiz.
    try { await api.logout(); } catch { /* e'tibor bermaymiz */ }
    setUser(null);
    setState('anon');
  }, []);

  return (
    <Ctx.Provider value={{ state, user, offline, signIn, signOut, recheck: check }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth faqat <AuthProvider> ichida ishlaydi');
  return v;
}
