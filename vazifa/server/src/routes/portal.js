/**
 * Tashqi panel uchun kirish tekshiruvi (`/search` — Narx Radar).
 *
 * Bu YAGONA endpoint, uni odam emas, BOSHQA ILOVA chaqiradi. `/search`
 * foydalanuvchidan login/parolni oladi va shu yerga yuboradi; javob ijobiy
 * bo'lsa o'zining seansini ochadi. Ya'ni parollar bitta joyda —
 * vazifa bazasida — qoladi, `/search` da hech qanday parol saqlanmaydi.
 *
 * IKKI XIL HISOB QABUL QILINADI:
 *
 *   1. BO'LIM HISOBI — `departments.search_login` / `search_password_hash`.
 *      Bo'lim uchun bitta umumiy login/parol. Admin uni bo'lim kartasida
 *      o'rnatadi. `search_login` bo'sh bo'lsa, bo'limda ruxsat yo'q.
 *
 *   2. SHAXSIY HISOB — xodimning o'z `users.username` / paroli. Faqat
 *      ruxsat berilgan bo'lim A'ZOLARI (va admin) kira oladi. Shu tufayli
 *      jurnalda kim kirgani ko'rinadi va xodim bo'limdan chiqarilganda
 *      ruxsati DARHOL yopiladi — alohida amal talab qilinmaydi.
 *
 * XAVFSIZLIK. Manzil nginx orqali tashqaridan ham ochiladi
 * (`/vazifa/api/portal/...`), shuning uchun u ikki qavat himoyalangan:
 *
 *   · `x-portal-secret` sarlavhasi — `.env` dagi `PORTAL_SECRET` bilan
 *     bir xil bo'lishi shart. Taqqoslash vaqt bo'yicha barqaror
 *     (`timingSafeEqual`), ya'ni sirni belgima-belgi topib bo'lmaydi.
 *   · Urinishlar soni cheklangan — bitta login uchun 10 ta xatodan keyin
 *     15 daqiqaga yopiladi (parolni terib topishga qarshi).
 *
 * Javob ATAYLAB kambag'al: xato holatda "login yoki parol noto'g'ri"dan
 * boshqa hech nima aytilmaydi — bunday login bor-yo'qligi ham oshkor
 * qilinmaydi.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { q, one } from '../lib/db.js';
import { wrap, auth } from '../lib/auth.js';
import { notify } from '../lib/push.js';

const r = Router();

// ── Sir bilan himoya ──────────────────────────────────────────────
/** Uzunligi har xil bo'lsa ham oshkor qilmaydigan taqqoslash. */
function sameSecret(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  // `timingSafeEqual` uzunliklar teng bo'lishini talab qiladi, shuning uchun
  // ikkalasini ham hash qilamiz: uzunlik har doim bir xil bo'ladi.
  const hx = crypto.createHash('sha256').update(x).digest();
  const hy = crypto.createHash('sha256').update(y).digest();
  return crypto.timingSafeEqual(hx, hy);
}

function guard(req, res, next) {
  const want = process.env.PORTAL_SECRET || '';
  // Sir sozlanmagan bo'lsa eshik OCHIQ qolmaydi — butunlay yopiladi.
  if (!want) return res.status(503).json({ error: 'Tashqi panel kirishi sozlanmagan' });
  if (!sameSecret(req.headers['x-portal-secret'], want)) {
    return res.status(403).json({ error: 'Ruxsat yo‘q' });
  }
  next();
}

// ── Urinishlar chegarasi ──────────────────────────────────────────
// Xotirada: ilova qayta ishga tushganda tozalanadi. Bu yetarli — maqsad
// avtomatik terishni sekinlashtirish, doimiy blok emas.
const MAX_FAILS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const fails = new Map();                       // kalit -> { n, until }

/**
 * Chegara kaliti — mijoz IP'si + login.
 *
 * So'rov `/search` serveridan keladi, ya'ni `req.ip` HAR DOIM 127.0.0.1
 * bo'lardi va chegara hamma foydalanuvchi uchun bitta umumiy chelakka
 * aylanardi. Shuning uchun chaqiruvchi haqiqiy IP'ni `x-portal-ip` da
 * uzatadi. Sarlavhaga ishonish xavfsiz: bu eshikka faqat sirni bilgan
 * ilova kira oladi (`guard`).
 */
const throttleKey = (req, username) =>
  `${String(req.headers['x-portal-ip'] || req.ip).slice(0, 64)}|${username}`;

function blocked(key) {
  const f = fails.get(key);
  if (!f) return 0;
  if (Date.now() > f.until) { fails.delete(key); return 0; }
  return f.n >= MAX_FAILS ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}

function noteFail(key) {
  const f = fails.get(key);
  if (f && Date.now() <= f.until) f.n += 1;
  else fails.set(key, { n: 1, until: Date.now() + WINDOW_MS });
}

/** Muvaffaqiyatli kirish hisobni nolga qaytaradi. */
const noteOk = (key) => fails.delete(key);

// Xotira o'smasin: eskirgan yozuvlar vaqti-vaqti bilan tozalanadi.
setInterval(() => {
  const now = Date.now();
  for (const [k, f] of fails) if (now > f.until) fails.delete(k);
}, WINDOW_MS).unref?.();

// ── Tekshiruv ─────────────────────────────────────────────────────

// ── Qaysi panel so'rayapti ────────────────────────────────────────
/**
 * Ruxsat PANELGA bog'langan.
 *
 * Avval u umumiy edi: `search_login` to'ldirilgan bo'lim portal orqali
 * kiradigan hamma panelga kirardi. Panellar ko'paygach bu noto'g'ri bo'lib
 * qoldi — sotuv operatoriga qo'ng'iroq taxtasi kerak, lekin tannarx va
 * ustama ko'rsatadigan Narx Radar kerak emas.
 *
 * Sukut `'search'`: panel nomini yubormaydigan ESKI versiya kirishdan
 * to'xtab qolmasin (ilovalar bir vaqtda yangilanmaydi).
 */
const PANELS = ['search', 'operator'];
const panelOf = (body) => {
  const p = String(body?.panel || 'search').trim().toLowerCase();
  return PANELS.includes(p) ? p : null;
};

/**
 * Bo'lim hisobi bo'yicha urinish.
 * @returns principal yoki null
 */
async function tryDepartment(login, password, panel) {
  const d = await one(
    `SELECT id, name, search_login, search_password_hash, portals
       FROM departments WHERE search_login = ? AND FIND_IN_SET(?, portals)`,
    [login, panel]);
  if (!d || !d.search_password_hash) return null;
  if (!bcrypt.compareSync(password, d.search_password_hash)) return null;
  return {
    kind: 'department',
    id: d.id,
    login: d.search_login,
    name: d.name,
    // Umumiy hisobda aniq odam yo'q — panel shuni ko'rsatadi.
    display: `${d.name} (umumiy hisob)`,
    department: { id: d.id, name: d.name },
    role: 'department',
  };
}

/**
 * Shaxsiy hisob bo'yicha urinish.
 *
 * Parol to'g'ri kelgani YETARLI EMAS: xodim ruxsat berilgan bo'limning
 * a'zosi bo'lishi kerak (yoki admin bo'lishi). Ruxsat har kirishda bazadan
 * o'qiladi — bo'limdan chiqarilgan xodim keyingi kirishda o'tolmaydi.
 */
async function tryUser(username, password, panel) {
  const u = await one(
    `SELECT id, full_name, username, password_hash, role, position, avatar, status, dismissed_at
     FROM users WHERE username = ?`, [username]);
  if (!u || !bcrypt.compareSync(password, u.password_hash)) return null;

  // Ishdan bo'shatilgan yoki bloklangan xodim — parol to'g'ri bo'lsa ham yo'q.
  if (u.dismissed_at) return { denied: 'Hisob faol emas' };
  if (u.status === 'nofaol') return { denied: 'Hisob bloklangan' };

  // Ruxsat beruvchi bo'limlar: `search_login` o'rnatilgan VA aynan shu
  // panelga ruxsati bor bo'limlar. Xodim bir necha bo'limda bo'lishi
  // mumkin, shuning uchun tekshiruv har bir a'zolik bo'yicha ketadi.
  const depts = await q(
    `SELECT d.id, d.name FROM user_departments ud
       JOIN departments d ON d.id = ud.department_id
      WHERE ud.user_id = ? AND d.search_login IS NOT NULL
        AND FIND_IN_SET(?, d.portals)`, [u.id, panel]);

  // Admin har doim kiradi: ruxsatni o'zi beradi, o'zi ham ko'ra olsin.
  if (!depts.length && u.role !== 'admin') {
    return { denied: 'Bu hisobga panelga kirish ruxsati berilmagan' };
  }

  return {
    kind: 'user',
    id: u.id,
    login: u.username,
    name: u.full_name,
    display: u.full_name,
    position: u.position || '',
    avatar: u.avatar || null,
    role: u.role,
    department: depts[0] ? { id: depts[0].id, name: depts[0].name } : null,
    departments: depts,
  };
}

/**
 * POST /api/portal/verify  { username, password }
 *
 * 200 — { ok: true, principal }
 * 401 — login/parol noto'g'ri yoki ruxsat yo'q
 * 429 — urinishlar chegarasi
 */
r.post('/verify', guard, wrap(async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ error: 'Login va parolni kiriting' });
  }

  // Noma'lum panel nomi — bu foydalanuvchining emas, chaqirayotgan
  // ILOVANING xatosi. Uni "login noto'g'ri" deb ko'rsatish odamni
  // parolini qayta-qayta terishga majburlardi.
  const panel = panelOf(req.body);
  if (!panel) {
    return res.status(400).json({ error: 'Panel noma‘lum — administratorga xabar bering' });
  }

  const key = throttleKey(req, username);
  const wait = blocked(key);
  if (wait) {
    return res.status(429).json({
      error: `Juda ko‘p urinish. ${Math.ceil(wait / 60)} daqiqadan keyin qayta urinib ko‘ring`,
      retryAfterSec: wait,
    });
  }

  // Avval bo'lim hisobi, keyin shaxsiy. Loginlar to'qnashmaydi: bo'lim
  // logini o'rnatilayotganda `users.username` bo'yicha ham tekshiriladi
  // (`routes/departments.js`), ya'ni bitta login ikki ma'noga ega bo'lmaydi.
  const dept = await tryDepartment(username, password, panel);
  const found = dept || await tryUser(username, password, panel);

  if (!found || found.denied) {
    noteFail(key);
    // Sabab ataylab aytilmaydi (login bor-yo'qligi oshkor bo'lmasin) —
    // faqat ruxsat masalasi bo'lsa, u tushunarli qilib qaytariladi.
    return res.status(401).json({
      error: found?.denied || 'Login yoki parol noto‘g‘ri',
    });
  }

  noteOk(key);
  console.log(`[portal] kirish: ${found.login} (${found.kind}) — ${found.display} → /${panel}`);
  res.json({ ok: true, principal: found });
}));

// ── Buxgalteriya paneli (/bugalter) ──────────────────────────────

/**
 * POST /api/portal/bugalter-ticket — "Buxgalteriya" menyusi bosilganda.
 *
 * Kirgan xodimga 60 soniyalik, BIR MARTALIK chipta beriladi (imzo —
 * `BUGALTER_SSO_SECRET`, xuddi shu qiymat bugalter/.env da `SSO_SECRET`).
 * Panel chiptani tekshiradi, ishlatilgan `jti` ni yozib qo'yadi va o'z
 * seansini ochadi — xodim hech narsa kiritmaydi.
 *
 * Chiptada faqat "kim" bor. Kim nimaga kira olishini buxgalteriya o'zi
 * hal qiladi va har so'rovda shu bazadan qayta o'qiydi (moliya bo'limi
 * a'zoligi, admin, bloklangan/ishdan bo'shatilgan).
 *
 * Chipta URL'ning `#` qismida uzatiladi — u serverga (nginx jurnaliga)
 * umuman yuborilmaydi.
 */
r.post('/bugalter-ticket', auth, wrap(async (req, res) => {
  const secret = process.env.BUGALTER_SSO_SECRET;
  if (!secret) return res.status(503).json({ error: 'Buxgalteriya paneli ulanmagan (BUGALTER_SSO_SECRET)' });
  const ticket = jwt.sign({ sub: String(req.user.id) }, secret, {
    algorithm: 'HS256', audience: 'bugalter', issuer: 'vazifa', expiresIn: 60,
    jwtid: crypto.randomBytes(16).toString('hex'),
  });
  res.json({ url: `${process.env.BUGALTER_URL || '/bugalter'}/sso#t=${ticket}` });
}));

/**
 * POST /api/portal/notify — buxgalteriya panelidan bildirishnoma
 * (kuryerga balans berildi, avans to'landi). `x-portal-secret` bilan.
 * Xabar odatdagidek ikki joyga boradi: qo'ng'iroqcha ro'yxati va push.
 */
r.post('/notify', guard, wrap(async (req, res) => {
  const b = req.body || {};
  const uid = Number(b.user_id);
  if (!uid || !b.title) return res.status(400).json({ error: 'user_id va title kerak' });
  await notify(uid, {
    actorId: b.actor_id ? Number(b.actor_id) : null,
    type: String(b.type || 'balans').slice(0, 30),
    title: String(b.title).slice(0, 200),
    body: String(b.body || '').slice(0, 500),
    url: String(b.url || '/').slice(0, 255),
  });
  res.json({ ok: true });
}));

export default r;
