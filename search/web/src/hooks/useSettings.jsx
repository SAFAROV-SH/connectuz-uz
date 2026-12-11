/**
 * Sozlamalar konteksti.
 *
 * Dollar kursi kalkulyator hisobiga ham, yon paneldagi ko'rsatkichga ham
 * kerak. Serverdan bir marta olinadi va butun ilova shu yagona nusxadan
 * foydalanadi — kurs o'zgarganda hamma joy bir vaqtda yangilanadi.
 */
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import * as api from '../lib/api.js';

// Server javob bermaguncha ishlatiladigan zaxira qiymatlar —
// src/settings.js dagi DEFAULTS bilan bir xil bo'lishi kerak.
const DEFAULTS = {
  usdRate: 12140, soliq: 1, click: 2, pochtaEcom: 2.5, pochta: 5000, qadoq: 3000, updatedAt: null,
};

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);
  // Server javob bermasa ham kalkulyator ishlashi kerak — sukutdagi kurs
  // bilan davom etamiz va buni interfeysda ochiq aytamiz.
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getSettings()
      .then((s) => { if (alive) { setSettings(s); setOffline(false); } })
      .catch(() => { if (alive) setOffline(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const save = useCallback(async (patch) => {
    const s = await api.saveSettings(patch);
    setSettings(s); setOffline(false);
    return s;
  }, []);

  const reset = useCallback(async () => {
    const s = await api.resetSettings();
    setSettings(s); setOffline(false);
    return s;
  }, []);

  return <Ctx.Provider value={{ settings, loading, offline, save, reset }}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings faqat <SettingsProvider> ichida ishlaydi');
  return v;
}
