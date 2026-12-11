/**
 * Pochtalar — yashirilgan jo'natmalar.
 *
 * ── NEGA «O'CHIRISH» EMAS, «YASHIRISH» ───────────────────────────
 *
 * Jo'natmalar tashqi kuzatuv API'sidan keladi va u FAQAT O'QIYDI —
 * tashuvchidan ham, do'kon bazasidan ham hech narsa o'chirilmaydi.
 * Operatorga kerak bo'lgani esa boshqa: ish bitgan, eski yoki keraksiz
 * jo'natma ro'yxatda turib, sanoq kartalarini va "Harakat kerak"
 * navbatini ifloslamasin.
 *
 * Shuning uchun yashirilgan jo'natmalar ro'yxati PANELNING O'ZIDA —
 * `data/tracking-hidden.json` da turadi. Ro'yxat, kartalar va qidiruv
 * ularni ko'rmaydi; «Yashirilganlar» ko'rinishidan har birini qaytarish
 * mumkin.
 *
 * ── UMUMIY, SHAXSIY EMAS ─────────────────────────────────────────
 *
 * Taxta kabi (README §1): bir operator yashirgan jo'natma boshqalarda
 * ham yashirinadi. Aks holda ikkinchi operator o'sha "ish bitgan"
 * jo'natmani qaytadan ko'rib, mijozga qayta qo'ng'iroq qilardi.
 * Kim va qachon yashirgani yozib qo'yiladi.
 *
 * ── YOZUV ATOMAR ─────────────────────────────────────────────────
 *
 * Fayl avval vaqtinchalik nomga yoziladi, keyin `rename` qilinadi — yozish
 * o'rtasida xizmat to'xtasa ham fayl yarim-yorti qolmaydi. Amallar
 * bitta navbatda bajariladi: ikki operator bir vaqtda yashirsa, biri
 * ikkinchisining yozuvini bosib ketmaydi.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './orders.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DATA_DIR, 'tracking-hidden.json');
const MAX_BIR_YO_LA = 500;

const matn = (v, n = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n) || null;

/** Xotiradagi nusxa — har so'rovda diskni o'qimaslik uchun. */
let xarita = null;

function yukla() {
  if (xarita) return xarita;
  try {
    const d = JSON.parse(readFileSync(FILE, 'utf8'));
    xarita = new Map(Object.entries(d?.items || {}));
  } catch (e) {
    // Fayl yo'q — birinchi ishga tushish, normal holat. Buzuq fayl esa
    // jimgina bo'sh ro'yxatga aylanmasligi kerak: keyingi yozuv undagi
    // hamma narsani o'chirib yuborardi.
    if (e.code !== 'ENOENT') throw new ApiError(500, `Yashirilganlar fayli o‘qilmadi: ${e.message}`);
    xarita = new Map();
  }
  return xarita;
}

function saqla(m) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ items: Object.fromEntries(m) }, null, 1));
  renameSync(tmp, FILE);
}

// Amallar ketma-ket bajariladi (bitta jarayon ichida yetarli).
let navbat = Promise.resolve();
const ketma = (fn) => {
  const p = navbat.then(fn, fn);
  navbat = p.catch(() => {});
  return p;
};

const operator = (s) => ({ name: s?.name || s?.login || 'Operator', login: s?.login || null });

/** Yashirilganlar — eng yangisi tepada. */
export function hiddenList() {
  return [...yukla().entries()]
    .map(([orderId, v]) => ({ orderId, ...v }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * Yashirish. Qatorning ko'rinadigan ma'lumoti ham saqlanadi: jo'natma
 * keyin sana oralig'idan chiqib ketsa ham «Yashirilganlar» da nima
 * ekani tushunarli bo'lsin.
 */
export function hide(items, session) {
  if (!Array.isArray(items) || !items.length) throw new ApiError(400, 'Hech narsa tanlanmagan');
  if (items.length > MAX_BIR_YO_LA) throw new ApiError(400, `Bir vaqtda ${MAX_BIR_YO_LA} tagacha yashiriladi`);

  return ketma(() => {
    const m = new Map(yukla());
    const at = new Date().toISOString();
    const by = operator(session);
    let yangi = 0;
    for (const it of items) {
      const id = matn(it?.orderId, 64);
      if (!id) continue;
      if (m.has(id)) continue;          // allaqachon yashirilgan — asl yozuv qoladi
      yangi++;
      m.set(id, {
        orderNumber: matn(it.orderNumber, 40),
        carrier: matn(it.carrierLabel, 40),
        name: matn(it.name),
        barcode: matn(it.barcode, 60),
        status: matn(it.status, 80),
        at,
        by,
      });
    }
    // Hammasi allaqachon yashirilgan — diskka tegilmaydi.
    if (!yangi) return { hidden: 0, total: m.size };
    saqla(m);
    xarita = m;
    console.log(`[pochta] ${yangi} ta jo'natma yashirildi · ${by.name}`);
    return { hidden: yangi, total: m.size };
  });
}

/** Qaytarish — bitta yoki bir nechta. */
export function unhide(ids, session) {
  const royxat = (Array.isArray(ids) ? ids : [ids]).map((x) => matn(x, 64)).filter(Boolean);
  if (!royxat.length) throw new ApiError(400, 'Hech narsa tanlanmagan');

  return ketma(() => {
    const m = new Map(yukla());
    let n = 0;
    for (const id of royxat) if (m.delete(id)) n++;
    if (!n) throw new ApiError(404, 'Bu jo‘natma yashirilganlar ro‘yxatida yo‘q — ehtimol boshqa operator qaytargan');
    saqla(m);
    xarita = m;
    console.log(`[pochta] ${n} ta jo'natma qaytarildi · ${operator(session).name}`);
    return { restored: n, total: m.size };
  });
}
