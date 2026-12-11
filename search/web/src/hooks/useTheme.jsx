/**
 * Kun / tun rejimi.
 *
 * Uchta tanlov bor: `light` · `dark` · `system`. Uchinchisi — sukutdagi:
 * operatsion tizim rejimini kuzatadi va foydalanuvchi kechqurun tizimni
 * tunga o'tkazsa, panel ham o'zi qorayadi.
 *
 * `data-theme` atributi HAR DOIM aniq qiymatda ('light' yoki 'dark')
 * bo'ladi — "system" hech qachon DOM'ga yozilmaydi. Shu tufayli CSS da
 * bitta tun bloki yetarli va `prefers-color-scheme` takrorlanmaydi.
 *
 * Boshlang'ich qiymat `index.html` dagi kichik skript tomonidan sahifa
 * chizilishidan oldin qo'yiladi, bu yerda esa faqat KEYINGI o'zgarishlar
 * boshqariladi — shuning uchun yangilashda oq chaqnash bo'lmaydi.
 */
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'narx-theme';
const MODES = ['light', 'dark', 'system'];

const prefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return MODES.includes(v) ? v : 'system';
  } catch { return 'system'; }         // localStorage yopiq (maxfiy oyna)
};

/** Tanlovni haqiqiy mavzuga aylantiradi. */
const resolve = (mode) => (mode === 'system' ? (prefersDark() ? 'dark' : 'light') : mode);

// Brauzer manzil qatori va tizim panelining rangi ham mavzuga ergashsin
const THEME_COLOR = { light: '#f7f8fb', dark: '#0f1018' };

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

const Ctx = createContext(null);

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState(read);
  const [theme, setTheme] = useState(() => resolve(read()));

  // Tanlov o'zgardi — DOM'ga yozamiz va eslab qolamiz
  useEffect(() => {
    const next = resolve(mode);
    setTheme(next);
    apply(next);
    try { localStorage.setItem(KEY, mode); } catch { /* yozib bo'lmasa ham ishlayveradi */ }
  }, [mode]);

  // "Tizim" tanlanganda OS rejimi o'zgarishini kuzatamiz
  useEffect(() => {
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { const next = prefersDark() ? 'dark' : 'light'; setTheme(next); apply(next); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  const value = useMemo(() => ({
    mode,                                  // foydalanuvchi tanlovi: light | dark | system
    theme,                                 // haqiqiy natija: light | dark
    setMode,
    // Tugma bosilganda navbat bilan: kun -> tun -> tizim -> kun
    cycle: () => setMode((m) => MODES[(MODES.indexOf(m) + 1) % MODES.length]),
  }), [mode, theme]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme faqat <ThemeProvider> ichida ishlaydi');
  return v;
}

export const THEME_MODES = MODES;
