import clsx from 'clsx';

export const cn = clsx;

/**
 * Summani valyutasi bilan ko'rsatish.
 *
 *   money(1234.5)          → "$1 234.50"
 *   money(1234500, 'UZS')  → "1 234 500 so‘m"
 *
 * Valyuta har bir yozuvda alohida saqlanadi (`products.currency`) —
 * aksessuarlarning bir qismi so'mda sotiladi. Ko'rsatilmasa USD deb olinadi,
 * shuning uchun eski chaqiruvlar o'zgarishsiz ishlayveradi.
 */
export const money = (v, currency = 'USD') => {
  const n = Number(v ?? 0);
  if (currency === 'UZS') {
    return `${n.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} so‘m`;
  }
  return `$${n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** Valyuta belgisi — narx maydonlarining yorlig'i uchun */
export const CURRENCIES = ['USD', 'UZS'];

/** Katta summalarni qisqartirib ko'rsatish: 12500 → "$12.5K" */
export const moneyShort = (v) => {
  const n = Number(v ?? 0);
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
};

export const num = (v) => Number(v ?? 0).toLocaleString('ru-RU');

/** "2026-08-09 14:30:00" → "09.08.2026 14:30" */
export function fmtDate(value, withTime = true) {
  if (!value) return '—';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(value);
  const p = (n) => String(n).padStart(2, '0');
  const date = `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
  return withTime ? `${date} ${p(d.getHours())}:${p(d.getMinutes())}` : date;
}

/** Sekundlarni "12s 30d" ko'rinishida — zalog taymeri uchun */
export function fmtDuration(seconds) {
  const s = Math.abs(Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}k ${h % 24}s`;
  if (h > 0) return `${h}s ${m}d`;
  return `${m}d`;
}

/** Status → rang klasslari. Bitta joyda saqlanadi, butun ilovada bir xil ko'rinadi. */
const STATUS_STYLES = {
  Sotuvda: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  'Band qilingan': 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  Sotildi: 'bg-brand-500/12 text-brand-600 dark:text-brand-400',
  'Bekor qilindi': 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  Kutilmoqda: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  Yakunlandi: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  Faol: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  Nofaol: 'bg-slate-500/12 text-slate-500 dark:text-slate-400',
  SuperAdmin: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
  Admin: 'bg-brand-500/12 text-brand-600 dark:text-brand-400',
  Manager: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
  Hamkor: 'bg-brand-500/12 text-brand-600 dark:text-brand-400',
};

/**
 * Tizimdagi rollar. Bazada qisqa kalit saqlanadi, ekranda esa to'liq nomi
 * ko'rinadi — ikkalasi shu yerda bog'lanadi.
 */
export const ROLE_LABELS = {
  SuperAdmin: 'Super Admin',
  Admin: 'Admin',
  Manager: 'Sotuv menejeri',
  Hamkor: 'Hamkor',
};
export const roleLabel = (role) => ROLE_LABELS[role] ?? role ?? '—';
export const statusClass = (s) => STATUS_STYLES[s] ?? 'bg-slate-500/12 text-slate-500 dark:text-slate-400';

/** Nomdan barqaror rang hosil qilish (avatarlar uchun) */
export function colorFromString(str = '') {
  const palette = ['#00aaff', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#84cc16'];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length];
}

/**
 * Standart qiymat faqat `undefined` da ishlaydi, baza esa NULL qaytaradi —
 * shuning uchun qiymatni o'zimiz satrga aylantiramiz (o'chirilgan hamkor yoki
 * xodim nomi null bo'lganda kartochka qulab tushmasligi kerak).
 */
export const initials = (name) =>
  String(name ?? '').trim().split(/\s+/).slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

/** Qidiruv maydonlari uchun debounce */
export function debounce(fn, ms = 350) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
