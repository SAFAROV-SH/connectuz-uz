import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, salaryOnly, wrap } from '../lib/auth.js';
import { canSalary } from '../lib/perm.js';
import { okDate, okPeriod } from '../lib/time.js';
// Hisob-kitob chiqimlar bo'limi bilan umumiy — `server/src/lib/payroll.js`
import { SUMS, calc, carryFor, withCarry } from '../lib/payroll.js';

const r = Router();
r.use(auth);

// avans — oldindan berilgan pul, tolov — oylikning qolganini berish,
// bonus — ustama, jarima — ushlab qolinadigan summa.
const KINDS = ['avans', 'tolov', 'bonus', 'jarima'];

const detail = async (userId, period) => {
  const u = await one(
    `SELECT u.id, u.full_name, u.position, u.avatar, u.salary, u.payday,
       u.start_date, u.dismissed_period, ${SUMS()}
     FROM users u LEFT JOIN salary_entries e ON e.user_id = u.id AND e.period = ?
     WHERE u.id = ? GROUP BY u.id`, [period, userId]);
  if (!u) return null;

  const entries = await q(
    `SELECT e.*, a.full_name AS admin_name FROM salary_entries e LEFT JOIN users a ON a.id = e.admin_id
     WHERE e.user_id = ? AND e.period = ? ORDER BY e.entry_date DESC, e.id DESC`, [userId, period]);

  // Oxirgi 6 oy — joriy oylik miqdori asosida
  const months = await q(
    `SELECT period, ${SUMS('salary_entries')} FROM salary_entries
     WHERE user_id = ? GROUP BY period ORDER BY period DESC LIMIT 6`, [userId]);

  // Shu oy uchun qo'lda tuzatilgan qoldiq (bo'lsa) va avtomatik hisob qiymati
  const fix = await one(
    `SELECT c.amount, c.note, c.updated_at, a.full_name AS admin_name
       FROM salary_carry c LEFT JOIN users a ON a.id = c.admin_id
      WHERE c.user_id = ? AND c.period = ?`, [userId, period]);
  const auto = (await carryFor([u], period, { skipOwn: true }))[u.id];

  return {
    period,
    user: { id: u.id, full_name: u.full_name, position: u.position, avatar: u.avatar },
    // O'tgan oylardan qolgan summa ham qo'shiladi (`carryFor`, `lib/payroll.js`)
    summary: withCarry(calc(u), fix ? Number(fix.amount) : auto),
    carry_auto: auto,
    carry_fix: fix ? { ...fix, amount: Number(fix.amount) } : null,
    entries,
    months: months.map((m) => ({ period: m.period, ...calc(m, u.salary, u.payday) })),
  };
};

// Xodim — o'z maoshi; admin va buxgalteriya — barcha xodimlar kesimi
r.get('/', wrap(async (req, res) => {
  const period = okPeriod(req.query.period);
  if (!canSalary(req.user)) return res.json(await detail(req.user.id, period));

  const rows = await q(
    `SELECT u.id, u.full_name, u.position, u.avatar, u.status, u.salary, u.payday,
       u.start_date, u.dismissed_period, ${SUMS()}
     FROM users u LEFT JOIN salary_entries e ON e.user_id = u.id AND e.period = ?
     WHERE u.role = 'xodim' GROUP BY u.id ORDER BY u.full_name`, [period]);

  const carry = await carryFor(rows, period);
  // Qoldig'i shu oy uchun qo'lda tuzatilgan xodimlar — kartada belgi chiqadi
  const fixed = new Set((await q('SELECT user_id FROM salary_carry WHERE period = ?', [period])).map((x) => x.user_id));
  const staff = rows.map((u) => ({
    id: u.id, full_name: u.full_name, position: u.position, avatar: u.avatar, status: u.status,
    ...withCarry(calc(u), carry[u.id]), carry_fixed: fixed.has(u.id),
  }));
  const totals = staff.reduce((a, s) => ({
    salary: a.salary + s.salary, accrued: a.accrued + s.accrued,
    paid: a.paid + s.paid, avans: a.avans + s.avans, remaining: a.remaining + s.remaining,
    carry: a.carry + s.carry, due: a.due + s.due,
  }), { salary: 0, accrued: 0, paid: 0, avans: 0, remaining: 0, carry: 0, due: 0 });

  res.json({ period, staff, totals });
}));

r.get('/:userId', wrap(async (req, res) => {
  const id = Number(req.params.userId);
  if (!canSalary(req.user) && req.user.id !== id) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const data = await detail(id, okPeriod(req.query.period));
  if (!data) return res.status(404).json({ error: 'Xodim topilmadi' });
  res.json(data);
}));

// Oylik miqdori va to'lov kuni — admin va buxgalteriya belgilaydi
r.put('/:userId', salaryOnly, wrap(async (req, res) => {
  const salary = Math.max(0, Math.round(Number(req.body.salary) || 0));
  const payday = Math.min(31, Math.max(1, Math.round(Number(req.body.payday) || 5)));
  const rs = await q('UPDATE users SET salary = ?, payday = ? WHERE id = ?', [salary, payday, req.params.userId]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Xodim topilmadi' });
  res.json({ ok: true, salary, payday });
}));

// Avans/to'lov/bonus/jarima yozuvlarini admin va buxgalteriya kiritadi
r.post('/:userId/entries', salaryOnly, wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  const kind = KINDS.includes(req.body.kind) ? req.body.kind : 'avans';
  const amount = Math.round(Number(req.body.amount) || 0);
  const period = okPeriod(req.body.period);
  if (amount <= 0) return res.status(400).json({ error: 'Summani kiriting' });
  if (!(await one('SELECT id FROM users WHERE id = ?', [userId]))) return res.status(404).json({ error: 'Xodim topilmadi' });

  const date = okDate(req.body.entry_date);

  const rs = await q(
    `INSERT INTO salary_entries (user_id, admin_id, period, kind, amount, note, entry_date)
     VALUES (?,?,?,?,?,?,?)`,
    [userId, req.user.id, period, kind, amount, String(req.body.note || '').slice(0, 240), date]);

  res.status(201).json(await one(
    `SELECT e.*, a.full_name AS admin_name FROM salary_entries e LEFT JOIN users a ON a.id = e.admin_id
     WHERE e.id = ?`, [rs.insertId]));
}));

/**
 * «O'tgan oylardan qolgan» summani qo'lda belgilash — admin va buxgalteriya.
 * Manfiy summa — oylikdan ortiqcha olingan. Keyingi oylar shu qiymatdan
 * avtomatik davom etadi (`carryFor`, `lib/payroll.js`).
 */
r.put('/:userId/carry', salaryOnly, wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  const period = okPeriod(req.body.period);
  const amount = Math.round(Number(req.body.amount));
  if (!Number.isFinite(amount)) return res.status(400).json({ error: 'Summani kiriting' });
  if (!(await one('SELECT id FROM users WHERE id = ?', [userId]))) return res.status(404).json({ error: 'Xodim topilmadi' });

  await q(
    `INSERT INTO salary_carry (user_id, admin_id, period, amount, note) VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE admin_id = VALUES(admin_id), amount = VALUES(amount), note = VALUES(note)`,
    [userId, req.user.id, period, amount, String(req.body.note || '').slice(0, 240)]);
  res.json({ ok: true, period, amount });
}));

// Tuzatishni olib tashlash — avtomatik hisob qaytadi
r.delete('/:userId/carry', salaryOnly, wrap(async (req, res) => {
  await q('DELETE FROM salary_carry WHERE user_id = ? AND period = ?',
    [Number(req.params.userId), okPeriod(req.query.period)]);
  res.json({ ok: true });
}));

r.delete('/entries/:id', salaryOnly, wrap(async (req, res) => {
  await q('DELETE FROM salary_entries WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default r;
