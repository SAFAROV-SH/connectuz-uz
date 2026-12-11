import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q, one } from '../lib/db.js';
import { auth, adminOnly, wrap } from '../lib/auth.js';
import { isAdmin, isDirector } from '../lib/perm.js';
import { OPEN, DONE, OVERDUE, cnt } from '../lib/stats.js';

const r = Router();
r.use(auth);

const SELECT = `SELECT d.*, u.full_name AS director_name, u.avatar AS director_avatar, u.position AS director_position,
    (SELECT COUNT(*) FROM user_departments ud WHERE ud.department_id = d.id) AS members_count
  FROM departments d LEFT JOIN users u ON u.id = d.director_id`;

/**
 * Javobdan maxfiy maydonlarni olib tashlaydi.
 *
 * `SELECT d.*` bo'lim qatorini butunlay oladi, ya'ni `/search` parolining
 * HASH'i ham keladi. Bo'limlar ro'yxatini esa HAMMA xodim ko'radi — hash
 * tashqariga chiqmasligi kerak. Loginning o'zi ham faqat adminga ko'rinadi:
 * u umumiy hisobning yarmi.
 *
 * `search_access` — mijozga kerak bo'lgan yagona narsa: ruxsat bormi yo'qmi.
 * Bu belgi hammaga ochiq, chunki u sir emas va bo'lim kartasida ko'rsatiladi.
 */
const strip = (d, viewer) => {
  if (!d) return d;
  const { search_password_hash, search_login, portals, ...rest } = d;
  return {
    ...rest,
    search_access: Boolean(search_login),
    // Qaysi panellarga ruxsat borligi maxfiy emas — admin bo'lim
    // kartasida shuni belgilaydi. Ruxsat yo'q bo'lsa bo'sh ro'yxat:
    // saqlangan qiymat qolib ketgan bo'lsa ham u hech narsa bermaydi.
    portals: search_login ? String(portals || '').split(',').filter(Boolean) : [],
    ...(isAdmin(viewer) ? { search_login: search_login || null } : {}),
  };
};

const clean = (b) => ({
  name: String(b.name || '').trim().slice(0, 120),
  description: String(b.description || '').trim().slice(0, 255),
  director_id: b.director_id ? Number(b.director_id) : null,
  // Moliya bo'limi — a'zolari Chiqimlar bo'limini ko'radi va yuritadi
  // (`canExpenses`, `lib/perm.js`). Odatda bu bitta bo'lim: Buxgalteriya.
  finance: b.finance ? 1 : 0,
  // Kuryer bo'limi — a'zolarida balans (hamyon) bo'ladi: buxgalter ularga pul
  // beradi, ular hamkorlarga sarflaydi (`canCourier`, `lib/perm.js`).
  courier: b.courier ? 1 : 0,
  // iPad do'koni — a'zolari iPad savdosi, kassa va do'kon xarajatlarini yuritadi
  ipad: b.ipad ? 1 : 0,
});

/**
 * Bo'lim nomi va boshlig'i maxfiy emas — ro'yxatni hamma ko'radi (filtr va
 * xodim kartasi uchun kerak). Ichidagi statistika esa faqat admin va
 * o'sha bo'lim boshlig'iga ko'rinadi.
 */
r.get('/', wrap(async (req, res) => {
  const rows = await q(`${SELECT} ORDER BY d.name`);
  const detailed = isAdmin(req.user) || isDirector(req.user);
  if (!detailed) return res.json(rows.map((d) => strip({ ...d, members_count: +d.members_count || 0 }, req.user)));

  // Ko'ra oladigan bo'limlar uchun vazifa statistikasi
  // Raqamlar bo'lim XODIMLARI kesimi — admin a'zoning vazifalari bunga kirmaydi,
  // chunki ular boshliqqa ko'rinmaydi ham (`members_count` esa hamma a'zoni sanaydi).
  const stats = await q(
    `SELECT ud.department_id AS id, ${cnt(OPEN())} AS active_tasks, ${cnt(DONE())} AS done_tasks, ${cnt(OVERDUE())} AS overdue_tasks
     FROM user_departments ud
     JOIN users u ON u.id = ud.user_id
     LEFT JOIN tasks t ON t.assignee_id = u.id
     WHERE u.role <> 'admin' GROUP BY ud.department_id`);
  const byId = Object.fromEntries(stats.map((s) => [s.id, s]));

  res.json(rows.map((d) => {
    const mine = isAdmin(req.user) || req.user.led.includes(d.id);
    const s = byId[d.id] || {};
    return strip({
      ...d, members_count: +d.members_count || 0, mine,
      ...(mine ? {
        active_tasks: +s.active_tasks || 0, done_tasks: +s.done_tasks || 0, overdue_tasks: +s.overdue_tasks || 0,
      } : {}),
    }, req.user);
  }));
}));

/** Bo'lim kartasi: a'zolari bilan. Maosh va login hech kimga chiqmaydi. */
r.get('/:id', wrap(async (req, res) => {
  const d = await one(`${SELECT} WHERE d.id = ?`, [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Bo‘lim topilmadi' });
  const members = await q(
    `SELECT u.id, u.full_name, u.position, u.avatar, u.status, u.phone, u.start_date, u.role,
       (u.id = ?) AS is_director, ${cnt(OPEN())} AS active_tasks, ${cnt(DONE())} AS done_tasks, ${cnt(OVERDUE())} AS overdue_tasks
     FROM user_departments ud
     JOIN users u ON u.id = ud.user_id
     LEFT JOIN tasks t ON t.assignee_id = u.id
     WHERE ud.department_id = ? GROUP BY u.id ORDER BY is_director DESC, u.full_name`,
    [d.director_id || 0, d.id]);
  res.json({
    department: strip({ ...d, members_count: +d.members_count || 0 }, req.user),
    members: members.map((m) => ({
      ...m, is_director: !!+m.is_director,
      active_tasks: +m.active_tasks || 0, done_tasks: +m.done_tasks || 0, overdue_tasks: +m.overdue_tasks || 0,
    })),
  });
}));

// Mas'ulni tayinlaganda uni shu bo'limga a'zo ham qilamiz — aks holda
// "bo'limi yo'q boshliq" degan chalkash holat yuzaga keladi.
// Admin ham mas'ul bo'la oladi (unda bu shunchaki tashkiliy belgi — huquqi allaqachon to'liq).
//
// A'zolik ro'yxat bo'lgani uchun bu boshqa bo'limlardagi a'zolikka TEGMAYDI:
// marketing rahbari media bo'limiga ham rahbar qilinsa, u ikkalasida ham qoladi.
const attachDirector = async (departmentId, directorId) => {
  if (!directorId) return;
  await q('INSERT IGNORE INTO user_departments (user_id, department_id) VALUES (?,?)',
    [directorId, departmentId]);
};

r.post('/', adminOnly, wrap(async (req, res) => {
  const d = clean(req.body);
  if (!d.name) return res.status(400).json({ error: 'Bo‘lim nomini kiriting' });
  if (await one('SELECT id FROM departments WHERE name = ?', [d.name]))
    return res.status(409).json({ error: 'Bunday nomli bo‘lim allaqachon bor' });
  const rs = await q('INSERT INTO departments (name, description, director_id, finance, courier, ipad) VALUES (?,?,?,?,?,?)',
    [d.name, d.description, d.director_id, d.finance, d.courier, d.ipad]);
  await attachDirector(rs.insertId, d.director_id);
  res.status(201).json(strip(await one(`${SELECT} WHERE d.id = ?`, [rs.insertId]), req.user));
}));

r.put('/:id', adminOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one('SELECT * FROM departments WHERE id = ?', [id]);
  if (!cur) return res.status(404).json({ error: 'Bo‘lim topilmadi' });
  const d = clean({ ...cur, ...req.body });
  if (!d.name) return res.status(400).json({ error: 'Bo‘lim nomini kiriting' });
  const dup = await one('SELECT id FROM departments WHERE name = ? AND id <> ?', [d.name, id]);
  if (dup) return res.status(409).json({ error: 'Bunday nomli bo‘lim allaqachon bor' });
  await q('UPDATE departments SET name=?, description=?, director_id=?, finance=?, courier=?, ipad=? WHERE id=?',
    [d.name, d.description, d.director_id, d.finance, d.courier, d.ipad, id]);
  await attachDirector(id, d.director_id);
  res.json(strip(await one(`${SELECT} WHERE d.id = ?`, [id]), req.user));
}));

/** A'zolarni bo'limga biriktirish/olib tashlash — bitta so'rovda */
r.put('/:id/members', adminOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await one('SELECT * FROM departments WHERE id = ?', [id]);
  if (!cur) return res.status(404).json({ error: 'Bo‘lim topilmadi' });
  const ids = [...new Set((Array.isArray(req.body.members) ? req.body.members : []).map(Number).filter(Boolean))];

  // Faqat SHU bo'limning a'zolik yozuvlari almashadi — xodimning boshqa
  // bo'limlardagi a'zoligi joyida qoladi.
  await q(`DELETE FROM user_departments WHERE department_id = ?${ids.length ? ` AND user_id NOT IN (${ids.map(() => '?').join(',')})` : ''}`,
    [id, ...ids]);
  if (ids.length) {
    await q(`INSERT IGNORE INTO user_departments (user_id, department_id) VALUES ${ids.map(() => '(?,?)').join(',')}`,
      ids.flatMap((u) => [u, id]));
  }
  // Bo'limdan chiqarilgan boshliq mas'ullikdan ham ozod bo'ladi
  if (cur.director_id && !ids.includes(Number(cur.director_id)))
    await q('UPDATE departments SET director_id = NULL WHERE id = ?', [id]);

  res.json(strip(await one(`${SELECT} WHERE d.id = ?`, [id]), req.user));
}));

// ── /search paneliga kirish (bo'limning UMUMIY hisobi) ────────────
//
// Bo'lim uchun bitta login/parol. U to'ldirilgan bo'lsa:
//   · shu login/parol bilan /search ga kirish mumkin;
//   · bo'lim A'ZOLARI o'z shaxsiy vazifa hisobi bilan ham kira oladi
//     (`server/src/routes/portal.js`).
// Ya'ni ruxsat bo'limga beriladi, odamga emas — xodim bo'limdan chiqarilsa
// paneldagi ruxsati ham DARHOL yopiladi, alohida amal talab qilinmaydi.

// Login faqat kichik harf, raqam, nuqta, chiziqcha va pastki chiziq.
// Sabab: u qo'lda teriladi va og'zaki aytiladi — bo'sh joy, bosh harf va
// o'xshash belgilar "parol ishlamayapti" degan chaqiruvlarni keltirib chiqaradi.
const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const MIN_PASSWORD = 8;

r.put('/:id/search-access', adminOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const dept = await one('SELECT id, name, search_login, portals FROM departments WHERE id = ?', [id]);
  if (!dept) return res.status(404).json({ error: 'Bo‘lim topilmadi' });

  const login = String(req.body?.login ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  // ── Qaysi panelga ruxsat ──────────────────────────────────────
  // Ruxsat PANELGA bog'langan: bo'limga faqat kerakli panel beriladi.
  // Ro'yxat yuborilmasa, bo'limning hozirgi tanlovi saqlanadi — login
  // almashtirilayotganda ruxsat jimgina kengayib yoki torayib ketmasin.
  const PANELS = ['search', 'operator'];
  const portals = Array.isArray(req.body?.portals)
    ? [...new Set(req.body.portals.map((p) => String(p).trim().toLowerCase()))].filter((p) => PANELS.includes(p))
    : String(dept.portals || '').split(',').filter(Boolean);

  // Bo'sh login — ruxsatni butunlay yopish. Parol ham o'chiriladi, ya'ni
  // "login olib tashlandi, lekin eski parol qolib ketdi" holati bo'lmaydi.
  if (!login) {
    await q('UPDATE departments SET search_login = NULL, search_password_hash = NULL WHERE id = ?', [id]);
    console.log(`[portal] ruxsat yopildi — ${dept.name}`);
    return res.json({ ok: true, search_access: false, search_login: null });
  }

  if (!LOGIN_RE.test(login)) {
    return res.status(400).json({
      error: 'Login 3–64 ta belgi: kichik lotin harflari, raqam, nuqta, chiziqcha yoki pastki chiziq',
    });
  }

  // To'qnashuv tekshiruvi IKKI jadval bo'yicha. Kirishda bo'lim hisobi ham,
  // xodim hisobi ham bir xil maydonga kiritiladi — bir xil login ikki xil
  // ma'noga ega bo'lsa, qaysi biri ekani noaniq qolardi.
  const takenByDept = await one('SELECT id, name FROM departments WHERE search_login = ? AND id <> ?', [login, id]);
  if (takenByDept) {
    return res.status(409).json({ error: `Bu login «${takenByDept.name}» bo‘limida band` });
  }
  const takenByUser = await one('SELECT id FROM users WHERE username = ?', [login]);
  if (takenByUser) {
    return res.status(409).json({ error: 'Bu login xodim hisobida band — boshqasini tanlang' });
  }

  // Parol: ruxsat birinchi marta berilayotgan bo'lsa MAJBURIY. Login
  // allaqachon bo'lsa parolsiz so'rov — bu faqat loginni almashtirish.
  if (!password && !dept.search_login) {
    return res.status(400).json({ error: 'Parolni kiriting' });
  }
  if (password && password.length < MIN_PASSWORD) {
    return res.status(400).json({ error: `Parol kamida ${MIN_PASSWORD} ta belgi bo‘lsin` });
  }

  // Panelsiz ruxsatning ma'nosi yo'q: login bor, lekin u hech qayerga
  // kiritmaydi. Bu jim qoladigan holat bo'lardi — admin ruxsat berdim
  // deb o'ylardi, xodim esa kira olmasdi.
  if (!portals.length) {
    return res.status(400).json({ error: 'Kamida bitta panel tanlang' });
  }

  const portalsStr = portals.join(',');
  if (password) {
    await q('UPDATE departments SET search_login = ?, search_password_hash = ?, portals = ? WHERE id = ?',
      [login, bcrypt.hashSync(password, 10), portalsStr, id]);
  } else {
    await q('UPDATE departments SET search_login = ?, portals = ? WHERE id = ?', [login, portalsStr, id]);
  }

  console.log(`[portal] ruxsat ${dept.search_login ? 'yangilandi' : 'berildi'} — ${dept.name} (${login}) → ${portalsStr}`);
  res.json({
    ok: true, search_access: true, search_login: login, portals,
    password_changed: Boolean(password),
  });
}));

r.delete('/:id', adminOnly, wrap(async (req, res) => {
  // FK: a'zolik yozuvlari va bo'lim e'lonlari CASCADE bilan o'chadi, xodimlar qoladi
  const rs = await q('DELETE FROM departments WHERE id = ?', [req.params.id]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Bo‘lim topilmadi' });
  res.json({ ok: true });
}));

export default r;
