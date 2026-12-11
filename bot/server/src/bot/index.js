/**
 * ══════════════════════════════════════════════════════════════
 *  Connect Mobile — Telegram bot (pm2: ConnectBot)
 *
 *  Bot uchta ish qiladi:
 *    1) /start — foydalanuvchini `bot_users` ga yozadi va Mini App
 *       ("Do'konni ochish") tugmasini ko'rsatadi;
 *    2) telefon raqamini qabul qiladi — buyurtma formasi shundan
 *       oldindan to'ladi;
 *    3) guruhdagi "Gaplashdim" tugmasini boshqaradi.
 *
 *  Mahsulot ma'lumoti bu yerda YO'Q — do'kon Mini App ichida,
 *  u ham shu bazadan o'qiydi (`src/catalog.js`).
 * ══════════════════════════════════════════════════════════════
 */
import path from 'node:path';
import TelegramBot from 'node-telegram-bot-api';
import { fileURLToPath } from 'node:url';
import { BOT_TOKEN, WEBAPP_URL, TZ } from '../env.js';
import { query, one, run, pool } from '../db.js';
import { fmtPrice } from '../catalog.js';
import { escHtml } from '../telegram.js';

process.env.TZ = TZ;

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN topilmadi (.botenv)');
  process.exit(1);
}

const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// Polling xatosi (tarmoq uzilishi, 409) jarayonni yiqitmasligi kerak
bot.on('polling_error', (e) => console.error('[polling]', e.message));

// ── Foydalanuvchi ───────────────────────────────────────────
async function saveUser(from) {
  const tgId  = String(from.id);
  const name  = `${from.first_name || ''} ${from.last_name || ''}`.trim() || 'Mijoz';
  const uname = from.username || '';

  // Bitta so'rov: bor bo'lsa yangilanadi, yo'q bo'lsa qo'shiladi
  await run(
    `INSERT INTO bot_users (tg_id, name, username, last_seen)
     VALUES (?,?,?,NOW())
     ON DUPLICATE KEY UPDATE name = VALUES(name), username = VALUES(username), last_seen = NOW()`,
    [tgId, name, uname],
  );
}

const shopKeyboard = {
  inline_keyboard: [[{ text: "🛒 Do'konni ochish", web_app: { url: WEBAPP_URL } }]],
};

/** Telefonni so'rash tugmasi — bir marta bosiladi, keyin yo'qoladi */
const phoneKeyboard = {
  keyboard: [[{ text: '📱 Telefon raqamni yuborish', request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};

const WELCOME_PHOTO = path.join(
  path.dirname(fileURLToPath(import.meta.url)), '../../assets/cnnect.jpg',
);

// ── /start ──────────────────────────────────────────────────
bot.onText(/^\/start/, async (msg) => {
  try {
    await saveUser(msg.from);

    // Rasm diskdan yuboriladi: tashqi manzil ishlamay qolsa ham
    // xush kelibsiz xabari yetib boradi. `contentType` aniq
    // ko'rsatiladi — kutubxona uni o'zi topishga urinmasin.
    await bot.sendPhoto(msg.chat.id, WELCOME_PHOTO, {
      caption:
        'Connect Mobile web botiga xush kelibsiz 😊\n\n'
        + 'Bizda <b>iPhone, iPad, MacBook</b> va aksessuarlar — har biri xodimlarimiz tomonidan tekshirilgan.\n\n'
        + "Do'konni ochish uchun quyidagi tugmani bosing 👇",
      parse_mode: 'HTML',
      reply_markup: shopKeyboard,
    }, { filename: 'cnnect.jpg', contentType: 'image/jpeg' });

    // Telefoni yo'q bo'lsa — bir marta so'raymiz
    const u = await one('SELECT phone FROM bot_users WHERE tg_id = ? LIMIT 1', [String(msg.from.id)]);
    if (!u?.phone) {
      await bot.sendMessage(msg.chat.id,
        "Buyurtma berishda qayta yozmasligingiz uchun telefon raqamingizni yuborib qo'yishingiz mumkin:",
        { reply_markup: phoneKeyboard });
    }
  } catch (e) {
    console.error('[start]', e.message);
  }
});

// ── Telefon raqam ───────────────────────────────────────────
bot.on('contact', async (msg) => {
  try {
    // Faqat O'Z raqamini qabul qilamiz (boshqa odamning kontaktini emas)
    if (String(msg.contact.user_id || '') !== String(msg.from.id)) {
      return bot.sendMessage(msg.chat.id, "Iltimos, o'z raqamingizni yuboring.");
    }

    const phone = `+${String(msg.contact.phone_number).replace(/[^0-9]/g, '')}`;

    await saveUser(msg.from);
    await run('UPDATE bot_users SET phone = ? WHERE tg_id = ?', [phone, String(msg.from.id)]);

    await bot.sendMessage(msg.chat.id, `Rahmat! Raqamingiz saqlandi: <b>${phone}</b>`, {
      parse_mode: 'HTML',
      reply_markup: { remove_keyboard: true },
    });
    return bot.sendMessage(msg.chat.id, "Endi do'konni ochishingiz mumkin 👇", { reply_markup: shopKeyboard });
  } catch (e) {
    console.error('[contact]', e.message);
    return undefined;
  }
});

// ── Boshqa buyruqlar ────────────────────────────────────────
bot.onText(/^\/(help|yordam)/, (msg) => {
  bot.sendMessage(msg.chat.id,
    '<b>Connect Mobile</b>\n\n'
    + "/start — do'konni ochish\n"
    + '/buyurtmalarim — buyurtmalaringiz\n\n'
    + 'Savolingiz bo\'lsa do\'kon ichidagi "Qo\'llab-quvvatlash" bo\'limiga yozing.',
    { parse_mode: 'HTML', reply_markup: shopKeyboard });
});

bot.onText(/^\/buyurtmalarim/, async (msg) => {
  try {
    const rows = await query(
      `SELECT o.order_no, o.created_at, o.items_count, o.total_usd, o.total_uzs
         FROM bot_orders o
         JOIN bot_users u ON u.id = o.user_id
        WHERE u.tg_id = ?
        ORDER BY o.created_at DESC LIMIT 10`,
      [String(msg.from.id)],
    );

    if (!rows.length) {
      return bot.sendMessage(msg.chat.id, "Hozircha buyurtmangiz yo'q.", { reply_markup: shopKeyboard });
    }

    const list = rows.map((r) => {
      const d = new Date(String(r.created_at).replace(' ', 'T')).toLocaleDateString('uz-UZ');
      return `• <code>${r.order_no}</code> — ${d}, ${r.items_count} ta, ${money(r.total_usd, r.total_uzs)}`;
    }).join('\n');

    return bot.sendMessage(msg.chat.id, `<b>Buyurtmalaringiz</b>\n\n${list}`, {
      parse_mode: 'HTML', reply_markup: shopKeyboard,
    });
  } catch (e) {
    console.error('[orders]', e.message);
    return undefined;
  }
});

/** USD va so'm alohida ko'rsatiladi — ular qo'shilmaydi */
function money(usd, uzs) {
  const parts = [];
  if (Number(usd)) parts.push(fmtPrice(usd, 'USD'));
  if (Number(uzs)) parts.push(fmtPrice(uzs, 'UZS'));
  return parts.join(' + ') || '—';
}

// ── "Gaplashdim" tugmasi ────────────────────────────────────
/**
 * Guruhga tushgan har bir so'rov ostida bitta tugma bo'ladi.
 * Xodim mijoz bilan gaplashgach shuni bosadi:
 *   - tugma butunlay yo'qoladi (boshqa hech kim qayta bosolmaydi),
 *   - xabar oxiriga kim va qachon gaplashgani yoziladi,
 *   - `bot_orders` da holat "Bog'lanildi" bo'ladi va mijoz buni
 *     do'kondagi "So'rovlarim" bo'limida ko'radi.
 *
 * Buyurtmaning O'ZI panelda qo'lda yaratiladi — bot unga tegmaydi.
 */
bot.on('callback_query', async (cq) => {
  const data = cq.data || '';

  if (!data.startsWith('done:')) {
    return bot.answerCallbackQuery(cq.id).catch(() => {});
  }

  const orderNo = data.slice(5);
  const who = `${cq.from.first_name || ''} ${cq.from.last_name || ''}`.trim()
    || cq.from.username || String(cq.from.id);

  try {
    const row = await one('SELECT id, handled_by, handled_at FROM bot_orders WHERE order_no = ? LIMIT 1',
      [orderNo]);

    if (!row) {
      return bot.answerCallbackQuery(cq.id, { text: "So'rov topilmadi", show_alert: true });
    }

    // Ikki xodim bir vaqtda bosgan bo'lsa — birinchisi g'olib.
    // Shart UPDATE ning O'ZIDA: tekshirib-keyin-yozish orasida
    // ikkinchi so'rov o'tib ketishi mumkin edi.
    const res = await run(
      `UPDATE bot_orders
          SET handled_by = ?, handled_at = NOW(), status = 'Bog\\'lanildi'
        WHERE id = ? AND handled_at IS NULL`,
      [who.slice(0, 120), row.id],
    );

    if (!res.affectedRows) {
      await bot.answerCallbackQuery(cq.id, {
        text: `Bu so'rov bilan ${row.handled_by || 'kimdir'} allaqachon gaplashgan`,
        show_alert: true,
      });
      // Tugma qandaydir sabab bilan qolib ketgan bo'lsa — olib tashlaymiz
      return removeButton(cq).catch(() => {});
    }

    await bot.answerCallbackQuery(cq.id, { text: '✅ Belgilandi' });

    // Tugmani olib tashlab, xabar oxiriga izoh qo'shamiz
    const when = new Date().toLocaleString('uz-UZ', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });

    return bot.editMessageText(
      `${rebuildHtml(cq.message)}\n\n✅ <b>${escHtml(who)}</b> gaplashdi · ${when}`,
      {
        chat_id: cq.message.chat.id,
        message_id: cq.message.message_id,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: [] },
      },
    ).catch(async (e) => {
      // Matnni tahrirlab bo'lmasa ham tugma ketishi SHART
      console.error('[callback edit]', e.message);
      await removeButton(cq).catch(() => {});
    });
  } catch (e) {
    console.error('[callback]', e.message);
    return bot.answerCallbackQuery(cq.id, { text: 'Xatolik yuz berdi', show_alert: true }).catch(() => {});
  }
});

/** Faqat tugmalarni olib tashlash (matnga tegmasdan) */
function removeButton(cq) {
  return bot.editMessageReplyMarkup({ inline_keyboard: [] }, {
    chat_id: cq.message.chat.id,
    message_id: cq.message.message_id,
  });
}

/**
 * Telegram bergan `text` — formatlanmagan tekst, `entities` esa
 * qalin/havola joylari. Xabarni qayta HTML qilib yig'amiz, aks holda
 * tahrirdan keyin barcha formatlash yo'qolardi.
 *
 * MUHIM: `offset` va `length` UTF-16 birligida beriladi, belgida emas.
 * Emoji (🛒) ikkita birlik egallaydi, shuning uchun matnni belgilarga
 * bo'lish o'rniga aynan shu offsetlar bo'yicha KESAMIZ — emojidan
 * keyingi hamma formatlash joyidan siljib ketmasin.
 */
function rebuildHtml(msg) {
  const text = msg.text || '';
  const ents = (msg.entities || [])
    .map((e) => [e, entityTags(e)])
    .filter(([, t]) => t !== null);

  // Har bir chegarada qanday teg ochilishi/yopilishi
  const open = new Map(), close = new Map();
  const bounds = new Set([0, text.length]);

  for (const [e, tags] of ents) {
    const a = e.offset, b = e.offset + e.length;
    if (!open.has(a)) open.set(a, []);
    if (!close.has(b)) close.set(b, []);
    open.get(a).push(tags[0]);
    close.get(b).unshift(tags[1]);
    bounds.add(a);
    bounds.add(b);
  }

  const points = [...bounds].sort((x, y) => x - y);
  let out = '', prev = 0;

  for (const pos of points) {
    // Chegaralar orasidagi bo'lak butun holicha qo'shiladi —
    // surrogat juftlik (emoji) hech qachon bo'linmaydi
    if (pos > prev) out += escHtml(text.slice(prev, pos));
    if (close.has(pos)) out += close.get(pos).join('');
    if (open.has(pos))  out += open.get(pos).join('');
    prev = pos;
  }
  if (prev < text.length) out += escHtml(text.slice(prev));

  return out;
}

function entityTags(e) {
  switch (e.type) {
    case 'bold':          return ['<b>', '</b>'];
    case 'italic':        return ['<i>', '</i>'];
    case 'code':          return ['<code>', '</code>'];
    case 'pre':           return ['<pre>', '</pre>'];
    case 'underline':     return ['<u>', '</u>'];
    case 'strikethrough': return ['<s>', '</s>'];
    case 'text_link':     return [`<a href="${escHtml(e.url)}">`, '</a>'];
    default:              return null;   // url/mention/phone — o'zi ishlaydi
  }
}

// ── Toza yopilish ───────────────────────────────────────────
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    bot.stopPolling().finally(() => pool.end().finally(() => process.exit(0)));
  });
}

console.log('Connect Mobile bot ishga tushdi ✅');
