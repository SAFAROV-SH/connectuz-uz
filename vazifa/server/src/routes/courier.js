/**
 * Kuryer balansi — API.
 *
 * KIM NIMANI KO'RADI (chegara `server/src/lib/perm.js` da):
 *   buxgalter (admin va moliya bo'limi) — barcha kuryerlarni, balans beradi,
 *       kuryerdan pul oladi, hamkorlarni yuritadi, istalgan yozuvni to'g'irlaydi;
 *   kuryer — FAQAT o'zini: balansi, tarixi, xarajat va tezkor zakaz tushumi.
 *
 * Chegara IKKI qavat: routerga `courierOnly` qo'yilgan (bo'limni umuman
 * ko'rmaydiganlar shu yerda to'xtaydi), ichkarida esa har bir amal
 * `canCourierAdmin` bilan yana tekshiriladi. Mijozdagi tugmalar faqat
 * ko'rinish uchun.
 *
 * BALANS DAVRGA BOG'LIQ EMAS. `?period=YYYY-MM` faqat tarixni va hamkorlar
 * kesimini filtrlaydi; balansning o'zi HAR DOIM butun tarix bo'yicha
 * hisoblanadi (`lib/courier.js`). Oy almashgani bilan kuryer qo'lidagi pul
 * yo'qolmaydi.
 *
 * RO'YXATDAN CHIQIB KETMAYDI. Kuryerlar ro'yxatiga bo'lim a'zolaridan tashqari
 * balansi NOLGA TENG BO'LMAGAN har qanday xodim ham kiradi. Ya'ni odam kuryerlar
 * bo'limidan chiqarilsa ham, qo'lida pul qolgan bo'lsa u ekrandan yo'qolmaydi —
 * aks holda hisob-kitob ochiq qolib, pul kimdaligi ko'rinmay ketardi.
 *
 * KIMLAR KURYER ekanini ham shu yerdan boshqariladi (`/staff`) — kim hisobni
 * yuritsa, ro'yxatni ham o'sha to'ldiradi. A'zolik esa yangi joyga emas,
 * o'sha `user_departments` ga yoziladi (pastdagi «Kuryerlar ro'yxati» bo'limi).
 */

import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, courierOnly, wrap } from '../lib/auth.js';
import { canCourierAdmin } from '../lib/perm.js';
import { DEPTS_JSON, deptsOf } from '../lib/depts.js';
import {
  okDate, okTime, okPeriod, monthRange, today, shiftDate, dayRange, weekRange, lastDayOf,
  period as currentPeriod,
} from '../lib/time.js';
import { notify, notifyMany } from '../lib/push.js';
import {
  MONTH_KEYS, BALANCE, KIND_SUMS, KIND_COUNTS, TARGET_SUMS, balanceOf, kindsOf, emptyMonth,
  ORDER_COUNTS, ORDER_PARAMS, ordersOf, emptyOrders, sumOrders,
  okKind, okMethod, okColor, cleanName, isLeadKind, isSelfKind, noteRequired,
  cleanItems, finalAmount, saveItems, withItems, resolvePartner,
} from '../lib/courier.js';

const r = Router();
r.use(auth, courierOnly);

const num = (v) => Number(v) || 0;
const money = (n) => `${num(n).toLocaleString('ru-RU')} so‘m`;

/**
 * Kuryerlar bo'limi a'zolari — ro'yxat va tekshiruv uchun yagona shart.
 * Moliya bo'limi a'zosi kuryer bo'limida tursa ham kuryer SANALMAYDI —
 * u buxgalter (`canCourierAdmin`, `server/src/lib/perm.js`).
 */
const IN_COURIER_DEPT = `(SELECT COUNT(*) FROM user_departments ud
    JOIN departments d ON d.id = ud.department_id
   WHERE ud.user_id = u.id AND d.courier = 1
     AND NOT EXISTS (SELECT 1 FROM user_departments fu JOIN departments fd ON fd.id = fu.department_id
                      WHERE fu.user_id = u.id AND fd.finance = 1))`;

const ENTRY_SELECT = `
  SELECT e.id, e.courier_id, e.kind, e.method, e.amount, e.partner_id, e.note,
         e.entry_date, TIME_FORMAT(e.entry_time, '%H:%i') AS entry_time, e.created_by, e.created_at,
         p.name AS partner_name, p.color AS partner_color,
         c.full_name AS courier_name, c.avatar AS courier_avatar,
         a.full_name AS author_name
    FROM courier_entries e
    LEFT JOIN partners p ON p.id = e.partner_id
    LEFT JOIN users c ON c.id = e.courier_id
    LEFT JOIN users a ON a.id = e.created_by`;

const PARTNER_SELECT = `
  SELECT p.id, p.name, p.color, p.phone, p.note, p.created_at,
    (SELECT COUNT(*) FROM courier_entries e WHERE e.partner_id = p.id) AS uses,
    (SELECT COALESCE(SUM(e.amount), 0) FROM courier_entries e
      WHERE e.partner_id = p.id AND e.kind = 'xarajat') AS total_all
  FROM partners p`;

const partnerView = (p) => ({ ...p, uses: num(p.uses), total_all: num(p.total_all) });

/**
 * Yozuvni tahrirlash/o'chirish huquqi.
 *
 * Buxgalter — hammasini (u hisobni yuritadi va xatoni to'g'irlaydi).
 * Kuryer — faqat O'ZI O'ZIGA yozganini. Shart IKKI tomonlama (`courier_id` VA
 * `created_by`) — vazifalardagi `controls` bilan bir xil mantiq: aks holda
 * buxgalter kiritgan to'g'irlashni kuryer o'chirib yuborardi.
 *
 * «Berildi» kuryerga umuman yopiq: pulni unga buxgalter bergan, uni olgan odam
 * yozuvni o'zi bekor qila olmaydi. Qolganlari — o'zi yozgani bo'lsa — ochiq
 * (`isSelfKind`), chunki xato terilgan summani tuzatish uning o'z ishi.
 */
const canEditEntry = (u, e) => {
  if (canCourierAdmin(u)) return true;
  if (!isSelfKind(e.kind)) return false;
  return Number(e.courier_id) === Number(u.id) && Number(e.created_by) === Number(u.id);
};

/** Buxgalterlar — kuryer pulni topshirganda xabar shularga ketadi */
const accountants = () => q(
  `SELECT u.id FROM users u
    WHERE u.status <> 'nofaol' AND u.dismissed_at IS NULL
      AND (u.role = 'admin' OR EXISTS (
        SELECT 1 FROM user_departments ud JOIN departments d ON d.id = ud.department_id
         WHERE ud.user_id = u.id AND d.finance = 1))`);

/** Kuryerni ochadi va u haqiqatan hisob yuritiladigan odammi — tekshiradi */
const loadCourier = (id) => one(
  `SELECT u.id, u.full_name, u.position, u.avatar, u.status, u.role,
     ${IN_COURIER_DEPT} AS in_dept,
     (SELECT COUNT(*) FROM courier_entries x WHERE x.courier_id = u.id) AS entries_count
   FROM users u WHERE u.id = ?`, [id]);

/* ————————————————— Hamkorlar ————————————————— */
//
// Ro'yxatni KURYER ham o'qiy oladi (xarajat yozayotganda tanlashi kerak),
// lekin o'zgartirishni faqat buxgalter qiladi.

const manageOnly = (req, res, next) => (canCourierAdmin(req.user)
  ? next()
  : res.status(403).json({ error: 'Bu ro‘yxatni buxgalteriya yuritadi' }));

r.get('/partners', wrap(async (_req, res) => {
  const rows = await q(`${PARTNER_SELECT} ORDER BY p.name`);
  res.json(rows.map(partnerView));
}));

r.post('/partners', manageOnly, wrap(async (req, res) => {
  const name = cleanName(req.body.name);
  if (!name) return res.status(400).json({ error: 'Hamkor nomini kiriting' });
  if (await one('SELECT id FROM partners WHERE name = ?', [name]))
    return res.status(409).json({ error: 'Bunday hamkor allaqachon bor' });
  const rs = await q('INSERT INTO partners (name, color, phone, note) VALUES (?,?,?,?)', [
    name, okColor(req.body.color),
    String(req.body.phone || '').trim().slice(0, 40),
    String(req.body.note || '').trim().slice(0, 255)]);
  res.status(201).json(partnerView(await one(`${PARTNER_SELECT} WHERE p.id = ?`, [rs.insertId])));
}));

r.put('/partners/:id', manageOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one('SELECT * FROM partners WHERE id = ?', [id]);
  if (!cur) return res.status(404).json({ error: 'Hamkor topilmadi' });
  const name = cleanName(req.body.name ?? cur.name);
  if (!name) return res.status(400).json({ error: 'Hamkor nomini kiriting' });
  if (await one('SELECT id FROM partners WHERE name = ? AND id <> ?', [name, id]))
    return res.status(409).json({ error: 'Bunday nomli hamkor allaqachon bor' });
  await q('UPDATE partners SET name = ?, color = ?, phone = ?, note = ? WHERE id = ?', [
    name, okColor(req.body.color ?? cur.color),
    String(req.body.phone ?? cur.phone ?? '').trim().slice(0, 40),
    String(req.body.note ?? cur.note ?? '').trim().slice(0, 255), id]);
  res.json(partnerView(await one(`${PARTNER_SELECT} WHERE p.id = ?`, [id])));
}));

/**
 * Hamkorni o'chirish. Xarajatlarning O'ZI o'chmaydi — ular «Boshqa xarajatlar»
 * ga o'tadi (`ON DELETE SET NULL`, turi `partner_id` dan chiqadi) va balans o'zgarmaydi: pul baribir sarflangan,
 * uni hisobdan yo'qotib yuborish xato bo'lardi (chiqimlardagi kategoriyalar
 * bilan bir xil qoida).
 */
r.delete('/partners/:id', manageOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const used = await one('SELECT COUNT(*) c FROM courier_entries WHERE partner_id = ?', [id]);
  const rs = await q('DELETE FROM partners WHERE id = ?', [id]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Hamkor topilmadi' });
  res.json({ ok: true, orphaned: num(used?.c) });
}));

/* ————————————————— Kuryerlar ro'yxati ————————————————— */
//
// Kuryer — bu KURYER bo'limi (`departments.courier = 1`) a'zosi. Alohida
// «kuryerlar» jadvali ATAYLAB ochilmagan: a'zolik tizimning qolgan qismidagi
// bilan bir joyda — `user_departments` da. Shuning uchun quyidagi uchta manzil
// yangi ma'lumot emas, o'sha jadvalga YANGI ESHIK: buxgalter kuryerni shu
// sahifaning o'zidan qo'shadi va chiqaradi, `/bolimlar` ga (u faqat adminda
// ochiladi) borishi shart emas. Xodim formasidagi «Bo'limlari» va bo'lim
// kartasidagi «A'zolar» ham xuddi shu qatorlarni yozadi — uchalasi bir-biriga
// xalaqit bermaydi.

/** Balans yuritiladigan xodimlar — bo'lim a'zolari va hisobi ochiq qolganlar */
const courierRows = (only = null) => q(
  `SELECT u.id, u.full_name, u.position, u.avatar, u.status,
     ${IN_COURIER_DEPT} AS in_dept,
     ${BALANCE()},
     MAX(e.entry_date) AS last_date,
     COUNT(e.id) AS entries_count
   FROM users u
   LEFT JOIN courier_entries e ON e.courier_id = u.id
   ${only ? 'WHERE u.id = ?' : ''}
   GROUP BY u.id
   HAVING (in_dept > 0 OR balance <> 0 OR entries_count > 0)
   ORDER BY (in_dept > 0) DESC, balance DESC, u.full_name`,
  only ? [only] : []);

const baseCourier = (u) => ({
  id: u.id,
  full_name: u.full_name,
  position: u.position,
  avatar: u.avatar,
  status: u.status,
  in_dept: num(u.in_dept) > 0,
  entries_count: num(u.entries_count),
  last_date: u.last_date || null,
  ...balanceOf(u),
});

/**
 * Kuryer bo'limlari — odatda bitta, lekin bir nechtasi ham bo'lishi mumkin.
 *
 * `finance` ham olinadi: bitta bo'limga ikkala belgi qo'yilgan bo'lsa (masalan
 * Buxgalteriyaning o'ziga), unga qo'shilgan kuryer Chiqimlarni ham ko'rib
 * qoladi va boshqa kuryerlarning pulini boshqaradi. Bu xato konfiguratsiya —
 * mijoz uni ro'yxat oynasida ogohlantirish bilan ko'rsatadi.
 */
const courierDepts = () => q(
  `SELECT d.id, d.name, d.finance,
     (SELECT COUNT(*) FROM user_departments ud WHERE ud.department_id = d.id) AS members
   FROM departments d WHERE d.courier = 1 ORDER BY d.name`);

/**
 * Kuryer qilib qo'shish mumkin bo'lgan xodimlar.
 *
 * Ishdan bo'shatilgan va bloklangan xodim ro'yxatga tushmaydi — unga pul
 * berilmaydi. Admin ham tushmaydi: uning ekrani har doim buxgalter ko'rinishi,
 * ya'ni «Balansim» sahifasini umuman ko'rmaydi va hamyoni ochilib qolsa
 * uni faqat boshqa birov ko'radigan bo'lardi.
 */
const courierCandidates = () => q(
  `SELECT u.id, u.full_name, u.position, u.avatar, u.status,
     ${DEPTS_JSON()} AS departments_json
   FROM users u
   WHERE u.role <> 'admin' AND u.dismissed_at IS NULL AND u.status <> 'nofaol'
     AND ${IN_COURIER_DEPT} = 0
   ORDER BY u.full_name`);

/** Hozirgi balans — bo'limdan chiqarishdan oldin ogohlantirish uchun */
const balanceNow = async (userId) => balanceOf(
  await one(`SELECT ${BALANCE()} FROM courier_entries e WHERE e.courier_id = ?`, [userId]));

/** Ro'yxatni boshqarish oynasi shu javob bilan chiziladi */
r.get('/staff', manageOnly, wrap(async (_req, res) => {
  const [departments, rows, free] = await Promise.all([courierDepts(), courierRows(), courierCandidates()]);
  res.json({
    departments: departments.map((d) => ({ id: d.id, name: d.name, finance: Boolean(d.finance), members: num(d.members) })),
    couriers: rows.map(baseCourier),
    candidates: free.map((u) => ({
      id: u.id, full_name: u.full_name, position: u.position,
      avatar: u.avatar, status: u.status, departments: deptsOf(u),
    })),
  });
}));

/**
 * Yangi kuryer — xodimni kuryerlar bo'limiga qo'shadi.
 *
 * Bo'lim bir nechta bo'lsa `department_id` bilan tanlanadi, aks holda
 * yagonasiga tushadi. Xodimning BOSHQA bo'limlardagi a'zoligiga tegilmaydi:
 * marketolog ham, kuryer ham bo'lib qolishi mumkin.
 */
r.post('/staff', manageOnly, wrap(async (req, res) => {
  const userId = Number(req.body?.user_id);
  if (!userId) return res.status(400).json({ error: 'Xodimni tanlang' });

  const depts = await courierDepts();
  if (!depts.length) {
    return res.status(400).json({
      error: 'Kuryerlar bo‘limi belgilanmagan — Bo‘limlar bo‘limida bittasiga «Kuryer hisobi» belgisini qo‘ying',
    });
  }
  const target = req.body?.department_id
    ? depts.find((d) => Number(d.id) === Number(req.body.department_id))
    : depts[0];
  if (!target) return res.status(404).json({ error: 'Kuryerlar bo‘limi topilmadi' });

  const u = await one('SELECT id, full_name, role, status, dismissed_at FROM users WHERE id = ?', [userId]);
  if (!u) return res.status(404).json({ error: 'Xodim topilmadi' });
  if (u.role === 'admin') return res.status(400).json({ error: 'Adminda kuryer hamyoni ochilmaydi' });
  if (u.dismissed_at || u.status === 'nofaol')
    return res.status(400).json({ error: 'Bu xodimning hisobi faol emas' });

  await q('INSERT IGNORE INTO user_departments (user_id, department_id) VALUES (?,?)', [u.id, target.id]);

  // Xodim menyusida «Balansim» paydo bo'ladi — buni u darhol bilsin
  await notify(u.id, {
    actorId: req.user.id,
    type: 'balans',
    title: 'Sizga kuryer hisobi ochildi',
    body: `${target.name} — qo‘lingizdagi pul «Balansim» bo‘limida ko‘rinadi`,
    url: '/kuryer',
  }).catch(() => {});

  res.status(201).json({ ok: true, department: { id: target.id, name: target.name } });
}));

/**
 * Kuryerni ro'yxatdan chiqarish — BARCHA kuryer bo'limlaridan olib tashlaydi
 * (ikkitasida qolib ketsa hamyoni yopilmagan bo'lardi). Boshqa bo'limlardagi
 * a'zoligi va xodimning o'zi joyida qoladi.
 *
 * YOZUVLAR O'CHIRILMAYDI. Qo'lida pul qolgan bo'lsa u ro'yxatda «Bo'limda emas»
 * belgisi bilan turaveradi — aks holda hisob-kitob ochiq qolib, pul kimdaligi
 * ekrandan yo'qolib ketardi. Shu sababli javobda balans ham qaytadi.
 */
r.delete('/staff/:userId', manageOnly, wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  const rs = await q(
    `DELETE FROM user_departments
      WHERE user_id = ? AND department_id IN (SELECT id FROM departments WHERE courier = 1)`, [userId]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Bu xodim kuryerlar bo‘limida emas' });

  // Bo'limdan chiqarilgan boshliq mas'ullikdan ham ozod bo'ladi — «a'zo bo'lmagan
  // boshliq» holati bo'lmasin (`PUT /api/departments/:id/members` dagi qoida).
  await q('UPDATE departments SET director_id = NULL WHERE courier = 1 AND director_id = ?', [userId]);

  res.json({ ok: true, ...(await balanceNow(userId)) });
}));

/* ————————————————— Yozuvlar ————————————————— */

/** Yozuvni to'liq ko'rinishda qaytaradi (mahsulotlari bilan) */
const entryById = async (id) => {
  const [row] = await withItems(await q(`${ENTRY_SELECT} WHERE e.id = ?`, [id]));
  return row || null;
};

/**
 * Yangi yozuv.
 *
 * `berildi` — FAQAT buxgalter: kuryer o'ziga o'zi pul yozib qo'ymasin.
 * `xarajat`, `tushum` va `qaytardi` — kuryerning o'zi ham, buxgalter ham.
 * Summa: mahsulotlar biriktirilgan bo'lsa ULARDAN hisoblanadi.
 */
r.post('/:userId/entries', wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  const b = req.body || {};

  if (!canCourierAdmin(req.user) && userId !== req.user.id)
    return res.status(403).json({ error: 'Faqat o‘z hisobingizga yozuv qo‘sha olasiz' });

  const kind = okKind(b.kind);
  if (!kind) return res.status(400).json({ error: 'Yozuv turi noto‘g‘ri' });
  if (!isSelfKind(kind) && !canCourierAdmin(req.user))
    return res.status(403).json({ error: 'Balansni faqat buxgalteriya to‘ldiradi' });

  const c = await loadCourier(userId);
  if (!c) return res.status(404).json({ error: 'Xodim topilmadi' });
  // Hisob faqat kuryerlar bo'limi a'zolariga ochiladi. Bo'limdan chiqarilgan,
  // lekin tarixi bor odam bundan mustasno: uning hisobini yopish kerak.
  if (!num(c.in_dept) && !num(c.entries_count))
    return res.status(400).json({ error: 'Bu xodim kuryerlar bo‘limida emas — avval bo‘limga qo‘shing' });

  const items = kind === 'xarajat' ? cleanItems(b.items) : [];
  const amount = finalAmount(b.amount, items);
  if (amount <= 0) return res.status(400).json({ error: 'Summani kiriting' });

  const partner = kind === 'xarajat'
    ? await resolvePartner(b)
    : { ok: true, id: null };
  if (!partner.ok) return res.status(400).json({ error: partner.error });

  // Hamkor tanlanmagan xarajatda pul qayerga ketgani faqat izohdan ma'lum
  // bo'ladi, shuning uchun u bo'sh qolmaydi (`noteRequired`).
  const note = String(b.note || '').trim().slice(0, 255);
  if (noteRequired(kind, partner.id) && !note)
    return res.status(400).json({ error: 'Hamkor tanlanmadi — pul nimaga ishlatilganini izohda yozing' });

  const rs = await q(
    `INSERT INTO courier_entries (courier_id, kind, method, amount, partner_id, note, entry_date, entry_time, created_by)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [userId, kind, okMethod(b.method), amount, partner.id,
      note, okDate(b.entry_date), okTime(b.entry_time), req.user.id]);

  await saveItems(rs.insertId, items);

  /**
   * Pul qo'lma-qo'l o'tgan bo'lsa IKKINCHI tomon buni darhol bilishi kerak.
   *
   * Buxgalter yozgan bo'lsa — xabar kuryerga (u o'z balansini tekshirib
   * turadi). Kuryer PULNI O'ZI TOPSHIRGAN bo'lsa — xabar buxgalteriyaga:
   * aks holda pul kelgani ekranda ko'rinardi-yu, hech kim buni bilmasdi.
   * O'z amali uchun xabar ketmaydi (`notify` actorni tashlab yuboradi).
   */
  if (isLeadKind(kind)) {
    const pocket = okMethod(b.method) === 'karta' ? 'kartaga' : 'naqd';
    const mine = Number(userId) === Number(req.user.id);

    if (mine) {
      const staff = await accountants();
      await notifyMany(staff.map((s) => s.id), {
        actorId: req.user.id,
        type: 'balans',
        title: 'Kuryer pulni topshirdi',
        body: `${req.user.full_name} — ${money(amount)} (${pocket === 'kartaga' ? 'karta' : 'naqd'})`,
        url: '/buxgalteriya/kuryer',
      }).catch(() => {});
    } else {
      await notify(userId, {
        actorId: req.user.id,
        type: 'balans',
        title: kind === 'berildi' ? 'Balansingiz to‘ldirildi' : 'Balansingizdan pul yechildi',
        body: kind === 'berildi'
          ? `${money(amount)} ${pocket} berildi — ${req.user.full_name}`
          : `${money(amount)} (${pocket}) buxgalteriyaga topshirildi — ${req.user.full_name}`,
        url: '/kuryer',
      }).catch(() => {});
    }
  }

  res.status(201).json(await entryById(rs.insertId));
}));

r.put('/entries/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM courier_entries WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Yozuv topilmadi' });
  if (!canEditEntry(req.user, cur)) return res.status(403).json({ error: 'Bu yozuvni o‘zgartirib bo‘lmaydi' });

  const b = req.body || {};
  // Yozuv TURI va EGASI o'zgarmaydi: «xarajat»ni «balans berildi»ga aylantirish
  // butunlay boshqa amal bo'lardi — eskisi o'chirilib, yangisi yoziladi.
  const kind = cur.kind;
  const items = kind === 'xarajat'
    ? (b.items === undefined ? null : cleanItems(b.items))
    : [];

  // Mahsulotlar yuborilmagan bo'lsa mavjudlari qoladi va summa ham ulardan olinadi
  const keep = items === null ? await q('SELECT name, qty, price FROM courier_items WHERE entry_id = ?', [cur.id]) : items;
  const list = keep.map((i) => ({ name: i.name, qty: Number(i.qty) || 1, price: Number(i.price) || 0 }));
  const amount = finalAmount(b.amount === undefined ? cur.amount : b.amount, list);
  if (amount <= 0) return res.status(400).json({ error: 'Summani kiriting' });

  let partnerId = cur.partner_id;
  if (kind === 'xarajat' && (b.partner_id !== undefined || b.partner_name !== undefined)) {
    const partner = await resolvePartner(b);
    if (!partner.ok) return res.status(400).json({ error: partner.error });
    partnerId = partner.id;
  }

  // Yozuv qo'shishdagi bilan bir xil qoida: hamkorsiz xarajat izohsiz qolmaydi
  const note = b.note === undefined ? String(cur.note || '') : String(b.note || '').trim().slice(0, 255);
  if (noteRequired(kind, partnerId) && !note)
    return res.status(400).json({ error: 'Hamkor tanlanmadi — pul nimaga ishlatilganini izohda yozing' });

  await q(
    `UPDATE courier_entries SET method = ?, amount = ?, partner_id = ?, note = ?, entry_date = ?, entry_time = ? WHERE id = ?`,
    [b.method === undefined ? cur.method : okMethod(b.method), amount, partnerId, note,
      b.entry_date === undefined ? cur.entry_date : okDate(b.entry_date),
      b.entry_time === undefined ? cur.entry_time : okTime(b.entry_time), cur.id]);

  if (items !== null) await saveItems(cur.id, items);

  res.json(await entryById(cur.id));
}));

r.delete('/entries/:id', wrap(async (req, res) => {
  const cur = await one('SELECT * FROM courier_entries WHERE id = ?', [Number(req.params.id)]);
  if (!cur) return res.status(404).json({ error: 'Yozuv topilmadi' });
  if (!canEditEntry(req.user, cur)) return res.status(403).json({ error: 'Bu yozuvni o‘chirib bo‘lmaydi' });
  // Mahsulotlar CASCADE bilan o'zi o'chadi
  await q('DELETE FROM courier_entries WHERE id = ?', [cur.id]);
  res.json({ ok: true });
}));

/* ————————————————— Panel ————————————————— */

/**
 * Bir davrning to'liq manzarasi — sahifa shu javob bilan chiziladi.
 *
 * `only` berilsa faqat o'sha kuryer olinadi (kuryerning o'z sahifasi va
 * buxgalterning «kuryer kartasi» oynasi shu yo'ldan yuradi).
 */
const panel = async (period, only = null) => {
  const [from, to] = monthRange(period);
  const scoped = only ? ' AND e.courier_id = ?' : '';
  const scopedParams = only ? [only] : [];

  // ── Kuryerlar va ularning balansi (DAVRSIZ — butun tarix bo'yicha) ──
  const rows = await courierRows(only);

  // ── Shu oydagi harakatlar — tur bo'yicha summa VA soni, har bir kuryer uchun.
  //    Xarajat qo'shimcha ravishda ikkiga bo'linadi: hamkorlarga va boshqa ──
  const monthRows = await q(
    `SELECT e.courier_id, ${KIND_SUMS()}, ${KIND_COUNTS()}, ${TARGET_SUMS()}
       FROM courier_entries e
      WHERE e.entry_date >= ? AND e.entry_date < ?${scoped}
      GROUP BY e.courier_id`, [from, to, ...scopedParams]);
  const byCourier = Object.fromEntries(monthRows.map((m) => [m.courier_id, kindsOf(m)]));

  /**
   * Kun va hafta QAYSI kunga tayanadi: joriy oy tanlangan bo'lsa — bugunga,
   * o'tgan oy tanlangan bo'lsa — o'sha oyning oxirgi kuniga. Shu sababli
   * ro'yxat hech qachon ma'nosiz bo'sh qolmaydi. Tezkor zakazlar sanog'i ham,
   * hamkorlar kesimi ham AYNAN shu kundan hisoblanadi — ikkalasi bir sahifada
   * yonma-yon turadi va boshqa-boshqa kunni ko'rsatib qolsa kuryer qaysi
   * raqamga ishonishni bilmay qolardi.
   */
  const anchor = period === currentPeriod() ? today() : lastDayOf(period);
  const ranges = { kun: dayRange(anchor), hafta: weekRange(anchor), oy: [from, to] };

  /**
   * ── Tezkor zakazlar soni — kun / hafta / oy / umumiy ──
   *
   * To'rtala oraliq ham BITTA so'rovda keladi, shuning uchun tugma bosilganda
   * serverga qayta borilmaydi — raqam shu zahoti almashadi (hamkorlar kesimi
   * bilan bir xil yondashuv).
   *
   * So'rovda `WHERE` YO'Q: `umumiy` butun tarix bo'yicha sanaladi va sana
   * bilan kesib bo'lmaydi. Qolgan uchtasi `CASE WHEN` ichida kesiladi.
   */
  const orderRows = await q(
    `SELECT e.courier_id, ${ORDER_COUNTS()}
       FROM courier_entries e
      WHERE 1=1${scoped}
      GROUP BY e.courier_id`, [...ORDER_PARAMS(ranges), ...scopedParams]);
  const ordersBy = Object.fromEntries(orderRows.map((o) => [o.courier_id, ordersOf(o)]));

  const couriers = rows.map((u) => ({
    ...baseCourier(u),
    month: byCourier[u.id] || emptyMonth(),
    orders: ordersBy[u.id] || emptyOrders(),
  }));

  /**
   * ── Xarajatlar kesimi — KUNLIK, HAFTALIK va OYLIK ──
   *
   * Xarajat IKKI bo'lakka bo'linadi: `hamkor` (hamkorlarga to'lov) va `boshqa`
   * (ro'yxatdan tashqari xarajat). `rows` — FAQAT hamkorlar va ularning ulushi
   * hamkorlarga ketgan summaga nisbatan; `boshqa` alohida turadi, chunki unda
   * «kimga» degan savolning javobi yo'q — faqat izoh bor.
   *
   * Uchala oraliq ham bitta javobda keladi: kesim kichkina (bir necha o'nlab
   * qator) va uchta GROUP BY bitta so'rov-javobdan arzonroq tushadi — tugma
   * bosilganda serverga qayta borish shart bo'lmaydi, raqam shu zahoti almashadi.
   *
   * Oraliqlar tezkor zakazlar sanog'i bilan bitta joydan olinadi (`ranges`),
   * kartada esa aynan qaysi sanalar olingani yozib turadi (`from`/`till`).
   */
  const breakdownFor = async (a, b) => {
    const rows = await q(
      `SELECT e.partner_id AS id, p.name, p.color, SUM(e.amount) AS total, COUNT(*) AS uses
         FROM courier_entries e LEFT JOIN partners p ON p.id = e.partner_id
        WHERE e.kind = 'xarajat' AND e.entry_date >= ? AND e.entry_date < ?${scoped}
        GROUP BY e.partner_id ORDER BY total DESC`, [a, b, ...scopedParams]);

    const other = rows.find((x) => x.id == null);
    const partners = rows.filter((x) => x.id != null);
    const hamkor = {
      total: partners.reduce((s, x) => s + num(x.total), 0),
      uses: partners.reduce((s, x) => s + num(x.uses), 0),
    };
    const boshqa = { total: num(other?.total), uses: num(other?.uses) };

    return {
      from: a,
      till: shiftDate(b, -1),          // ko'rsatish uchun — oxirgi kun (ichiga kiradi)
      total: hamkor.total + boshqa.total,
      hamkor,
      boshqa,
      rows: partners.map((x) => ({
        id: x.id,
        name: x.name,
        color: x.color || 'brand',
        total: num(x.total),
        uses: num(x.uses),
        share: hamkor.total > 0 ? Math.round((num(x.total) / hamkor.total) * 1000) / 10 : 0,
      })),
    };
  };

  const breakdown = {
    kun: await breakdownFor(...ranges.kun),
    hafta: await breakdownFor(...ranges.hafta),
    oy: await breakdownFor(...ranges.oy),
  };
  const spent = breakdown.oy.total;

  // ── Shu oydagi yozuvlar ──
  const entries = await withItems(await q(
    `${ENTRY_SELECT} WHERE e.entry_date >= ? AND e.entry_date < ?${scoped}
      ORDER BY e.entry_date DESC, COALESCE(e.entry_time, TIME(e.created_at)) DESC, e.id DESC LIMIT 300`, [from, to, ...scopedParams]));

  const totals = couriers.reduce((a, c) => ({
    karta: a.karta + c.karta,
    naqd: a.naqd + c.naqd,
    balance: a.balance + c.balance,
  }), { karta: 0, naqd: 0, balance: 0 });

  const month = couriers.reduce((a, c) => {
    for (const k of MONTH_KEYS) {
      a[k] += c.month[k];
      a.counts[k] += c.month.counts?.[k] || 0;
    }
    return a;
  }, emptyMonth());

  // Barcha kuryerlarning tezkor zakazlari — buxgalterning umumiy kartasi uchun
  const orders = sumOrders(couriers.map((c) => c.orders));

  return {
    period,
    is_current: period === currentPeriod(),
    couriers,
    totals: { ...totals, couriers: couriers.length, month, spent, orders },
    breakdown,
    entries,
  };
};

/**
 * Asosiy panel. Buxgalter barcha kuryerlarni ko'radi, kuryer esa faqat o'zini —
 * chegara shu yerda, bitta shartda hal qilinadi.
 */
r.get('/', wrap(async (req, res) => {
  const period = okPeriod(req.query.period);
  const manage = canCourierAdmin(req.user);
  const data = await panel(period, manage ? null : req.user.id);
  const partners = await q(`${PARTNER_SELECT} ORDER BY p.name`);
  res.json({
    scope: manage ? 'admin' : 'self',
    can_manage: manage,
    me: req.user.id,
    partners: partners.map(partnerView),
    ...data,
  });
}));

/** Bitta kuryerning kartasi — buxgalterga (yoki xodimning o'ziga) */
r.get('/:userId', wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  if (!canCourierAdmin(req.user) && userId !== req.user.id)
    return res.status(403).json({ error: 'Ruxsat yo‘q' });

  const c = await loadCourier(userId);
  if (!c) return res.status(404).json({ error: 'Xodim topilmadi' });

  const period = okPeriod(req.query.period);
  const data = await panel(period, userId);
  res.json({
    scope: 'one',
    can_manage: canCourierAdmin(req.user),
    me: req.user.id,
    courier: data.couriers[0] || {
      id: c.id, full_name: c.full_name, position: c.position, avatar: c.avatar,
      status: c.status, in_dept: num(c.in_dept) > 0, entries_count: 0,
      karta: 0, naqd: 0, balance: 0, month: emptyMonth(), orders: emptyOrders(),
    },
    ...data,
  });
}));

export default r;
