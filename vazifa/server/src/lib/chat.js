/**
 * Chat — xonalar, a'zolik va xabar turlari. Qoidalar BITTA joyda.
 *
 * Tizimda ikki xil xona bor:
 *   umumiy — butun kompaniya, hamma a'zo;
 *   bolim  — har bir bo'lim uchun bittadan yopiq xona.
 *
 * A'ZOLIK RO'YXATI SAQLANMAYDI — u `user_departments` dan hisoblanadi. Bu ataylab
 * shunday: aks holda ikkita haqiqat manbai (bo'lim a'zoligi va chat a'zoligi) bo'lib
 * qolardi va ular bir kun kelib bir-biriga zid bo'lardi — xodim bo'limdan chiqarilgan,
 * lekin chatda qolib ketgan. Hisoblanadigan a'zolikda bunday holat MUMKIN EMAS:
 *   • bo'limga qo'shilgan xodim chatni keyingi so'rovdayoq ko'radi («avto qo'shilish»);
 *   • bo'limdan chiqarilgan xodim uni darhol yo'qotadi;
 *   • «chatdan chiqish» tugmasi yo'q, chunki o'chiradigan yozuvning o'zi yo'q.
 *
 * ADMIN — barcha xonalarni o'qiydi va yozadi (tizimning «admin — hammasi» qoidasi).
 * Lekin BILDIRISHNOMA unga faqat o'zi a'zo bo'lgan xonalardan keladi (pastdagi
 * `notifyRoom` ga qarang) — aks holda har bir bo'limning har bir xabari uning
 * telefoniga tushardi va bildirishnomalar butunlay foydasiz bo'lib qolardi.
 */

import { q, one } from './db.js';
import { isAdmin, holders } from './perm.js';
import { deptIdsOf } from './depts.js';
import { notify, pushTo } from './push.js';

/** Umumiy xona nomi — u bo'limga bog'lanmagani uchun nomi shu yerda turadi */
export const GENERAL_NAME = 'Umumiy chat';

/**
 * Xabar turlari. Mijozdagi ro'yxat (`client/src/lib/chat.js`) shu bilan bir xil
 * bo'lishi shart — yangi tur qo'shilsa ikkala joyga ham yoziladi.
 */
export const TYPES = ['oddiy', 'muhim', 'qaror', 'savol', 'fayl', 'tasdiq'];

/**
 * «Muhim» va «Qaror» — rasmiy xabarlar: birinchisi xonaning tepasida qadalib turadi,
 * ikkinchisi qabul qilingan qarorni yozib qo'yadi. Shuning uchun ularni istalgan
 * xodim emas, faqat MAS'UL odam yozadi — tizimning qolgan qismidagi mantiq bilan
 * bir xil (ogohlantirishni ham faqat admin beradi).
 *
 * «Tasdiqlash so'rovi» bu ro'yxatda YO'Q: ruxsat so'rash pastdan yuqoriga ham
 * boradi — xodim boshlig'idan tasdiq so'ray olishi kerak.
 */
export const LEAD_TYPES = ['muhim', 'qaror'];

export const okType = (t) => (TYPES.includes(String(t)) ? String(t) : 'oddiy');

/* ————————————————— Xonalar ————————————————— */

/**
 * Yetishmayotgan xonalarni yaratadi va bo'lim nomi o'zgargan bo'lsa xona nomini
 * ham moslaydi. Bir necha marta ishlatsa ham xavfsiz.
 *
 * Xona bo'lim OCHILGANDA emas, chat birinchi marta so'ralganda yaratiladi —
 * shuning uchun `routes/departments.js` ga tegish shart emas va chat qo'shilishi
 * bo'limlar kodini umuman o'zgartirmaydi.
 */
export async function ensureRooms() {
  await q(
    `INSERT INTO chat_rooms (kind, department_id, name)
     SELECT 'umumiy', NULL, ?
      WHERE NOT EXISTS (SELECT 1 FROM chat_rooms WHERE kind = 'umumiy')`, [GENERAL_NAME]);

  await q(
    `INSERT IGNORE INTO chat_rooms (kind, department_id, name)
     SELECT 'bolim', d.id, d.name FROM departments d`);

  // Bo'lim qayta nomlansa xona ham shu nom bilan yuradi — ikki xil nom qolmasin
  await q(
    `UPDATE chat_rooms r JOIN departments d ON d.id = r.department_id
        SET r.name = d.name
      WHERE r.kind = 'bolim' AND r.name <> d.name`);
}

/**
 * Foydalanuvchi KO'RADIGAN xonalar — SQL shart va parametrlar (`perm.js` uslubi).
 * Admin — hammasi; qolganlar — umumiy xona va a'zo bo'lgan bo'limlariniki.
 */
export const roomScope = (u, r = 'r') => {
  if (isAdmin(u)) return { sql: '1=1', params: [] };
  const ids = deptIdsOf(u);
  if (!ids.length) return { sql: `${r}.kind = 'umumiy'`, params: [] };
  return { sql: `(${r}.kind = 'umumiy' OR ${r}.department_id IN (${holders(ids)}))`, params: ids };
};

/** Shu xonani o'qiy oladimi */
export const canRead = (u, room) => {
  if (!room) return false;
  if (isAdmin(u)) return true;
  if (room.kind === 'umumiy') return true;
  return deptIdsOf(u).includes(Number(room.department_id));
};

/**
 * Yoza oladimi. Ko'rish bilan bir xil: xonani ko'rgan odam unda gaplasha ham oladi —
 * «o'qiy oladi, lekin javob bera olmaydi» degan holat chatda ma'nosiz.
 */
export const canWrite = canRead;

/** Shu xonaning mas'uli — admin yoki o'sha bo'limning boshlig'i */
export const isRoomLead = (u, room) => isAdmin(u)
  || (room?.kind === 'bolim' && (u?.led || []).includes(Number(room.department_id)));

/**
 * Shu turdagi xabarni yoza oladimi.
 * Umumiy xonada «Muhim» va «Qaror» ni faqat admin yozadi: u butun kompaniyaga
 * tegishli va bo'lim boshlig'ining vakolatidan tashqarida.
 */
export const canPostType = (u, room, type) =>
  (LEAD_TYPES.includes(type) ? isRoomLead(u, room) : true);

/** Xabarni o'chira oladimi — muallif o'zinikini, mas'ul esa istalganini */
export const canDelete = (u, room, msg) =>
  Number(msg?.user_id) === Number(u.id) || isRoomLead(u, room);

/**
 * Xona a'zolari — bildirishnoma va @belgilash ro'yxati uchun.
 * Bloklangan va ishdan bo'shatilgan xodim chiqarib tashlanadi: unga xabar yuborishning
 * ma'nosi yo'q, chunki u tizimga kira olmaydi.
 */
export const members = (room) => (room.kind === 'umumiy'
  ? q(`SELECT u.id, u.full_name, u.position, u.avatar, u.role
         FROM users u
        WHERE u.status <> 'nofaol' AND u.dismissed_at IS NULL
        ORDER BY u.full_name`)
  : q(`SELECT u.id, u.full_name, u.position, u.avatar, u.role
         FROM user_departments ud JOIN users u ON u.id = ud.user_id
        WHERE ud.department_id = ? AND u.status <> 'nofaol' AND u.dismissed_at IS NULL
        ORDER BY u.full_name`, [room.department_id]));

/* ————————————————— O'qilmaganlar ————————————————— */

/**
 * Xona bo'yicha o'qilmagan xabarlar soni.
 *
 * Hisob `id > last_read_id` bilan olinadi, ya'ni har bir xabar uchun alohida
 * «o'qildi» yozuvi kerak emas — xodimga xonaga bitta qator yetadi. O'zining
 * xabarlari sanalmaydi va o'chirilganlari ham hisobga kirmaydi.
 */
export const unreadOf = (userId, roomId) => one(
  `SELECT COUNT(*) c FROM chat_messages m
    WHERE m.room_id = ? AND m.deleted_at IS NULL AND m.user_id <> ?
      AND m.id > COALESCE((SELECT last_read_id FROM chat_reads WHERE room_id = m.room_id AND user_id = ?), 0)`,
  [roomId, userId, userId]).then((r) => Number(r?.c) || 0);

/* ————————————————— Bildirishnomalar ————————————————— */

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Xabarning bildirishnomadagi qisqa ko'rinishi */
export const preview = (msg, files = 0) => {
  const body = clip(msg.body, 120);
  if (body) return body;
  if (files) return files > 1 ? `${files} ta fayl` : 'Fayl';
  return 'Yangi xabar';
};

/**
 * Oddiy chat xabari uchun bildirishnoma — xona bo'yicha YIG'ILADI.
 *
 * Har bir xabarga alohida yozuv qo'yilsa, 8 kishilik chat qo'ng'iroqcha ro'yxatini
 * bir kunda ko'mib tashlardi va u yerdagi vazifa xabarlari ko'rinmay qolardi.
 * Shuning uchun xonaga tegishli O'QILMAGAN yozuv bitta bo'ladi: yangisi kelganda
 * o'sha yozuvning matni va vaqti yangilanadi («… — 5 ta yangi xabar»).
 *
 * Push esa HAR xabarda ketadi — Telegram'dagiday. Qurilmada ular `sw.js` dagi
 * `tag: chat-<roomId>` bilan bitta bildirishnomaga to'planadi.
 */
async function roomNotice(userId, room, { actorId, title, body, url }) {
  const unread = await unreadOf(userId, room.id);
  const line = unread > 1 ? `${body} · ${unread} ta o‘qilmagan` : body;

  const existing = await one(
    `SELECT id FROM notifications
      WHERE user_id = ? AND type = 'chat' AND read_at IS NULL AND url = ?
      ORDER BY id DESC LIMIT 1`, [userId, url]);

  if (existing) {
    await q(
      'UPDATE notifications SET actor_id = ?, title = ?, body = ?, created_at = NOW() WHERE id = ?',
      [actorId || null, clip(title, 200), clip(line, 500), existing.id]);
  } else {
    await q(
      `INSERT INTO notifications (user_id, actor_id, type, title, body, url)
       VALUES (?,?,'chat',?,?,?)`,
      [userId, actorId || null, clip(title, 200), clip(line, 500), clip(url, 255)]);
  }
}

/**
 * Xonadagi yangi xabar haqida xabardor qilish.
 *
 * `lead` — «Muhim», «Qaror» va «Tasdiqlash so'rovi». Bunday xabar YIG'ILMAYDI:
 * u alohida ko'rinib turishi kerak, aks holda oddiy suhbat oqimida ko'zdan qochadi.
 *
 * Admin a'zo bo'lmagan xonadan bildirishnoma OLMAYDI (u xonani ko'rsa ham) —
 * yuqoridagi izohga qarang.
 */
export async function notifyRoom(room, { actorId, actorName, type, body, files = 0, mentions = [], mentionAll = false }) {
  const list = await members(room);
  const url = `/chat/${room.id}`;
  const text = preview({ body }, files);
  const lead = type !== 'oddiy' && type !== 'savol' && type !== 'fayl';

  // @belgilanganlar — alohida va har doim ko'rinadigan xabar oladi
  const tagged = new Set(mentionAll
    ? list.map((m) => Number(m.id))
    : mentions.map(Number).filter(Boolean));
  tagged.delete(Number(actorId));

  await Promise.all([...tagged].map((id) => notify(id, {
    actorId, type: 'mention',
    title: `${actorName} sizni belgiladi`,
    body: `${room.name}: ${text}`,
    url,
  }).catch((e) => console.error('[chat] mention:', e.message))));

  for (const m of list) {
    const uid = Number(m.id);
    if (uid === Number(actorId) || tagged.has(uid)) continue;

    if (lead) {
      // Muhim/Qaror/Tasdiq — yig'ilmaydigan alohida yozuv
      await notify(uid, {
        actorId, type: 'chat',
        title: `${room.name} — ${type === 'muhim' ? 'muhim xabar' : type === 'qaror' ? 'qaror' : 'tasdiqlash so‘rovi'}`,
        body: `${actorName}: ${text}`,
        url,
      }).catch((e) => console.error('[chat] xabar:', e.message));
      continue;
    }

    await roomNotice(uid, room, { actorId, title: room.name, body: `${actorName}: ${text}` })
      .catch((e) => console.error('[chat] yozuv:', e.message));
    // Push — har xabarda, qurilmada xona bo'yicha to'planadi
    void pushTo(uid, { title: room.name, body: `${actorName}: ${text}`, url, roomId: room.id });
  }
}
