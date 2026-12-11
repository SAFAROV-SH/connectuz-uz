/**
 * BO'LIMLAR KESIMI: budjet, xarajat, to'langan pul, qarz va reja farqi (TZ 2).
 *
 * Bo'lim — operatsiyaning belgisi. Buyurtmaga bevosita tegishli xarajatlar
 * (tannarx, dostavka, komissiya, qadoq, soliq) bo'limlarga TAQSIMLANMAYDI —
 * ular alohida ko'rsatiladi va ikki marta ayirilmaydi. Tekshiruv:
 *   Σ bo'limlar + taqsimlanmagan = umumiy (operatsion) xarajat.
 */
import { Router } from 'express';
import { q, one, V } from '../lib/db.js';
import { wrap, bookkeeper, founderOnly, audit } from '../lib/auth.js';
import { rangeOf, okPeriod } from '../lib/time.js';
import { runSync } from '../lib/sync.js';
import { int } from '../lib/rules.js';

const r = Router();
const OP = "(l.account LIKE 'exp:%' AND l.account NOT IN ('exp:cogs','exp:packaging','exp:tax') AND l.account NOT LIKE 'exp:delivery:%' AND l.account NOT LIKE 'exp:commission:%')";

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const ccs = await q('SELECT * FROM cost_centers ORDER BY sort, name');
  const exp = await q(`SELECT l.department_id, SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE ${OP} AND e.accounting_date >= ? AND e.accounting_date < ? GROUP BY l.department_id`, [R.from, R.toExcl]);
  const byAcc = await q(`SELECT l.department_id, l.account, SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE ${OP} AND e.accounting_date >= ? AND e.accounting_date < ? GROUP BY l.department_id, l.account`, [R.from, R.toExcl]);
  // Qarz: bo'limga tegishli to'lanmagan majburiyat (oylik, boshqa xarajat) — davr oxiriga
  const debt = await q(`SELECT l.department_id, SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE (l.account LIKE 'ap:salary:%' OR l.account = 'ap:other') AND e.accounting_date < ? GROUP BY l.department_id`, [R.toExcl]);
  const apMove = await q(`SELECT l.department_id, SUM(CASE WHEN l.amount < 0 THEN -l.amount ELSE 0 END) cr, SUM(CASE WHEN l.amount > 0 THEN l.amount ELSE 0 END) dr
    FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE (l.account LIKE 'ap:salary:%' OR l.account = 'ap:other') AND e.accounting_date >= ? AND e.accounting_date < ? GROUP BY l.department_id`, [R.from, R.toExcl]);
  const budgets = R.period ? await q('SELECT cc_id, amount FROM cc_budgets WHERE period = ?', [R.period]) : [];
  const directRow = await one(`SELECT COALESCE(SUM(l.amount),0) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE l.account LIKE 'exp:%' AND NOT ${OP} AND e.accounting_date >= ? AND e.accounting_date < ?`, [R.from, R.toExcl]);

  const pick = (arr, id, k = 's') => int(arr.find((x) => (x.department_id ?? null) === id)?.[k]);
  const make = (id, name, extra = {}) => {
    const expense = pick(exp, id);
    const cr = pick(apMove, id, 'cr'); const dr = pick(apMove, id, 'dr');
    const paid = expense - cr + dr;   // darhol to'langan qism + davrda qarzdan to'langani
    const budget = id === null ? 0 : int(budgets.find((b) => b.cc_id === id)?.amount);
    return {
      id, name, ...extra, budget, expense, paid, debt: -pick(debt, id),
      diff: budget ? budget - expense : null,
      accounts: byAcc.filter((x) => (x.department_id ?? null) === id).map((x) => ({ account: x.account, amount: int(x.s) })),
    };
  };
  let rows = ccs.map((c) => make(c.id, c.name, { active: !!c.active }));
  let unallocated = make(null, 'Taqsimlanmagan');
  const total = exp.reduce((s, x) => s + int(x.s), 0);
  if (req.user.role === 'rahbar') {
    rows = rows.filter((x) => req.user.ccs.includes(x.id));
    unallocated = null;
  }
  const sumRows = rows.reduce((s, x) => s + x.expense, 0) + (unallocated?.expense || 0);
  const map = await q(`SELECT d.id, d.name, m.cc_id FROM ${V('departments')} d LEFT JOIN cc_vazifa_map m ON m.vazifa_department_id = d.id ORDER BY d.name`);
  res.json({
    range: R, rows, unallocated, total, direct: int(directRow.s),
    check: req.user.role === 'rahbar' ? null : { sum: sumRows, total, ok: sumRows === total },
    vazifaMap: req.user.role === 'rahbar' ? [] : map,
  });
}));

r.put('/:id/budget', bookkeeper, wrap(async (req, res) => {
  const p = okPeriod(req.body?.period);
  const amount = Math.max(0, Math.round(Number(req.body?.amount) || 0));
  await q('INSERT INTO cc_budgets (cc_id, period, amount) VALUES (?,?,?) ON DUPLICATE KEY UPDATE amount = VALUES(amount)', [Number(req.params.id), p, amount]);
  await audit(req.user, 'budjet', `${req.params.id}:${p}`, { amount });
  res.json({ ok: true });
}));

r.post('/', founderOnly, wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 120);
  if (!name) return res.status(400).json({ error: 'Nomini kiriting' });
  const rs = await q('INSERT INTO cost_centers (name, sort) VALUES (?, (SELECT x.m FROM (SELECT COALESCE(MAX(sort),0)+1 m FROM cost_centers) x))', [name]);
  res.status(201).json({ id: rs.insertId });
}));

r.put('/:id', founderOnly, wrap(async (req, res) => {
  const b = req.body || {};
  await q('UPDATE cost_centers SET name = COALESCE(?, name), active = COALESCE(?, active) WHERE id = ?',
    [b.name ? String(b.name).slice(0, 120) : null, b.active === undefined ? null : (b.active ? 1 : 0), Number(req.params.id)]);
  res.json({ ok: true });
}));

/** Vazifa bo'limi → jamoa bo'limi (xodim oyligi va bo'lim rahbari ruxsati shu orqali) */
r.put('/map/:vazifaDeptId', bookkeeper, wrap(async (req, res) => {
  const d = Number(req.params.vazifaDeptId);
  const cc = req.body?.cc_id ? Number(req.body.cc_id) : null;
  if (cc) await q('INSERT INTO cc_vazifa_map (vazifa_department_id, cc_id) VALUES (?,?) ON DUPLICATE KEY UPDATE cc_id = VALUES(cc_id)', [d, cc]);
  else await q('DELETE FROM cc_vazifa_map WHERE vazifa_department_id = ?', [d]);
  await audit(req.user, 'bolim_xarita', String(d), { cc });
  runSync({ mongo: false, reason: 'bo‘lim xaritasi' }).catch(() => {});
  res.json({ ok: true });
}));

export default r;
