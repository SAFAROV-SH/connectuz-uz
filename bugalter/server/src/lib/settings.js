/** Sozlamalar: bazadagi qiymatlar + sukut (rules.js). Qisqa keshlanadi. */
import { q } from './db.js';
import { mergeSettings } from './rules.js';

let cache = null;
let at = 0;

// `v` — JSON ustun: mysql2 uni allaqachon parse qiladi, JSON satr ("none") esa
// oddiy satr bo'lib keladi. Faqat eski matn ko'rinishidagi qiymat qayta parse qilinadi.
const parseV = (v) => {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return v; }
};

export async function getSettings(runner) {
  if (cache && Date.now() - at < 10000 && !runner) return cache;
  const rows = await q('SELECT k, v FROM settings', [], runner);
  const stored = Object.fromEntries(rows.map((r) => [r.k, parseV(r.v)]));
  cache = mergeSettings(stored);
  at = Date.now();
  return cache;
}

export async function saveSetting(k, v, userId) {
  await q('INSERT INTO settings (k, v, updated_by) VALUES (?,?,?) ON DUPLICATE KEY UPDATE v = VALUES(v), updated_by = VALUES(updated_by)',
    [k, JSON.stringify(v), userId || null]);
  cache = null;
}
