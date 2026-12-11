/**
 * Vaqt — TZ 7-bo'lim: "Vaqtlar UTC'da saqlanadi, foydalanuvchiga Asia/Tashkent'da
 * ko'rsatiladi". Mongo sanalari UTC Date; MySQL'dagi hisob sanalari (DATE) esa
 * Toshkent kalendaridagi kun. O'girish faqat shu fayl orqali.
 */
import './env.js';

export const TZ = process.env.APP_TZ || 'Asia/Tashkent';
export const TZ_OFFSET = process.env.DB_TZ || '+05:00';

const parts = (d) => {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  return Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
};

/** Date | ISO | ms → Toshkentdagi "YYYY-MM-DD" (null — null) */
export const dayOf = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(typeof v === 'number' ? v : String(v));
  if (Number.isNaN(d.getTime())) return null;
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}`;
};

export const today = () => dayOf(new Date());
export const period = (d = today()) => String(d).slice(0, 7);

export const okPeriod = (p) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(p || '')) ? String(p) : period());
export const okDate = (d, fallback = today()) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d) : fallback);

/** "HH:MM" — noto'g'ri yoki bo'sh bo'lsa null (vazifa.courier_entries.entry_time) */
export const okTime = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || '')) ? String(t) : null);

export const shiftPeriod = (p, n = 1) => {
  const [y, m] = String(p).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const shiftDate = (d, n = 1) => {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return t.toISOString().slice(0, 10);
};

/** "2026-09" → "2026-09-30" */
export const lastDayOf = (p) => shiftDate(`${shiftPeriod(p, 1)}-01`, -1);

/** Davr oralig'i [boshi, keyingi oy boshi) — indeks ishlashi uchun */
export const monthRange = (p) => [`${p}-01`, `${shiftPeriod(p, 1)}-01`];

/**
 * Hisobot oralig'i: `from`/`to` (YYYY-MM-DD, ikkalasi ham kiradi) yoki `period`.
 * Qaytaradi: { from, to, toExcl, label }
 */
export const rangeOf = (query = {}) => {
  const f = okDate(query.from, null);
  const t = okDate(query.to, null);
  if (f && t && f <= t) return { from: f, to: t, toExcl: shiftDate(t, 1), label: `${f} — ${t}`, period: null };
  const p = okPeriod(query.period);
  return { from: `${p}-01`, to: lastDayOf(p), toExcl: `${shiftPeriod(p, 1)}-01`, label: p, period: p };
};
