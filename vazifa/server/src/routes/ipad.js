/**
 * iPad do'koni — API (Buxgalteriya → iPad).
 *
 * KIM NIMA QILADI (chegara `server/src/lib/perm.js` da):
 *   buxgalter (admin va moliya bo'limi) — hammasini ko'radi, istalgan yozuvni
 *       to'g'irlaydi va o'chiradi;
 *   sotuvchi (iPad bo'limi a'zosi) — savdo, xarajat va kassa harakatini
 *       kiritadi, faqat O'ZI kiritganini tahrirlaydi.
 *
 * Uch xil yozuv bor va ularning har biri o'z jadvalida:
 *   ipad_sales    — sotilgan qurilma (olingan narx + to'lovlar);
 *   ipad_expenses — do'kon xarajati (ijara, yo'l kira, reklama, obed…);
 *   ipad_cash     — kassaga qo'yilgan / kassadan olib ketilgan pul.
 * Foyda, marja va kassa qoldig'i hech qayerda saqlanmaydi — `lib/ipad.js`.
 */

import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, ipadOnly, wrap } from '../lib/auth.js';
import { canIpadAdmin } from '../lib/perm.js';
import {
  okDate, okPeriod, monthRange, today, shiftDate, lastDayOf, period as currentPeriod,
} from '../lib/time.js';
import {
  METHODS, EXPENSE_KINDS, okMethod, okCategory, okCashKind, okHolat, okAmount, clip,
  PRICE, PROFIT, saleView, cashBalance, cashDay,
} from '../lib/ipad.js';

const r = Router();
r.use(auth, ipadOnly);

const num = (v) => Number(v) || 0;

/** Yozuvni tahrirlash/o'chirish: buxgalter — hammasini, sotuvchi — o'zi kiritganini */
const canEdit = (u, row) => canIpadAdmin(u) || Number(row?.created_by) === Number(u.id);

const SALE_SELECT = `
  SELECT s.*, a.full_name AS author_name
    FROM ipad_sales s LEFT JOIN users a ON a.id = s.created_by`;
const EXPENSE_SELECT = `
  SELECT e.*, a.full_name AS author_name
    FROM ipad_expenses e LEFT JOIN users a ON a.id = e.created_by`;
const CASH_SELECT = `
  SELECT c.*, a.full_name AS author_name
    FROM ipad_cash c LEFT JOIN users a ON a.id = c.created_by`;

const withEdit = (u) => (row) => ({
  ...row,
  ...('amount' in row ? { amount: num(row.amount) } : {}),
  can_edit: canEdit(u, row),
});

/* ————————————————— Savdo ————————————————— */

/**
 * Formadan savdo. To'lovlar uch cho'ntakka bo'linadi; sotilgan narx shulardan
 * chiqadi. Olingan narx sotilgandan katta bo'lishi MUMKIN (zarariga sotish),
 * shuning uchun bu taqiqlanmaydi — sof foyda manfiy bo'lib ko'rinadi.
 */
const cleanSale = (b) => ({
  model: clip(b.model, 120),
  storage: clip(b.storage, 30),
  color: clip(b.color, 40),
  serial: clip(b.serial, 64),
  holat: okHolat(b.holat),
  buy_price: okAmount(b.buy_price),
  pay_naqd: okAmount(b.pay_naqd),
  pay_karta: okAmount(b.pay_karta),
  pay_otkazma: okAmount(b.pay_otkazma),
  customer: clip(b.customer, 120),
  phone: clip(b.phone, 40),
  note: clip(b.note, 255),
  sale_date: okDate(b.sale_date),
});

const checkSale = (s) => {
  if (!s.model) return 'Model nomini kiriting (masalan: iPad Air 11 M2)';
  if (s.pay_naqd + s.pay_karta + s.pay_otkazma <= 0) return 'Sotilgan narxni kiriting';
  if (s.buy_price <= 0) return 'Olingan (tan) narxni kiriting — usiz foyda hisoblanmaydi';
  return null;
};

const SALE_COLS = ['model', 'storage', 'color', 'serial', 'holat', 'buy_price',
  'pay_naqd', 'pay_karta', 'pay_otkazma', 'customer', 'phone', 'note', 'sale_date'];

const saleById = async (id) => {
  const row = await one(`${SALE_SELECT} WHERE s.id = ?`, [id]);
  return row ? saleView(row) : null;
};

r.post('/sales', wrap(async (req, res) => {
  const s = cleanSale(req.body || {});
  const err = checkSale(s);
  if (err) return res.status(400).json({ error: err });
  const rs = await q(
    `INSERT INTO ipad_sales (${SALE_COLS.join(', ')}, created_by) VALUES (${SALE_COLS.map(() => '?').join(',')}, ?)`,
    [...SALE_COLS.map((k) => s[k]), req.user.id]);
  res.status(201).json(withEdit(req.user)(await saleById(rs.insertId)));
}));

r.put('/sales/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_sales WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Savdo topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan savdoni o‘zgartira olasiz' });
  const s = cleanSale({ ...cur, sale_date: String(cur.sale_date).slice(0, 10), ...req.body });
  const err = checkSale(s);
  if (err) return res.status(400).json({ error: err });
  await q(`UPDATE ipad_sales SET ${SALE_COLS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
    [...SALE_COLS.map((k) => s[k]), cur.id]);
  res.json(withEdit(req.user)(await saleById(cur.id)));
}));

r.delete('/sales/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_sales WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Savdo topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan savdoni o‘chira olasiz' });
  await q('DELETE FROM ipad_sales WHERE id = ?', [cur.id]);
  res.json({ ok: true });
}));

/* ————————————————— Xarajatlar ————————————————— */

const cleanExpense = (b) => ({
  category: okCategory(b.category),
  method: okMethod(b.method),
  amount: okAmount(b.amount),
  note: clip(b.note, 255),
  spend_date: okDate(b.spend_date),
});

const checkExpense = (e) => {
  if (e.amount <= 0) return 'Summani kiriting';
  if (e.category === 'boshqa' && !e.note) return '«Boshqa» xarajatda pul nimaga ketganini izohda yozing';
  return null;
};

r.post('/expenses', wrap(async (req, res) => {
  const e = cleanExpense(req.body || {});
  const err = checkExpense(e);
  if (err) return res.status(400).json({ error: err });
  const rs = await q(
    'INSERT INTO ipad_expenses (category, method, amount, note, spend_date, created_by) VALUES (?,?,?,?,?,?)',
    [e.category, e.method, e.amount, e.note, e.spend_date, req.user.id]);
  res.status(201).json(withEdit(req.user)(await one(`${EXPENSE_SELECT} WHERE e.id = ?`, [rs.insertId])));
}));

r.put('/expenses/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_expenses WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Xarajat topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan xarajatni o‘zgartira olasiz' });
  const e = cleanExpense({ ...cur, spend_date: String(cur.spend_date).slice(0, 10), ...req.body });
  const err = checkExpense(e);
  if (err) return res.status(400).json({ error: err });
  await q('UPDATE ipad_expenses SET category = ?, method = ?, amount = ?, note = ?, spend_date = ? WHERE id = ?',
    [e.category, e.method, e.amount, e.note, e.spend_date, cur.id]);
  res.json(withEdit(req.user)(await one(`${EXPENSE_SELECT} WHERE e.id = ?`, [cur.id])));
}));

r.delete('/expenses/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_expenses WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Xarajat topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan xarajatni o‘chira olasiz' });
  await q('DELETE FROM ipad_expenses WHERE id = ?', [cur.id]);
  res.json({ ok: true });
}));

/* ————————————————— Kassa harakati ————————————————— */

const cleanCash = (b) => ({
  kind: okCashKind(b.kind),
  method: okMethod(b.method),
  amount: okAmount(b.amount),
  note: clip(b.note, 255),
  entry_date: okDate(b.entry_date),
});

const checkCash = (c) => {
  if (!c.kind) return 'Harakat turini tanlang';
  if (c.amount <= 0) return 'Summani kiriting';
  if (c.kind === 'chiqim' && !c.note) return 'Pul kimga topshirilganini izohda yozing';
  return null;
};

r.post('/cash', wrap(async (req, res) => {
  const c = cleanCash(req.body || {});
  const err = checkCash(c);
  if (err) return res.status(400).json({ error: err });
  const rs = await q(
    'INSERT INTO ipad_cash (kind, method, amount, note, entry_date, created_by) VALUES (?,?,?,?,?,?)',
    [c.kind, c.method, c.amount, c.note, c.entry_date, req.user.id]);
  res.status(201).json(withEdit(req.user)(await one(`${CASH_SELECT} WHERE c.id = ?`, [rs.insertId])));
}));

r.put('/cash/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_cash WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Yozuv topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan yozuvni o‘zgartira olasiz' });
  const c = cleanCash({ ...cur, entry_date: String(cur.entry_date).slice(0, 10), ...req.body });
  const err = checkCash(c);
  if (err) return res.status(400).json({ error: err });
  await q('UPDATE ipad_cash SET kind = ?, method = ?, amount = ?, note = ?, entry_date = ? WHERE id = ?',
    [c.kind, c.method, c.amount, c.note, c.entry_date, cur.id]);
  res.json(withEdit(req.user)(await one(`${CASH_SELECT} WHERE c.id = ?`, [cur.id])));
}));

r.delete('/cash/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM ipad_cash WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Yozuv topilmadi' });
  if (!canEdit(req.user, cur)) return res.status(403).json({ error: 'Faqat o‘zingiz kiritgan yozuvni o‘chira olasiz' });
  await q('DELETE FROM ipad_cash WHERE id = ?', [cur.id]);
  res.json({ ok: true });
}));

/* ————————————————— Panel ————————————————— */

/**
 * Bir oyning to'liq manzarasi + tanlangan kunning kassa hisoboti.
 *
 * `day` — kassa oynasi qaysi kun uchun. Berilmasa: joriy oyda — bugun,
 * o'tgan oyda — o'sha oyning oxirgi kuni (kuryer kesimidagi bilan bir xil qoida).
 */
r.get('/', wrap(async (req, res) => {
  const period = okPeriod(req.query.period);
  const [from, to] = monthRange(period);
  const isCurrent = period === currentPeriod();
  const wantDay = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day || '')) ? String(req.query.day) : null;
  const day = wantDay || (isCurrent ? today() : lastDayOf(period));

  const [salesRaw, expenses, moves, [sum], [expSum], byCat, perDayS, perDayE, models, topModels, balance, kassa] = await Promise.all([
    q(`${SALE_SELECT} WHERE s.sale_date >= ? AND s.sale_date < ? ORDER BY s.sale_date DESC, s.id DESC LIMIT 500`, [from, to]),
    q(`${EXPENSE_SELECT} WHERE e.spend_date >= ? AND e.spend_date < ? ORDER BY e.spend_date DESC, e.id DESC LIMIT 500`, [from, to]),
    q(`${CASH_SELECT} WHERE c.entry_date >= ? AND c.entry_date < ? ORDER BY c.entry_date DESC, c.id DESC LIMIT 300`, [from, to]),
    q(`SELECT COUNT(*) n, COALESCE(SUM(${PRICE()}),0) revenue, COALESCE(SUM(s.buy_price),0) cost,
              COALESCE(SUM(s.pay_naqd),0) naqd, COALESCE(SUM(s.pay_karta),0) karta, COALESCE(SUM(s.pay_otkazma),0) otkazma,
              COALESCE(SUM(CASE WHEN ${PROFIT()} < 0 THEN 1 ELSE 0 END),0) loss_n
         FROM ipad_sales s WHERE s.sale_date >= ? AND s.sale_date < ?`, [from, to]),
    q(`SELECT COUNT(*) n, COALESCE(SUM(amount),0) total FROM ipad_expenses WHERE spend_date >= ? AND spend_date < ?`, [from, to]),
    q(`SELECT category, COUNT(*) n, COALESCE(SUM(amount),0) total FROM ipad_expenses
        WHERE spend_date >= ? AND spend_date < ? GROUP BY category ORDER BY total DESC`, [from, to]),
    q(`SELECT s.sale_date d, COUNT(*) n, COALESCE(SUM(${PRICE()}),0) revenue, COALESCE(SUM(${PROFIT()}),0) profit
         FROM ipad_sales s WHERE s.sale_date >= ? AND s.sale_date < ? GROUP BY s.sale_date`, [from, to]),
    q(`SELECT spend_date d, COALESCE(SUM(amount),0) total FROM ipad_expenses
        WHERE spend_date >= ? AND spend_date < ? GROUP BY spend_date`, [from, to]),
    // Model nomlari — formada avtomatik taklif uchun (yozilish bir xil bo'lsin)
    q(`SELECT model, MAX(id) last FROM ipad_sales GROUP BY model ORDER BY last DESC LIMIT 60`),
    q(`SELECT s.model, COUNT(*) n, COALESCE(SUM(${PROFIT()}),0) profit, COALESCE(SUM(${PRICE()}),0) revenue
         FROM ipad_sales s WHERE s.sale_date >= ? AND s.sale_date < ?
        GROUP BY s.model ORDER BY profit DESC LIMIT 8`, [from, to]),
    cashBalance(),
    cashDay(day, shiftDate(day, 1)),
  ]);

  const revenue = num(sum?.revenue);
  const cost = num(sum?.cost);
  const gross = revenue - cost;
  const spent = num(expSum?.total);
  const net = gross - spent;
  const count = num(sum?.n);

  // Kunlik qator — oyning HAR bir kuni (bo'sh kunlar ham), grafik uchun
  const sMap = Object.fromEntries(perDayS.map((x) => [String(x.d).slice(0, 10), x]));
  const eMap = Object.fromEntries(perDayE.map((x) => [String(x.d).slice(0, 10), num(x.total)]));
  const last = isCurrent ? today() : lastDayOf(period);
  const days = [];
  for (let d = from; d <= last && d < to; d = shiftDate(d, 1)) {
    const s = sMap[d];
    const exp = eMap[d] || 0;
    days.push({ day: d, count: num(s?.n), revenue: num(s?.revenue), profit: num(s?.profit), expenses: exp, net: num(s?.profit) - exp });
  }

  const ed = withEdit(req.user);
  res.json({
    period,
    is_current: isCurrent,
    day,
    can_manage: canIpadAdmin(req.user),
    me: req.user.id,
    methods: METHODS,
    expense_kinds: EXPENSE_KINDS,
    summary: {
      count, revenue, cost, gross, expenses: spent, expenses_count: num(expSum?.n), net,
      margin: revenue > 0 ? Math.round((gross / revenue) * 1000) / 10 : 0,
      avg_profit: count ? Math.round(gross / count) : 0,
      loss_count: num(sum?.loss_n),
      income: { naqd: num(sum?.naqd), karta: num(sum?.karta), otkazma: num(sum?.otkazma) },
    },
    breakdown: byCat.map((c) => ({
      category: c.category, count: num(c.n), total: num(c.total),
      share: spent > 0 ? Math.round((num(c.total) / spent) * 1000) / 10 : 0,
    })),
    top_models: topModels.map((m) => ({ model: m.model, count: num(m.n), profit: num(m.profit), revenue: num(m.revenue) })),
    days,
    balance,
    kassa,
    models: models.map((m) => m.model),
    sales: salesRaw.map((s) => ed(saleView(s))),
    expenses: expenses.map(ed),
    cash: moves.map(ed),
  });
}));

export default r;
