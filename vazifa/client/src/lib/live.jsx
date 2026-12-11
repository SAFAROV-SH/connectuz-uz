import { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

// Butun ilova uchun bitta yengil so'rov: har 10 soniyada serverdan "o'zgarish belgisi"
// olinadi. Belgi o'zgarsa — sahifalar o'z ma'lumotini o'zi qayta yuklaydi.
// Shu sababli yangi vazifa, izoh yoki e'lon uchun sahifani yangilash shart emas.
const INTERVAL = 10000;
const EMPTY = { rev: {}, badges: {} };

const Ctx = createContext({ ...EMPTY, sync: () => {} });
export const useLive = () => useContext(Ctx);

export function LiveProvider({ children }) {
  const { user } = useAuth();
  const [state, setState] = useState(EMPTY);
  const busy = useRef(false);

  const sync = useCallback(async () => {
    if (busy.current || document.hidden) return;
    busy.current = true;
    try { setState(await api.get('/dashboard/sync')); }
    catch { /* tarmoq uzilsa keyingi urinishda tiklanadi */ }
    finally { busy.current = false; }
  }, []);

  useEffect(() => {
    if (!user) { setState(EMPTY); return; }
    sync();
    const timer = setInterval(sync, INTERVAL);
    // Ilovaga qaytilganda darhol yangilaymiz (fon rejimida so'rov yubormaymiz)
    const wake = () => { if (!document.hidden) sync(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
  }, [user, sync]);

  return <Ctx.Provider value={{ ...state, sync }}>{children}</Ctx.Provider>;
}

// Ko'rsatilgan belgilar o'zgarganda fn() chaqiriladi (birinchi qiymatda emas).
// enabled = false bo'lsa (masalan, forma ochiq bo'lsa) yangilash to'xtatiladi.
export function useLiveRefresh(keys, fn, enabled = true) {
  const { rev } = useLive();
  const stamp = keys.map((k) => rev[k] || '').join('|');
  const seen = useRef(stamp);
  const cb = useRef(fn);
  cb.current = fn;

  useEffect(() => {
    // O'chirilgan paytdagi o'zgarish yo'qolmaydi — qayta yoqilganda darhol yuklanadi
    if (!enabled || stamp === seen.current) return;
    seen.current = stamp;
    cb.current();
  }, [stamp, enabled]);
}
