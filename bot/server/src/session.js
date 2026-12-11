// ════════════════════════════════════════════════════════════════
//  SESSIYA
//
//  Parol yo'q. Ikkita narsa saqlanadi:
//
//  `sid`  — savat va sevimlilar shunga bog'lanadi. Telegram ichida
//           kirish avtomatik bo'lgani uchun bu ko'pincha o'sha
//           foydalanuvchining o'zi bo'ladi, lekin brauzerda oddiy
//           ochilganda ham do'kon ishlashi kerak.
//  `uid`  — kirgan foydalanuvchi (`bot_users.id`), imzolangan JWT
//           ichida. HttpOnly, JS o'qiy olmaydi.
//
//  Ikkalasi ham HttpOnly cookie; imzo bot tokenidan chiqadi.
// ════════════════════════════════════════════════════════════════
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './env.js';

const SID_COOKIE = 'cshop_sid';
const UID_COOKIE = 'cshop_uid';
const YEAR = 365 * 24 * 60 * 60 * 1000;

const cookieOpts = {
  httpOnly: true,
  sameSite: 'lax',
  secure: true,      // sayt faqat HTTPS da ishlaydi
  path: '/bot',
};

/**
 * Har bir so'rovda `req.sid` va `req.uid` ni tayyorlaydi.
 * `sid` bo'lmasa yangisi yaratilib cookie ga yoziladi.
 */
export function session(req, res, next) {
  let sid = req.cookies?.[SID_COOKIE];
  if (!sid || !/^[a-f0-9]{32}$/.test(sid)) {
    sid = crypto.randomBytes(16).toString('hex');
    res.cookie(SID_COOKIE, sid, { ...cookieOpts, maxAge: YEAR });
  }
  req.sid = sid;

  req.uid = 0;
  const token = req.cookies?.[UID_COOKIE];
  if (token) {
    try {
      const p = jwt.verify(token, JWT_SECRET);
      req.uid = Number(p.uid) || 0;
    } catch { /* eskirgan yoki buzilgan imzo — mehmon sifatida davom etadi */ }
  }
  next();
}

/** Foydalanuvchini kirgan deb belgilash */
export function login(res, userId) {
  const token = jwt.sign({ uid: Number(userId) }, JWT_SECRET, { expiresIn: '365d' });
  res.cookie(UID_COOKIE, token, { ...cookieOpts, maxAge: YEAR });
}

/** Chiqish — foydalanuvchi tushadi, savat sessiyasi qoladi */
export function logout(res) {
  res.clearCookie(UID_COOKIE, cookieOpts);
}

/** Kirish talab qiladigan yo'llar uchun */
export function requireUser(req, res, next) {
  if (!req.uid) return res.status(401).json({ success: false, message: 'Kirish shart' });
  next();
}
