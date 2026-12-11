/**
 * Real-time signal — SSE (Server-Sent Events).
 *
 * ── NEGA UMUMAN KERAK ────────────────────────────────────────────
 *
 * Taxta UMUMIY: bir nechta operator bitta navbat ustida ishlaydi. Biri
 * kartani surganda qolganlarining ekrani darhol yangilanishi kerak. Aks
 * holda ikki kishi bitta mijozga qayta-qayta qo'ng'iroq qiladi.
 *
 * ── NEGA SSE, WebSocket EMAS ─────────────────────────────────────
 *
 * Bu yerda ma'lumot faqat BIR TOMONGA oqadi: server operatorlarga "ro'yxat
 * o'zgardi" deb aytadi, operator esa javob qaytarmaydi (u oddiy HTTP
 * so'rovini yuboradi). WebSocket ikki tomonlama kanal beradi — bu yerda
 * kerak bo'lmagan murakkablik: qo'shimcha kutubxona, qo'lda qayta ulanish
 * mantiqi, nginx uchun alohida sozlama. SSE esa oddiy HTTP javobi va
 * brauzer uzilganda O'ZI qayta ulanadi.
 *
 * ── BU SOF SIGNAL, XABARNOMA EMAS ────────────────────────────────
 *
 * Yuborilayotgan narsa holat emas, "ro'yxatni qayta so'ra" buyrug'i.
 * Shuning uchun u ataylab:
 *
 *   · Mongo'ga YOZILMAYDI — saqlanadigan hodisa emas, o'tkinchi buyruq;
 *   · FCM push YUBORMAYDI — aks holda har kartani surishda operatorlarning
 *     telefoni "ding" qilardi va ular bildirishnomani o'chirib qo'yardi;
 *   · replay buferiga TUSHMAYDI — cheklangan bufer signallar bilan to'lib,
 *     haqiqiy xabarnomalarni siqib chiqarardi;
 *   · sarlavha va matn OLIB YURMAYDI — frontend uni bildirishnomalar
 *     ro'yxatiga qo'shmasligi uchun.
 */

// Ulangan mijozlar. `Set` — chunki bizga faqat "hammasiga yubor" kerak,
// ya'ni kalit bo'yicha qidirish talab qilinmaydi.
const clients = new Set();

let nextId = 1;

/**
 * Yangi SSE ulanishini ro'yxatga oladi va oqimni ochiq qoldiradi.
 *
 * `X-Accel-Buffering: no` — nginx uchun. Usiz nginx javobni buferlaydi va
 * signal operator ekraniga faqat bufer to'lganda yetib borardi, ya'ni
 * "real-time" umuman ishlamasdi.
 */
export function streamHandler(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const client = { id: nextId++, res, login: req.session?.login || 'mehmon' };
  clients.add(client);

  // Birinchi bayt darhol ketsin: brauzer `onopen` ni shundan keyin
  // beradi, ya'ni interfeys "ulandi" deb ko'rsata oladi.
  res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  /**
   * Har 25 soniyada bo'sh izoh. Bu "tiriklik belgisi": nginx va oradagi
   * proksilar jim turgan ulanishni odatda 60 soniyada uzadi. Izoh SSE
   * hodisasi emas, shuning uchun mijoz tomonida hech qanday ishlov
   * talab qilmaydi.
   */
  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* uzilgan — pastda tozalanadi */ }
  }, 25000);

  const cleanup = () => {
    clearInterval(ping);
    clients.delete(client);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
}

/**
 * Barcha ulangan operatorlarga sof signal yuboradi.
 *
 * FIRE-AND-FORGET. Hech qachon `throw` qilmaydi va hech narsa kutmaydi:
 * signal — yordamchi qulaylik, asosiy oqim emas. Bitta operatorning
 * ulanishi uzilgani uchun kartani ko'chirgan odamning so'rovi xato bilan
 * tugashi mumkin emas.
 *
 * @param {{event:string, orderId?:string, reason?:string}} payload
 */
export function publishSignal(payload) {
  const line = `event: ${payload.event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const c of clients) {
    try {
      c.res.write(line);
    } catch {
      // Yozib bo'lmadi — ulanish allaqachon o'lgan. Ro'yxatdan olib
      // tashlaymiz, aks holda o'lik ulanishlar to'planib borardi.
      clients.delete(c);
    }
  }
}

/** Taxta o'zgardi — hamma ro'yxatni qayta so'rasin. */
export const signalBoardChanged = (orderId, reason) =>
  publishSignal({ event: 'crm_board_changed', orderId: String(orderId || ''), reason });

/** `/api/health` uchun: nechta operator ekrani ochiq turibdi. */
export const sseStatus = () => ({ clients: clients.size });
