import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from './lib.js';

export const COOKIE_NAME = 'connect_token';
/** Hamkor kabineti alohida cookie'da — admin sessiyasi bilan aralashmaydi */
export const PARTNER_COOKIE = 'connect_partner';
const SECRET = process.env.JWT_SECRET;
const EXPIRES = process.env.JWT_EXPIRES || '12h';

/**
 * PHP `password_hash()` `$2y$` prefiksini yozadi, Node kutubxonalari esa `$2b$`.
 * Algoritm bir xil — faqat prefiksni moslashtiramiz, shunda eski parollar ishlaydi.
 */
export function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  const normalized = hash.startsWith('$2y$') ? `$2b$${hash.slice(4)}` : hash;
  try {
    return bcrypt.compareSync(plain, normalized);
  } catch {
    return false;
  }
}

export const hashPassword = (plain) => bcrypt.hashSync(plain, 10);

/**
 * `kind` — sessiya turi. U imzo ichida bo'lgani uchun soxtalashtirib bo'lmaydi
 * va admin API'si bilan hamkor kabinetini qat'iy ajratadi.
 */
export const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role, username: user.username, kind: 'admin' }, SECRET, {
    expiresIn: EXPIRES,
  });

export const signPartnerToken = (partner) =>
  jwt.sign({ id: partner.id, username: partner.username, kind: 'partner' }, SECRET, {
    expiresIn: EXPIRES,
  });

/** HttpOnly cookie — JS orqali o'g'irlab bo'lmaydi */
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: false, // Cloudflare TLS'ni tugatadi, nginx'ga HTTP keladi
  maxAge: 12 * 60 * 60 * 1000,
  path: '/',
};

export const setAuthCookie = (res, token) => res.cookie(COOKIE_NAME, token, COOKIE_OPTS);
export const setPartnerCookie = (res, token) => res.cookie(PARTNER_COOKIE, token, COOKIE_OPTS);

export const clearAuthCookie = (res) => res.clearCookie(COOKIE_NAME, { path: '/' });
export const clearPartnerCookie = (res) => res.clearCookie(PARTNER_COOKIE, { path: '/' });

function readToken(req) {
  if (req.cookies?.[COOKIE_NAME]) return req.cookies[COOKIE_NAME];
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return null;
}

const verify = (token) => {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
};

/** Har bir himoyalangan so'rovda tokenni tekshiradi */
export function requireAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) return next(new AppError('Avtorizatsiya talab etiladi', 401));
  const payload = verify(token);
  if (!payload) return next(new AppError('Sessiya muddati tugagan, qaytadan kiring', 401));
  // Admin API'sining hech bir nuqtasi hamkor tokenini qabul qilmaydi.
  // Ko'p GET marshrutlarda rol tekshiruvi yo'q — himoya shu yerda.
  if (payload.kind === 'partner') return next(new AppError("Bu bo'limga ruxsatingiz yo'q", 403));
  req.user = payload;
  return next();
}

/** Hamkor kabineti uchun: faqat `connect_partner` cookie'sidagi token */
export function requirePartner(req, _res, next) {
  const token = req.cookies?.[PARTNER_COOKIE];
  if (!token) return next(new AppError('Avtorizatsiya talab etiladi', 401));
  const payload = verify(token);
  if (!payload || payload.kind !== 'partner') {
    return next(new AppError('Sessiya muddati tugagan, qaytadan kiring', 401));
  }
  req.partner = payload;
  return next();
}

/**
 * Sahifa yangilanganda kim kirganini aniqlash uchun.
 * Kirishda qarama-qarshi cookie o'chiriladi, shuning uchun bir vaqtda
 * faqat bitta sessiya bo'ladi.
 */
export function readSession(req) {
  const partnerToken = req.cookies?.[PARTNER_COOKIE];
  if (partnerToken) {
    const p = verify(partnerToken);
    if (p?.kind === 'partner') return { kind: 'partner', payload: p };
  }
  const adminToken = readToken(req);
  if (adminToken) {
    const a = verify(adminToken);
    if (a && a.kind !== 'partner') return { kind: 'admin', payload: a };
  }
  return null;
}

/**
 * ROLLAR — tizimda to'rttasi bor:
 *
 *   SuperAdmin — hamma narsa. KOMPANIYANING UMUMIY MANZARASI faqat shunga
 *                ko'rinadi: statistika, hisob-kitob, kunlik tushum, ombor
 *                qiymati, sozlamalar va jurnal
 *   Admin      — kundalik boshqaruv: katalog (mahsulot, kategoriya, telegram),
 *                hamkorlar va ular bilan hisob-kitob, hamkor arizalari
 *                moderatsiyasi, sotuv menejerlarini boshqarish.
 *                Kompaniya statistikasini KO'RMAYDI va SuperAdmin
 *                akkauntlariga TEGINA OLMAYDI
 *   Manager    — "Sotuv menejeri": mijozlar bilan ishlaydi. Mahsulotlarni
 *                ko'radi (lekin olish narxini emas), buyurtma va zalog
 *                yuritadi. Hamkorlar va moliya unga umuman ko'rinmaydi
 *   Hamkor     — butunlay alohida sessiya (`kind: 'partner'`), yuqoridagi
 *                marshrutlarning birortasiga ham kira olmaydi
 */
export const ADMIN_ROLES = ['SuperAdmin', 'Admin', 'Manager'];

/** Rol bo'yicha cheklov: requireRole('SuperAdmin') */
export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new AppError('Avtorizatsiya talab etiladi', 401));
  if (!roles.includes(req.user.role)) {
    return next(new AppError('Bu amal uchun ruxsatingiz yetarli emas', 403));
  }
  return next();
};

/**
 * Kompaniyaning umumiy ma'lumotlari — faqat SuperAdmin.
 * Statistika, hisob-kitob, sozlamalar va jurnal shu qo'riqchi ostida.
 */
export const superOnly = requireRole('SuperAdmin');

/**
 * Kundalik boshqaruv — SuperAdmin va Admin.
 * Katalog, hamkorlar, hamkor arizalari va xodimlarni boshqarish.
 */
export const canManage = requireRole('SuperAdmin', 'Admin');

/**
 * Sotuv jarayoni — uchala xodim roli ham bajaradi.
 * Buyurtma, mijoz va zalog bilan ishlash sotuv menejerining asosiy vazifasi,
 * usiz uning roli ma'nosiz bo'lib qolardi.
 */
export const canSell = requireRole('SuperAdmin', 'Admin', 'Manager');

/**
 * Mahsulotning olish narxi (`buy_price`) kimga ko'rinadi.
 * Admin ko'radi — hamkorga to'lanadigan summani u belgilaydi.
 * Sotuv menejeri ko'rmaydi — undan har bir mahsulotning foydasi kelib chiqardi.
 */
export const seesProfit = (req) => req.user?.role !== 'Manager';

/**
 * Kompaniyaning umumiy moliyaviy manzarasi (kunlik tushum, ombor qiymati,
 * haftalik daromad) kimga ko'rinadi — faqat SuperAdmin.
 * Javobdan maydonlarni olib tashlash uchun ishlatiladi.
 */
export const seesCompany = (req) => req.user?.role === 'SuperAdmin';
