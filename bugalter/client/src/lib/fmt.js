/** Pul — butun so'm, bo'shliq bilan: 1 250 000 */
export const fmt = (n) => {
  if (n === null || n === undefined || n === '') return '—';
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString('ru-RU').replace(/,/g, ' ').replace(/ /g, ' ');
};
export const som = (n) => (n === null || n === undefined ? '—' : `${fmt(n)} so‘m`);

/** Qisqa: 12,4 mln */
export const short = (n) => {
  const v = Number(n) || 0; const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(1).replace('.', ',')} mlrd`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',')} mln`;
  if (a >= 1e4) return `${Math.round(v / 1e3)} ming`;
  return fmt(v);
};

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const monthLabel = (p) => { const [y, m] = String(p).split('-'); return `${MONTHS[Number(m) - 1] || m} ${y}`; };
export const dateLabel = (d) => { if (!d) return '—'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}.${m}.${y}`; };
/**
 * Oylik kuni (vazifa bilan bir xil qoida): `p` oyining oyligi keyingi oyning
 * `day`-kunida beriladi. Oyda shuncha kun bo'lmasa — oyning oxirgi kuni.
 * "2026-10" + 5 → { date: "2026-11-05", label: "5-noyabr" }
 */
export const payday = (p, day = 5) => {
  const [y, m] = String(p).split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(y, m, Math.min(Math.max(Number(day) || 5, 1), last)));
  return { date: d.toISOString().slice(0, 10), label: `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]}` };
};
export const dtLabel =(d) => (d ? `${dateLabel(d)} ${String(d).slice(11, 16)}` : '—');

/** Toshkent kalendari bo'yicha bugun */
export const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
/** Hozirgi soat "HH:MM" — Toshkent vaqtida (`<input type="time">` uchun) */
export const nowTimeStr = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
export const thisPeriod = () => todayStr().slice(0, 7);
export const shiftPeriod = (p, n) => {
  const [y, m] = p.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const STATUS = {
  delivered: { label: 'Topshirildi', tone: 'emerald' }, in_transit: { label: 'Yo‘lda', tone: 'brand' },
  canceled: { label: 'Bekor', tone: 'rose' }, collecting: { label: 'Yig‘ilmoqda', tone: 'amber' },
};
export const DTYPE = { uzpost: 'UzPost', bts: 'BTS', tezkor: 'Tezkor' };
export const PAY = { cod: 'Naqd (COD)', click: 'Click' };
export const ROLE = { asoschi: 'Asoschi', buxgalter: 'Buxgalter', rahbar: 'Bo‘lim rahbari' };
