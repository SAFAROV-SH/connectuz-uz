/**
 * Chat — xonalar va xabarlar API.
 *
 * Xonaga kirish huquqi HAR SO'ROVDA bo'lim a'zoligidan hisoblanadi
 * (`server/src/lib/chat.js`), shuning uchun bo'limdan chiqarilgan xodim eski token
 * bilan ham ichkariga o'tolmaydi va «chatdan chiqish» degan amal umuman yo'q.
 *
 * Jonli yangilanish WebSocket'siz: mijoz ochiq xonani `/updates` orqali qisqa
 * oraliqda so'rab turadi va faqat YANGI hamda O'ZGARGAN xabarlarni oladi. Loyihaning
 * qolgan qismi ham shu naqshda ishlaydi (`client/src/lib/live.jsx`), nginx sozlamasi
 * esa o'zgarishsiz qoladi.
 */

import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { q, one } from '../lib/db.js';
import { auth, wrap } from '../lib/auth.js';
import { chatUpload, UPLOAD_PATH, fixName } from '../lib/upload.js';
import { now } from '../lib/time.js';
import { notify } from '../lib/push.js';
import {
  ensureRooms, roomScope, canRead, canWrite, canPostType, canDelete,
  isRoomLead, members, okType, LEAD_TYPES, notifyRoom, unreadOf,
} from '../lib/chat.js';

const r = Router();
r.use(auth);

/** Bir marta o'qiladigan eng ko'p xabar — cheksiz so'rov kelmasin */
const PAGE = 40;
const MAX_PAGE = 100;
const MAX_BODY = 4000;

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/**
 * Keyingi so'rov uchun vaqt kursori — ATAYLAB bir soniya orqada.
 *
 * Mijoz `updated_at > since` sharti bilan so'raydi. Kursor aniq hozirgi vaqt
 * bo'lganida, xuddi shu soniyada tahrirlangan xabar `>` shartidan o'tolmay
 * butunlay yo'qolib qolardi. Bir soniyalik ustma-ustlik esa faqat bir nechta
 * xabarni qayta yuborishi mumkin — mijoz ularni id bo'yicha o'z joyiga qo'yadi.
 */
const cursor = () => now(new Date(Date.now() - 1000));
const clean = (v) => String(v ?? '').trim().slice(0, MAX_BODY);

const MESSAGE_SELECT = `
  SELECT m.id, m.room_id, m.user_id, m.type, m.body, m.reply_to_id, m.mention_all,
         m.edited_at, m.deleted_at, m.created_at, m.updated_at,
         u.full_name AS author_name, u.avatar AS author_avatar, u.position AS author_position,
         rm.body AS reply_body, rm.type AS reply_type, rm.deleted_at AS reply_deleted,
         ru.full_name AS reply_author
    FROM chat_messages m
    LEFT JOIN users u ON u.id = m.user_id
    LEFT JOIN chat_messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users ru ON ru.id = rm.user_id`;

/**
 * Xabarlarga fayl, @belgilash va tasdiq javoblarini biriktiradi — hammasi
 * UCHTA so'rov bilan, har bir xabar uchun alohida emas (N+1 bo'lmasin).
 *
 * O'chirilgan xabarning matni ham, fayllari ham javobga umuman qo'shilmaydi:
 * o'rnida faqat «o'chirildi» belgisi qoladi, shunda unga berilgan javoblar
 * zanjiri uzilmaydi (Telegram ham shunday qiladi).
 */
const hydrate = async (rows) => {
  if (!rows.length) return [];
  const ids = rows.map((x) => x.id);
  const ph = ids.map(() => '?').join(',');

  const files = await q(
    `SELECT id, message_id, original_name, stored_name, mime, size
       FROM chat_files WHERE message_id IN (${ph}) ORDER BY id`, ids);
  const mentions = await q(
    `SELECT cm.message_id, cm.user_id, u.full_name
       FROM chat_mentions cm LEFT JOIN users u ON u.id = cm.user_id
      WHERE cm.message_id IN (${ph})`, ids);
  const approvals = await q(
    `SELECT a.message_id, a.user_id, a.decision, a.note, a.created_at,
            u.full_name, u.avatar
       FROM chat_approvals a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.message_id IN (${ph}) ORDER BY a.created_at`, ids);

  const group = (list, key = 'message_id') => list.reduce((acc, x) => {
    (acc[x[key]] ||= []).push(x);
    return acc;
  }, {});
  const byFile = group(files);
  const byMention = group(mentions);
  const byApproval = group(approvals);

  return rows.map((m) => {
    const gone = Boolean(m.deleted_at);
    return {
      id: m.id,
      room_id: m.room_id,
      user_id: m.user_id,
      type: m.type,
      body: gone ? null : m.body,
      mention_all: !!m.mention_all,
      deleted: gone,
      edited: Boolean(m.edited_at),
      created_at: m.created_at,
      updated_at: m.updated_at,
      author_name: m.author_name,
      author_avatar: m.author_avatar,
      author_position: m.author_position,
      reply: m.reply_to_id ? {
        id: m.reply_to_id,
        author: m.reply_author,
        type: m.reply_type,
        body: m.reply_deleted ? null : m.reply_body,
        deleted: Boolean(m.reply_deleted),
      } : null,
      files: gone ? [] : (byFile[m.id] || []).map((f) => ({
        id: f.id, name: f.original_name, mime: f.mime, size: Number(f.size) || 0,
        url: `/uploads/chat/${f.stored_name}`,
      })),
      mentions: gone ? [] : (byMention[m.id] || []).map((x) => ({ id: x.user_id, name: x.full_name })),
      approvals: gone ? [] : (byApproval[m.id] || []).map((a) => ({
        user_id: a.user_id, name: a.full_name, avatar: a.avatar,
        decision: a.decision, note: a.note, created_at: a.created_at,
      })),
    };
  });
};

/**
 * Xonani ochadi va huquqni tekshiradi. Topilmasa yoki ruxsat bo'lmasa javobni
 * o'zi yuboradi va `null` qaytaradi — chaqiruvchi shunchaki to'xtaydi.
 */
const openRoom = async (req, res) => {
  const room = await one('SELECT * FROM chat_rooms WHERE id = ?', [Number(req.params.id)]);
  if (!room) { res.status(404).json({ error: 'Chat topilmadi' }); return null; }
  if (!canRead(req.user, room)) {
    res.status(403).json({ error: 'Bu chat bo‘lim a’zolari uchun' });
    return null;
  }
  return room;
};

/** Xona haqidagi mijozga kerakli ma'lumot — kim nima qila olishi bilan birga */
const roomView = (room, user, extra = {}) => ({
  id: room.id,
  kind: room.kind,
  department_id: room.department_id,
  name: room.name,
  is_lead: isRoomLead(user, room),
  // Tugmalar shu ro'yxatga qarab chiziladi; haqiqiy chegara serverda (`canPostType`)
  allowed_types: ['oddiy', 'savol', 'fayl', 'tasdiq', ...(isRoomLead(user, room) ? LEAD_TYPES : [])],
  ...extra,
});

/* ————————————————— Xonalar ————————————————— */

/**
 * Ko'rinadigan xonalar — o'qilmagan soni va oxirgi xabari bilan.
 * Xonalar shu yerda LAZILY yaratiladi: yangi bo'lim ochilsa, chati birinchi
 * so'rovdayoq paydo bo'ladi va `routes/departments.js` ga tegish shart emas.
 */
r.get('/rooms', wrap(async (req, res) => {
  await ensureRooms();
  const me = req.user.id;
  const scope = roomScope(req.user);

  const rows = await q(
    `SELECT r.id, r.kind, r.department_id, r.name,
       (SELECT COUNT(*) FROM chat_messages m WHERE m.room_id = r.id AND m.deleted_at IS NULL
           AND m.user_id <> ?
           AND m.id > COALESCE((SELECT cr.last_read_id FROM chat_reads cr
                                 WHERE cr.room_id = r.id AND cr.user_id = ?), 0)) AS unread,
       (SELECT COUNT(*) FROM chat_messages m
          JOIN chat_mentions cm ON cm.message_id = m.id AND cm.user_id = ?
         WHERE m.room_id = r.id AND m.deleted_at IS NULL
           AND m.id > COALESCE((SELECT cr.last_read_id FROM chat_reads cr
                                 WHERE cr.room_id = r.id AND cr.user_id = ?), 0)) AS unread_mentions,
       lm.id AS last_id, lm.type AS last_type, lm.body AS last_body, lm.created_at AS last_at,
       lu.full_name AS last_author,
       (SELECT COUNT(*) FROM chat_files cf WHERE cf.message_id = lm.id) AS last_files,
       CASE WHEN r.kind = 'umumiy'
            THEN (SELECT COUNT(*) FROM users x WHERE x.status <> 'nofaol' AND x.dismissed_at IS NULL)
            ELSE (SELECT COUNT(*) FROM user_departments ud WHERE ud.department_id = r.department_id)
       END AS members_count
     FROM chat_rooms r
     LEFT JOIN chat_messages lm ON lm.id =
       (SELECT MAX(x.id) FROM chat_messages x WHERE x.room_id = r.id AND x.deleted_at IS NULL)
     LEFT JOIN users lu ON lu.id = lm.user_id
     ${scope.sql === '1=1' ? '' : `WHERE ${scope.sql}`}
     ORDER BY (r.kind = 'umumiy') DESC, r.name`,
    [me, me, me, me, ...(scope.sql === '1=1' ? [] : scope.params)]);

  res.json(rows.map((x) => roomView(x, req.user, {
    unread: Number(x.unread) || 0,
    unread_mentions: Number(x.unread_mentions) || 0,
    members_count: Number(x.members_count) || 0,
    last: x.last_id ? {
      id: x.last_id, type: x.last_type, body: x.last_body,
      author: x.last_author, created_at: x.last_at, files: Number(x.last_files) || 0,
    } : null,
  })));
}));

/** Xona kartasi: a'zolar (@belgilash ro'yxati) va oxirgi muhim xabar */
r.get('/rooms/:id', wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  const list = await members(room);

  // Yuqorida qadalgan tasma — oxirgi muhim xabar
  const pinnedRow = await one(
    `${MESSAGE_SELECT} WHERE m.room_id = ? AND m.type = 'muhim' AND m.deleted_at IS NULL
      ORDER BY m.id DESC LIMIT 1`, [room.id]);
  const [pinned] = await hydrate(pinnedRow ? [pinnedRow] : []);

  res.json({
    // `unread` — mijoz shu son bo'yicha «Yangi xabarlar» chizig'ini qo'yadi,
    // shuning uchun u xona OCHILGUNCHA bo'lgan holatni bildirishi kerak
    room: roomView(room, req.user, {
      members_count: list.length,
      unread: await unreadOf(req.user.id, room.id),
    }),
    members: list,
    pinned: pinned || null,
  });
}));

/* ————————————————— Xabarlar ————————————————— */

/**
 * Xabarlar sahifasi. `before` — shu id'dan OLDINGILARI (yuqoriga scroll qilganda).
 * Natija eskidan yangiga tartiblanadi, ya'ni mijoz uni to'g'ridan chiza oladi.
 */
r.get('/rooms/:id/messages', wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  const limit = Math.min(MAX_PAGE, Math.max(1, num(req.query.limit, PAGE)));
  const before = num(req.query.before, 0);

  const rows = await q(
    `${MESSAGE_SELECT} WHERE m.room_id = ?${before ? ' AND m.id < ?' : ''}
      ORDER BY m.id DESC LIMIT ${limit + 1}`,
    before ? [room.id, before] : [room.id]);

  // Bittasi ortiqcha so'raldi: u bor bo'lsa — yuqorida yana xabar bor degani
  const more = rows.length > limit;
  const page = (more ? rows.slice(0, limit) : rows).reverse();

  res.json({ messages: await hydrate(page), has_more: more, now: cursor() });
}));

/**
 * Ochiq xona uchun yengil so'rov: `after` dan keyingi YANGI xabarlar va
 * `since` dan keyin O'ZGARGANLARI (tahrirlangan yoki o'chirilgan).
 *
 * Ikkinchi shart shart: usiz tahrirlangan xabar ochiq oynada eski matni bilan,
 * o'chirilgani esa o'rnida qotib qolardi.
 */
r.get('/rooms/:id/updates', wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  const after = num(req.query.after, 0);
  const since = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(String(req.query.since || ''))
    ? String(req.query.since).replace('T', ' ')
    : null;

  const rows = await q(
    `${MESSAGE_SELECT} WHERE m.room_id = ? AND (m.id > ?${since ? ' OR m.updated_at > ?' : ''})
      ORDER BY m.id LIMIT ${MAX_PAGE * 2}`,
    since ? [room.id, after, since] : [room.id, after]);

  res.json({ messages: await hydrate(rows), now: cursor() });
}));

/**
 * @belgilanganlarni tekshiradi: faqat SHU xona a'zolarini belgilash mumkin.
 * Aks holda xodim o'zi ko'rmaydigan bo'lim odamini chaqirib, unga o'zi
 * ko'ra olmaydigan xona haqida bildirishnoma yuborardi.
 */
const okMentions = async (room, ids) => {
  const want = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Boolean))];
  if (!want.length) return [];
  const list = await members(room);
  const allowed = new Set(list.map((m) => Number(m.id)));
  return want.filter((id) => allowed.has(id));
};

/** Yangi xabar saqlash — matnli va faylli yo'l uchun umumiy qism */
const saveMessage = async (req, room, { type, body, files = [] }) => {
  const replyTo = num(req.body.reply_to_id, 0) || null;
  // Javob faqat SHU xonadagi xabarga bo'lishi mumkin
  const parent = replyTo
    ? await one('SELECT id FROM chat_messages WHERE id = ? AND room_id = ?', [replyTo, room.id])
    : null;

  const raw = req.body.mentions;
  const wanted = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw;
  const mentions = await okMentions(room, wanted);
  // «@hamma» butun xonani chaqiradi — shuning uchun faqat mas'ul odam ishlatadi
  const mentionAll = isRoomLead(req.user, room)
    && (req.body.mention_all === true || req.body.mention_all === 'true');

  const rs = await q(
    `INSERT INTO chat_messages (room_id, user_id, type, body, reply_to_id, mention_all)
     VALUES (?,?,?,?,?,?)`,
    [room.id, req.user.id, type, body || null, parent?.id || null, mentionAll ? 1 : 0]);
  const id = rs.insertId;

  if (mentions.length) {
    await q(
      `INSERT IGNORE INTO chat_mentions (message_id, user_id) VALUES ${mentions.map(() => '(?,?)').join(',')}`,
      mentions.flatMap((u) => [id, u]));
  }

  for (const f of files) {
    await q(
      'INSERT INTO chat_files (message_id, original_name, stored_name, mime, size) VALUES (?,?,?,?,?)',
      [id, f.name, f.stored, f.mime, f.size]);
  }

  // Yozgan odam o'z xabarini o'qigan hisoblanadi — o'qilmaganlar chizig'i
  // uning ekranida noto'g'ri joyda turmasin
  await q(
    `INSERT INTO chat_reads (room_id, user_id, last_read_id) VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE last_read_id = GREATEST(last_read_id, VALUES(last_read_id))`,
    [room.id, req.user.id, id]);

  // Bildirishnoma — javobni kutib turmaydi (push sekin bo'lsa chat sekinlashmasin)
  void notifyRoom(room, {
    actorId: req.user.id, actorName: req.user.full_name,
    type, body, files: files.length, mentions, mentionAll,
  }).catch((e) => console.error('[chat] bildirishnoma:', e.message));

  const [saved] = await hydrate(await q(`${MESSAGE_SELECT} WHERE m.id = ?`, [id]));
  return saved;
};

r.post('/rooms/:id/messages', wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  if (!canWrite(req.user, room)) return res.status(403).json({ error: 'Ruxsat yo‘q' });

  const type = okType(req.body.type);
  if (!canPostType(req.user, room, type)) {
    return res.status(403).json({
      error: room.kind === 'umumiy'
        ? 'Umumiy chatda «Muhim» va «Qaror» xabarini faqat admin yozadi'
        : '«Muhim» va «Qaror» xabarini admin yoki bo‘lim boshlig‘i yozadi',
    });
  }

  const body = clean(req.body.body);
  if (!body) return res.status(400).json({ error: 'Xabar bo‘sh' });

  res.status(201).json(await saveMessage(req, room, { type, body }));
}));

/** Fayl(lar) bilan xabar — izoh (caption) ixtiyoriy */
r.post('/rooms/:id/files', chatUpload.array('files', 10), wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  if (!canWrite(req.user, room)) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  if (!req.files?.length) return res.status(400).json({ error: 'Fayl tanlanmadi' });

  const files = req.files.map((f) => ({
    name: fixName(f.originalname), stored: f.filename, mime: f.mimetype, size: f.size,
  }));
  res.status(201).json(await saveMessage(req, room, { type: 'fayl', body: clean(req.body.body), files }));
}));

/** Qayergacha o'qilgani */
r.post('/rooms/:id/read', wrap(async (req, res) => {
  const room = await openRoom(req, res); if (!room) return;
  const lastId = num(req.body.last_id, 0);
  if (lastId > 0) {
    await q(
      `INSERT INTO chat_reads (room_id, user_id, last_read_id) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE last_read_id = GREATEST(last_read_id, VALUES(last_read_id))`,
      [room.id, req.user.id, lastId]);
    // Shu xonaning o'qilmagan bildirishnomasi endi keraksiz
    await q(
      "UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND type = 'chat' AND read_at IS NULL AND url = ?",
      [req.user.id, `/chat/${room.id}`]);
  }
  res.json({ ok: true });
}));

/** Xabarni tahrirlash — faqat muallif va faqat matnini */
r.put('/messages/:id', wrap(async (req, res) => {
  const m = await one('SELECT * FROM chat_messages WHERE id = ?', [Number(req.params.id)]);
  if (!m) return res.status(404).json({ error: 'Xabar topilmadi' });
  if (m.deleted_at) return res.status(400).json({ error: 'O‘chirilgan xabarni tahrirlab bo‘lmaydi' });
  if (Number(m.user_id) !== req.user.id) return res.status(403).json({ error: 'Faqat o‘z xabaringizni tahrirlaysiz' });

  const room = await one('SELECT * FROM chat_rooms WHERE id = ?', [m.room_id]);
  if (!canWrite(req.user, room)) return res.status(403).json({ error: 'Ruxsat yo‘q' });

  const body = clean(req.body.body);
  if (!body) return res.status(400).json({ error: 'Xabar bo‘sh' });

  await q('UPDATE chat_messages SET body = ?, edited_at = ? WHERE id = ?', [body, now(), m.id]);
  const [saved] = await hydrate(await q(`${MESSAGE_SELECT} WHERE m.id = ?`, [m.id]));
  res.json(saved);
}));

/**
 * Xabarni o'chirish — muallif o'zinikini, admin va bo'lim boshlig'i istalganini.
 * Xabar YUMSHOQ o'chiriladi (javob zanjiri uzilmasin), fayllari esa diskdan
 * haqiqatan olib tashlanadi — ular joy egallaydi va endi hech kimga ko'rinmaydi.
 */
r.delete('/messages/:id', wrap(async (req, res) => {
  const m = await one('SELECT * FROM chat_messages WHERE id = ?', [Number(req.params.id)]);
  if (!m) return res.status(404).json({ error: 'Xabar topilmadi' });
  const room = await one('SELECT * FROM chat_rooms WHERE id = ?', [m.room_id]);
  if (!canRead(req.user, room) || !canDelete(req.user, room, m))
    return res.status(403).json({ error: 'Ruxsat yo‘q' });

  const files = await q('SELECT stored_name FROM chat_files WHERE message_id = ?', [m.id]);
  await q('UPDATE chat_messages SET deleted_at = ?, body = NULL WHERE id = ?', [now(), m.id]);
  await q('DELETE FROM chat_files WHERE message_id = ?', [m.id]);
  await q('DELETE FROM chat_mentions WHERE message_id = ?', [m.id]);
  for (const f of files) {
    fs.promises.unlink(path.join(UPLOAD_PATH, 'chat', f.stored_name)).catch(() => {});
  }
  res.json({ ok: true });
}));

/**
 * Tasdiqlash so'roviga javob. Bir odam bitta javob beradi va uni almashtira oladi
 * (fikr o'zgarishi mumkin) — shuning uchun yangi qator emas, mavjudi yangilanadi.
 */
r.post('/messages/:id/approve', wrap(async (req, res) => {
  const m = await one('SELECT * FROM chat_messages WHERE id = ?', [Number(req.params.id)]);
  if (!m || m.deleted_at) return res.status(404).json({ error: 'So‘rov topilmadi' });
  if (m.type !== 'tasdiq') return res.status(400).json({ error: 'Bu xabar tasdiqlash so‘rovi emas' });

  const room = await one('SELECT * FROM chat_rooms WHERE id = ?', [m.room_id]);
  if (!canWrite(req.user, room)) return res.status(403).json({ error: 'Ruxsat yo‘q' });

  const decision = req.body.decision === 'yoq' ? 'yoq' : 'ha';
  await q(
    `INSERT INTO chat_approvals (message_id, user_id, decision, note) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE decision = VALUES(decision), note = VALUES(note)`,
    [m.id, req.user.id, decision, String(req.body.note || '').trim().slice(0, 255)]);

  // Xabar o'zgardi deb belgilaymiz — boshqalarning ochiq oynasi ham yangilansin
  await q('UPDATE chat_messages SET updated_at = NOW() WHERE id = ?', [m.id]);

  // So'rov muallifiga xabar — javobni u kutib turibdi
  await notify(m.user_id, {
    actorId: req.user.id, type: 'chat',
    title: decision === 'ha' ? 'So‘rovingiz tasdiqlandi' : 'So‘rovingiz rad etildi',
    body: `${req.user.full_name} — ${room.name}`,
    url: `/chat/${room.id}`,
  }).catch(() => {});

  const [saved] = await hydrate(await q(`${MESSAGE_SELECT} WHERE m.id = ?`, [m.id]));
  res.json(saved);
}));

export default r;
