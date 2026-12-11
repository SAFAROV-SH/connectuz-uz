/**
 * PUL HISOBLARI (TZ 2): bank, kassa, biznes kartalari, kuryerlar; olinadigan
 * va to'lanadigan pullar. Pochta yoki to'lov xizmatidan kutilayotgan pul
 * mavjud pulga QO'SHILMAYDI — u olinadigan qarzdorlikda turadi (TZ 6).
 *
 * Bu yerda buxgalteriyaning o'z operatsiyalari ham: ichki o'tkazma, egasi
 * kiritgan/olgan mablag', kredit, boshqa daromad, mijozga qaytarish,
 * provayderdan bankka tushum (settlement).
 */
import { Router } from 'express';
import { q, one, tx } from '../lib/db.js';
import { wrap, bookkeeper, founderOnly, audit } from '../lib/auth.js';
import { okDate, rangeOf, today } from '../lib/time.js';
import { names, balances, decorate, cashBalance, postOpening } from '../lib/books.js';
import { postEntry, closedPeriods, LedgerError } from '../lib/ledger.js';
import { A } from '../lib/chart.js';
import { SRC } from '../lib/postings.js';
import { money } from '../lib/immediate.js';

const r = Router();

r.get('/', wrap(async (req, res) => {
  const to = okDate(req.query.to, today());
  const R = rangeOf({ from: to, to });
  const nm = await names();
  const bal = decorate(await balances({ untilExcl: R.toExcl }), nm);
  const accounts = await q('SELECT * FROM accounts ORDER BY active DESC, type, name');
  const company = accounts.map((a) => ({ ...a, balance: bal.find((b) => b.account === `cash:${a.id}`)?.balance || 0 }));
  const couriers = bal.filter((b) => b.account.startsWith('courier:') && b.balance !== 0);
  const receivable = bal.filter((b) => b.group === 'receivable' && b.balance !== 0);
  const payable = bal.filter((b) => b.group === 'payable' && b.balance !== 0);
  const suspense = bal.find((b) => b.account === 'suspense')?.balance || 0;
  const sum = (a) => a.reduce((s, x) => s + x.balance, 0);
  res.json({
    date: to, company, couriers, receivable, payable, suspense,
    totals: {
      company: sum(company), couriers: sum(couriers),
      money: sum(company) + sum(couriers),
      receivable: sum(receivable), payable: -sum(payable),
    },
    ops: await q(`SELECT m.*, fa.name from_name, ta.name to_name FROM money_ops m
      LEFT JOIN accounts fa ON fa.id = m.from_account LEFT JOIN accounts ta ON ta.id = m.to_account
      ORDER BY m.op_date DESC, m.id DESC LIMIT 100`),
  });
}));

/* ————— Hisob kartochkasi ————— */

const TYPES = ['bank', 'kassa', 'karta', 'boshqa'];
r.post('/', founderOnly, wrap(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim().slice(0, 120);
  if (!name) return res.status(400).json({ error: 'Nomini kiriting' });
  const rs = await q('INSERT INTO accounts (name, type, opening_balance, opening_date, note) VALUES (?,?,?,?,?)',
    [name, TYPES.includes(b.type) ? b.type : 'kassa', Math.round(Number(b.opening_balance) || 0), okDate(b.opening_date), String(b.note || '').slice(0, 255)]);
  const acc = await one('SELECT * FROM accounts WHERE id = ?', [rs.insertId]);
  await postOpening(acc, req.user);
  await audit(req.user, 'hisob_ochildi', String(acc.id), b);
  res.status(201).json(acc);
}));

r.put('/:id', founderOnly, wrap(async (req, res) => {
  const cur = await one('SELECT * FROM accounts WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Hisob topilmadi' });
  const b = req.body || {};
  const next = {
    name: b.name !== undefined ? String(b.name).trim().slice(0, 120) || cur.name : cur.name,
    type: TYPES.includes(b.type) ? b.type : cur.type,
    opening_balance: b.opening_balance !== undefined ? Math.round(Number(b.opening_balance) || 0) : cur.opening_balance,
    opening_date: b.opening_date !== undefined ? okDate(b.opening_date) : (cur.opening_date || today()),
    active: b.active !== undefined ? (b.active ? 1 : 0) : cur.active,
    note: b.note !== undefined ? String(b.note).slice(0, 255) : cur.note,
  };
  await q('UPDATE accounts SET name=?, type=?, opening_balance=?, opening_date=?, active=?, note=? WHERE id=?',
    [next.name, next.type, next.opening_balance, next.opening_date, next.active, next.note, cur.id]);
  await postOpening({ ...cur, ...next }, req.user);
  await audit(req.user, 'hisob_tahrir', String(cur.id), b);
  res.json({ ok: true });
}));

/* ————— Pul operatsiyalari ————— */

/**
 * kind:
 *   otkazma            — hisobdan hisobga (foyda va jami pul o'zgarmaydi)
 *   egasi_kiritdi      — egasi mablag' kiritdi (savdo daromadi EMAS)
 *   egasi_oldi         — egasi shaxsiy maqsadda oldi (xarajat EMAS)
 *   kredit_olindi / kredit_qaytarildi — kreditning asosiy qarzi (daromad/xarajat EMAS)
 *   boshqa_daromad     — operatsion bo'lmagan daromad
 *   mijozga_qaytarish  — bekor qilingan/qaytarilgan buyurtma puli mijozga qaytdi
 *   pochtaga_tolov     — pochta xizmatiga dostavka qarzini to'lash
 *   soliq_tolov        — hisoblangan soliqni to'lash
 */
const KINDS = {
  otkazma: { from: true, to: true, label: 'Ichki o‘tkazma' },
  egasi_kiritdi: { to: true, other: A.equityOwner, label: 'Egasi mablag‘ kiritdi' },
  egasi_oldi: { from: true, other: A.equityOwner, label: 'Egasi mablag‘ oldi' },
  kredit_olindi: { to: true, other: A.loan, label: 'Kredit olindi' },
  kredit_qaytarildi: { from: true, other: A.loan, label: 'Kredit asosiy qarzi qaytarildi' },
  boshqa_daromad: { to: true, other: A.revOther, label: 'Boshqa daromad' },
  mijozga_qaytarish: { from: true, other: A.arCustomer, label: 'Mijozga pul qaytarildi', order: true },
  pochtaga_tolov: { from: true, carrier: true, label: 'Pochta xizmatiga to‘lov' },
  soliq_tolov: { from: true, other: A.taxPayable, label: 'Soliq to‘landi' },
};

r.post('/ops', bookkeeper, wrap(async (req, res) => {
  const b = req.body || {};
  const k = KINDS[b.kind];
  if (!k) return res.status(400).json({ error: 'Operatsiya turi noto‘g‘ri' });
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' });
  const from = k.from ? Number(b.from_account) : null;
  const to = k.to ? Number(b.to_account) : null;
  if (k.from && !(await one('SELECT id FROM accounts WHERE id = ? AND active = 1', [from]))) return res.status(400).json({ error: 'Qaysi hisobdan — tanlang' });
  if (k.to && !(await one('SELECT id FROM accounts WHERE id = ? AND active = 1', [to]))) return res.status(400).json({ error: 'Qaysi hisobga — tanlang' });
  if (from && to && from === to) return res.status(400).json({ error: 'Bir hisobdan o‘ziga o‘tkazib bo‘lmaydi' });
  const carrier = k.carrier ? (['uzpost', 'bts'].includes(b.carrier) ? b.carrier : null) : null;
  if (k.carrier && !carrier) return res.status(400).json({ error: 'Pochta xizmatini tanlang' });
  let orderId = null;
  if (k.order) {
    const o = await one('SELECT order_id FROM src_orders WHERE order_id = ? OR order_number = ?', [String(b.order || ''), String(b.order || '')]);
    if (!o) return res.status(400).json({ error: 'Buyurtma topilmadi' });
    orderId = o.order_id;
  }
  const date = okDate(b.date);
  const closed = await closedPeriods();
  if (closed.has(date.slice(0, 7))) return res.status(400).json({ error: 'Sana yopiq davrda' });
  const note = String(b.note || '').trim().slice(0, 255);

  try {
    const id = await tx(async (conn) => {
      if (from) {
        await conn.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [from]);
        const have = await cashBalance(from, conn);
        if (have < amount) throw new LedgerError(`Hisobda pul yetarli emas: qoldiq ${money(have)}`);
      }
      const [rs] = await conn.query(
        'INSERT INTO money_ops (kind, from_account, to_account, amount, op_date, order_id, note, created_by) VALUES (?,?,?,?,?,?,?,?)',
        [b.kind, from, to, amount, date, orderId, note, req.user.id]);
      const lines = [];
      if (to) lines.push({ account: A.cash(to), amount });
      if (from) lines.push({ account: A.cash(from), amount: -amount });
      if (k.other) lines.push({ account: k.other, amount: to ? -amount : amount });
      if (carrier) lines.push({ account: A.apCarrier(carrier), amount });
      const eid = await postEntry(conn, {
        source_system: SRC.native, source_id: `op:${rs.insertId}`, event_type: b.kind === 'otkazma' ? 'transfer' : b.kind,
        accounting_date: date, paid_date: date, order_id: orderId,
        memo: `${k.label}${note ? ` — ${note}` : ''}`, created_by: req.user.id, created_by_name: req.user.full_name, lines,
      });
      await conn.query('UPDATE money_ops SET entry_id = ? WHERE id = ?', [eid, rs.insertId]);
      return rs.insertId;
    });
    await audit(req.user, `pul_${b.kind}`, String(id), b);
    res.status(201).json({ ok: true, id });
  } catch (e) {
    if (e instanceof LedgerError) return res.status(400).json({ error: e.message });
    throw e;
  }
}));

/**
 * PROVAYDERDAN BANKKA TUSHUM. Olinadigan pul kamayadi, bank oshadi — savdo va
 * foyda IKKINCHI MARTA yozilmaydi. `settlement_id` takrorlanmaydi.
 *   yopilgan summa = bankka tushgan + ushlangan dostavka + bank xarajati + boshqa ushlanma
 */
r.post('/settlements', bookkeeper, wrap(async (req, res) => {
  const b = req.body || {};
  const provider = ['click', 'uzpost', 'bts'].includes(b.provider) ? b.provider : null;
  if (!provider) return res.status(400).json({ error: 'Provayderni tanlang' });
  const sid = String(b.settlement_id || '').trim().slice(0, 80);
  if (!sid) return res.status(400).json({ error: 'Hisob-kitob (settlement) raqamini kiriting' });
  const acc = await one('SELECT id FROM accounts WHERE id = ? AND active = 1', [Number(b.account_id)]);
  if (!acc) return res.status(400).json({ error: 'Bank hisobini tanlang' });
  const n = (v) => Math.max(0, Math.round(Number(v) || 0));
  const received = n(b.received); const withheld = provider === 'click' ? 0 : n(b.withheld_delivery);
  const bankFee = n(b.bank_fee); const other = n(b.other_fee);
  const closedAmt = received + withheld + bankFee + other;
  if (!received) return res.status(400).json({ error: 'Bankka tushgan summani kiriting' });
  const date = okDate(b.date);
  if ((await closedPeriods()).has(date.slice(0, 7))) return res.status(400).json({ error: 'Sana yopiq davrda' });
  try {
    const id = await tx(async (conn) => {
      const [rs] = await conn.query(
        `INSERT INTO settlements (provider, settlement_id, account_id, closed_amount, received, withheld_delivery, bank_fee, other_fee, op_date, note, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [provider, sid, acc.id, closedAmt, received, withheld, bankFee, other, date, String(b.note || '').slice(0, 255), req.user.id]);
      const eid = await postEntry(conn, {
        source_system: SRC.native, source_id: `settle:${provider}:${sid}`, event_type: 'settlement',
        accounting_date: date, paid_date: date,
        memo: `${provider === 'click' ? 'Click' : provider === 'uzpost' ? 'UzPost EKOM' : 'BTS EKOM'} → bank (${sid})`,
        created_by: req.user.id, created_by_name: req.user.full_name,
        lines: [
          { account: A.cash(acc.id), amount: received },
          { account: A.apCarrier(provider), amount: withheld },
          { account: A.expCommission('bank'), amount: bankFee },
          { account: A.expOther, amount: other },
          { account: A.arProvider(provider), amount: -closedAmt },
        ],
      });
      await conn.query('UPDATE settlements SET entry_id = ? WHERE id = ?', [eid, rs.insertId]);
      return rs.insertId;
    });
    await audit(req.user, 'settlement', `${provider}:${sid}`, b);
    res.status(201).json({ ok: true, id });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Bu settlement raqami allaqachon kiritilgan — takroriy tushum yozilmaydi' });
    if (e instanceof LedgerError) return res.status(400).json({ error: e.message });
    throw e;
  }
}));

export default r;
