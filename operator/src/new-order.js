/**
 * Buyurtma yaratish — operator telefon orqali qabul qilgan buyurtma.
 *
 * ── BU MODUL JONLI DO'KONGA YOZADI ───────────────────────────────
 *
 * Yaratilgan buyurtma haqiqiy: ombor qoldig'i kamayadi, promokod
 * yonadi, mijozga bildirishnoma ketadi va buyurtma yig'ish oqimiga
 * tushadi. Shuning uchun bu yerdagi har bir qoida do'konning o'z
 * backendi yozadigan hujjatga qarab tiklangan (jonli bazadagi 333 ta
 * buyurtma tekshirilgan, 37 maydonning hammasi istisnosiz to'ldirilgan).
 *
 * ── NARX BRAUZERDAN OLINMAYDI ────────────────────────────────────
 *
 * Interfeys faqat NIMA tanlanganini yuboradi: mahsulot, variant, soni,
 * yetkazish turi. Summa esa SHU YERDA, mahsulot hujjatidan o'qib
 * hisoblanadi. Aks holda brauzerdagi qiymatni o'zgartirib, 1 so'mga
 * buyurtma ochib qo'yish mumkin bo'lardi.
 *
 * ── TRANZAKSIYA YO'Q, KOMPENSATSIYA BOR ──────────────────────────
 *
 * Baza yakka tugunda ishlaydi (replica set emas), ya'ni ko'p hujjatli
 * tranzaksiya mavjud emas. Shuning uchun tartib shunday:
 *
 *   1. qoldiq SHARTLI kamaytiriladi (`stock >= count`) — har qator
 *      alohida, qaysi biri o'tgani yozib boriladi;
 *   2. promokod SHARTLI yoqiladi;
 *   3. buyurtma yoziladi.
 *
 * Oxirgi qadam yiqilsa, birinchi ikkitasi ORQAGA QAYTARILADI. Teskari
 * tartibda (avval buyurtma, keyin qoldiq) qoldig'i yo'q mahsulotga
 * buyurtma ochilib qolardi — u esa omborda emas, mijoz kutib turgan
 * joyda ma'lum bo'lardi.
 */
import { ObjectId } from 'mongodb';
import {
  ordersCol, productsCol, promocodesCol, notificationsCol, usersCol, getDb,
} from './mongo.js';
import { ApiError } from './orders.js';
import { uzpostKatalog, uzpostQidir } from './uzpost-offices.js';

const bad = (m) => new ApiError(400, m);

// ── Buyurtma raqami ──────────────────────────────────────────────
/**
 * Alifbo do'konnikidan AYNAN ko'chirilgan.
 *
 * Jonli bazadagi 333 ta raqamda ishlatilgan belgilar to'plami shu:
 * `0`, `1`, `I`, `L`, `O` yo'q. Sabab ayon — bu raqam telefonda
 * aytiladi va qog'ozga yoziladi: nol bilan "O", bir bilan "I" adashsa,
 * operator mavjud bo'lmagan buyurtmani qidirib qolardi.
 */
const ALIFBO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const UZUNLIK = 8;

const raqamYasa = () => {
  let s = '';
  for (let i = 0; i < UZUNLIK; i += 1) s += ALIFBO[Math.floor(Math.random() * ALIFBO.length)];
  return `ORD-${s}`;
};

// ── Yetkazish narxi ──────────────────────────────────────────────
/**
 * NARX QOIDASI — jonli ma'lumotdan tiklangan.
 *
 * Do'konning sozlamalari `app_settings` da turadi, lekin u yerda faqat
 * IKKITA kalit bor (`delivery.pricing.tezkor.fee` va
 * `delivery.pricing.bts.freePickupThreshold`). Qolgan qiymatlar
 * backend kodining ichida, bizda esa u yo'q — shuning uchun ular
 * jonli buyurtmalardan o'lchab olindi (2026-08-14 dan keyingi, ya'ni
 * hozirgi tarif amal qilgan davrdagi qatorlar bo'yicha):
 *
 *   tezkor            → 35 000 (67/67)
 *   uzpost + uyga     → 29 000 (16/16)
 *   uzpost + olib ket → 0 yoki 15 000
 *   bts    + uyga     → 48 000 (21/21)
 *   bts    + olib ket → 0 (total ≥ 200 000) yoki 29 000 — 100% mos
 *
 * ⚠️ UZPOST OLIB KETISHNING BO'SAG'ASI ANIQ EMAS. Bo'sag'a 70 000
 * deyilsa jonli qatorlarning katta qismi to'g'ri chiqadi, lekin
 * istisnolar bor (`189 000 → 15 000`). Aynan shu sababdan hisoblangan
 * narx interfeysda O'ZGARTIRILADI: operator telefonda mijoz bilan
 * gaplashib turibdi va noto'g'ri qo'yilgan 15 000 ni darhol tuzatadi.
 * Do'kon backendi qo'lga tushsa, bu jadval o'sha yerdagi qoida bilan
 * almashtiriladi.
 */
export const NARX = {
  tezkor: 35000,
  uzpostHome: 29000,
  uzpostPickup: 15000,
  uzpostFreeThreshold: 70000,
  btsHome: 48000,
  btsPickup: 29000,
  btsFreeThreshold: 200000,
};

/** `app_settings` dagi qiymat — bo'lmasa o'lchangan sukut ishlatiladi. */
async function sozlama(key, sukut) {
  try {
    const db = await getDb();
    const d = await db.collection('app_settings').findOne({ key });
    const v = d?.value;
    return typeof v === 'number' ? v : sukut;
  } catch {
    // Sozlama o'qilmadi — buyurtma shuning uchun to'xtamasligi kerak.
    return sukut;
  }
}

/**
 * Yetkazish narxi.
 *
 * Do'kon tarifi sozlamada bo'lsa o'shandan, bo'lmasa o'lchangan
 * qiymatdan. Chegirma bo'sag'aga ta'sir qilmaydi: jonli ma'lumotda
 * bo'sag'a `totalAmount` ga qo'llangan (chegirmagacha bo'lgan summa).
 */
export async function hisoblaFee({ deliveryType, pickupType, totalAmount }) {
  if (deliveryType === 'tezkor') {
    return sozlama('delivery.pricing.tezkor.fee', NARX.tezkor);
  }

  const olibKetish = pickupType === 'pickup';

  if (deliveryType === 'uzpost') {
    if (!olibKetish) return NARX.uzpostHome;
    const bosaga = await sozlama('delivery.pricing.uzpost.freePickupThreshold', NARX.uzpostFreeThreshold);
    return totalAmount >= bosaga ? 0 : NARX.uzpostPickup;
  }

  if (!olibKetish) return NARX.btsHome;
  const bosaga = await sozlama('delivery.pricing.bts.freePickupThreshold', NARX.btsFreeThreshold);
  return totalAmount >= bosaga ? 0 : NARX.btsPickup;
}

// ── Kiruvchi ma'lumotni tekshirish ───────────────────────────────
const YETKAZISH = ['tezkor', 'uzpost', 'bts'];
const TOLOV = ['cod', 'click'];

/**
 * Telefon raqamini bitta ko'rinishga keltiradi.
 *
 * Bazadagi hamma raqam `+998XXXXXXXXX`. Operator esa `90 123 45 67`,
 * `998901234567`, `+998 90 123-45-67` — hammasini yozishi mumkin.
 * Qidiruv normallashtirilmagan bo'lsa, mavjud mijoz "topilmadi" deb
 * chiqib, unga ikkinchi hisob ochilib ketardi.
 */
export function normalPhone(raw) {
  const raqam = String(raw ?? '').replace(/\D/g, '');
  if (!raqam) return null;
  if (raqam.length === 9) return `+998${raqam}`;
  if (raqam.length === 12 && raqam.startsWith('998')) return `+${raqam}`;
  if (raqam.length === 13 && raqam.startsWith('9989')) return `+${raqam.slice(0, 12)}`;
  return null;
}

const matn = (v, max, nom) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (s.length > max) throw bad(`${nom} juda uzun — ${max} belgidan oshmasin`);
  return s;
};

/** Qatorlar: `[{ productId, count, colorLabel, modelLabel }]`. */
function tekshirQatorlar(products) {
  if (!Array.isArray(products) || !products.length) {
    throw bad('Mahsulot tanlanmagan — kamida bitta mahsulot qo‘shing');
  }
  if (products.length > 30) throw bad('Bitta buyurtmada 30 tagacha qator bo‘lishi mumkin');

  return products.map((row, i) => {
    const nom = `${i + 1}-qator`;
    if (!ObjectId.isValid(String(row?.productId))) throw bad(`${nom}: mahsulot noto‘g‘ri tanlangan`);
    const count = Number(row?.count);
    if (!Number.isInteger(count) || count < 1 || count > 99) {
      throw bad(`${nom}: soni 1 dan 99 gacha butun son bo‘lishi kerak`);
    }
    return {
      productId: new ObjectId(String(row.productId)),
      count,
      colorLabel: row?.colorLabel ?? null,
      modelLabel: row?.modelLabel ?? null,
    };
  });
}

// ── Katalog: interfeys uchun o'qish ──────────────────────────────
/**
 * Mahsulot qidiruvi.
 *
 * `costPrice` ATAYLAB chiqarilmaydi — javob brauzerga ketadi, do'kon
 * ustamasi esa operatorga kerak emas.
 *
 * Faqat `status: true` va varianti bor mahsulot: o'chirilgan yoki
 * variantsiz mahsulotni tanlab bo'lmaydi, shuning uchun uni
 * ko'rsatishning ham ma'nosi yo'q.
 */
export async function searchProducts({ q, limit } = {}) {
  const P = await productsCol();
  const lim = Math.min(Math.max(Number(limit) || 24, 1), 50);
  const so = String(q ?? '').trim();

  const filter = { status: true, 'variants.0': { $exists: true } };
  if (so) {
    // Kalit so'zlar massivi bazada allaqachon bor (`searchKeywords`) —
    // sarlavha bo'yicha regex bilan birga ishlatiladi, chunki operator
    // mahsulotni to'liq nomi bilan ham, bitta so'z bilan ham qidiradi.
    const esc = so.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: esc, $options: 'i' } },
      { searchKeywords: { $regex: esc, $options: 'i' } },
    ];
  }

  const docs = await P.find(filter)
    .project({ title: 1, images: 1, discount: 1, 'variants.colorLabel': 1, 'variants.modelLabel': 1, 'variants.price': 1, 'variants.stock': 1 })
    .sort({ updatedAt: -1 })
    .limit(lim)
    .toArray();

  return docs.map((p) => ({
    _id: String(p._id),
    title: p.title || '(nomsiz)',
    image: p.images?.[0] || null,
    variants: (p.variants || []).map((v) => ({
      colorLabel: v.colorLabel ?? null,
      modelLabel: v.modelLabel ?? null,
      price: v.price ?? null,
      stock: v.stock ?? 0,
    })),
  }));
}

/**
 * Mijoz qidiruvi — telefon yoki ism bo'yicha.
 *
 * Telefon raqami avval normallashtiriladi: operator uni qanday yozsa
 * ham, bazadagi `+998…` ko'rinishi bilan solishtiriladi.
 */
export async function searchCustomers({ q } = {}) {
  const so = String(q ?? '').trim();
  if (so.length < 3) return [];

  const U = await usersCol();
  const tel = normalPhone(so);
  const esc = so.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const shart = [
    { phoneNumber: { $regex: esc.replace(/\D/g, '') || esc, $options: 'i' } },
    { firstName: { $regex: esc, $options: 'i' } },
    { lastName: { $regex: esc, $options: 'i' } },
  ];
  if (tel) shart.unshift({ phoneNumber: tel });

  const docs = await U.find({
    $or: shart,
    // O'chirilgan hisobga buyurtma ochib bo'lmaydi: bildirishnoma
    // yetib bormaydi va mijoz uni ilovasida ko'rmaydi.
    deletedAt: { $in: [null, undefined] },
  })
    .project({ firstName: 1, lastName: 1, phoneNumber: 1, photo: 1, createdAt: 1 })
    .limit(15)
    .toArray();

  return docs.map((u) => ({
    _id: String(u._id),
    firstName: u.firstName || '',
    lastName: u.lastName || '',
    phoneNumber: u.phoneNumber || '',
    photo: u.photo || null,
  }));
}

/**
 * Pochta bo'limlari — O'Z buyurtmalarimizdan yig'iladi.
 *
 * ⚠️ 2026-10-29 dan UzPost uchun bu FAQAT zaxira: to'liq ro'yxat
 * UzPost'ning ochiq API'sidan olinadi (`src/uzpost-offices.js`).
 * Quyidagi usul BTS uchun va UzPost katalogi yuklanmagan holat uchun.
 *
 * ── NEGA SHUNDAY ─────────────────────────────────────────────────
 *
 * Bo'limlar ro'yxatini tashuvchi beradi va u do'kon backendi orqali
 * olinadi — bizda esa o'sha backend yo'q (yopiq repo, boshqa server).
 * Kuzatuv gateway'ida ham bunday endpoint yo'q (tekshirildi).
 *
 * Shuning uchun ro'yxat allaqachon ISHLATILGAN bo'limlardan quriladi:
 * jonli bazada 224 ta olib ketish buyurtmasi bor, ya'ni ro'yxat
 * amalda eng ko'p uchraydigan bo'limlarni qamrab oladi. Ro'yxatda
 * yo'q bo'lim uchun interfeysda qo'lda kiritish yo'li ochiq.
 */
export async function pickupOffices({ carrier, q } = {}) {
  // UzPost — to'liq ro'yxat tashuvchining o'zidan (`uzpost-offices.js`).
  // Katalog umuman yuklanmagan bo'lsagina pastdagi eski usulga tushadi.
  if (String(carrier) === 'uzpost') {
    const list = await uzpostKatalog();
    if (list) {
      const n = await uzpostMashhur();
      return uzpostQidir(list, q, (o) => (n.id.get(o.officeId) || 0) + (n.pc.get(o.postcode) || 0));
    }
  }

  const O = await ordersCol();
  const match = { pickupOffice: { $ne: null } };
  if (carrier && YETKAZISH.includes(String(carrier))) match.deliveryType = String(carrier);

  const so = String(q ?? '').trim();
  if (so) {
    // ── QIDIRUV BAZAGA QO'LLANADI, RO'YXATGA EMAS ───────────────
    //
    // Ilgari eng ko'p ishlatilgan 400 ta bo'lim olinib, qidiruv
    // o'shalar ichidan qilinardi. Kamdan-kam uchraydigan bo'lim
    // (masalan bitta buyurtma ketgan qishloq pochtasi) 400 talikka
    // kirmasdi va operator uni HECH QACHON topolmasdi — holbuki
    // buyurtma aynan o'sha bo'limga ketishi kerak edi.
    const esc = so.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // ── HAR TASHUVCHIDA "INDEKS" BOSHQA MAYDONDA ────────────────
    //
    // O'lchandi (jonli baza, 94 ta BTS + 224 ta UzPost bo'limi):
    //
    //   BTS    → `branchCode` 94/94, `cityCode` 94/94,
    //            `postcode` 0/94  — ya'ni HECH QACHON to'lmaydi
    //   UzPost → `jurisdictionId` to'la, `postcode` ba'zan,
    //            `branchCode` va `cityCode` hech qachon
    //
    // Ilgari faqat `postcode` qidirilardi va shu sababli BTS
    // bo'limini indeksi bilan topib BO'LMASDI: `4008` yozilganda
    // "TOSHLOQ" chiqmasdi, chunki uning indeksi `branchCode` da
    // turibdi. Endi uchala kod maydoni ham tekshiriladi.
    const kod = (maydon) => [
      { [maydon]: { $regex: esc, $options: 'i' } },
      // `$regex` SONLI maydonga tushmaydi, shuning uchun aniq
      // moslik ham: bir xil kod ba'zi hujjatda matn, ba'zisida son.
      { [maydon]: so },
      ...(Number.isFinite(Number(so)) && so !== '' ? [{ [maydon]: Number(so) }] : []),
    ];

    match.$or = [
      { 'pickupOffice.name': { $regex: esc, $options: 'i' } },
      { 'pickupOffice.address': { $regex: esc, $options: 'i' } },
      ...kod('pickupOffice.postcode'),
      ...kod('pickupOffice.branchCode'),
      ...kod('pickupOffice.cityCode'),
    ];
  }

  const rows = await O.aggregate([
    { $match: match },
    {
      // Kalit: `officeId` → `branchCode` → nom.
      //
      // BTS bo'limlarida `officeId` 94 tadan 23 tasida `null`, lekin
      // `branchCode` HAMMASIDA bor — shuning uchun u ikkinchi
      // navbatda turadi. Faqat nomga tayanilsa, bir xil nomli ikki
      // filial bitta qatorga qo'shilib ketardi.
      $group: {
        _id: {
          $ifNull: [
            '$pickupOffice.officeId',
            { $ifNull: ['$pickupOffice.branchCode', '$pickupOffice.name'] },
          ],
        },
        office: { $first: '$pickupOffice' },
        n: { $sum: 1 },
      },
    },
    // Eng ko'p ishlatilgani tepada: qidiruvsiz ochilganda operator
    // kundalik bo'limlarni darrov ko'radi.
    { $sort: { n: -1 } },
    { $limit: 40 },
  ]).toArray();

  return rows.map((r) => r.office).filter(Boolean);
}

/**
 * UzPost bo'limlari o'z buyurtmalarimizda necha marta ishlatilgan —
 * qidiruvsiz ochilganda kundalik bo'limlar tepada tursin.
 *
 * Do'kon buyurtmalarining bir qismida `officeId` yo'q, indeks esa
 * nomning oxirida ("Сарой ОПС - Шахрихан - 171615") — shuning uchun
 * ikkinchi kalit indeks. 10 daqiqa keshlanadi.
 */
let mashhurKesh = null;
async function uzpostMashhur() {
  if (mashhurKesh && Date.now() - mashhurKesh.at < 10 * 60 * 1000) return mashhurKesh;
  const O = await ordersCol();
  const rows = await O.aggregate([
    { $match: { deliveryType: 'uzpost', pickupOffice: { $ne: null } } },
    {
      $group: {
        _id: { id: '$pickupOffice.officeId', pc: '$pickupOffice.postcode', name: '$pickupOffice.name' },
        n: { $sum: 1 },
      },
    },
  ]).toArray();
  const id = new Map();
  const pc = new Map();
  for (const { _id: k, n } of rows) {
    if (k.id != null) id.set(Number(k.id), (id.get(Number(k.id)) || 0) + n);
    else {
      const indeks = k.pc ? String(k.pc) : String(k.name || '').match(/\b(\d{6})\b/)?.[1];
      if (indeks) pc.set(indeks, (pc.get(indeks) || 0) + n);
    }
  }
  mashhurKesh = { at: Date.now(), id, pc };
  return mashhurKesh;
}

// ── Promokod ─────────────────────────────────────────────────────
/**
 * Promokodni tekshiradi va chegirmani hisoblaydi.
 *
 * Bu yerda HECH NARSA yozilmaydi — kod faqat baholanadi. Yozish
 * (`usedBy` ga qo'shish) buyurtma yaratilayotganda, shartli amal bilan
 * bo'ladi: aks holda operator kodni tekshirib ko'rgani uchun ham u
 * yonib ketardi.
 */
export async function checkPromo({ code, userId, totalAmount }) {
  const kod = String(code ?? '').trim().toUpperCase();
  if (!kod) return { ok: false, error: 'Promokod kiritilmagan' };

  const PC = await promocodesCol();
  const p = await PC.findOne({ code: kod });
  if (!p) return { ok: false, error: 'Bunday promokod yo‘q' };
  if (p.isActive === false) return { ok: false, error: 'Promokod o‘chirilgan' };

  if (p.expiryDate && new Date(p.expiryDate) < new Date()) {
    return { ok: false, error: 'Promokod muddati tugagan' };
  }

  const ishlatilgan = (p.usedBy || []).length;
  if (p.usageLimit != null && ishlatilgan >= p.usageLimit) {
    return { ok: false, error: 'Promokod limiti tugagan' };
  }

  const summa = Number(totalAmount) || 0;
  if (p.minOrderAmount && summa < p.minOrderAmount) {
    return { ok: false, error: `Bu kod ${p.minOrderAmount.toLocaleString('uz-UZ')} so‘mdan boshlab ishlaydi` };
  }

  // Shaxsiy kod — faqat egasiga.
  if (p.userId && (!userId || String(p.userId) !== String(userId))) {
    return { ok: false, error: 'Bu kod boshqa mijozga berilgan' };
  }

  // Bir mijoz bir marta.
  if (userId && (p.usedBy || []).some((x) => String(x) === String(userId))) {
    return { ok: false, error: 'Bu mijoz kodni allaqachon ishlatgan' };
  }

  let chegirma;
  if (p.discountType === 'PERCENT') {
    chegirma = (summa * (Number(p.discountValue) || 0)) / 100;
    if (p.maxDiscountAmount != null) chegirma = Math.min(chegirma, p.maxDiscountAmount);
  } else {
    chegirma = Number(p.discountValue) || 0;
  }
  // Chegirma buyurtmadan katta bo'lib, summa manfiyga tushib ketmasin.
  chegirma = Math.max(0, Math.min(Math.round(chegirma), summa));

  return {
    ok: true,
    promoCodeId: String(p._id),
    code: p.code,
    discountAmount: chegirma,
    discountType: p.discountType || 'FIXED',
    discountValue: p.discountValue ?? null,
  };
}

// ── Hisob-kitob ──────────────────────────────────────────────────
/**
 * Buyurtmaning summasini MAHSULOT HUJJATIDAN hisoblaydi.
 *
 * Qaytadigan narsa ham hisob, ham qatorlarning to'liq ko'rinishi:
 * interfeys shu javobni ko'rsatadi, ya'ni ekrandagi narx bilan
 * yoziladigan narx bitta manbadan chiqadi.
 */
export async function quote(payload = {}) {
  const qatorlar = tekshirQatorlar(payload.products);

  const deliveryType = String(payload.deliveryType ?? '');
  if (!YETKAZISH.includes(deliveryType)) {
    throw bad(`Yetkazish turi tanlanmagan — ${YETKAZISH.join(', ')} dan birini tanlang`);
  }
  // Tezkor yetkazishda olib ketish yo'q: jonli bazadagi 67 ta tezkor
  // buyurtmaning hammasida `pickupType: null`.
  const pickupType = deliveryType === 'tezkor' ? null
    : (payload.pickupType === 'pickup' ? 'pickup' : 'home');

  const P = await productsCol();
  const docs = await P.find({ _id: { $in: qatorlar.map((r) => r.productId) } })
    .project({ title: 1, images: 1, variants: 1 })
    .toArray();
  const byId = new Map(docs.map((d) => [String(d._id), d]));

  let totalAmount = 0;
  const satrlar = qatorlar.map((row, i) => {
    const p = byId.get(String(row.productId));
    if (!p) throw bad(`${i + 1}-qator: mahsulot topilmadi — ro‘yxatdan qaytadan tanlang`);

    const v = (p.variants || []).find(
      (x) => (x.colorLabel ?? null) === (row.colorLabel ?? null)
        && (x.modelLabel ?? null) === (row.modelLabel ?? null),
    );
    if (!v) throw bad(`${p.title}: bunday variant yo‘q — rang/modelni qaytadan tanlang`);
    if (v.price == null) throw bad(`${p.title}: variantning narxi ko‘rsatilmagan`);

    totalAmount += v.price * row.count;

    return {
      productId: String(row.productId),
      title: p.title || '(nomsiz)',
      image: p.images?.[0] || null,
      colorLabel: row.colorLabel ?? null,
      modelLabel: row.modelLabel ?? null,
      count: row.count,
      price: v.price,
      stock: v.stock ?? 0,
      // Qoldiq yetarlimi — interfeys buni yaratishdan OLDIN
      // ko'rsatadi. Aks holda operator hamma maydonni to'ldirib
      // bo'lib, oxirida "qoldiq yo'q" degan xatoga urilardi.
      yetarli: (v.stock ?? 0) >= row.count,
    };
  });

  // Operator qo'yган narx bo'lsa o'shaniki, bo'lmasa qoida bo'yicha.
  const qoidaFee = await hisoblaFee({ deliveryType, pickupType, totalAmount });
  const berilgan = payload.deliveryFee;
  const deliveryFee = berilgan == null || berilgan === ''
    ? qoidaFee
    : (() => {
      const n = Number(berilgan);
      if (!Number.isFinite(n) || n < 0 || n > 1000000) {
        throw bad('Yetkazish narxi 0 dan 1 000 000 gacha bo‘lishi kerak');
      }
      return Math.round(n);
    })();

  let promo = null;
  let discountAmount = 0;
  if (payload.promoCode) {
    const r = await checkPromo({ code: payload.promoCode, userId: payload.userId, totalAmount });
    if (!r.ok) throw bad(`Promokod: ${r.error}`);
    promo = r;
    discountAmount = r.discountAmount;
  }

  return {
    products: satrlar,
    totalAmount,
    deliveryFee,
    qoidaFee,
    discountAmount,
    // Do'kon shunday hisoblaydi — jonli bazadagi 8 ta buyurtmada
    // tekshirilgan, hammasida aynan mos keldi.
    finalAmount: totalAmount + deliveryFee - discountAmount,
    promo,
    deliveryType,
    pickupType,
  };
}

// ── Mijoz ────────────────────────────────────────────────────────
/**
 * Mijozni topadi yoki yangisini ochadi.
 *
 * `userId` buyurtmada MAJBURIY (jonli bazada 333/333 to'ldirilgan):
 * bildirishnoma unga yuboriladi va mijoz buyurtmani o'z ilovasida shu
 * bog'lanish orqali ko'radi. Shuning uchun telefonda gaplashayotgan,
 * lekin ilovada ro'yxatdan o'tmagan odam uchun hisob ochiladi.
 *
 * Yangi hisob `isVerified: false` bilan yoziladi — uni SMS bilan
 * tasdiqlagan odam emas, operator qo'lda kiritgan. Mijoz keyinchalik
 * o'sha raqam bilan ilovaga kirsa, backend uni shu hisobga bog'laydi.
 */
async function mijozniTop({ userId, customer }) {
  const U = await usersCol();

  if (userId) {
    if (!ObjectId.isValid(String(userId))) throw bad('Mijoz noto‘g‘ri tanlangan');
    const u = await U.findOne({ _id: new ObjectId(String(userId)) });
    if (!u) throw bad('Mijoz topilmadi — ro‘yxatdan qaytadan tanlang');
    return { user: u, yangi: false };
  }

  const tel = normalPhone(customer?.phoneNumber);
  if (!tel) throw bad('Mijoz telefon raqami noto‘g‘ri — +998 XX XXX XX XX ko‘rinishida kiriting');

  // Avval baribir qidiriladi: operator "yangi mijoz" deb belgilagan
  // bo'lsa ham, raqam bazada bo'lishi mumkin. Ikkinchi hisob ochilsa,
  // mijozning buyurtma tarixi ikkiga bo'linib ketardi.
  const mavjud = await U.findOne({ phoneNumber: tel, deletedAt: { $in: [null, undefined] } });
  if (mavjud) return { user: mavjud, yangi: false };

  const now = new Date();
  const doc = {
    firstName: matn(customer?.firstName, 60, 'Ism') || 'Mijoz',
    lastName: matn(customer?.lastName, 60, 'Familiya') || '',
    phoneNumber: tel,
    role: 'user',
    isVerified: false,
    gender: null,
    lastKnownLocation: null,
    devices: [],
    createdAt: now,
    updatedAt: now,
  };
  const r = await U.insertOne(doc);
  return { user: { _id: r.insertedId, ...doc }, yangi: true };
}

// ── Qoldiq va promokod: shartli amallar ──────────────────────────
/**
 * Bitta qatorning qoldig'ini kamaytiradi.
 *
 * Shart FILTRNING ichida (`stock >= count`): "avval o'qib, keyin
 * yozish" bo'lsa, ikki operator oxirgi bitta mahsulotni bir vaqtda
 * sotib yuborardi. Hujjat shartga mos kelmasa Mongo uni topmaydi va
 * `modifiedCount` nol bo'ladi.
 */
async function qoldiqKamaytir(row, now) {
  const P = await productsCol();
  const r = await P.updateOne(
    {
      _id: row.productId,
      variants: {
        $elemMatch: {
          colorLabel: row.colorLabel ?? null,
          modelLabel: row.modelLabel ?? null,
          stock: { $gte: row.count },
        },
      },
    },
    { $inc: { 'variants.$[v].stock': -row.count }, $set: { updatedAt: now } },
    {
      arrayFilters: [{
        'v.colorLabel': row.colorLabel ?? null,
        'v.modelLabel': row.modelLabel ?? null,
      }],
    },
  );
  return r.modifiedCount === 1;
}

/** Kamaytirilgan qoldiqni qaytaradi (kompensatsiya). */
async function qoldiqQaytar(rows, now) {
  const P = await productsCol();
  for (const row of rows) {
    try {
      await P.updateOne(
        { _id: row.productId },
        { $inc: { 'variants.$[v].stock': row.count }, $set: { updatedAt: now } },
        {
          arrayFilters: [{
            'v.colorLabel': row.colorLabel ?? null,
            'v.modelLabel': row.modelLabel ?? null,
          }],
        },
      );
    } catch (e) {
      // Qaytarish ham yiqildi — bu jimgina o'tib ketadigan holat emas.
      console.error(`[new-order] ⚠️ qoldiq qaytarilmadi: ${row.productId} — ${e.message}`);
    }
  }
}

export async function createOrder(payload = {}, operator = {}) {
  const now = new Date();

  // 1. Hisob va tekshiruvlar — hech narsa yozilmaydi.
  const hisob = await quote(payload);

  const paymentMethod = TOLOV.includes(payload.paymentMethod) ? payload.paymentMethod : 'cod';
  // Click tanlansa buyurtma TO'LANMAGAN bo'lib tug'iladi va taxtada
  // umuman ko'rinmaydi (`TOLOV_KUTILMAYDI`). Operator yaratgan
  // buyurtmada bu deyarli har doim xato bo'ladi, shuning uchun
  // interfeys ham naqdni sukut qilib turadi.
  const paymentStatus = payload.paymentStatus === 'paid' ? 'paid' : 'unpaid';

  const { deliveryType, pickupType } = hisob;

  // 2. Manzil / bo'lim.
  let pickupOffice = null;
  let location = null;

  if (pickupType === 'pickup') {
    const o = payload.pickupOffice;
    if (!o || !matn(o.name, 200, 'Bo‘lim nomi')) {
      throw bad('Pochta bo‘limi tanlanmagan — ro‘yxatdan tanlang yoki qo‘lda kiriting');
    }
    pickupOffice = {
      officeId: o.officeId ?? null,
      name: matn(o.name, 200, 'Bo‘lim nomi'),
      address: matn(o.address, 300, 'Bo‘lim manzili'),
      lat: o.lat ?? null,
      long: o.long ?? null,
      postcode: o.postcode ?? null,
      jurisdictionId: o.jurisdictionId ?? null,
      cityCode: o.cityCode ?? null,
      branchCode: o.branchCode ?? null,
    };
    // Jonli bazada olib ketish buyurtmasining `location` i bo'limning
    // koordinatasi bilan to'ldirilgan — shu naqsh saqlanadi, aks holda
    // kuryer ilovasi va hisobotlar bo'sh manzilga urilardi.
    location = {
      _id: new ObjectId(),
      lat: pickupOffice.lat,
      long: pickupOffice.long,
      address: pickupOffice.address || pickupOffice.name,
      jurisdictionId: pickupOffice.jurisdictionId,
    };
  } else {
    const address = matn(payload.address, 300, 'Manzil');
    if (!address) throw bad('Manzil kiritilmagan — mijoz qayerga yetkazishni yozing');
    location = {
      _id: new ObjectId(),
      lat: payload.lat == null || payload.lat === '' ? null : Number(payload.lat),
      long: payload.long == null || payload.long === '' ? null : Number(payload.long),
      address,
      jurisdictionId: payload.jurisdictionId ?? null,
    };
  }

  // 3. Mijoz.
  const { user, yangi: yangiMijoz } = await mijozniTop(payload);
  const userId = user._id;

  // Promokod mijozga bog'liq (shaxsiy kod, "bir marta" sharti), shuning
  // uchun mijoz aniqlangach QAYTA tekshiriladi. Birinchi hisobda
  // `userId` hali bo'lmasligi mumkin edi.
  let promoCodeId = null;
  let promoCode = null;
  let discountAmount = 0;
  if (payload.promoCode) {
    const r = await checkPromo({
      code: payload.promoCode, userId, totalAmount: hisob.totalAmount,
    });
    if (!r.ok) throw bad(`Promokod: ${r.error}`);
    promoCodeId = new ObjectId(r.promoCodeId);
    promoCode = r.code;
    discountAmount = r.discountAmount;
  }

  const finalAmount = hisob.totalAmount + hisob.deliveryFee - discountAmount;

  // 4. Qoldiq — shartli, qadam-baqadam.
  const qatorlar = tekshirQatorlar(payload.products);
  const kamaytirilgan = [];
  for (const row of qatorlar) {
    /* eslint-disable no-await-in-loop */
    const ok = await qoldiqKamaytir(row, now);
    if (!ok) {
      await qoldiqQaytar(kamaytirilgan, now);
      const nomi = hisob.products.find((x) => x.productId === String(row.productId))?.title || 'Mahsulot';
      throw new ApiError(409, `${nomi}: omborda yetarli qoldiq yo‘q — sonini kamaytiring`);
    }
    kamaytirilgan.push(row);
  }

  // 5. Promokod — shartli.
  let promoYondi = false;
  if (promoCodeId) {
    const PC = await promocodesCol();
    const r = await PC.updateOne(
      {
        _id: promoCodeId,
        isActive: true,
        usedBy: { $ne: userId },
        $expr: {
          $or: [
            { $eq: [{ $ifNull: ['$usageLimit', null] }, null] },
            { $lt: [{ $size: { $ifNull: ['$usedBy', []] } }, '$usageLimit'] },
          ],
        },
      },
      { $addToSet: { usedBy: userId }, $set: { updatedAt: now } },
    );
    promoYondi = r.modifiedCount === 1;
    if (!promoYondi) {
      await qoldiqQaytar(kamaytirilgan, now);
      throw new ApiError(409, 'Promokod shu orada ishlatib bo‘lingan — kodni olib tashlang');
    }
  }

  // 6. Buyurtma hujjati — do'kon yozadigani bilan maydonma-maydon bir xil.
  const doc = {
    orderNumber: '',                       // pastda, takrorsizlik bilan
    userId,
    products: qatorlar,
    totalAmount: hisob.totalAmount,
    status: 'collecting',
    deliveryType,
    pickupType,
    pickupLocationId: null,
    pickupOffice,
    deliveryFee: hisob.deliveryFee,
    estimatedDeliveryAt: null,
    scheduledFor: null,
    paymentStatus,
    paymentMethod,
    createdNotifiedAt: null,               // bildirishnoma yozilgach to'ldiriladi
    location,
    recipientName: matn(payload.recipientName, 120, 'Qabul qiluvchi ismi'),
    recipientPhone: normalPhone(payload.recipientPhone),
    promoCodeId,
    promoCode,
    discountAmount,
    finalAmount,
    courierId: null,
    collectedLocations: [],
    pickupPoint: null,
    handedOffAt: null,
    externalShipmentId: null,
    externalOrderId: null,
    shipmentBarcode: null,
    shipmentTrackingUrl: null,
    shipmentStatusCode: null,
    shipmentStatusName: null,
    // Bu uchtasi yig'ish va jo'natish oqimida to'ldiriladi. Jonli
    // bazada ular eski hujjatlarda yo'q, YANGILARIDA esa bor — ya'ni
    // do'kon backendi ularni yaratishda `null` qilib yozadi. Shu naqsh
    // takrorlanadi: maydoni bor hujjat bilan yo'q hujjat `$exists`
    // so'rovlarida boshqacha ishlaydi.
    deliveryStage: null,
    shipmentCost: null,
    shipmentCostSource: null,

    // ── Tasdiq ──
    // Operator mijoz bilan TELEFONDA gaplashib turib yaratyapti, ya'ni
    // qayta qo'ng'iroq qilish kerak emas. Shuning uchun buyurtma
    // tasdiqlangan holda tug'iladi va taxtaning "Tasdiqlandi" ustuniga
    // tushadi. `confirmedBy` — `null`: panelga kirish `vazifa` orqali,
    // u yerdagi hisob esa Mongo foydalanuvchisi emas.
    confirmationStatus: 'confirmed',
    confirmedAt: now,
    confirmedBy: null,
    confirmedByName: operator?.name || operator?.login || null,

    // ── CRM maydonlari ──
    crmStage: null,
    crmStageAt: null,
    crmStageBy: null,
    crmStageByName: null,
    crmAttempts: 0,
    crmNextCallAt: null,
    crmOwnerName: operator?.name || operator?.login || null,
    crmOwnerLogin: operator?.login || null,
    crmHistory: [{
      at: now,
      action: 'create',
      byName: operator?.name || operator?.login || null,
      byLogin: operator?.login || null,
      note: matn(payload.note, 500, 'Izoh'),
      from: null,
      to: 'confirmed',
      attempt: null,
    }],

    note: matn(payload.note, 500, 'Izoh'),
    createdAt: now,
    updatedAt: now,
  };

  // 7. Yozish — raqam to'qnashsa qaytadan urinadi.
  const O = await ordersCol();
  let saqlangan = null;
  for (let urinish = 0; urinish < 5 && !saqlangan; urinish += 1) {
    doc.orderNumber = raqamYasa();
    try {
      /* eslint-disable-next-line no-await-in-loop */
      const r = await O.insertOne({ ...doc });
      saqlangan = { ...doc, _id: r.insertedId };
    } catch (e) {
      // 11000 — takrorlanuvchi kalit. 31 belgidan 8 tasi tanlanadi,
      // ya'ni to'qnashuv deyarli imkonsiz; baribir jim o'tkazib
      // yuborilmaydi, chunki bazada indeks bor-yo'qligiga bog'liq.
      if (e?.code !== 11000) {
        await qoldiqQaytar(kamaytirilgan, now);
        if (promoYondi) {
          const PC = await promocodesCol();
          await PC.updateOne({ _id: promoCodeId }, { $pull: { usedBy: userId } });
        }
        throw e;
      }
    }
  }

  if (!saqlangan) {
    await qoldiqQaytar(kamaytirilgan, now);
    if (promoYondi) {
      const PC = await promocodesCol();
      await PC.updateOne({ _id: promoCodeId }, { $pull: { usedBy: userId } });
    }
    throw new ApiError(500, 'Buyurtma raqami yasalmadi — qaytadan urinib ko‘ring');
  }

  // 8. Mijozga bildirishnoma.
  //
  // Buyurtma ALLAQACHON yozilgan, shuning uchun xabar yiqilsa butun
  // amal bekor qilinmaydi: mahsulot band qilingan, buyurtma haqiqiy —
  // faqat mijozning ilovasida qalqib chiquvchi xabar bo'lmaydi.
  // `createdNotifiedAt` shu sababli faqat xabar YOZILGANDA to'ldiriladi.
  try {
    const N = await notificationsCol();
    await N.insertOne({
      title: 'Buyurtmangiz qabul qilindi',
      body: `${saqlangan.orderNumber} raqamli buyurtmangiz qabul qilindi. Summa: ${finalAmount.toLocaleString('uz-UZ')} so‘m.`,
      type: 'order',
      isBroadcast: false,
      senderId: null,
      recipientIds: [userId],
      readBy: [],
      hiddenBy: [],
      data: {
        event: 'order_created',
        orderId: String(saqlangan._id),
        orderNumber: saqlangan.orderNumber,
        status: 'collecting',
        finalAmount,
      },
      createdAt: now,
      updatedAt: now,
    });
    await O.updateOne({ _id: saqlangan._id }, { $set: { createdNotifiedAt: new Date() } });
    saqlangan.createdNotifiedAt = new Date();
  } catch (e) {
    console.error(`[new-order] bildirishnoma yozilmadi (${saqlangan.orderNumber}): ${e.message}`);
  }

  return {
    _id: String(saqlangan._id),
    orderNumber: saqlangan.orderNumber,
    finalAmount,
    totalAmount: hisob.totalAmount,
    deliveryFee: hisob.deliveryFee,
    discountAmount,
    customer: {
      _id: String(userId),
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phoneNumber: user.phoneNumber || '',
      yangi: yangiMijoz,
    },
    notified: Boolean(saqlangan.createdNotifiedAt),
  };
}
