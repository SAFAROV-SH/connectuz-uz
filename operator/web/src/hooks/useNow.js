/**
 * Sekin yuradigan soat.
 *
 * ── NEGA KERAK ───────────────────────────────────────────────────
 *
 * Kartadagi "1 soat 12 daqiqadan keyin" yozuvi o'zi yangilanishi kerak.
 * Aks holda operator taxtani ertalab ochib qo'ysa, tushda ham o'sha
 * "1 soatdan keyin" yozuvini ko'rib turardi — ya'ni navbati allaqachon
 * kelgan mijozni sezmasdi.
 *
 * ── NEGA BITTA JOYDA ─────────────────────────────────────────────
 *
 * Har karta o'z taymerini yuritsa, ekranda 50 ta karta bo'lganda 50 ta
 * interval ishlab turardi va ularning har biri o'sha kartani alohida
 * qayta chizardi. Bu yerda esa bitta taymer bor, qiymat esa yuqoridan
 * pastga uzatiladi.
 *
 * Qadam — 30 soniya: kartada daqiqa ko'rsatiladi, ya'ni undan tez-tez
 * yangilashning ma'nosi yo'q.
 */
import { useEffect, useState } from 'react';

export function useNow(qadamMs = 30000) {
  const [hozir, setHozir] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setHozir(Date.now()), qadamMs);
    return () => clearInterval(t);
  }, [qadamMs]);

  return hozir;
}
