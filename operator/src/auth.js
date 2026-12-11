/**
 * Panelga kirish — seans va vazifa tizimi bilan bog'lanish.
 *
 * ── BU MODUL `search` PANELI BILAN BIR XIL ───────────────────────
 *
 * Kodi ataylab `search/src/auth.js` dan ko'chirilgan va o'zgartirilmagan.
 * Sabab: xodim ikkala panelga BITTA login bilan kiradi, ya'ni tekshirish
 * qoidasi ham bitta bo'lishi kerak. Ikkita "deyarli bir xil" kirish kodi
 * bo'lsa, birida tuzatilgan xavfsizlik kamchiligi ikkinchisida qolib
 * ketardi. Farqi faqat sozlamada: cookie nomi (`oper_sid`) va prefiksi
 * (`/operator`) — ya'ni bu panelning cookie'si `search` ga yuborilmaydi.
 *
 * ── PAROLLAR BU YERDA SAQLANMAYDI ────────────────────────────────
 *
 * Kim kira olishini `vazifa` (ichki boshqaruv tizimi) hal qiladi. Panel
 * foydalanuvchidan login/parolni oladi va uni o'zi tekshirmasdan vazifaga
 * yuboradi (`POST /api/portal/verify`). Ya'ni bu yerda na parol, na uning
 * hash'i turadi — bitta manba, bitta joyda almashtiriladi.
 *
 * Ikki xil hisob qabul qilinadi (ikkalasini ham vazifa tomoni ajratadi):
 *   · bo'limning UMUMIY hisobi — «Product Management» uchun bitta login/parol;
 *   · xodimning SHAXSIY hisobi — o'sha bo'lim a'zosi bo'lsa.
 *
 * ── SEANS: IMZOLANGAN COOKIE, BAZASIZ ────────────────────────────
 *
 * Kirish tasdiqlangach panel o'z cookie'sini beradi. U serverda saqlanmaydi —
 * ichida foydalanuvchi ma'lumoti va muddati bor, ustidan esa HMAC-SHA256
 * imzosi qo'yilgan. Shu sababli:
 *
 *   · ilova qayta ishga tushganda hech kim tizimdan chiqib ketmaydi
 *     (xotiradagi seans jadvali bo'lganda har `pm2 restart` hammani chiqarardi);
 *   · seansni tekshirish uchun na baza, na vazifaga so'rov kerak — ya'ni
 *     vazifa vaqtincha o'chsa ham panelda ishlayotganlar uzilmaydi.
 *
 * Cookie `HttpOnly` — uni JavaScript o'qiy olmaydi, ya'ni sahifaga tushgan
 * begona skript seansni o'g'irlay olmaydi.
 *
 * ── MUDDAT O'ZI UZAYADI ──────────────────────────────────────────
 *
 * Muddatning yarmi o'tgach har so'rov cookie'ni yangilaydi. Kun bo'yi
 * ishlayotgan odam ish o'rtasida chiqib qolmaydi; tashlab ketilgan seans
 * esa o'z vaqtida o'ladi.
 */
import crypto from 'node:crypto';
import { CONFIG } from './config.js';

const A = CONFIG.auth;

// ── Imzo ─────────────────────────────────────────────────────────
const b64 = (buf) => Buffer.from(buf).toString('base64url');
const unb64 = (s) => Buffer.from(String(s), 'base64url');

const hmac = (data) =>
  crypto.createHmac('sha256', A.secret).update(data).digest();

/** Ma'lumotni imzolab, cookie qiymatiga aylantiradi. */
export function signSession(payload) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${b64(hmac(body))}`;
}

/**
 * Cookie qiymatini tekshiradi.
 *
 * Imzo taqqoslash VAQT BO'YICHA BARQAROR (`timingSafeEqual`) — aks holda
 * to'g'ri imzoni belgima-belgi topib olish nazariy jihatdan mumkin bo'lardi.
 *
 * @returns payload yoki null
 */
export function readSession(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;

  const body = token.slice(0, dot);
  const sig = unb64(token.slice(dot + 1));
  const want = hmac(body);
  if (sig.length !== want.length || !crypto.timingSafeEqual(sig, want)) return null;

  let payload;
  try { payload = JSON.parse(unb64(body).toString('utf8')); } catch { return null; }
  if (!payload || typeof payload.exp !== 'number') return null;
  if (Date.now() > payload.exp) return null;              // muddati tugagan
  return payload;
}

// ── Cookie ───────────────────────────────────────────────────────
/**
 * Cookie sarlavhasini o'qiydi. Alohida kutubxona qo'shilmadi: kerak
 * bo'lgani bitta nomni topish, u esa uch qator kod.
 */
export function readCookie(req, name) {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

/**
 * Seans cookie'sini qo'yadi.
 *
 * `Path` — ilovaning prefiksi (`/search`), ya'ni cookie domendagi boshqa
 * ilovalarga (`/vazifa`, `/umra`) umuman yuborilmaydi.
 * `SameSite=Lax` — boshqa saytdan yuborilgan so'rovga cookie qo'shilmaydi
 * (CSRF himoyasi), lekin havola orqali kirganda ishlaydi.
 */
function setCookie(res, value, maxAgeMs) {
  const bits = [
    `${A.cookie}=${encodeURIComponent(value)}`,
    `Path=${A.cookiePath}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  // `Secure` — faqat HTTPS orqali yuboriladi. Sayt Cloudflare orqasida
  // HTTPS'da turadi; localhost'da sinash uchun `AUTH_SECURE=false`.
  if (A.secure) bits.push('Secure');
  res.append('Set-Cookie', bits.join('; '));
}

function clearCookie(res) {
  res.append('Set-Cookie',
    `${A.cookie}=; Path=${A.cookiePath}; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// ── Foydalanuvchi ko'rinishi ─────────────────────────────────────
/** Seansdan interfeys uchun kerakli qismni ajratadi. */
export const sessionUser = (s) => s && ({
  name: s.name,
  login: s.login,
  kind: s.kind,                 // 'department' | 'user'
  role: s.role || null,
  department: s.dept || null,
  position: s.position || '',
  avatar: s.avatar || null,
  expiresAt: new Date(s.exp).toISOString(),
});

// ── Vazifa tizimi bilan tekshirish ───────────────────────────────
/**
 * Login/parolni vazifa tizimiga yuboradi.
 *
 * Xatolarni ATAYLAB ajratadi: tarmoq nosozligi (vazifa o'chgan, sir
 * noto'g'ri) va parol xatosi butunlay boshqa narsa. Birinchisida
 * foydalanuvchiga parolini qayta-qayta terishning ma'nosi yo'q, shuning
 * uchun xabar ham boshqacha bo'lishi kerak.
 *
 * @returns {{ok:true, principal}} yoki {{ok:false, status, error}}
 */
async function verifyWithVazifa(username, password, clientIp) {
  const url = `${A.vazifa.url}/api/portal/verify`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), A.vazifa.timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-portal-secret': A.vazifa.secret,
        // Haqiqiy mijoz IP'si. Usiz vazifa tomonidagi urinish chegarasi
        // hamma uchun bitta bo'lib qolardi (so'rov 127.0.0.1 dan keladi).
        ...(clientIp ? { 'x-portal-ip': clientIp } : {}),
      },
      // `panel` — vazifa ruxsatni AYNAN shu panel uchun tekshiradi.
      // Usiz sotuv operatori Narx Radar paneliga ham kirib qolardi:
      // ruxsat avval umumiy edi, panelga bog'lanmagan edi.
      body: JSON.stringify({ username, password, panel: 'operator' }),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) return { ok: true, principal: data.principal };

    // 403 — vazifa bizning SIRIMIZNI qabul qilmadi. Bu foydalanuvchining
    // emas, sozlamaning xatosi: u parolini qayta-qayta terib o'tirmasin.
    // Sabab logga yoziladi, ekranda esa tushunarli xabar ko'rinadi.
    if (res.status === 403) {
      console.error('[auth] ✗ vazifa sirni qabul qilmadi — VAZIFA_PORTAL_SECRET '
        + 'vazifa/.env dagi PORTAL_SECRET bilan mos kelmayapti');
      return {
        ok: false, status: 503,
        error: 'Kirish xizmati sozlanmagan — administratorga xabar bering',
      };
    }
    return {
      ok: false,
      status: res.status,
      error: data.error || 'Login yoki parol noto‘g‘ri',
      retryAfterSec: data.retryAfterSec || 0,
    };
  } catch (e) {
    const reason = e.name === 'AbortError' ? 'javob kelmadi' : e.message;
    console.error(`[auth] vazifa tizimiga ulanib bo'lmadi: ${reason}`);
    return {
      ok: false, status: 503,
      error: 'Ichki tizimga ulanib bo‘lmadi — birozdan keyin qayta urinib ko‘ring',
    };
  } finally {
    clearTimeout(timer);
  }
}

// ── Kirish / chiqish ─────────────────────────────────────────────
const clientIp = (req) =>
  String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || '';

export async function loginHandler(req, res) {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ ok: false, error: 'Login va parolni kiriting' });
  }

  const out = await verifyWithVazifa(username, password, clientIp(req));
  if (!out.ok) {
    return res.status(out.status === 429 ? 429 : out.status === 503 ? 503 : 401)
      .json({ ok: false, error: out.error, retryAfterSec: out.retryAfterSec || 0 });
  }

  const p = out.principal;
  const now = Date.now();
  const session = {
    kind: p.kind,
    sub: p.id,
    login: p.login,
    name: p.display || p.name,
    role: p.role || null,
    position: p.position || '',
    avatar: p.avatar || null,
    dept: p.department || null,
    iat: now,
    exp: now + A.ttlMs,
  };
  setCookie(res, signSession(session), A.ttlMs);
  console.log(`[auth] kirdi: ${p.login} (${p.kind}) — ${session.name}`);
  res.json({ ok: true, user: sessionUser(session) });
}

export function logoutHandler(req, res) {
  const s = readSession(readCookie(req, A.cookie));
  if (s) console.log(`[auth] chiqdi: ${s.login}`);
  clearCookie(res);
  res.json({ ok: true });
}

/**
 * Joriy foydalanuvchi.
 *
 * Kirilmagan bo'lsa ham 200 qaytaradi (`user: null`). Bu ataylab: mijoz
 * "kirilmagan" holatini "server yiqildi" dan ajrata olishi kerak — 401
 * bo'lsa ikkalasi ham xato ko'rinishida kelardi.
 */
export function meHandler(req, res) {
  const s = readSession(readCookie(req, A.cookie));
  res.json({ ok: true, user: s ? sessionUser(s) : null, required: A.enabled });
}

// ── Himoya ───────────────────────────────────────────────────────
/**
 * Seansni tekshiradigan oraliq qatlam.
 *
 * Muddatning yarmidan oshgan cookie shu yerda YANGILANADI — ishlayotgan
 * odam seansi tugab qolmaydi.
 */
export function requireAuth(req, res, next) {
  if (!A.enabled) return next();

  const s = readSession(readCookie(req, A.cookie));
  if (!s) {
    return res.status(401).json({ ok: false, error: 'Kirish talab qilinadi', code: 'auth' });
  }

  // Sirpanuvchi muddat: yarmi o'tgan bo'lsa uzaytiramiz.
  if (Date.now() - s.iat > A.ttlMs / 2) {
    const next = { ...s, iat: Date.now(), exp: Date.now() + A.ttlMs };
    setCookie(res, signSession(next), A.ttlMs);
    req.session = next;
  } else {
    req.session = s;
  }
  next();
}

/** Sozlama to'g'ri qo'yilganini tekshiradi — ishga tushishda chaqiriladi. */
export function authSelfCheck() {
  if (!A.enabled) {
    console.warn('[auth] ⚠ KIRISH O‘CHIRILGAN (AUTH_ENABLED=false) — panel ochiq turibdi');
    return { ok: true, enabled: false };
  }
  const problems = [];
  if (!A.secret || A.secret.length < 32) problems.push('AUTH_SECRET yo‘q yoki juda qisqa (32+ belgi kerak)');
  if (!A.vazifa.secret) problems.push('VAZIFA_PORTAL_SECRET yo‘q — vazifa tizimi bilan sir mos kelishi kerak');
  if (problems.length) {
    console.error(`[auth] ✗ sozlama xato: ${problems.join('; ')}`);
    return { ok: false, enabled: true, problems };
  }
  console.log(`[auth] kirish yoqilgan — seans ${Math.round(A.ttlMs / 3600000)} soat, manba ${A.vazifa.url}`);
  return { ok: true, enabled: true };
}

/** `/api/health` uchun qisqa holat (sir chiqmaydi). */
export const authStatus = () => ({
  enabled: A.enabled,
  ttlHours: Math.round(A.ttlMs / 3600000),
  source: A.vazifa.url,
  configured: Boolean(A.secret && A.vazifa.secret),
});
