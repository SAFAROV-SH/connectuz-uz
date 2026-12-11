/**
 * XARAJATLAR: kategoriya, jamoa bo'limi, hisob davri, hujjat, hisoblangan va
 * to'langan summa (TZ 2).
 *
 * Chiqim yozuvi vazifa'dagi "Chiqimlar" bilan BITTA jadvalda (vazifa.expenses):
 * qayerda kiritilsa ham ikkala joyda ko'rinadi va bir raqam ikki marta
 * kiritilmaydi. Buxgalteriyaga xos maydonlar (bo'lim, hisob davri, to'langan
 * qism, hujjat, qaysi hisobdan) — expense_meta da.
 */
import { Router } from 'express';
import { q, one, tx, V } from '../lib/db.js';
import { wrap, bookkeeper, audit } from '../lib/auth.js';
import { rangeOf, okDate, okPeriod } from '../lib/time.js';
import { postExpense } from '../lib/immediate.js';
import { refreshIssues } from '../lib/sync.js';
import { closedPeriods } from '../lib/ledger.js';
import { int } from '../lib/rules.js';

const r = Router();
const PERIOD = "COALESCE(m.accounting_period, DATE_FORMAT(x.spend_date, '%Y-%m'))";

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const rows = await q(`SELECT x.id, x.category_id, x.amount, x.note, x.spend_date, x.created_at, c.name category, c.color,
      m.department_id, cc.name department, m.account_id, a.name account_name, m.accounting_period, m.paid_amount, m.document,
      u.full_name author, ${PERIOD} AS period
    FROM ${V('expenses')} x
    LEFT JOIN ${V('expense_categories')} c ON c.id = x.category_id
    LEFT JOIN ${V('users')} u ON u.id = x.admin_id
    LEFT JOIN expense_meta m ON m.expense_id = x.id
    LEFT JOIN cost_centers cc ON cc.id = m.department_id
    LEFT JOIN accounts a ON a.id = m.account_id
    WHERE ${R.period ? `${PERIOD} = ?` : 'x.spend_date >= ? AND x.spend_date < ?'}
    ORDER BY x.spend_date DESC, x.id DESC`, R.period ? [R.period] : [R.from, R.toExcl]);
  const list = rows.map((x) => {
    const paid = x.paid_amount === null ? int(x.amount) : Math.min(int(x.amount), int(x.paid_amount));
    return { ...x, amount: int(x.amount), paid, unpaid: int(x.amount) - paid };
  });
  const byCat = {}; const byDept = {};
  for (const x of list) {
    const c = byCat[x.category_id || 0] = byCat[x.category_id || 0] || { id: x.category_id, name: x.category || 'Kategoriyasiz', color: x.color, amount: 0, n: 0 };
    c.amount += x.amount; c.n += 1;
    const d = byDept[x.department_id || 0] = byDept[x.department_id || 0] || { id: x.department_id, name: x.department || 'Taqsimlanmagan', amount: 0, n: 0 };
    d.amount += x.amount; d.n += 1;
  }
  const total = list.reduce((s, x) => s + x.amount, 0);
  const paid = list.reduce((s, x) => s + x.paid, 0);
  res.json({
    range: R, rows: list, total, paid, unpaid: total - paid,
    byCategory: Object.values(byCat).sort((a, b) => b.amount - a.amount),
    byDepartment: Object.values(byDept).sort((a, b) => b.amount - a.amount),
    noAccount: list.filter((x) => !x.account_id).length,
  });
}));

function clean(b) {
  const amount = Math.round(Number(b.amount));
  const paid = b.paid_amount === '' || b.paid_amount === null || b.paid_amount === undefined ? null : Math.max(0, Math.round(Number(b.paid_amount)));
  return {
    amount, paid: paid === null ? null : Math.min(paid, amount),
    category_id: b.category_id ? Number(b.category_id) : null,
    department_id: b.department_id ? Number(b.department_id) : null,
    account_id: b.account_id ? Number(b.account_id) : null,
    period: b.accounting_period ? okPeriod(b.accounting_period) : null,
    date: okDate(b.spend_date || b.date),
    note: String(b.note || '').trim().slice(0, 255),
    document: String(b.document || '').trim().slice(0, 255),
  };
}

async function validate(c, res) {
  if (!Number.isFinite(c.amount) || c.amount <= 0) { res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' }); return false; }
  if (c.category_id && !(await one(`SELECT id FROM ${V('expense_categories')} WHERE id = ?`, [c.category_id]))) { res.status(400).json({ error: 'Kategoriya topilmadi' }); return false; }
  if (c.paid !== 0 && !c.account_id) { res.status(400).json({ error: 'Qaysi hisobdan to‘langanini tanlang' }); return false; }
  const closed = await closedPeriods();
  if (closed.has(c.date.slice(0, 7)) || (c.period && closed.has(c.period))) { res.status(400).json({ error: 'Sana yoki hisob davri yopiq' }); return false; }
  return true;
}

r.post('/', bookkeeper, wrap(async (req, res) => {
  const c = clean(req.body || {});
  if (!(await validate(c, res))) return;
  const id = await tx(async (conn) => {
    const [rs] = await conn.query(`INSERT INTO ${V('expenses')} (category_id, admin_id, amount, note, spend_date) VALUES (?,?,?,?,?)`,
      [c.category_id, req.user.id, c.amount, c.note, c.date]);
    await conn.query('INSERT INTO expense_meta (expense_id, department_id, account_id, accounting_period, paid_amount, document) VALUES (?,?,?,?,?,?)',
      [rs.insertId, c.department_id, c.account_id, c.period, c.paid, c.document]);
    await postExpense(conn, rs.insertId, req.user);
    return rs.insertId;
  });
  await audit(req.user, 'xarajat', String(id), req.body);
  res.status(201).json({ ok: true, id });
}));

r.put('/:id', bookkeeper, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one(`SELECT * FROM ${V('expenses')} WHERE id = ?`, [id]);
  if (!cur) return res.status(404).json({ error: 'Xarajat topilmadi' });
  // Faqat yuborilgan maydonlar o'zgaradi — qolgani (bo'lim, davr, hujjat) joyida qoladi
  const meta = await one('SELECT department_id, account_id, accounting_period, paid_amount, document FROM expense_meta WHERE expense_id = ?', [id]) || {};
  const c = clean({ ...cur, ...meta, ...req.body, spend_date: req.body?.spend_date || String(cur.spend_date).slice(0, 10) });
  if (!(await validate(c, res))) return;
  await tx(async (conn) => {
    await conn.query(`UPDATE ${V('expenses')} SET category_id = ?, amount = ?, note = ?, spend_date = ? WHERE id = ?`,
      [c.category_id, c.amount, c.note, c.date, id]);
    await conn.query(`INSERT INTO expense_meta (expense_id, department_id, account_id, accounting_period, paid_amount, document) VALUES (?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE department_id = VALUES(department_id), account_id = VALUES(account_id), accounting_period = VALUES(accounting_period),
        paid_amount = VALUES(paid_amount), document = VALUES(document)`,
    [id, c.department_id, c.account_id, c.period, c.paid, c.document]);
    await postExpense(conn, id, req.user);
  });
  await audit(req.user, 'xarajat_tahrir', String(id), req.body);
  refreshIssues().catch(() => {});
  res.json({ ok: true });
}));

/** O'chirish — vazifa yozuvi o'chadi, jurnalda esa teskari yozuv qoladi (tarix yo'qolmaydi) */
r.delete('/:id', bookkeeper, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one(`SELECT * FROM ${V('expenses')} WHERE id = ?`, [id]);
  if (!cur) return res.status(404).json({ error: 'Xarajat topilmadi' });
  if ((await closedPeriods()).has(String(cur.spend_date).slice(0, 7))) return res.status(400).json({ error: 'Yopiq davr yozuvi — o‘chirib bo‘lmaydi' });
  await tx(async (conn) => {
    await conn.query(`DELETE FROM ${V('expenses')} WHERE id = ?`, [id]);
    await postExpense(conn, id, req.user);
  });
  await audit(req.user, 'xarajat_ochirildi', String(id), cur);
  res.json({ ok: true });
}));

r.post('/categories', bookkeeper, wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!name) return res.status(400).json({ error: 'Nomini kiriting' });
  const ex = await one(`SELECT id FROM ${V('expense_categories')} WHERE name = ?`, [name]);
  if (ex) return res.json({ id: ex.id, name });
  const rs = await q(`INSERT INTO ${V('expense_categories')} (name, color) VALUES (?, 'brand')`, [name]);
  res.status(201).json({ id: rs.insertId, name });
}));

export default r;
