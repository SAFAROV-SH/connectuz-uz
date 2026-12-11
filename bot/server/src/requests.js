// ════════════════════════════════════════════════════════════════
//  BUYURTMA SO'ROVI
//
//  Do'kon tizimda buyurtma YARATMAYDI. Mijozdan faqat ism va telefon
//  olinadi, so'rov guruhga xabar bo'lib tushadi va xodim mijoz bilan
//  gaplashib, buyurtmani panelda O'ZI qo'lda yaratadi.
//
//  Shu sababli bu yerda `orders`, `clients`, `products` jadvallariga
//  bitta ham yozuv yo'q — mahsulot sotuvda turaveradi.
// ════════════════════════════════════════════════════════════════
import crypto from 'node:crypto';
import { query, one, run, tx } from './db.js';
import { fmtPrice, fmtTotals, sumByCurrency } from './catalog.js';
import { tgApi, tgSend, escHtml } from './telegram.js';
import { ADMIN_CHAT_ID, PANEL_URL, WEBAPP_URL } from './env.js';

/**
 * Savatni so'rovga aylantiradi va guruhga xabar yuboradi.
 * Qaytaradi: { success, message, ... }
 */
export async function placeRequest(sid, userId, input) {
  const fullName = String(input.full_name ?? '').trim();
  const note     = String(input.note ?? '').trim();

  if (!fullName) return { success: false, message: 'Ismingizni kiriting' };

  const phone = String(input.phone ?? '').trim().replace(/[^0-9+]/g, '');
  if (phone.replace(/\D/g, '').length < 9) {
    return { success: false, message: "Telefon raqamini to'liq kiriting" };
  }

  // Savat — faqat hali sotuvda turgan mahsulotlar
  const rows = await query(
    `SELECT p.id, p.name, p.price, p.currency, p.category, p.\`condition\`, p.battery
       FROM bot_cart bc
       JOIN products p ON p.id = bc.product_id
      WHERE bc.session_id = ? AND p.status = 'Sotuvda'
      ORDER BY bc.id ASC`,
    [sid],
  );
  if (!rows.length) return { success: false, message: "Savat bo'sh" };

  // Bir mijoz ketma-ket bir necha marta bosib yubormasin
  if (await recentRequest(phone)) {
    return { success: false, message: "So'rovingiz allaqachon yuborilgan, tez orada bog'lanamiz" };
  }

  const totals  = sumByCurrency(rows);
  const orderNo = `CB-${stamp()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const totUsd  = totals.USD ?? 0;
  const totUzs  = totals.UZS ?? 0;

  let reqId;
  try {
    reqId = await tx(async (conn) => {
      const [ins] = await conn.execute(
        `INSERT INTO bot_orders
         (order_no, user_id, full_name, phone, note, total_usd, total_uzs, items_count, status)
         VALUES (?,?,?,?,?,?,?,?, 'Yangi')`,
        [orderNo, userId || null, fullName, phone, note, totUsd, totUzs, rows.length],
      );
      const id = ins.insertId;

      for (const r of rows) {
        // Nomi va narxi nusxalanadi: mahsulot keyin sotilsa ham
        // so'rov tarixi ma'noli qolsin
        const [imgRows] = await conn.execute(
          `SELECT path FROM product_images WHERE product_id = ?
            ORDER BY is_main DESC, sort_order ASC, id ASC LIMIT 1`,
          [r.id],
        );
        const imgPath = String(imgRows[0]?.path ?? '');

        await conn.execute(
          `INSERT INTO bot_order_items (bot_order_id, product_id, name, image, price, currency)
           VALUES (?,?,?,?,?,?)`,
          [id, r.id, r.name, imgPath, r.price, r.currency],
        );
      }

      await conn.execute('DELETE FROM bot_cart WHERE session_id = ?', [sid]);
      return id;
    });
  } catch (e) {
    console.error("[bot] so'rov xatosi:", e.message);
    return { success: false, message: "So'rovni yuborib bo'lmadi, qayta urinib ko'ring" };
  }

  // Guruhga xabar — tranzaksiyadan tashqarida, Telegram sekin bo'lsa
  // ham baza qulflanib turmasin
  await notifyGroup(reqId, orderNo, fullName, phone, note, rows, totals, userId);
  if (userId) await notifyCustomer(userId, orderNo, rows, totals);

  return {
    success: true,
    order_no: orderNo,
    order_id: reqId,
    total: fmtTotals(totals),
    message: "So'rovingiz qabul qilindi",
  };
}

/** Buyurtma raqamidagi sana qismi: 260901 */
function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** Oxirgi 2 daqiqada shu raqamdan so'rov bo'lganmi (takror bosishdan himoya) */
export async function recentRequest(phone) {
  const r = await one(
    `SELECT id FROM bot_orders
      WHERE phone = ? AND created_at > (NOW() - INTERVAL 2 MINUTE) LIMIT 1`,
    [phone],
  );
  return Boolean(r);
}

/**
 * Guruhga so'rov xabari — mahsulotlar ro'yxati bilan va
 * "Gaplashdim" tugmasi bilan. Tugma bosilganda bot uni olib tashlaydi
 * (`bot/index.js` dagi `callback_query`), shuning uchun xabar id si
 * bazaga yozib qo'yiladi.
 */
export async function notifyGroup(reqId, orderNo, name, phone, note, rows, totals, userId) {
  if (!ADMIN_CHAT_ID) return;

  // Telegram foydalanuvchisi bo'lsa — operator to'g'ridan yozishi uchun
  let tgUser = null;
  if (userId) {
    tgUser = await one('SELECT tg_id, username FROM bot_users WHERE id = ? LIMIT 1', [userId]);
  }

  const resp = await tgApi('sendMessage', {
    chat_id: ADMIN_CHAT_ID,
    text: groupText(orderNo, name, phone, note, rows, totals, tgUser),
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[{ text: '✅ Gaplashdim', callback_data: `done:${orderNo}` }]] },
    link_preview_options: { is_disabled: true },
  });

  // Tugmani keyin olib tashlash uchun xabar manzilini saqlaymiz
  if (resp?.ok && resp.result?.message_id) {
    await run('UPDATE bot_orders SET tg_chat_id = ?, tg_message_id = ? WHERE id = ?',
      [Number(resp.result.chat.id), Number(resp.result.message_id), reqId]);
  }
}

/** Mijozga tasdiq: ichki bildirishnoma + Telegram xabari */
export async function notifyCustomer(userId, orderNo, rows, totals) {
  await run(
    "INSERT INTO bot_notifications (user_id, title, body, icon) VALUES (?, ?, ?, 'check')",
    [userId, `So'rov ${orderNo} yuborildi`, 'Operatorimiz tez orada siz bilan bog\'lanadi.'],
  );

  const u = await one('SELECT tg_id FROM bot_users WHERE id = ? LIMIT 1', [userId]);
  const tgId = Number(u?.tg_id ?? 0);
  if (!tgId) return;

  const lines = rows.map((r) => `• ${escHtml(r.name)} — ${fmtPrice(r.price, r.currency)}`);

  await tgSend(tgId,
    "✅ <b>So'rovingiz qabul qilindi</b>\n\n"
    + `Raqam: <code>${orderNo}</code>\n\n`
    + `${lines.join('\n')}\n\n`
    + `<b>Jami: ${fmtTotals(totals)}</b>\n\n`
    + 'Operatorimiz tez orada bog\'lanadi 📞');
}

/**
 * Guruhga tushadigan xabar matni (HTML).
 * Alohida funksiya: yuborishdan mustaqil, shuning uchun uni
 * yubormasdan ham tekshirib ko'rish mumkin.
 */
export function groupText(orderNo, name, phone, note, rows, totals, tgUser = null) {
  const panel = PANEL_URL.replace(/\/+$/, '');
  const shop  = WEBAPP_URL.replace(/\/+$/, '');

  const lines = rows.map((r, i) => {
    const spec = [];
    if (r.condition) spec.push(r.condition);
    if (r.battery)   spec.push(`${r.battery}%`);
    const tail = spec.length ? ` <i>(${escHtml(spec.join(', '))})</i>` : '';

    return `${i + 1}. <a href="${shop}/product/${encodeURIComponent(r.id)}">${escHtml(r.name)}</a>${tail}\n`
      + `     <code>${escHtml(r.id)}</code> · <b>${escHtml(fmtPrice(r.price, r.currency))}</b>`;
  });

  let tgLine = '';
  if (tgUser?.tg_id) {
    tgLine = tgUser.username
      ? `\n💬 @${escHtml(tgUser.username)}`
      : `\n💬 <a href="tg://user?id=${Number(tgUser.tg_id)}">Telegramda yozish</a>`;
  }

  let text = "🛒 <b>Yangi buyurtma so'rovi</b>\n"
    + `<code>${escHtml(orderNo)}</code>\n\n`
    + `👤 <b>${escHtml(name)}</b>\n`
    + `📞 <code>${escHtml(phone)}</code>${tgLine}\n\n`
    + `<b>Mahsulotlar (${rows.length} ta):</b>\n`
    + `${lines.join('\n')}\n\n`
    + `💰 <b>Jami: ${escHtml(fmtTotals(totals))}</b>`;

  if (note) text += `\n\n📝 <i>${escHtml(note)}</i>`;

  text += `\n\n⚠️ Buyurtma panelda QO'LDA yaratiladi: ${panel}`;
  return text;
}
