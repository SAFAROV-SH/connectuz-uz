// ════════════════════════════════════════════════════════════════
//  Guruhga yetib bormagan so'rovlarni qayta yuborish.
//
//  Kerak bo'ladigan holat: guruh id si noto'g'ri bo'lgan, bot
//  guruhdan chiqarilgan yoki Telegram vaqtincha ishlamagan payt.
//  So'rov bazaga tushgan-u, guruhga xabar bormagan bo'ladi —
//  bunday yozuvda `tg_message_id` bo'sh turadi.
//
//  Ishga tushirish (faqat serverdan):
//      node /var/www/connectuz.uz/bot/server/src/qayta-yubor.js
// ════════════════════════════════════════════════════════════════
import { query, one, pool } from './db.js';
import { sumByCurrency } from './catalog.js';
import { notifyGroup } from './requests.js';

const orders = await query(
  `SELECT * FROM bot_orders
    WHERE tg_message_id IS NULL AND handled_at IS NULL
    ORDER BY id`,
);

let sent = 0, skipped = 0;

for (const o of orders) {
  const items = await query('SELECT * FROM bot_order_items WHERE bot_order_id = ? ORDER BY id', [o.id]);

  if (!items.length) {
    console.log(`  ${o.order_no}: mahsuloti yo'q — o'tkazildi`);
    skipped++;
    continue;
  }

  // Saqlangan nusxadan yig'amiz: mahsulot o'shandan beri
  // o'zgargan yoki o'chirilgan bo'lishi mumkin
  const rows = items.map((i) => ({
    id: i.product_id,
    name: i.name,
    price: i.price,
    currency: i.currency,
    condition: '',
    battery: null,
  }));

  await notifyGroup(o.id, o.order_no, o.full_name, o.phone, String(o.note ?? ''),
    rows, sumByCurrency(rows), Number(o.user_id ?? 0));

  const chk = await one('SELECT tg_message_id FROM bot_orders WHERE id = ?', [o.id]);
  if (chk?.tg_message_id) {
    console.log(`  ${o.order_no} → yuborildi (xabar ${chk.tg_message_id})`);
    sent++;
  } else {
    console.log(`  ${o.order_no} → YUBORILMADI (jurnalga qarang)`);
    skipped++;
  }
}

console.log(`\nNatija: ${sent} ta yuborildi, ${skipped} ta o'tkazildi`);
await pool.end();
