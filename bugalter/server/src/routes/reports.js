/**
 * Dashboard, hisobotlar (foyda va zarar, pul oqimi, qoldiq va qarz) va jurnal.
 * Har bir yakuniy raqam bosilganda uning tarkibi ochiladi (`/drill`) — TZ asosiy talabi.
 */
import { Router } from 'express';
import { q, one, tx } from '../lib/db.js';
import { wrap, founderOnly, audit } from '../lib/auth.js';
import { rangeOf, period as periodNow, shiftPeriod, monthRange, okDate, today } from '../lib/time.js';
import { names, balances, turnover, sumBy, decorate } from '../lib/books.js';
import { groupOf, isOrderDirect, labelOf, GROUP_LABEL } from '../lib/chart.js';
import { reverseEntry, postEntry, closedPeriods, LedgerError } from '../lib/ledger.js';
import { SRC } from '../lib/postings.js';
import { completeness } from './system.js';

const r = Router();
const neg = (x) => -x;
const starts = (p) => (a) => String(a).startsWith(p);

/** Foyda va zarar tarkibi — bir oraliq uchun */
export function pnlOf(rows) {
  const rev = { sales: neg(sumBy(rows, starts('rev:sales'))), delivery: neg(sumBy(rows, starts('rev:delivery'))), other: neg(sumBy(rows, starts('rev:other'))) };
  const revenue = rev.sales + rev.delivery + rev.other;
  const cogs = sumBy(rows, (a) => a === 'exp:cogs');
  const direct = {
    delivery: sumBy(rows, starts('exp:delivery:')),
    commission: sumBy(rows, starts('exp:commission:')),
    packaging: sumBy(rows, (a) => a === 'exp:packaging'),
    tax: sumBy(rows, (a) => a === 'exp:tax'),
  };
  const operating = {
    salary: sumBy(rows, (a) => a === 'exp:salary'),
    categories: sumBy(rows, starts('exp:cat:')),
    courier: sumBy(rows, (a) => a === 'exp:courier_other'),
    other: sumBy(rows, (a) => a === 'exp:other'),
  };
  const directTotal = Object.values(direct).reduce((a, b) => a + b, 0);
  const opTotal = Object.values(operating).reduce((a, b) => a + b, 0);
  const gross = rev.sales - cogs;
  const orderResult = revenue - rev.other - cogs - directTotal;
  const net = revenue - cogs - directTotal - opTotal;
  return { rev, revenue, cogs, gross, direct, directTotal, orderResult, operating, opTotal, net };
}

/* ═════════════ DASHBOARD ═════════════ */

r.get('/dashboard', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const rows = await turnover({ from: R.from, toExcl: R.toExcl });
  const pnl = pnlOf(rows);

  const bal = await balances({ untilExcl: R.toExcl });
  const b = (pred) => sumBy(bal, pred);
  const money = {
    total: b((a) => groupOf(a) === 'money'),
    company: b(starts('cash:')),
    couriers: b(starts('courier:')),
  };
  // "Pul qayerda turibdi?" — kompaniya hisoblari alohida, kuryerlar bitta qatorda
  const cashAccounts = await q('SELECT id, name FROM accounts WHERE active = 1 ORDER BY type, name');
  money.list = cashAccounts.map((a) => {
    const account = `cash:${a.id}`;
    return { account, label: a.name, balance: bal.find((x) => x.account === account)?.balance || 0 };
  });
  // Mijoz qarzi va avansi buyurtma kesimida alohida: biri olinadigan, biri qarz
  const cust = await one(`SELECT
      COALESCE(SUM(CASE WHEN s > 0 THEN s END),0) recv, COALESCE(SUM(CASE WHEN s < 0 THEN -s END),0) adv
    FROM (SELECT e.order_id, SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
          WHERE l.account = 'ar:customer' AND e.accounting_date < ? GROUP BY e.order_id) x`, [R.toExcl]);
  const receivable = {
    customers: Number(cust.recv) || 0,
    providers: b((a) => /^ar:(click|uzpost|bts)$/.test(a)),
    courierUnrecorded: b(starts('clearing:')),
  };
  receivable.total = receivable.customers + receivable.providers + receivable.courierUnrecorded;
  const payable = {
    customerAdvances: Number(cust.adv) || 0,
    partners: neg(b(starts('ap:partner:'))),
    carriers: neg(b(starts('ap:carrier:'))),
    salary: neg(b(starts('ap:salary:'))),
    other: neg(b((a) => a === 'ap:other' || a === 'tax:payable' || a === 'loan')),
  };
  payable.total = Object.values(payable).reduce((x, y) => x + y, 0);
  const inventory = b(starts('inventory'));
  const suspense = b((a) => a === 'suspense');

  // Dostavka farqi — shu oraliqda topshirilgan/jo'natilgan buyurtmalar
  const del = await one(`SELECT COUNT(*) n,
      COALESCE(SUM(delivery_fee),0) D,
      COALESCE(SUM(CASE WHEN shipment_cost IS NOT NULL THEN shipment_cost END),0) A,
      COALESCE(SUM(CASE WHEN shipment_cost IS NOT NULL THEN GREATEST(shipment_cost - delivery_fee, 0) END),0) covered,
      COALESCE(SUM(CASE WHEN shipment_cost IS NOT NULL THEN GREATEST(delivery_fee - shipment_cost, 0) END),0) excess,
      SUM(CASE WHEN shipment_cost IS NULL THEN 1 ELSE 0 END) pending
    FROM src_orders WHERE delivery_type IN ('uzpost','bts') AND status = 'delivered'
      AND delivered_day >= ? AND delivered_day < ?`, [R.from, R.toExcl]);
  const orders = await one(`SELECT COUNT(*) delivered, COALESCE(SUM(total_amount - discount_amount),0) P
    FROM src_orders WHERE status = 'delivered' AND delivered_day >= ? AND delivered_day < ?`, [R.from, R.toExcl]);

  // To'liqlik va holat
  const per = R.period || periodNow();
  const comp = await completeness(per);
  const pr = await one('SELECT status FROM periods WHERE period = ?', [per]);
  const finalized = R.period && pr?.status === 'yopiq' && !comp.missing;

  // So'nggi 6 oy dinamikasi
  const trend = [];
  for (let i = 5; i >= 0; i -= 1) {
    const p = shiftPeriod(per, -i);
    const [a, z] = monthRange(p);
    const t = pnlOf(await turnover({ from: a, toExcl: z }));
    trend.push({ period: p, revenue: t.revenue, net: t.net, orderResult: t.orderResult, opTotal: t.opTotal });
  }

  res.json({
    range: R, pnl, money, receivable, payable, inventory, suspense,
    delivery: Object.fromEntries(Object.entries(del).map(([k, v]) => [k, Number(v) || 0])),
    orders: { delivered: Number(orders.delivered) || 0, P: Number(orders.P) || 0 },
    completeness: comp, status: finalized ? 'yakunlangan' : 'vaqtinchalik', periodStatus: pr?.status || 'ochiq',
    trend,
  });
}));

/**
 * GET /api/drill?accounts=rev:sales,exp:cogs&from&to | &mode=balance&to
 * Raqam tarkibi: jurnal qatorlari va ularning manbasi.
 */
r.get('/drill', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const prefixes = String(req.query.accounts || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10);
  if (!prefixes.length) return res.status(400).json({ error: 'Hisob ko‘rsatilmagan' });
  const exact = req.query.exact === '1';
  const balance = req.query.mode === 'balance';
  const params = [];
  const acc = prefixes.map((p) => { params.push(exact ? p : `${p}%`); return exact ? 'l.account = ?' : 'l.account LIKE ?'; }).join(' OR ');
  let dateW = 'e.accounting_date >= ? AND e.accounting_date < ?';
  if (balance) { dateW = 'e.accounting_date < ?'; params.push(R.toExcl); } else params.push(R.from, R.toExcl);
  // Bo'lim kesimi: dept=ID yoki dept=none (taqsimlanmagan)
  if (req.query.dept === 'none') dateW += ' AND l.department_id IS NULL';
  else if (Number(req.query.dept)) { dateW += ' AND l.department_id = ?'; params.push(Number(req.query.dept)); }
  const lines = await q(`SELECT l.id, l.account, l.amount, l.department_id, e.id entry_id, e.accounting_date, e.paid_date,
      e.source_system, e.source_id, e.event_type, e.order_id, e.memo, e.reversal_of, e.reversed_by, o.order_number
    FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    LEFT JOIN src_orders o ON o.order_id = e.order_id
    WHERE (${acc}) AND ${dateW}
    ORDER BY e.accounting_date DESC, e.id DESC LIMIT 1000`, params);
  const total = await one(`SELECT COALESCE(SUM(l.amount),0) s, COUNT(*) n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE (${acc}) AND ${dateW}`, params);
  const nm = await names();
  res.json({
    range: R, total: Number(total.s) || 0, count: Number(total.n) || 0,
    lines: lines.map((l) => ({ ...l, label: labelOf(l.account, nm), dept: l.department_id ? nm.ccs[l.department_id] : null })),
  });
}));

/* ═════════════ HISOBOTLAR ═════════════ */

r.get('/reports/pnl', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const rows = await turnover({ from: R.from, toExcl: R.toExcl });
  const nm = await names();
  const lines = decorate(rows.filter((x) => ['revenue', 'expense'].includes(groupOf(x.account))), nm)
    .map((x) => ({ ...x, direct: isOrderDirect(x.account) }))
    .sort((a, b) => a.group.localeCompare(b.group) || Math.abs(b.amount) - Math.abs(a.amount));
  res.json({ range: R, pnl: pnlOf(rows), lines });
}));

/**
 * Pul oqimi: pul hisoblari (bank, kassa, karta, kuryer hamyonlari) bo'yicha.
 * Ichki o'tkazma (faqat pul hisoblari orasida) kirim ham, chiqim ham emas.
 * Tekshiruv: boshlang'ich + kirim − chiqim = yakuniy.
 */
r.get('/reports/cashflow', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const nm = await names();
  const opening = await balances({ like: ['cash:', 'courier:'], untilExcl: R.from });
  const closing = await balances({ like: ['cash:', 'courier:'], untilExcl: R.toExcl });
  const moves = await q(`SELECT e.id, e.event_type, e.source_system,
      SUM(CASE WHEN l.account LIKE 'cash:%' OR l.account LIKE 'courier:%' THEN l.amount ELSE 0 END) money,
      SUM(CASE WHEN l.account LIKE 'cash:%' OR l.account LIKE 'courier:%' THEN 0 ELSE 1 END) others
    FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
    WHERE e.accounting_date >= ? AND e.accounting_date < ?
    GROUP BY e.id, e.event_type, e.source_system
    HAVING SUM(CASE WHEN l.account LIKE 'cash:%' OR l.account LIKE 'courier:%' THEN 1 ELSE 0 END) > 0`, [R.from, R.toExcl]);
  const EV = {
    'vazifa_courier:berildi': 'Kuryerga balans (ichki)', 'vazifa_courier:qaytardi': 'Kuryerdan qaytgan (ichki)',
    'vazifa_courier:tushum': 'Tezkor tushum (kuryer)', 'vazifa_courier:xarajat': 'Kuryer xaridi / xarajati',
    'vazifa_expense:expense': 'Chiqimlar', 'vazifa_salary:salary_pay': 'Ish haqi to‘lovi',
    'bugalter:settlement': 'Provayderdan bankka tushum', 'bugalter:partner_tolov': 'Hamkorga to‘lov',
    'bugalter:opening': 'Boshlang‘ich qoldiq', 'bugalter:transfer': 'Ichki o‘tkazma',
  };
  const groups = new Map();
  for (const m of moves) {
    const internal = Number(m.others) === 0;
    const key = internal ? 'ichki' : `${m.source_system}:${String(m.event_type).replace(/:rev$/, '')}`;
    const g = groups.get(key) || { key, label: internal ? 'Ichki o‘tkazmalar (pul joyini o‘zgartirdi)' : (EV[key] || key), inflow: 0, outflow: 0, n: 0, internal };
    const v = Number(m.money) || 0;
    if (v > 0) g.inflow += v; else g.outflow += -v;
    g.n += 1;
    groups.set(key, g);
  }
  const open = opening.reduce((s, x) => s + x.balance, 0);
  const close = closing.reduce((s, x) => s + x.balance, 0);
  const list = [...groups.values()].sort((a, b) => (b.inflow + b.outflow) - (a.inflow + a.outflow));
  const net = list.reduce((s, g) => s + g.inflow - g.outflow, 0);
  res.json({
    range: R, opening: open, closing: close, net, check: open + net === close,
    groups: list,
    accounts: decorate(closing, nm).map((a) => ({ ...a, opening: opening.find((o) => o.account === a.account)?.balance || 0 })),
  });
}));

/** Qoldiq va qarzlar — sana holatiga barcha hisoblar */
r.get('/reports/balances', wrap(async (req, res) => {
  const to = okDate(req.query.to, today());
  const R = rangeOf({ from: to, to });
  const nm = await names();
  const rows = decorate((await balances({ untilExcl: R.toExcl })).filter((x) => x.balance !== 0), nm)
    .filter((x) => !['revenue', 'expense'].includes(x.group));
  const groups = {};
  for (const x of rows) {
    groups[x.group] = groups[x.group] || { group: x.group, label: GROUP_LABEL[x.group], total: 0, rows: [] };
    groups[x.group].total += x.display;
    groups[x.group].rows.push(x);
  }
  // Foyda (taqsimlanmagan) — daromad va xarajatning butun tarixi
  const pl = await balances({ like: ['rev:', 'exp:'], untilExcl: R.toExcl });
  const retained = -pl.reduce((s, x) => s + x.balance, 0);
  res.json({ date: to, groups: Object.values(groups), retained });
}));

/* ═════════════ JURNAL ═════════════ */

r.get('/journal', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const w = ['e.accounting_date >= ?', 'e.accounting_date < ?']; const p = [R.from, R.toExcl];
  if (req.query.source) { w.push('e.source_system = ?'); p.push(String(req.query.source)); }
  if (req.query.event) { w.push('e.event_type LIKE ?'); p.push(`${req.query.event}%`); }
  if (req.query.order) { w.push('(e.order_id = ? OR o.order_number = ?)'); p.push(String(req.query.order), String(req.query.order)); }
  if (req.query.q) { w.push('e.memo LIKE ?'); p.push(`%${String(req.query.q).slice(0, 60)}%`); }
  if (req.query.account) { w.push('EXISTS (SELECT 1 FROM ledger_lines x WHERE x.entry_id = e.id AND x.account LIKE ?)'); p.push(`${req.query.account}%`); }
  if (req.query.corrections === '1') w.push('(e.reversal_of IS NOT NULL OR e.reversed_by IS NOT NULL OR e.version > 1)');
  const page = Math.max(1, Number(req.query.page) || 1);
  const rows = await q(`SELECT e.*, o.order_number,
      (SELECT SUM(GREATEST(amount,0)) FROM ledger_lines x WHERE x.entry_id = e.id) total
    FROM ledger_entries e LEFT JOIN src_orders o ON o.order_id = e.order_id
    WHERE ${w.join(' AND ')} ORDER BY e.accounting_date DESC, e.id DESC LIMIT 100 OFFSET ?`, [...p, (page - 1) * 100]);
  const cnt = await one(`SELECT COUNT(*) n FROM ledger_entries e LEFT JOIN src_orders o ON o.order_id = e.order_id WHERE ${w.join(' AND ')}`, p);
  res.json({ range: R, page, total: Number(cnt.n), rows });
}));

r.get('/journal/:id', wrap(async (req, res) => {
  const e = await one('SELECT e.*, o.order_number FROM ledger_entries e LEFT JOIN src_orders o ON o.order_id = e.order_id WHERE e.id = ?', [Number(req.params.id)]);
  if (!e) return res.status(404).json({ error: 'Yozuv topilmadi' });
  const nm = await names();
  const lines = (await q('SELECT * FROM ledger_lines WHERE entry_id = ? ORDER BY amount DESC', [e.id]))
    .map((l) => ({ ...l, label: labelOf(l.account, nm), group: groupOf(l.account), dept: l.department_id ? nm.ccs[l.department_id] : null }));
  // Shu manba hodisasining butun tarixi (versiyalar va teskari yozuvlar)
  const history = await q(`SELECT id, event_type, version, accounting_date, memo, reason, reversal_of, reversed_by, posted_at, created_by_name
    FROM ledger_entries WHERE source_system = ? AND source_id = ? ORDER BY id`, [e.source_system, e.source_id]);
  res.json({ entry: e, lines, history });
}));

/**
 * Buxgalteriyaning o'z yozuvini bekor qilish (teskari yozuv + sabab).
 * Manbadan kelgan yozuv (buyurtma, to'lov, kuryer, chiqim, maosh) bu yerda
 * bekor qilinmaydi — u manbada tuzatiladi va sinxron o'zi yangi versiya yozadi.
 */
r.post('/journal/:id/reverse', wrap(async (req, res) => {
  if (!['asoschi', 'buxgalter'].includes(req.user.role)) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 3) return res.status(400).json({ error: 'Sababini yozing' });
  const e = await one('SELECT * FROM ledger_entries WHERE id = ?', [Number(req.params.id)]);
  if (!e) return res.status(404).json({ error: 'Yozuv topilmadi' });
  if (e.source_system !== SRC.native || e.event_type === 'opening') {
    return res.status(400).json({ error: 'Bu yozuv manbadan keladi — uni manbaning o‘zida tuzating (buyurtma, vazifa yozuvi yoki hisob sozlamasi)' });
  }
  const closed = await closedPeriods();
  if (closed.has(String(e.accounting_date).slice(0, 7)) && req.user.role !== 'asoschi') {
    return res.status(403).json({ error: 'Yopilgan davr yozuvini faqat asoschi tuzatadi' });
  }
  try {
    const id = await tx((conn) => reverseEntry(conn, e.id, { reason, userId: req.user.id, userName: req.user.full_name }));
    await audit(req.user, 'bekor_qilindi', String(e.id), { reason });
    res.json({ ok: true, reversal_id: id });
  } catch (err) {
    if (err instanceof LedgerError) return res.status(400).json({ error: err.message });
    throw err;
  }
}));

/**
 * Qo'lda jurnal yozuvi — faqat asoschi (vakolatli tuzatish). Qatorlar
 * muvozanatda bo'lishi shart; hisob kodi rejadagi guruhlardan biri bo'lishi kerak.
 */
const OK_ACC = /^(cash:\d+|courier:\d+:(naqd|karta)|ar:(customer|click|uzpost|bts)|clearing:courier:[\w]+|inventory(:packaging)?|suspense|ap:(partner:\d+|carrier:(uzpost|bts|tezkor)|salary:\d+|other)|tax:payable|loan|equity:(owner|opening)|rev:(sales|delivery|other)|exp:(cogs|delivery:\w+|commission:\w+|packaging|tax|salary|cat:\d+|courier_other|other))$/;
r.post('/journal/manual', founderOnly, wrap(async (req, res) => {
  const b = req.body || {};
  const lines = (b.lines || []).map((l) => ({ account: String(l.account || '').trim(), amount: Math.round(Number(l.amount) || 0), department_id: l.department_id ? Number(l.department_id) : null }));
  const bad = lines.find((l) => !OK_ACC.test(l.account));
  if (bad) return res.status(400).json({ error: `Hisob kodi noto‘g‘ri: ${bad.account}` });
  const reason = String(b.reason || '').trim();
  if (reason.length < 3) return res.status(400).json({ error: 'Tuzatish sababini yozing' });
  const date = okDate(b.date);
  const closed = await closedPeriods();
  if (closed.has(date.slice(0, 7))) return res.status(400).json({ error: 'Sana yopiq davrda — tuzatish ochiq davrga yoziladi' });
  try {
    const id = await tx(async (conn) => {
      const [[{ n }]] = await conn.query("SELECT COUNT(*) + 1 n FROM ledger_entries WHERE source_system = 'bugalter' AND event_type = 'manual'");
      return postEntry(conn, {
        source_system: SRC.native, source_id: `manual:${Date.now()}:${n}`, event_type: 'manual',
        accounting_date: date, order_id: b.order_id || null, memo: String(b.memo || 'Qo‘lda tuzatish'),
        created_by: req.user.id, created_by_name: req.user.full_name, reason, lines,
      });
    });
    await audit(req.user, 'qolda_yozuv', String(id), b);
    res.status(201).json({ id });
  } catch (err) {
    if (err instanceof LedgerError) return res.status(400).json({ error: err.message });
    throw err;
  }
}));

export default r;
