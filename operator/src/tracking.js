/**
 * Pochtalar — kuzatuv API'siga proksi.
 *
 * ── NEGA PROKSI KERAK ────────────────────────────────────────────
 *
 * Kuzatuv API'si JWT talab qilmaydi, uning o'rniga IP OQ RO'YXATI
 * ostida turadi va faqat shu serverning manzilidan javob beradi.
 * Operatorning brauzeri boshqa IP'dan chiqadi, ya'ni u API'ni
 * to'g'ridan-to'g'ri chaqirsa 403 olardi.
 *
 * Shuning uchun panel so'rovni o'z backendiga yuboradi, backend esa uni
 * shu yerdan uzatadi. Yon ta'siri foydali: kuzatuv API'sining manzili
 * va kaliti brauzerga umuman chiqmaydi.
 *
 * ── BU MODUL HECH NARSA YOZMAYDI ─────────────────────────────────
 *
 * Kuzatuv API'sining o'zi ham faqat o'qiydi: buyurtma statusini
 * o'zgartirmaydi, push yubormaydi, stok va promokodga tegmaydi.
 * Statuslarni yangilash boshqa oqimning ishi (BTS webhook va poller).
 * Bu yerda ham shunga mos ravishda faqat `GET` va bitta o'qish uchun
 * `POST` (batch) bor.
 */
import { ObjectId } from 'mongodb';
import { CONFIG } from './config.js';
import { getDb } from './mongo.js';
import { ApiError } from './orders.js';

/**
 * Kuzatuv API'siga bitta so'rov.
 *
 * `AbortController` — muddat tugaganda ulanish uziladi. Usiz tashuvchi
 * API'si javob bermay qolsa, so'rov osilib turardi va operator ekranida
 * spinner cheksiz aylanardi.
 */
async function so(path, { method = 'GET', body } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.tracking.timeoutMs);

  let res;
  try {
    res = await fetch(`${CONFIG.tracking.url}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(CONFIG.tracking.apiKey ? { 'X-Api-Key': CONFIG.tracking.apiKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch (e) {
    // Tarmoq xatosi va muddat tugashi ATAYLAB ajratilgan: birinchisida
    // API o'chgan, ikkinchisida sekin. Operator uchun bu boshqa-boshqa
    // holatlar — birida kutish, boshqasida administratorni chaqirish.
    const sabab = e.name === 'AbortError'
      ? 'Kuzatuv xizmati javob bermadi — birozdan keyin qayta urinib ko‘ring'
      : 'Kuzatuv xizmatiga ulanib bo‘lmadi — administratorga xabar bering';
    console.error(`[tracking] ${path}: ${e.name === 'AbortError' ? 'muddat tugadi' : e.message}`);
    throw new ApiError(503, sabab);
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // 403 — bu foydalanuvchining emas, SOZLAMANING xatosi: server IP'si
    // oq ro'yxatdan tushib qolgan. Operator buni qayta urinib tuzata
    // olmaydi, shuning uchun xabar ham boshqacha.
    if (res.status === 403) {
      console.error('[tracking] ✗ 403 — server IP\'si kuzatuv API\'sining oq ro\'yxatida yo\'q');
      throw new ApiError(503, 'Kuzatuv xizmatiga ruxsat yo‘q — administratorga xabar bering');
    }
    throw new ApiError(res.status, data.message || 'Kuzatuv xizmati xato qaytardi');
  }

  return data;
}

/**
 * Ruxsat etilgan so'rov parametrlari.
 *
 * Oq ro'yxat ataylab: mijozdan kelgan barcha parametrni ko'r-ko'rona
 * uzatish — tashqi API'ga begona narsa yuborish yo'li. Bu yerda faqat
 * hujjatda ko'rsatilgan parametrlar o'tadi.
 */
const SHIPMENT_PARAMS = ['carrier', 'state', 'q', 'from', 'to', 'sort', 'limit', 'offset'];

const query = (src, ruxsat) => {
  const p = new URLSearchParams();
  for (const k of ruxsat) {
    const v = src?.[k];
    if (v != null && String(v).trim() !== '') p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Ulanish tekshiruvi. */
export const health = () => so('/health');

/**
 * Status ma'lumotnomasi — holatlar, ranglar, BTS kodlari, UzPost statuslari.
 *
 * Panel filtr ro'yxatini va ranglarni SHU javobdan quradi: statuslar
 * jadvalini frontendda takrorlash kerak emas, aks holda tashuvchi yangi
 * status qo'shganda ikkita joyni yangilash kerak bo'lardi.
 */
export const dictionary = () => so('/dictionary');

/**
 * Gateway qatoriga do'kon bazasidagi ikki maydonni qo'shadi.
 *
 * Gateway `order` ichida faqat `status` ni beradi. Pochtalar bo'limining
 * 5 ta guruhi uchun yana ikkitasi kerak (`config/tracking.js` → `holatGuruhi`):
 *
 *   confirmationStatus  `pending` — buyurtma hali CRM navbatida, yig'ishga
 *                       tushmagan. "Kuryerda" ga kirmaydi.
 *   deliveryStage       do'kon backendining o'z xulosasi: `returned` —
 *                       jo'natma qaytib kelgan (buyurtma `canceled` bo'lsa
 *                       ham), `ready_for_pickup` — punktda kutmoqda.
 *
 * Bitta `$in` so'rovi (200 qatorga bitta). Baza javob bermasa qator
 * o'zgarishsiz qaytadi — guruh tashuvchi statusidan hisoblanaveradi.
 */
async function boyit(rows) {
  const list = (Array.isArray(rows) ? rows : [rows]).filter((r) => r?.orderId && ObjectId.isValid(String(r.orderId)));
  if (!list.length) return;
  try {
    const db = await getDb();
    const docs = await db.collection('orders').find(
      { _id: { $in: list.map((r) => new ObjectId(String(r.orderId))) } },
      { projection: { confirmationStatus: 1, deliveryStage: 1, status: 1 } },
    ).toArray();
    const m = new Map(docs.map((d) => [String(d._id), d]));
    for (const r of list) {
      const d = m.get(String(r.orderId));
      if (!d) continue;
      r.order = {
        ...(r.order || {}),
        // Gateway keshidan ko'ra baza yangiroq — status ham shundan.
        status: d.status ?? r.order?.status ?? null,
        confirmationStatus: d.confirmationStatus ?? null,
        deliveryStage: d.deliveryStage ?? null,
      };
    }
  } catch (e) {
    console.error(`[tracking] bazadan boyitib bo'lmadi: ${e.message}`);
  }
}

/** Jo'natmalar ro'yxati. */
export async function shipments(q) {
  const out = await so(`/shipments${query(q, SHIPMENT_PARAMS)}`);
  await boyit(out?.data);
  return out;
}

/**
 * Bitta jo'natma.
 *
 * `live` faqat ATAYLAB so'ralganda uzatiladi — har chaqiruv tashuvchi
 * API'siga qo'shimcha so'rov yuboradi, ya'ni uni ro'yxat uchun ishlatib
 * bo'lmaydi.
 */
function shipmentXom(key, live) {
  const k = String(key || '').trim();
  if (!k) throw new ApiError(400, 'Identifikator bo‘sh — buyurtma raqamini kiriting');
  return so(`/shipments/${encodeURIComponent(k)}${live ? '?live=true' : ''}`);
}

/** Tafsilot oynasi uchun — bazadan boyitilgan (guruh ro'yxatdagi bilan bir xil chiqsin). */
export async function shipment(key, live) {
  const out = await shipmentXom(key, live);
  if (out?.data) await boyit(out.data);
  return out;
}

/**
 * Belgilangan jo'natmalarni bitta so'rovda tekshirish.
 *
 * Chegara API tomonida 100 ta. Uni shu yerda ham tekshiramiz: 500 ta ID
 * yuborilsa, javob baribir xato bo'lardi, lekin so'rov behuda tashqariga
 * chiqib kelardi.
 */
export function batch(ids) {
  if (!Array.isArray(ids) || !ids.length) {
    throw new ApiError(400, 'Hech narsa tanlanmagan — jo‘natmalarni belgilang');
  }
  if (ids.length > 100) {
    throw new ApiError(400, 'Bir vaqtda 100 tagacha jo‘natma tekshiriladi');
  }
  return so('/shipments/batch', {
    method: 'POST',
    body: { ids: ids.map((x) => String(x)).filter(Boolean) },
  });
}

/** Sanoq kartalari uchun yig'ma. */
export const stats = (days) => so(`/stats${query({ days }, ['days'])}`);

/**
 * Bir nechta jo'natmani TASHUVCHIDAN jonli tekshiradi.
 *
 * ── NEGA KERAK ───────────────────────────────────────────────────
 *
 * Ro'yxat gateway SAQLAGAN ma'lumotni beradi, uni esa poller to'ldiradi.
 * Poller orqada qolsa yoki to'xtasa, panel eski holatni ko'rsatadi va
 * buni bilmaydi ham. Haqiqiy misol: `MM215388278UZ` bazada `unassigned`
 * bo'lib turibdi, UzPost esa `returned_to_origin` deydi — buyurtma
 * bekor qilingach poller uni kuzatishdan to'xtagan. Natijada qaytgan
 * jo'natma "Qaytarildi" sanog'iga umuman kirmasdi.
 *
 * Shuning uchun panel ochilganda holatlar tashuvchidan qayta so'raladi.
 *
 * ── NEGA BU QIMMAT EMAS ──────────────────────────────────────────
 *
 * O'lchandi: bitta jonli so'rov ~0.15 s, parallel bajarilganda 112 ta
 * jo'natma ~2 soniyada tekshiriladi. `JONLI_QAMROV` bir vaqtda nechta
 * so'rov ketishini cheklaydi — tashuvchiga 112 ta so'rovni birdan
 * tashlamaslik uchun.
 *
 * Natija qisqa muddat keshda turadi: bir nechta operator bir vaqtda
 * sahifani yangilaganda tashuvchiga o'sha so'rovlar qayta-qayta
 * ketmasin.
 */
/**
 * Bir vaqtda ketadigan jonli so'rovlar soni.
 *
 * O'lchandi: gateway jonli so'rovlarni CHEKLAYDI ("Juda ko'p so'rov
 * yubordingiz"). Qamrov 8 bo'lganda 40 tadan 10 tasi rad etildi va
 * keyingi bir daqiqa davomida HAMMA jonli so'rov yiqildi. Ketma-ket
 * yuborilganda esa 66 ta so'rov 9.7 soniyada muammosiz o'tdi — demak
 * cheklov umumiy songa emas, bir vaqtdagi zichlikka qo'yilgan.
 *
 * Shuning uchun qamrov kichik: tezlikdan ko'ra ishonchlilik muhim.
 * Cheklovga tushib qolish butun Pochtalar bo'limini bir daqiqaga
 * ishlamay qo'yardi.
 */
const JONLI_QAMROV = 2;
const JONLI_KESH_MS = 90_000;
const JONLI_MAX = 200;

const jonliKesh = new Map();   // id -> { at, data }

/** Keshdan o'qiydi; muddati o'tgan yozuv yo'q deb hisoblanadi. */
function keshdan(id) {
  const y = jonliKesh.get(id);
  if (!y) return null;
  if (Date.now() - y.at > JONLI_KESH_MS) { jonliKesh.delete(id); return null; }
  return y.data;
}

/**
 * Bitta jo'natmaning jonli holati.
 *
 * Xato YUTILADI: 200 ta jo'natmadan bittasi topilmasa yoki tashuvchi
 * javob bermasa, butun yangilash yiqilmasligi kerak — o'sha qator
 * shunchaki saqlangan holatida qoladi.
 */
async function bittaJonli(id, holat) {
  const kesh = keshdan(id);
  if (kesh) return kesh;
  // Cheklovga tushgan bo'lsak, qolganini urinib ko'rishning ma'nosi
  // yo'q: har bir so'rov jazo oynasini uzaytirishi mumkin.
  if (holat.cheklandi) return null;
  try {
    const r = await shipmentXom(id, true);
    const l = r?.data?.live;
    if (!l?.ok) return null;

    // Tashuvchi BO'SH javob berdi — jo'natma uning bazasidan o'chgan
    // yoki topilmadi. O'lchovda BTS 12 ta jo'natma uchun shunday qildi
    // ("Yuboruvchida" -> null). Bunday javobni saqlangan holat ustiga
    // yozish ZARARLI bo'lardi: qatorda status umuman yo'qolib, operator
    // oldingi ma'lumotdan ham ayrilardi. Shuning uchun bo'sh javob
    // "yangilik yo'q" deb qabul qilinadi.
    if (l.statusRaw == null && l.statusCode == null) return null;

    const out = {
      id,
      statusCode: l.statusCode ?? null,
      statusRaw: l.statusRaw ?? null,
      statusLabel: l.statusLabel ?? null,
      state: l.state ?? null,
      stateLabel: l.stateLabel ?? null,
      stateTone: l.stateTone ?? null,
      knownStatus: l.knownStatus,
      checkedAt: l.checkedAt ?? new Date().toISOString(),
    };
    jonliKesh.set(id, { at: Date.now(), data: out });
    return out;
  } catch (e) {
    // Cheklov xabari kelsa — to'xtaymiz. Qolgan qatorlar saqlangan
    // holatida qoladi va interfeys buni ochiq aytadi.
    if (/ko‘p so‘rov|too many|429/i.test(e?.message || '')) holat.cheklandi = true;
    return null;
  }
}

/** Identifikatorlar ro'yxatini cheklangan qamrov bilan tekshiradi. */
export async function liveRefresh(ids) {
  if (!Array.isArray(ids) || !ids.length) {
    throw new ApiError(400, 'Tekshiriladigan jo‘natma ko‘rsatilmagan');
  }
  const royxat = [...new Set(ids.map((x) => String(x || '').trim()).filter(Boolean))]
    .slice(0, JONLI_MAX);

  const natija = [];
  const holat = { cheklandi: false };
  let keyingi = 0;
  // Oddiy navbat: bir vaqtda JONLI_QAMROV ta so'rov ishlaydi, biri
  // tugashi bilan navbatdagisi boshlanadi.
  await Promise.all(Array.from({ length: Math.min(JONLI_QAMROV, royxat.length) }, async () => {
    while (keyingi < royxat.length) {
      const id = royxat[keyingi++];
      const r = await bittaJonli(id, holat);
      if (r) natija.push(r);
    }
  }));

  if (holat.cheklandi) {
    console.warn(`[tracking] jonli yangilash cheklovga tushdi: ${natija.length}/${royxat.length}`);
  }
  return {
    data: natija,
    meta: { soralgan: royxat.length, olingan: natija.length, cheklandi: holat.cheklandi },
  };
}
