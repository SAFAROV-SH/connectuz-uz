// Yetkazib beruvchilar bo'limining umumiy qismlari — sahifa ham, oyna ham ishlatadi.
import { num } from './format.js';

export const STATUS = {
  active:   { label: 'Faol',         tone: 'ok' },
  paused:   { label: "To'xtatilgan", tone: 'warn' },
  archived: { label: 'Arxiv',        tone: 'mut' },
};

/** Qisqa pul: 25,9 mlrd / 7,2 mln — KPI kartasiga sig'sin. */
export const short = (n) => {
  if (!n) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace('.', ',')} mlrd`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',')} mln`;
  return num(n);
};
