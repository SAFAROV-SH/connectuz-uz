/**
 * Chiqimlar — kompaniya sarf-xarajatlari va ularning analitikasi.
 *
 * ADMIN VA BUXGALTERIYA IXTIYORIDA (`financeOnly` butun routerga qo'yilgan):
 * admin, hamda MOLIYA bo'limi a'zolari (`departments.finance = 1`). Boshqa
 * bo'lim boshlig'i ham, oddiy xodim ham bu ma'lumotni ko'rmaydi — pul ma'lumoti
 * kompaniyaning ichki ishi. Chiqimni yozib boradigan odam uni ko'rishi ham
 * kerak, shuning uchun huquq bo'lim a'zoligi orqali beriladi (`canExpenses`,
 * `lib/perm.js`), alohida rol ochilmaydi.
 *
 * DIQQAT: bu sahifada oyning UMUMIY ish haqi summasi ko'rinadi (eng katta
 * chiqim sifatida). Xodimlarning ALOHIDA oyliklari esa bu yerda yo'q —
 * ular faqat maosh bo'limida, faqat adminda qoladi.
 *
 * IKKI XIL CHIQIM bor va ular boshqa-boshqa joydan keladi:
 *   1. Qo'lda kiritiladigan chiqim (`expenses`) — kommunal, ijara, reklama…
 *      Har biri KATEGORIYAGA tegishli, kategoriya esa bir marta yozilib
 *      keyin qayta tanlanadi (`expense_categories`).
 *   2. Xodimlarning ish haqi — u alohida kiritilmaydi, `users.salary` va
 *      `salary_entries` dan O'ZI hisoblanadi (`lib/payroll.js`). Aks holda
 *      admin bir xil raqamni ikki joyga yozishi kerak bo'lardi va ular
 *      albatta bir-biriga to'g'ri kelmay qolardi.
 *
 * Umumiy chiqim = qo'lda kiritilganlari + o'sha oyning ish haqi.
 */

import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, financeOnly, wrap } from '../lib/auth.js';
import { okDate, okPeriod, monthRange, shiftPeriod, period as currentPeriod } from '../lib/time.js';
import { payrollFor } from '../lib/payroll.js';

const r = Router();
r.use(auth, financeOnly);

/**
 * Kategoriya ranglari — analitikadagi ustun va belgi rangi.
 * Mijozdagi `EXPENSE_COLORS` (client/src/lib/utils.js) shu ro'yxat bilan
 * bir xil bo'lishi kerak; noma'lum rang kelsa `brand` ga tushadi.
 */
const COLORS = ['brand', 'emerald', 'amber', 'rose', 'violet', 'cyan', 'orange', 'ink'];
const okColor = (c) => (COLORS.includes(String(c)) ? String(c) : 'brand');

/**
 * Analitika necha oyni ko'rsatadi (tanlangan oy bilan birga).
 *
 * Ikkita: tanlangan oy va undan oldingisi. Kerak bo'lgan savol bitta —
 * «o'tgan oyga nisbatan qanday?», uzun qator esa faqat ustunlarni
 * ingichkalashtirib, taqqoslashni qiyinlashtiradi.
 */
const TREND_MONTHS = 2;

const cleanName = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 120);

/** Summa — butun son, manfiy bo'lmaydi (chiqim «minus» qilib kiritilmaydi) */
const okAmount = (v) => Math.max(0, Math.round(Number(v) || 0));

const CATEGORY_SELECT = `
  SELECT c.id, c.name, c.color, c.note, c.created_at,
    (SELECT COUNT(*) FROM expenses e WHERE e.category_id = c.id) AS uses,
    (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.category_id = c.id) AS total_all
  FROM expense_categories c`;

const EXPENSE_SELECT = `
  SELECT e.id, e.category_id, e.amount, e.note, e.spend_date, e.created_at,
    c.name AS category_name, c.color AS category_color, a.full_name AS admin_name
  FROM expenses e
  LEFT JOIN expense_categories c ON c.id = e.category_id
  LEFT JOIN users a ON a.id = e.admin_id`;

const num = (v) => Number(v) || 0;

/* ————————————————— Kategoriyalar ————————————————— */

/**
 * Kategoriyani nomi bo'yicha topadi, bo'lmasa yaratadi.
 *
 * Formadan kategoriya IKKI ko'rinishda kelishi mumkin: mavjudining `id` si yoki
 * yangisining nomi. Ikkalasi ham shu yerda bitta natijaga keladi, shuning uchun
 * admin «yangi kategoriya yozish» va «chiqim qo'shish» ni ikki qadamga
 * bo'lmasdan, bitta oynada bajaradi.
 *
 * Nomi katta-kichik harfidan qat'i nazar bir xil hisoblanadi (`utf8mb4_unicode_ci`
 * solishtirish shuni beradi) — «Kommunal» va «kommunal» ikkita kategoriya bo'lib
 * ketmasligi uchun.
 */
const resolveCategory = async ({ category_id, category_name, category_color }) => {
  if (category_id) {
    const found = await one('SELECT id FROM expense_categories WHERE id = ?', [Number(category_id)]);
    if (!found) return { ok: false, error: 'Kategoriya topilmadi' };
    return { ok: true, id: found.id };
  }
  const name = cleanName(category_name);
  if (!name) return { ok: true, id: null };   // kategoriyasiz chiqim ham bo'lishi mumkin

  const exists = await one('SELECT id FROM expense_categories WHERE name = ?', [name]);
  if (exists) return { ok: true, id: exists.id };

  const rs = await q('INSERT INTO expense_categories (name, color) VALUES (?,?)',
    [name, okColor(category_color)]);
  return { ok: true, id: rs.insertId, created: true };
};

r.get('/categories', wrap(async (_req, res) => {
  const rows = await q(`${CATEGORY_SELECT} ORDER BY c.name`);
  res.json(rows.map((c) => ({ ...c, uses: num(c.uses), total_all: num(c.total_all) })));
}));

r.post('/categories', wrap(async (req, res) => {
  const name = cleanName(req.body.name);
  if (!name) return res.status(400).json({ error: 'Kategoriya nomini kiriting' });
  if (await one('SELECT id FROM expense_categories WHERE name = ?', [name]))
    return res.status(409).json({ error: 'Bunday kategoriya allaqachon bor' });
  const rs = await q('INSERT INTO expense_categories (name, color, note) VALUES (?,?,?)',
    [name, okColor(req.body.color), String(req.body.note || '').trim().slice(0, 255)]);
  res.status(201).json(await one(`${CATEGORY_SELECT} WHERE c.id = ?`, [rs.insertId]));
}));

r.put('/categories/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one('SELECT * FROM expense_categories WHERE id = ?', [id]);
  if (!cur) return res.status(404).json({ error: 'Kategoriya topilmadi' });
  const name = cleanName(req.body.name ?? cur.name);
  if (!name) return res.status(400).json({ error: 'Kategoriya nomini kiriting' });
  const dup = await one('SELECT id FROM expense_categories WHERE name = ? AND id <> ?', [name, id]);
  if (dup) return res.status(409).json({ error: 'Bunday nomli kategoriya allaqachon bor' });
  await q('UPDATE expense_categories SET name = ?, color = ?, note = ? WHERE id = ?',
    [name, okColor(req.body.color ?? cur.color),
      String(req.body.note ?? cur.note ?? '').trim().slice(0, 255), id]);
  res.json(await one(`${CATEGORY_SELECT} WHERE c.id = ?`, [id]));
}));

/**
 * Kategoriyani o'chirish. Chiqimlarning O'ZI o'chmaydi — ular «Kategoriyasiz»
 * bo'lib qoladi (`ON DELETE SET NULL`), chunki pul baribir sarflangan va uni
 * hisobotdan yo'qotib yuborish xatolik bo'lardi.
 */
r.delete('/categories/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const used = await one('SELECT COUNT(*) c FROM expenses WHERE category_id = ?', [id]);
  const rs = await q('DELETE FROM expense_categories WHERE id = ?', [id]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Kategoriya topilmadi' });
  res.json({ ok: true, orphaned: num(used?.c) });
}));

/* ————————————————— Chiqimlar ————————————————— */

r.post('/', wrap(async (req, res) => {
  const amount = okAmount(req.body.amount);
  if (amount <= 0) return res.status(400).json({ error: 'Summani kiriting' });

  const cat = await resolveCategory(req.body);
  if (!cat.ok) return res.status(400).json({ error: cat.error });

  const rs = await q(
    'INSERT INTO expenses (category_id, admin_id, amount, note, spend_date) VALUES (?,?,?,?,?)',
    [cat.id, req.user.id, amount, String(req.body.note || '').trim().slice(0, 255), okDate(req.body.spend_date)]);

  res.status(201).json(await one(`${EXPENSE_SELECT} WHERE e.id = ?`, [rs.insertId]));
}));

r.put('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one('SELECT * FROM expenses WHERE id = ?', [id]);
  if (!cur) return res.status(404).json({ error: 'Chiqim topilmadi' });

  const amount = req.body.amount === undefined ? num(cur.amount) : okAmount(req.body.amount);
  if (amount <= 0) return res.status(400).json({ error: 'Summani kiriting' });

  // Kategoriya maydoni umuman yuborilmagan bo'lsa — tegilmaydi
  let categoryId = cur.category_id;
  if (req.body.category_id !== undefined || req.body.category_name !== undefined) {
    const cat = await resolveCategory(req.body);
    if (!cat.ok) return res.status(400).json({ error: cat.error });
    categoryId = cat.id;
  }

  await q('UPDATE expenses SET category_id = ?, amount = ?, note = ?, spend_date = ? WHERE id = ?',
    [categoryId, amount,
      String(req.body.note ?? cur.note ?? '').trim().slice(0, 255),
      req.body.spend_date === undefined ? cur.spend_date : okDate(req.body.spend_date),
      id]);

  res.json(await one(`${EXPENSE_SELECT} WHERE e.id = ?`, [id]));
}));

r.delete('/:id', wrap(async (req, res) => {
  const rs = await q('DELETE FROM expenses WHERE id = ?', [Number(req.params.id)]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Chiqim topilmadi' });
  res.json({ ok: true });
}));

/* ————————————————— Analitika ————————————————— */

/**
 * Bir oyning to'liq manzarasi — sahifa shu bitta so'rov bilan chiziladi.
 *
 * Javob ichida:
 *   categories — tanlash uchun barcha kategoriyalar;
 *   entries    — shu oydagi chiqimlar ro'yxati;
 *   breakdown  — kategoriya kesimi (ish haqi ham shu ro'yxatda, alohida qator);
 *   payroll    — ish haqi tafsiloti;
 *   totals     — chiqim / ish haqi / jami va yillik yig'indi;
 *   months     — tanlangan oy va oldingisi (ustunli grafik uchun).
 */
r.get('/', wrap(async (req, res) => {
  const period = okPeriod(req.query.period);
  const [from, to] = monthRange(period);

  const categories = await q(`${CATEGORY_SELECT} ORDER BY c.name`);
  const entries = await q(
    `${EXPENSE_SELECT} WHERE e.spend_date >= ? AND e.spend_date < ?
     ORDER BY e.spend_date DESC, e.id DESC`, [from, to]);

  // Kategoriya kesimi — shu oyda yozuvi bo'lganlari
  const byCategory = await q(
    `SELECT e.category_id AS id, c.name, c.color,
            SUM(e.amount) AS total, COUNT(*) AS uses
       FROM expenses e LEFT JOIN expense_categories c ON c.id = e.category_id
      WHERE e.spend_date >= ? AND e.spend_date < ?
      GROUP BY e.category_id ORDER BY total DESC`, [from, to]);

  const payroll = await payrollFor(period);

  const spent = byCategory.reduce((a, b) => a + num(b.total), 0);
  const total = spent + payroll.accrued;

  /**
   * Ish haqi kesimda ALOHIDA qator sifatida turadi (`kind: 'payroll'`).
   * `id: null` va o'chirib bo'lmaydigan bu qator mijozda boshqacha chiziladi —
   * uni haqiqiy kategoriya bilan chalkashtirib bo'lmaydi.
   */
  const share = (v) => (total > 0 ? Math.round((v / total) * 1000) / 10 : 0);
  const breakdown = [
    ...(payroll.accrued !== 0 ? [{
      kind: 'payroll', id: null, name: 'Xodimlar ish haqi', color: 'violet',
      total: payroll.accrued, uses: payroll.staff, share: share(payroll.accrued),
    }] : []),
    ...byCategory.map((b) => ({
      kind: 'category',
      id: b.id, name: b.name || 'Kategoriyasiz', color: b.id ? (b.color || 'brand') : 'ink',
      total: num(b.total), uses: num(b.uses), share: share(num(b.total)),
    })),
  ].sort((a, b) => b.total - a.total);

  // Tanlangan oy va undan oldingilari — ustunli grafik uchun (eng eskisi chapda)
  const periods = Array.from({ length: TREND_MONTHS }, (_, i) => shiftPeriod(period, i - TREND_MONTHS + 1));
  const [trendFrom] = monthRange(periods[0]);
  const spentByMonth = await q(
    `SELECT DATE_FORMAT(spend_date, '%Y-%m') AS period, SUM(amount) AS total
       FROM expenses WHERE spend_date >= ? AND spend_date < ? GROUP BY period`, [trendFrom, to]);
  const spentMap = Object.fromEntries(spentByMonth.map((m) => [m.period, num(m.total)]));

  const payrollByMonth = await q(
    `SELECT period,
            COALESCE(SUM(CASE WHEN kind = 'bonus'  THEN amount END), 0) AS bonus,
            COALESCE(SUM(CASE WHEN kind = 'jarima' THEN amount END), 0) AS jarima
       FROM salary_entries
      WHERE period BETWEEN ? AND ? AND user_id IN (SELECT id FROM users WHERE role = 'xodim')
      GROUP BY period`, [periods[0], period]);
  const payrollMap = Object.fromEntries(payrollByMonth.map((m) => [m.period, m]));

  const months = periods.map((p) => {
    const adj = payrollMap[p];
    // Oylik miqdori tarixiy emas — joriy oyliklar asosida (mijozda shunday izohlanadi)
    const pay = payroll.salary + num(adj?.bonus) - num(adj?.jarima);
    const exp = spentMap[p] || 0;
    return { period: p, expenses: exp, payroll: pay, total: exp + pay };
  });

  // Joriy yil bo'yicha qo'lda kiritilgan chiqimlar
  const year = period.slice(0, 4);
  const yearRow = await one(
    `SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS uses
       FROM expenses WHERE spend_date >= ? AND spend_date < ?`,
    [`${year}-01-01`, `${Number(year) + 1}-01-01`]);

  res.json({
    period,
    is_current: period === currentPeriod(),
    categories: categories.map((c) => ({ ...c, uses: num(c.uses), total_all: num(c.total_all) })),
    entries,
    breakdown,
    payroll,
    totals: {
      expenses: spent,
      payroll: payroll.accrued,
      total,
      count: entries.length,
      year_expenses: num(yearRow?.total),
      year_count: num(yearRow?.uses),
      year,
    },
    months,
  });
}));

export default r;
