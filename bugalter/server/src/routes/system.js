/**
 * Tizim: ma'lumotnomalar (formalar uchun), sinxronlash, "Tekshirish kerak",
 * hisob davrlari va sozlamalar.
 */
import { Router } from 'express';
import { q, one, V } from '../lib/db.js';
import { wrap, bookkeeper, founderOnly, audit } from '../lib/auth.js';
import { runSync } from '../lib/sync.js';
import { getSettings, saveSetting } from '../lib/settings.js';
import { DEFAULT_SETTINGS } from '../lib/rules.js';
import { mongoState } from '../lib/mongo.js';
import { okPeriod, period as periodNow, monthRange, shiftPeriod } from '../lib/time.js';

const r = Router();

r.get('/meta', wrap(async (req, res) => {
  const [accounts, ccs, staff, partners, cats, couriers, sync, issues] = await Promise.all([
    q('SELECT id, name, type, active FROM accounts ORDER BY active DESC, type, name'),
    q('SELECT id, name, sort, active FROM cost_centers ORDER BY sort, name'),
    q(`SELECT id, full_name, role, status FROM ${V('users')} WHERE status <> 'nofaol' ORDER BY full_name`),
    q(`SELECT id, name, color FROM ${V('partners')} ORDER BY name`),
    q(`SELECT id, name, color FROM ${V('expense_categories')} ORDER BY name`),
    q(`SELECT DISTINCT u.id, u.full_name FROM ${V('users')} u JOIN ${V('user_departments')} ud ON ud.user_id = u.id
       JOIN ${V('departments')} d ON d.id = ud.department_id WHERE d.courier = 1 ORDER BY u.full_name`),
    q('SELECT * FROM sync_state'),
    one('SELECT COUNT(*) n FROM sync_issues'),
  ]);
  res.json({ accounts, ccs, staff, partners, cats, couriers, sync, issues: Number(issues?.n) || 0, mongo: mongoState, settings: await getSettings() });
}));

/** POST /api/sync — hozir sinxronlash */
r.post('/sync', bookkeeper, wrap(async (req, res) => {
  const s = await runSync({ reason: `qo‘lda: ${req.user.full_name}` });
  res.json(s);
}));

r.get('/issues', wrap(async (req, res) => {
  const kind = req.query.kind ? String(req.query.kind) : null;
  const rows = await q(`SELECT * FROM sync_issues ${kind ? 'WHERE kind = ?' : ''} ORDER BY kind, last_seen DESC LIMIT 2000`, kind ? [kind] : []);
  const counts = await q('SELECT kind, COUNT(*) n FROM sync_issues GROUP BY kind');
  res.json({ rows: rows.map((x) => ({ ...x, data: typeof x.data === 'string' ? JSON.parse(x.data) : x.data })), counts });
}));

/* ————— Hisob davrlari ————— */

/** Davr to'liqligi: yetishmayotgan tannarx/API va aniqlanmagan hisoblar soni */
export async function completeness(p) {
  const [a, b] = monthRange(p);
  const rows = await q(`SELECT kind, COUNT(*) n FROM sync_issues
    WHERE kind IN ('tannarx_yoq','tannarx_taxminiy','dostavka_kutilmoqda','hisob_korsatilmagan','yopiq_davr','kuryer_boglanmagan')
      AND (JSON_UNQUOTE(JSON_EXTRACT(data,'$.day')) IS NULL OR (JSON_UNQUOTE(JSON_EXTRACT(data,'$.day')) >= ? AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.day')) < ?))
    GROUP BY kind`, [a, b]);
  const m = Object.fromEntries(rows.map((x) => [x.kind, Number(x.n)]));
  const missing = (m.tannarx_yoq || 0) + (m.tannarx_taxminiy || 0) + (m.dostavka_kutilmoqda || 0)
    + (m.hisob_korsatilmagan || 0) + (m.yopiq_davr || 0);
  return { ...m, missing };
}

r.get('/periods', wrap(async (req, res) => {
  const rows = await q('SELECT * FROM periods ORDER BY period DESC');
  const list = [];
  const have = new Map(rows.map((x) => [x.period, x]));
  const first = (await one('SELECT MIN(accounting_date) d FROM ledger_entries'))?.d;
  const start = first ? String(first).slice(0, 7) : periodNow();
  for (let p = periodNow(); p >= start && list.length < 36; p = shiftPeriod(p, -1)) {
    list.push({ period: p, status: have.get(p)?.status || 'ochiq', ...(have.get(p) || {}), completeness: await completeness(p) });
  }
  res.json(list);
}));

r.post('/periods/:p/close', founderOnly, wrap(async (req, res) => {
  const p = okPeriod(req.params.p);
  if (p >= periodNow()) return res.status(400).json({ error: 'Joriy yoki kelgusi oyni yopib bo‘lmaydi' });
  const c = await completeness(p);
  if (c.missing && !req.body?.force) {
    return res.status(400).json({ error: `Davr to‘liq emas: ${c.missing} ta yetishmayotgan yozuv. Avval "Tekshirish kerak" ro‘yxatini yoping`, completeness: c });
  }
  await q(`INSERT INTO periods (period, status, closed_by, closed_by_name, closed_at, note) VALUES (?, 'yopiq', ?, ?, NOW(), ?)
    ON DUPLICATE KEY UPDATE status = 'yopiq', closed_by = VALUES(closed_by), closed_by_name = VALUES(closed_by_name), closed_at = NOW(), note = VALUES(note)`,
  [p, req.user.id, req.user.full_name, String(req.body?.note || '').slice(0, 255)]);
  await audit(req.user, 'davr_yopildi', p, c);
  res.json({ ok: true });
}));

r.post('/periods/:p/open', founderOnly, wrap(async (req, res) => {
  const p = okPeriod(req.params.p);
  await q("UPDATE periods SET status = 'ochiq' WHERE period = ?", [p]);
  await audit(req.user, 'davr_ochildi', p, { note: req.body?.note || '' });
  res.json({ ok: true });
}));

/* ————— Sozlamalar ————— */

r.get('/settings', wrap(async (req, res) => res.json({ settings: await getSettings(), defaults: DEFAULT_SETTINGS })));

const KEYS = Object.keys(DEFAULT_SETTINGS);
r.put('/settings', founderOnly, wrap(async (req, res) => {
  const body = req.body || {};
  for (const k of Object.keys(body)) {
    if (!KEYS.includes(k)) continue;
    await saveSetting(k, body[k], req.user.id);
  }
  await audit(req.user, 'sozlama', '', body);
  // Stavka yoki tarif o'zgarsa buyurtma natijalari qayta hisoblanadi (yangi versiya)
  runSync({ mongo: false, reason: 'sozlama o‘zgardi' }).catch((e) => console.error('[sync]', e.message));
  res.json({ settings: await getSettings() });
}));

export default r;
