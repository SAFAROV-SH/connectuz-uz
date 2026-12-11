import { q } from './db.js';

/**
 * HAMKOR ARIZALARI — umumiy qism
 *
 * Bu modulni ikki tomon ishlatadi: hamkor kabineti (`routes/portal.js`) ariza
 * yaratadi va tahrirlaydi, xodimlar paneli (`routes/submissions.js`) ko'rib
 * chiqadi. Maydonlar ro'yxati bitta joyda turishi shart — aks holda hamkor
 * kiritgan qiymat tasdiqlashda jimgina yo'qolib qolishi mumkin.
 */

export const SUB_PENDING = 'Kutilmoqda';
export const SUB_APPROVED = 'Tasdiqlandi';
export const SUB_REJECTED = 'Rad etildi';
export const SUB_STATUSES = [SUB_PENDING, SUB_APPROVED, SUB_REJECTED];

/**
 * Hamkor to'ldira oladigan maydonlar va ularning turlari.
 *
 * `price` (sotuv narxi), `status`, `partner_id` bu ro'yxatda ataylab YO'Q:
 * sotuv narxini faqat admin qo'yadi, holatni faqat moderatsiya o'zgartiradi,
 * hamkor esa doim o'z nomidan yozadi. `buy_price` — hamkor so'ragan summa.
 * `verified` ham yo'q — "tekshirilgan" belgisi kompaniyaning kafolati,
 * uni hamkor emas, tasdiqlayotgan admin qo'yadi.
 */
export const SUB_FIELDS = {
  category: 's', emoji: 's', name: 's', condition: 's',
  battery: 'i?', cycle: 'i?', buy_price: 'd', currency: 's',
  region: 's', imei: 's', serial: 's', screen: 's', body: 's',
  box: 'b', sim: 's', face_id: 's', touch_id: 's',
  buttons: 's', buttons_note: 's', camera: 's', camera_note: 's',
  true_tone: 's', speaker: 's', speaker_note: 's', keyboard: 's',
  ports: 's', ports_note: 's', charger: 's', note: 's', description: 's',
};

/** Tasdiqlashda `products` ga ko'chiriladigan ustunlar */
export const COPIED_TO_PRODUCT = Object.keys(SUB_FIELDS);

/**
 * Hamkorga qaytariladigan ustunlar.
 * `price` bu yerda yo'q — u kompaniyaning sotuv narxi va hamkor uni
 * ko'rmasligi kerak (kabinetning boshqa joylaridagi qoida bilan bir xil).
 */
export const SUB_COLS_PARTNER = `
  s.id, s.partner_id, s.category, s.emoji, s.name, s.condition, s.battery, s.cycle,
  s.buy_price, s.currency, s.description, s.region, s.imei, s.serial, s.screen, s.body, s.box,
  s.sim, s.face_id, s.touch_id, s.buttons, s.buttons_note, s.camera, s.camera_note,
  s.true_tone, s.speaker, s.speaker_note, s.keyboard, s.ports, s.ports_note,
  s.charger, s.note, s.status, s.reject_reason, s.product_id,
  s.created_at, s.reviewed_at,
  DATE_FORMAT(s.created_at, '%d.%m.%Y %H:%i')  AS created_uz,
  DATE_FORMAT(s.reviewed_at, '%d.%m.%Y %H:%i') AS reviewed_uz`;

/** Adminga — yuqoridagilarning hammasi + narx, hamkor va ko'rib chiqqan xodim */
export const SUB_COLS_ADMIN = `
  ${SUB_COLS_PARTNER}, s.price, s.reviewed_by,
  p.name AS partner_name, p.color AS partner_color, p.phone AS partner_phone,
  a.name AS reviewer_name`;

export const SUB_JOIN_ADMIN = `
  FROM partner_submissions s
  LEFT JOIN partners p ON p.id = s.partner_id
  LEFT JOIN admins   a ON a.id = s.reviewed_by`;

/**
 * Bir nechta arizaning rasmlarini bitta so'rovda olib, ariza bo'yicha guruhlaydi.
 * Ro'yxatdagi har bir qator uchun alohida so'rov yubormaslik uchun.
 */
export async function imagesFor(ids) {
  const map = new Map();
  if (!ids.length) return map;
  const rows = await q(
    `SELECT id, submission_id, path, is_main, sort_order
     FROM partner_submission_images
     WHERE submission_id IN (${ids.map(() => '?').join(',')})
     ORDER BY is_main DESC, sort_order, id`,
    ids,
  );
  for (const r of rows) {
    if (!map.has(r.submission_id)) map.set(r.submission_id, []);
    map.get(r.submission_id).push(r);
  }
  return map;
}

/** Ro'yxat qatorlariga rasmlarni biriktirish */
export async function withImages(rows) {
  const map = await imagesFor(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, images: map.get(r.id) ?? [] }));
}

/**
 * Yangi rasm qatorlarini yozish. `startAt` — mavjud rasmlar soni, shunda
 * qo'shimcha rasm har doim oxiriga tushadi va birinchisi asosiy bo'lib qoladi.
 */
export function imageRows(submissionId, files, startAt = 0, toPath) {
  return files.map((f, i) => [
    submissionId, toPath(f.filename), startAt === 0 && i === 0 ? 1 : 0, startAt + i,
  ]);
}
