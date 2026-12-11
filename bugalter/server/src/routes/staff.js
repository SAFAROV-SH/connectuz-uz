/**
 * XODIMLAR: hisoblangan oylik, bonus, avans, to'langan pul va qolgan majburiyat (TZ 2).
 *
 * Maosh yozuvlari vazifa'da (salary_entries) — "Maoshim" sahifasi o'sha yerda.
 * Bu sahifadan kiritilgan avans/to'lov ham o'sha jadvalga yoziladi va qaysi
 * kompaniya hisobidan berilgani buxgalteriyada qoladi. Oylik hisoblangan
 * oyida xarajat; to'lov esa qarzni kamaytiradi — avans ikki marta sanalmaydi.
 */
import { Router } from 'express';
import { q, one, tx, V } from '../lib/db.js';
import { wrap, bookkeeper, audit } from '../lib/auth.js';
import { okPeriod, okDate, monthRange, lastDayOf, shiftDate } from '../lib/time.js';
import { postSalaryPayment, notifyVazifa, money } from '../lib/immediate.js';
import { runSync, userCcMap } from '../lib/sync.js';
import { cashBalance } from '../lib/books.js';
import { closedPeriods, LedgerError } from '../lib/ledger.js';
import { int } from '../lib/rules.js';

const r = Router();

r.get('/', wrap(async (req, res) => {
  const p = okPeriod(req.query.period);
  const end = shiftDate(lastDayOf(p), 1);
  const users = await q(`SELECT id, full_name, position, role, status, salary, payday, start_date, dismissed_period
    FROM ${V('users')} WHERE role = 'xodim' ORDER BY status = 'nofaol', full_name`);
  const sums = await q(`SELECT user_id,
      COALESCE(SUM(CASE WHEN kind='avans' THEN amount END),0) avans, COALESCE(SUM(CASE WHEN kind='tolov' THEN amount END),0) tolov,
      COALESCE(SUM(CASE WHEN kind='bonus' THEN amount END),0) bonus, COALESCE(SUM(CASE WHEN kind='jarima' THEN amount END),0) jarima
    FROM ${V('salary_entries')} WHERE period = ? GROUP BY user_id`, [p]);
  const accrual = await q(`SELECT e.source_id, SUM(GREATEST(l.amount,0)) amt FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
    JOIN postings po ON po.entry_id = e.id
    WHERE e.source_system = 'vazifa_salary' AND e.event_type = 'accrual' AND e.source_id LIKE ? AND l.account = 'exp:salary'
    GROUP BY e.source_id`, [`%:${p}`]);
  const debt = await q(`SELECT l.account, SUM(l.amount) b FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE l.account LIKE 'ap:salary:%' AND e.accounting_date < ? GROUP BY l.account`, [end]);
  const ccMap = await userCcMap();
  const ccs = Object.fromEntries((await q('SELECT id, name FROM cost_centers')).map((x) => [x.id, x.name]));
  const rows = users.map((u) => {
    const s = sums.find((x) => x.user_id === u.id) || {};
    const acc = int(accrual.find((x) => x.source_id === `${u.id}:${p}`)?.amt);
    const d = -int(debt.find((x) => x.account === `ap:salary:${u.id}`)?.b);
    return {
      ...u, salary: int(u.salary), cc_id: ccMap.get(u.id) || null, cc: ccs[ccMap.get(u.id)] || null,
      accrued: acc, bonus: int(s.bonus), jarima: int(s.jarima), avans: int(s.avans), tolov: int(s.tolov),
      paid: int(s.avans) + int(s.tolov), debt: d,
    };
  });
  const totals = rows.reduce((a, x) => {
    for (const k of ['accrued', 'bonus', 'jarima', 'avans', 'tolov', 'paid', 'debt']) a[k] = (a[k] || 0) + x[k];
    return a;
  }, {});
  res.json({ period: p, rows, totals, note: 'Oylik miqdori vazifa’dagi joriy qiymat; yopilgan davr hisoblari o‘zgarmaydi.' });
}));

r.get('/:uid', wrap(async (req, res) => {
  const uid = Number(req.params.uid);
  const rows = await q(`SELECT e.*, a.name account_name, m.account_id, cu.full_name author FROM ${V('salary_entries')} e
    LEFT JOIN salary_meta m ON m.salary_entry_id = e.id LEFT JOIN accounts a ON a.id = m.account_id
    LEFT JOIN ${V('users')} cu ON cu.id = e.admin_id
    WHERE e.user_id = ? ORDER BY e.period DESC, e.entry_date DESC, e.id DESC LIMIT 200`, [uid]);
  res.json({ rows });
}));

/**
 * POST /api/staff/:uid/entries { kind, amount, period, date, account_id, note }
 *   avans | tolov — kompaniya hisobidan beriladi (hisob majburiy, qoldiq tekshiriladi)
 *   bonus | jarima — hisoblangan oylikni o'zgartiradi
 */
r.post('/:uid/entries', bookkeeper, wrap(async (req, res) => {
  const uid = Number(req.params.uid);
  const u = await one(`SELECT id, full_name, role FROM ${V('users')} WHERE id = ?`, [uid]);
  if (!u) return res.status(404).json({ error: 'Xodim topilmadi' });
  const b = req.body || {};
  if (!['avans', 'tolov', 'bonus', 'jarima'].includes(b.kind)) return res.status(400).json({ error: 'Turi noto‘g‘ri' });
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' });
  const per = okPeriod(b.period);
  const date = okDate(b.date);
  const pay = b.kind === 'avans' || b.kind === 'tolov';
  const accountId = pay ? Number(b.account_id) : null;
  if (pay && !(await one('SELECT id FROM accounts WHERE id = ? AND active = 1', [accountId]))) return res.status(400).json({ error: 'Qaysi hisobdan berilishini tanlang' });
  const closed = await closedPeriods();
  if (closed.has(date.slice(0, 7)) || (!pay && closed.has(per))) return res.status(400).json({ error: 'Sana yoki oy yopiq davrda' });
  try {
    const id = await tx(async (conn) => {
      if (pay) {
        await conn.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [accountId]);
        const have = await cashBalance(accountId, conn);
        if (have < amount) throw new LedgerError(`Hisobda pul yetarli emas: qoldiq ${money(have)}`);
      }
      const [rs] = await conn.query(
        `INSERT INTO ${V('salary_entries')} (user_id, admin_id, period, kind, amount, note, entry_date) VALUES (?,?,?,?,?,?,?)`,
        [uid, req.user.id, per, b.kind, amount, String(b.note || '').slice(0, 255), date]);
      if (pay) {
        await conn.query('INSERT INTO salary_meta (salary_entry_id, account_id) VALUES (?,?)', [rs.insertId, accountId]);
        await postSalaryPayment(conn, rs.insertId, req.user);
      }
      return rs.insertId;
    });
    await audit(req.user, `maosh_${b.kind}`, String(id), { uid, amount, per });
    if (!pay) runSync({ mongo: false, reason: 'bonus/jarima' }).catch(() => {});
    if (pay) notifyVazifa(uid, { actor_id: req.user.id, type: 'maosh', title: b.kind === 'avans' ? 'Avans berildi' : 'Oylik to‘landi', body: `${money(amount)} — ${per}`, url: '/maosh' });
    res.status(201).json({ ok: true, id });
  } catch (e) {
    if (e instanceof LedgerError) return res.status(400).json({ error: e.message });
    throw e;
  }
}));

/** Vazifa'da kiritilgan avans/to'lovga hisob biriktirish */
r.put('/entries/:id/meta', bookkeeper, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const accountId = req.body?.account_id ? Number(req.body.account_id) : null;
  await tx(async (conn) => {
    await conn.query('INSERT INTO salary_meta (salary_entry_id, account_id) VALUES (?,?) ON DUPLICATE KEY UPDATE account_id = VALUES(account_id)', [id, accountId]);
    await postSalaryPayment(conn, id, req.user);
  });
  await audit(req.user, 'maosh_hisob', String(id), req.body);
  res.json({ ok: true });
}));

/**
 * Oylik kuni (1–31) — vazifa `users.payday` ga yoziladi (vazifa'da ham admin va
 * buxgalteriya belgilaydi). Jurnalga ta'sir qilmaydi: oylik oy oxirida hisoblanadi.
 */
r.put('/:uid/payday', bookkeeper, wrap(async (req, res) => {
  const uid = Number(req.params.uid);
  const day = Math.round(Number(req.body?.payday));
  if (!Number.isInteger(day) || day < 1 || day > 31) return res.status(400).json({ error: 'Oylik kuni 1 dan 31 gacha bo‘lishi kerak' });
  const u = await one(`SELECT id, payday FROM ${V('users')} WHERE id = ? AND role = 'xodim'`, [uid]);
  if (!u) return res.status(404).json({ error: 'Xodim topilmadi' });
  await q(`UPDATE ${V('users')} SET payday = ? WHERE id = ?`, [day, uid]);
  await audit(req.user, 'xodim_oylik_kuni', String(uid), { from: u.payday, to: day });
  res.json({ ok: true });
}));

/** Xodim → jamoa bo'limi (oyligi qaysi bo'lim xarajatiga yozilsin) */
r.put('/:uid/cc', bookkeeper, wrap(async (req, res) => {
  const cc = req.body?.cc_id ? Number(req.body.cc_id) : null;
  await q('INSERT INTO user_cc (vazifa_user_id, cc_id) VALUES (?,?) ON DUPLICATE KEY UPDATE cc_id = VALUES(cc_id)', [Number(req.params.uid), cc]);
  await audit(req.user, 'xodim_bolim', String(req.params.uid), { cc });
  runSync({ mongo: false, reason: 'xodim bo‘limi' }).catch(() => {});
  res.json({ ok: true });
}));

void monthRange;
export default r;
