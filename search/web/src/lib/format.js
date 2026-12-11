// Raqam va matn formatlash. Bir joyda turgani uchun butun interfeysda
// pul bir xil ko'rinadi (ru-RU guruhlash: 1 234 567).

const nf = new Intl.NumberFormat('ru-RU');

export const num = (n) => (n == null || !Number.isFinite(Number(n)) ? '—' : nf.format(Math.round(n)));
export const sum = (n) => (n == null || !Number.isFinite(Number(n)) ? '—' : `${nf.format(Math.round(n))} so'm`);
export const usd = (n) => `$${Number(n).toFixed(2)}`;
export const pct = (n, digits = 1) => `${Number(n).toFixed(digits)}%`;

/** "2 kun 4 soat" ko'rinishidagi ishlash vaqti. */
export function uptime(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return `${d} kun ${h} soat`;
  if (h) return `${h} soat ${m} daq`;
  return `${m} daqiqa`;
}

export function dateTime(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/* ── Toshkent vaqti ───────────────────────────────────────────────
   `getter` bazasidagi sanalar UTC da saqlanadi va serverdan ISO
   ko'rinishida keladi. Ular ATAYLAB brauzer zonasida emas, aynan
   Toshkent zonasida ko'rsatiladi: raqamlar O'zbekistondagi trafikka
   tegishli, panelni esa boshqa zonadan ham ochish mumkin. `getter/stat.php`
   ham aynan shunday qiladi, ya'ni ikkala sahifa bir xil vaqt ko'rsatadi. */
export const TZ = 'Asia/Tashkent';

/** "09.09.2026 16:07" — Toshkent vaqtida. */
export function tzTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('ru-RU', {
    timeZone: TZ,
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

/** "5 daqiqa oldin" ko'rinishidagi nisbiy vaqt (zonaga bog'liq emas). */
export function agoText(iso) {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'hozirgina';
  if (s < 3600) return `${Math.floor(s / 60)} daqiqa oldin`;
  if (s < 86400) return `${Math.floor(s / 3600)} soat oldin`;
  if (s < 2592000) return `${Math.floor(s / 86400)} kun oldin`;
  return `${Math.floor(s / 2592000)} oy oldin`;
}

export const MARKETS = {
  uzum:   { name: 'Uzum Market',   short: 'Uzum',   color: '#7000ff' },
  yandex: { name: 'Yandex Market', short: 'Yandex', color: '#fc3f1d' },
  asaxiy: { name: 'Asaxiy',        short: 'Asaxiy', color: '#f39200' },
};
