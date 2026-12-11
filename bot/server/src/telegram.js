// ════════════════════════════════════════════════════════════════
//  TELEGRAM QATLAMI
//
//  1) Mini App ichida kirish — parol yo'q. Telegram sahifaga
//     imzolangan `initData` beradi, biz uni bot tokeni bilan
//     tekshiramiz. Imzo to'g'ri bo'lsa foydalanuvchi kim ekani
//     ishonchli ma'lum bo'ladi (soxta id yuborib bo'lmaydi).
//  2) Xabar yuborish — so'rov yuborilganda mijozga va
//     (sozlangan bo'lsa) admin guruhiga.
// ════════════════════════════════════════════════════════════════
import crypto from 'node:crypto';
import { BOT_TOKEN } from './env.js';
import { one, run } from './db.js';

/**
 * Telegram WebApp `initData` ni tekshiradi.
 * To'g'ri bo'lsa foydalanuvchi obyektini, aks holda null qaytaradi.
 *
 * Imzo sxemasi: secret = HMAC-SHA256("WebAppData" kaliti bilan token),
 * keyin shu secret bilan tartiblangan "key=value" satrlari imzolanadi.
 */
export function verifyInitData(initData) {
  if (!BOT_TOKEN || !initData) return null;

  const params = new URLSearchParams(String(initData));
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  // Eskirgan imzo qabul qilinmaydi (24 soat)
  const authDate = Number(params.get('auth_date') ?? 0);
  if (authDate && Date.now() / 1000 - authDate > 86400) return null;

  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calc   = crypto.createHmac('sha256', secret).update(checkString).digest('hex');

  // Uzunligi farq qilsa `timingSafeEqual` xato tashlaydi — oldindan tekshiramiz
  const a = Buffer.from(calc, 'utf8');
  const b = Buffer.from(hash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  let user;
  try { user = JSON.parse(params.get('user') ?? ''); } catch { return null; }
  return user && user.id ? user : null;
}

/**
 * Telegram foydalanuvchisini `bot_users` da topadi yoki yaratadi.
 * Qaytaradi: bot_users qatori.
 */
export async function upsertUser(tgUser) {
  const tgId  = String(tgUser.id);
  const name  = `${tgUser.first_name ?? ''} ${tgUser.last_name ?? ''}`.trim() || 'Mijoz';
  const uname = String(tgUser.username ?? '');
  const photo = String(tgUser.photo_url ?? '');

  const row = await one('SELECT * FROM bot_users WHERE tg_id = ? LIMIT 1', [tgId]);

  if (row) {
    await run('UPDATE bot_users SET name=?, username=?, avatar=?, last_seen=NOW() WHERE id=?',
      [name, uname, photo, row.id]);
    return { ...row, name, username: uname, avatar: photo };
  }

  const res = await run('INSERT INTO bot_users (tg_id, name, username, avatar) VALUES (?,?,?,?)',
    [tgId, name, uname, photo]);

  return {
    id: res.insertId, tg_id: tgId, name, username: uname,
    phone: '', avatar: photo, client_id: null,
  };
}

/**
 * Telegram Bot API chaqiruvi — xato bo'lsa jim o'tadi, jurnalga yozadi.
 *
 * Guruh supergruppaga aylantirilsa uning id si o'zgaradi va eski id ga
 * yuborish xato beradi. Telegram javobda YANGI id ni aytadi — shuning
 * uchun bir marta o'shanga qayta yuboramiz, xabar yo'qolib ketmasin.
 * Yangi id jurnalga yoziladi, `.botenv` ni yangilash kerakligi bilinsin.
 */
export async function tgApi(method, payload, retry = true) {
  if (!BOT_TOKEN) return null;

  let json;
  try {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    json = await res.json();
  } catch (e) {
    console.error(`[bot] Telegram ${method} xatosi:`, e.message);
    return null;
  }

  if (!json?.ok) {
    const migrated = json?.parameters?.migrate_to_chat_id;
    if (retry && migrated) {
      console.error(`[bot] DIQQAT: guruh supergruppaga aylantirilgan. `
        + `\`.botenv\` dagi ADMIN_CHAT_ID ni ${migrated} ga o'zgartiring`);
      return tgApi(method, { ...payload, chat_id: migrated }, false);
    }
    console.error(`[bot] Telegram ${method} rad etdi:`, JSON.stringify(json).slice(0, 300));
  }
  return json;
}

/** HTML formatidagi xabar yuborish */
export async function tgSend(chatId, text, keyboard = null) {
  if (!chatId) return null;
  const payload = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  };
  if (keyboard) payload.reply_markup = keyboard;
  return tgApi('sendMessage', payload);
}

/**
 * Telegram HTML da faqat & < > belgilarini almashtirish kerak.
 * Apostrofni `&#039;` ga aylantirsak xabarda AYNAN shunday
 * ko'rinib qoladi ("so&#039;m") — shuning uchun tegmaymiz.
 */
export function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
