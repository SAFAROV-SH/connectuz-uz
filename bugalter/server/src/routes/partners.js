/**
 * HAMKORLAR (yetkazib beruvchilar): tovar kirimi, xarid uchun to'lov, avans,
 * qaytarish va yetkazib beruvchiga qarz (TZ 2).
 *
 * Hamkorlar ro'yxati vazifa'dagi bilan BITTA (vazifa.partners) — kuryer
 * xarajatida tanlanadigan do'konlar. Kuryer hamkorga naqd/karta to'lab olgan
 * tovar to'langan xarid sifatida (kuryer hamyonidan) avtomatik keladi;
 * qarzga olingan tovar va kompaniya hisobidan to'lov shu sahifada kiritiladi.
 */
import { Router } from 'express';
import { q, one, tx, V } from '../lib/db.js';
import { wrap, bookkeeper, audit } from '../lib/auth.js';
import { rangeOf, okDate } from '../lib/time.js';
import { postEntry, closedPeriods, LedgerError } from '../lib/ledger.js';
import { cashBalance } from '../lib/books.js';
import { A } from '../lib/chart.js';
import { SRC } from '../lib/postings.js';
import { money } from '../lib/immediate.js';
import { int } from '../lib/rules.js';

const r = Router();

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const partners = await q(`SELECT id, name, color, phone, note FROM ${V('partners')} ORDER BY name`);
  const courier = await q(`SELECT partner_id, COUNT(*) n, SUM(amount) s FROM ${V('courier_entries')}
    WHERE kind = 'xarajat' AND partner_id IS NOT NULL AND entry_date >= ? AND entry_date < ? GROUP BY partner_id`, [R.from, R.toExcl]);
  const ops = await q(`SELECT partner_id, kind, COUNT(*) n, SUM(amount) s FROM partner_ops
    WHERE op_date >= ? AND op_date < ? GROUP BY partner_id, kind`, [R.from, R.toExcl]);
  const debt = await q(`SELECT account, SUM(amount) b FROM ledger_lines WHERE account LIKE 'ap:partner:%' GROUP BY account`);
  const rows = partners.map((p) => {
    const op = (k) => ops.find((x) => x.partner_id === p.id && x.kind === k) || {};
    const c = courier.find((x) => x.partner_id === p.id) || {};
    const d = -(Number(debt.find((x) => x.account === `ap:partner:${p.id}`)?.b) || 0);
    return {
      ...p,
      courier_paid: int(c.s), courier_n: int(c.n),
      kirim: int(op('kirim').s), tolov: int(op('tolov').s), qaytarish: int(op('qaytarish').s),
      debt: d > 0 ? d : 0, advance: d < 0 ? -d : 0,
    };
  });
  const totals = rows.reduce((a, x) => {
    for (const k of ['courier_paid', 'kirim', 'tolov', 'qaytarish', 'debt', 'advance']) a[k] = (a[k] || 0) + x[k];
    return a;
  }, {});
  res.json({ range: R, rows, totals });
}));

r.get('/:id/ops', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const ops = await q(`SELECT po.*, a.name account_name FROM partner_ops po LEFT JOIN accounts a ON a.id = po.account_id
    WHERE po.partner_id = ? ORDER BY po.op_date DESC, po.id DESC LIMIT 300`, [id]);
  const courier = await q(`SELECT e.id, e.amount, e.entry_date, e.note, e.method, u.full_name courier
    FROM ${V('courier_entries')} e LEFT JOIN ${V('users')} u ON u.id = e.courier_id
    WHERE e.kind = 'xarajat' AND e.partner_id = ? ORDER BY e.entry_date DESC, e.id DESC LIMIT 300`, [id]);
  res.json({ ops, courier });
}));

/** Yangi hamkor — vazifa ro'yxatiga (kuryerlar ham shu ro'yxatdan tanlaydi) */
r.post('/', bookkeeper, wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!name) return res.status(400).json({ error: 'Nomini kiriting' });
  if (await one(`SELECT id FROM ${V('partners')} WHERE name = ?`, [name])) return res.status(409).json({ error: 'Bunday hamkor bor' });
  const rs = await q(`INSERT INTO ${V('partners')} (name, color, phone, note) VALUES (?,?,?,?)`,
    [name, 'brand', String(req.body?.phone || '').slice(0, 40), String(req.body?.note || '').slice(0, 255)]);
  await audit(req.user, 'hamkor_qoshildi', String(rs.insertId), { name });
  res.status(201).json({ id: rs.insertId, name });
}));

/**
 * POST /api/partners/:id/ops { kind, amount, account_id, date, document, note, items }
 *   kirim     — tovar qarzga keldi: tovar ↑, hamkorga qarz ↑ (xarajat EMAS)
 *   tolov     — kompaniya hisobidan to'lov/avans: qarz ↓ (qarzdan ko'p bo'lsa — avans)
 *   qaytarish — tovar hamkorga qaytdi: tovar ↓, qarz ↓
 */
r.post('/:id/ops', bookkeeper, wrap(async (req, res) => {
  const pid = Number(req.params.id);
  const p = await one(`SELECT id, name FROM ${V('partners')} WHERE id = ?`, [pid]);
  if (!p) return res.status(404).json({ error: 'Hamkor topilmadi' });
  const b = req.body || {};
  if (!['kirim', 'tolov', 'qaytarish'].includes(b.kind)) return res.status(400).json({ error: 'Turi noto‘g‘ri' });
  const items = (Array.isArray(b.items) ? b.items : []).map((x) => ({
    name: String(x?.name || '').trim().slice(0, 160), qty: Math.max(1, Math.round(Number(x?.qty) || 1)), price: Math.max(0, Math.round(Number(x?.price) || 0)),
  })).filter((x) => x.name).slice(0, 100);
  const amount = items.length ? items.reduce((s, x) => s + x.qty * x.price, 0) : Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' });
  const accountId = b.kind === 'tolov' ? Number(b.account_id) : null;
  if (b.kind === 'tolov' && !(await one('SELECT id FROM accounts WHERE id = ? AND active = 1', [accountId]))) {
    return res.status(400).json({ error: 'Qaysi hisobdan to‘lanadi — tanlang' });
  }
  const date = okDate(b.date);
  if ((await closedPeriods()).has(date.slice(0, 7))) return res.status(400).json({ error: 'Sana yopiq davrda' });
  try {
    const id = await tx(async (conn) => {
      if (accountId) {
        await conn.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [accountId]);
        const have = await cashBalance(accountId, conn);
        if (have < amount) throw new LedgerError(`Hisobda pul yetarli emas: qoldiq ${money(have)}`);
      }
      const [rs] = await conn.query(
        'INSERT INTO partner_ops (partner_id, kind, amount, account_id, op_date, document, note, items, created_by) VALUES (?,?,?,?,?,?,?,?,?)',
        [pid, b.kind, amount, accountId, date, String(b.document || '').slice(0, 255), String(b.note || '').slice(0, 255),
          items.length ? JSON.stringify(items) : null, req.user.id]);
      const ap = A.apPartner(pid);
      const lines = b.kind === 'kirim' ? [{ account: A.inventory, amount }, { account: ap, amount: -amount }]
        : b.kind === 'tolov' ? [{ account: ap, amount }, { account: A.cash(accountId), amount: -amount }]
          : [{ account: ap, amount }, { account: A.inventory, amount: -amount }];
      const label = { kirim: 'tovar kirimi', tolov: 'to‘lov', qaytarish: 'tovar qaytarildi' }[b.kind];
      const eid = await postEntry(conn, {
        source_system: SRC.native, source_id: `partner:${rs.insertId}`, event_type: `partner_${b.kind}`,
        accounting_date: date, paid_date: b.kind === 'tolov' ? date : null,
        memo: `${p.name} — ${label}${b.document ? ` (${b.document})` : ''}`,
        created_by: req.user.id, created_by_name: req.user.full_name, lines,
      });
      await conn.query('UPDATE partner_ops SET entry_id = ? WHERE id = ?', [eid, rs.insertId]);
      return rs.insertId;
    });
    await audit(req.user, `hamkor_${b.kind}`, String(id), b);
    res.status(201).json({ ok: true, id });
  } catch (e) {
    if (e instanceof LedgerError) return res.status(400).json({ error: e.message });
    throw e;
  }
}));

export default r;
