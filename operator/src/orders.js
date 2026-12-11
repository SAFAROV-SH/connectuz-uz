/**
 * CRM taxtasi — so'rov, qo'ng'iroq rejasi va holat o'zgarishlari.
 *
 * ── UMUMIY QOIDA: AVVAL O'QIB KEYIN YOZISH YO'Q ──────────────────
 *
 * Taxta umumiy: bir nechta operator bitta navbat ustida ishlaydi. Shuning
 * uchun holatni o'zgartiradigan har bir amal BITTA shartli
 * `findOneAndUpdate` bilan bajariladi. "Avval topamiz, tekshiramiz,
 * keyin yozamiz" ko'rinishidagi kod bu yerda xato bo'lardi: ikki operator
 * bir vaqtda "Tasdiqlash" bosganda ikkalasi ham tekshiruvdan o'tib,
 * ikkalasi ham yozib yuborardi.
 *
 * Shart filtrning ichida turadi. Hujjat kutilgan holatda bo'lmasa, Mongo
 * uni umuman topmaydi va yozuv ketmaydi — ya'ni yutgan bitta bo'ladi,
 * qolganiga aniq xato qaytadi.
 *
 * ── YANGI QIYMAT ESKISIDAN HISOBLANSA — QUVUR (PIPELINE) ─────────
 *
 * "Javob bermadi" amalida yangi bosqich ESKI bosqichdan kelib chiqadi
 * (`callback1` -> `callback2`). Buni oddiy yo'l bilan qilish uchun avval
 * hujjatni o'qish kerak bo'lardi — ya'ni yuqoridagi qoida buzilardi.
 *
 * Shuning uchun bunday amallar `findOneAndUpdate` ga QUVUR bilan
 * beriladi: yangi qiymatlar hujjatning o'zidan, Mongo ichida, bitta
 * atomik amalda hisoblanadi. Ikki operator bir vaqtda bossa, urinishlar
 * soni ikki marta oshadi — lekin hech qachon "yo'qolmaydi" va bosqich
 * ikkalasida ham bir xil bo'ladi.
 */
import { ObjectId } from 'mongodb';
import { CONFIG } from './config.js';
import {
  ordersCol, productsCol, promocodesCol, notificationsCol,
} from './mongo.js';

// ── Xatolar ──────────────────────────────────────────────────────
/**
 * Xato matni foydalanuvchiga ko'rinadi, shuning uchun u o'zbekcha va NIMA
 * QILISH KERAKLIGINI aytadi. "Bad request" operatorga hech narsa demaydi.
 */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const bad = (m) => new ApiError(400, m);

/** Yaroqsiz id bilan so'rov bazagacha bormasin — `ObjectId` o'zi otiladi. */
function toId(value, nom = 'id') {
  if (!ObjectId.isValid(String(value))) {
    throw bad(`Yaroqsiz ${nom} — havolani tekshiring`);
  }
  return new ObjectId(String(value));
}

// ── Qo'ng'iroq rejasi ────────────────────────────────────────────
/**
 * NECHTA URINISH VA ULAR ORASIDA QANCHA VAQT.
 *
 * Reja foydalanuvchi bergan tartibda: mijoz javob bermasa 1 soatdan
 * keyin qayta qo'ng'iroq, undan keyin 24 soatdan keyin uchinchisi,
 * uchinchisida ham javob bo'lmasa buyurtma bekor qilinadi.
 *
 * ── NEGA REJA SERVERDA ───────────────────────────────────────────
 *
 * Keyingi qo'ng'iroq vaqtini brauzer hisoblasa, ikki operatorning
 * soati bir-biridan farq qilgani uchun kartadagi vaqt ham turlicha
 * chiqardi. Bu yerda esa u bir marta yoziladi va hammaga bir xil
 * ko'rinadi.
 */
export const CALLBACK_PLAN = [
  { stage: 'callback1', attempt: 1, afterMs: 1 * 60 * 60 * 1000 },
  { stage: 'callback2', attempt: 2, afterMs: 24 * 60 * 60 * 1000 },
  // Uchinchi bosqichda keyingi qo'ng'iroq YO'Q: bu oxirgi urinish edi.
  // Karta shu yerda operatorning bekor qilishini kutib turadi.
  { stage: 'callback3', attempt: 3, afterMs: null },
];

export const CRM_STAGES = CALLBACK_PLAN.map((p) => p.stage);
export const MAX_ATTEMPTS = CALLBACK_PLAN.length;

/** Bosqich -> reja qatori. */
const PLAN_BY_STAGE = Object.fromEntries(CALLBACK_PLAN.map((p) => [p.stage, p]));

/**
 * Uchinchi urinishdan keyin taklif qilinadigan bekor qilish sababi.
 *
 * Matn SERVERDA turadi: u mijozning bildirishnomasiga va hisobotga
 * tushadi, ya'ni har operator o'zicha yozsa hisobotda bir xil holat
 * bir nechta turlicha sabab bo'lib ko'rinardi.
 */
export const NO_ANSWER_REASON = '3 marta qo‘ng‘iroq qilindi — javob bo‘lmadi';

// ── Harakatlar tarixi ────────────────────────────────────────────
/**
 * TARIX BUYURTMA HUJJATINING ICHIDA SAQLANADI.
 *
 * Alohida kolleksiya ham mumkin edi, lekin u ikkita narsani buzardi:
 *
 *   · holat o'zgarishi va tarix yozuvi IKKITA amal bo'lib qolardi —
 *     ikkinchisi yiqilsa, kim o'zgartirgani yo'qolardi;
 *   · taxta so'rovi har karta uchun qo'shimcha bog'lanish talab qilardi.
 *
 * Massiv cheksiz o'smasin: oxirgi 50 ta yozuv qoldiriladi. Bitta
 * buyurtmada bundan ko'p harakat bo'lishi amalda uchramaydi (uchta
 * qo'ng'iroq + tasdiq/bekor), ya'ni bu to'siq faqat nosozlikdan
 * saqlaydi.
 */
const TARIX_CHEGARASI = 50;

/**
 * Tarix yozuvi.
 *
 * Operator nomi va izohi — FOYDALANUVCHI matni. Quvur ichida u
 * `$literal` bilan o'raladi: `$` bilan boshlanadigan matn aks holda
 * maydon havolasi deb o'qilardi.
 */
const tarixYozuvi = ({ at, action, operator, note, from, to, attempt }) => ({
  at,
  action,
  byName: { $literal: operator?.name || operator?.login || null },
  byLogin: { $literal: operator?.login || null },
  note: { $literal: (note ?? null) },
  from: from ?? null,
  to: to ?? null,
  attempt: attempt ?? null,
});

/** Tarixga bitta yozuv qo'shadigan quvur bosqichi. */
const tarixgaQosh = (yozuv) => ({
  crmHistory: {
    $slice: [
      { $concatArrays: [{ $ifNull: ['$crmHistory', []] }, [yozuv]] },
      -TARIX_CHEGARASI,
    ],
  },
});

/** Mas'ul operator — BIRINCHI tegingan kishi, keyin o'zgarmaydi. */
const masul = (operator) => ({
  crmOwnerName: { $ifNull: ['$crmOwnerName', { $literal: operator?.name || operator?.login || null }] },
  crmOwnerLogin: { $ifNull: ['$crmOwnerLogin', { $literal: operator?.login || null }] },
});

/** Izoh — bo'sh bo'lsa `null`, juda uzun bo'lsa xato. */
function izoh(value) {
  const v = String(value ?? '').trim();
  if (!v) return null;
  if (v.length > 500) throw bad('Izoh juda uzun — 500 belgidan oshmasin');
  return v;
}

// ── Sana oralig'i ────────────────────────────────────────────────
/**
 * `from` / `to` ni tekshiradi.
 *
 * Yaroqsiz sanani JIM YUTMASLIK muhim: `new Date('shalag')` → Invalid Date,
 * u esa filtrga tushganda so'rov jimgina BO'SH natija qaytaradi. Operator
 * "buyurtma yo'q" deb o'ylaydi, aslida esa filtr buzilgan. Shuning uchun
 * bu yerda aniq xato tashlanadi.
 */
function parseRange(from, to) {
  if (!from && !to) return null;

  const f = from ? new Date(String(from)) : null;
  const t = to ? new Date(String(to)) : null;

  if (f && Number.isNaN(f.getTime())) throw bad('Boshlanish sanasi yaroqsiz — sanani qaytadan tanlang');
  if (t && Number.isNaN(t.getTime())) throw bad('Tugash sanasi yaroqsiz — sanani qaytadan tanlang');
  if (f && t && f > t) throw bad('Boshlanish sanasi tugash sanasidan keyin — oraliqni almashtiring');

  return { from: f, to: t };
}

// ── Taxta so'rovi ────────────────────────────────────────────────
/**
 * To'lov kutilayotgan buyurtma taxtada UMUMAN ko'rinmasligi kerak.
 *
 * Click tanlangan, lekin pul kelmagan buyurtma — hali buyurtma emas,
 * tashlab ketilgan savat. Operator unga qo'ng'iroq qilsa, mijoz hali
 * to'lamaganini eslatib, aksincha voz kechishga undardi.
 */
const TOLOV_KUTILMAYDI = { $nor: [{ paymentMethod: 'click', paymentStatus: 'unpaid' }] };

/** Qo'ng'iroq navbati — chapdagi to'rtta ustun. */
const NAVBAT = { confirmationStatus: 'pending', status: 'collecting' };

/**
 * Taxtaning oltala ustuni uchun filtr.
 *
 * ── SANA FILTRI NAVBATGA QO'LLANMAYDI ────────────────────────────
 *
 * Oraliq FAQAT yakuniy ustunlarga (Tasdiqlandi / Bekor qilindi)
 * tegishli. Qo'ng'iroq navbati esa undan OZOD: tasdiqlanmagan buyurtma
 * qancha eski bo'lsa ham navbatda turishi kerak.
 *
 * Ilgari oraliq oltala ustunga ham qo'llanardi va bu qo'ng'iroq rejasini
 * buzardi: "Qayta aloqa (2)" dagi karta keyingi qo'ng'iroqni 24 soat
 * kutadi, sukutdagi filtr esa 3 kunlik — ya'ni uzoq javob bermagan
 * mijoz taxtadan jimgina tushib qolardi va unga hech kim qo'ng'iroq
 * qilmasdi.
 *
 * ── NEGA YAKUNIY USTUNLAR HAM SHU YERDA ──────────────────────────
 *
 * Tasdiqlangan buyurtma `pending` ro'yxatidan chiqib ketadi. Agar
 * "Tasdiqlandi" ustuni faqat brauzerdagi lokal nusxadan qurilsa,
 * tasdiqlagan operator kartani ko'rardi, qolganlarida esa u shunchaki
 * g'oyib bo'lardi. Shuning uchun oltala ustun ham BITTA javobdan quriladi.
 */
function buildFilter(range) {
  // Oraliq YARATILGAN vaqtga qo'llanadi, qo'l tegizilgan vaqtga emas:
  // operator "Kecha" deganda kechagi zakazlarni ko'rishni kutadi, kecha
  // qo'l tegizilganini emas.
  if (range) {
    const createdAt = {};
    if (range.from) createdAt.$gte = range.from;
    if (range.to) createdAt.$lte = range.to;

    return {
      ...TOLOV_KUTILMAYDI,
      $or: [
        NAVBAT,
        { confirmationStatus: 'confirmed', createdAt },
        { status: 'canceled', createdAt },
      ],
    };
  }

  // Oraliq berilmagan (sukut) — yakuniy ustunlar so'nggi 24 soatni
  // ko'rsatadi. Aks holda taxta yillar davomida tasdiqlangan minglab
  // karta bilan to'lib ketardi, qo'ng'iroq navbati esa ular orasida
  // ko'rinmay qolardi.
  const cutoff = new Date(Date.now() - CONFIG.crm.finalWindowHours * 3600 * 1000);

  return {
    ...TOLOV_KUTILMAYDI,
    $or: [
      NAVBAT,
      { confirmationStatus: 'confirmed', confirmedAt: { $gte: cutoff } },
      { status: 'canceled', updatedAt: { $gte: cutoff } },
    ],
  };
}

/**
 * Mahsulot hujjatidan faqat KERAKLI maydonlar olinadi.
 *
 * `costPrice` (tannarx) ATAYLAB chiqarilmaydi. U operatorga kerak emas,
 * lekin javob brauzerga ketadi — ya'ni bir marta qo'shib qo'yilsa, do'kon
 * ustamasi mijoz ekranidagi tarmoq so'rovida ochiq turardi.
 */
const MAHSULOT_MAYDONLARI = {
  title: 1,
  images: 1,
  'variants.colorLabel': 1,
  'variants.modelLabel': 1,
  'variants.price': 1,
};

/**
 * Mahsulotning HAMKORLARI (filiallari) — `locations`, bo'lmasa `location`.
 *
 * Bir mahsulot bir nechta hamkor do'konda bo'lishi mumkin. Do'kon backendi
 * `locations` ni yuritadi va asosiy filial unda doim BIRINCHI turadi;
 * maydoni yo'q eski hujjat uchun yagona `location` olinadi.
 */
const HAMKOR_IDLARI = {
  $cond: [
    { $gt: [{ $size: { $ifNull: ['$locations', []] } }, 0] },
    '$locations',
    { $cond: [{ $ifNull: ['$location', false] }, ['$location'], []] },
  ],
};

/** Taxta uchun: mahsulot + hamkorlarining nomi (tasdiqlash oynasi tanlaydi). */
const MAHSULOT_HAMKORLARI_BILAN = [
  { $project: { ...MAHSULOT_MAYDONLARI, hamkorIds: HAMKOR_IDLARI } },
  {
    $lookup: {
      from: 'locations',
      localField: 'hamkorIds',
      foreignField: '_id',
      as: 'hamkorDocs',
      pipeline: [{ $project: { name: 1 } }],
    },
  },
];

/**
 * Qatorga tanlangan hamkorning nomi — alohida, chunki hamkor keyinchalik
 * mahsulotdan olib tashlangan bo'lishi mumkin, nomi esa kartada qolishi kerak.
 */
const MANBA_LOOKUP = {
  $lookup: {
    from: 'locations',
    localField: 'products.sourceLocation',
    foreignField: '_id',
    as: 'sourceDocs',
    pipeline: [{ $project: { name: 1 } }],
  },
};

/**
 * Taxtaning butun ma'lumotini bitta so'rovda qaytaradi.
 *
 * Ustunlar uchun alohida so'rov yozilmagan: oltita so'rov oltita marta
 * indeksni kezardi va ular orasida ma'lumot bir-biriga mos kelmasligi
 * mumkin edi (birinchi so'rovdan keyin karta ko'chirilsa, u ikkita
 * ustunda ham ko'rinardi).
 */
export async function getCrmBoard({ deliveryType, from, to, limit, offset } = {}) {
  const range = parseRange(from, to);
  const filter = buildFilter(range);

  if (deliveryType) {
    const ruxsat = ['tezkor', 'uzpost', 'bts'];
    if (!ruxsat.includes(String(deliveryType))) {
      throw bad(`Yetkazish turi noto'g'ri — ${ruxsat.join(', ')} dan birini tanlang`);
    }
    filter.deliveryType = String(deliveryType);
  }

  // Limitsiz "hammasini qaytarish" ATAYLAB yo'q: chuqur bog'lanish bilan
  // minglab hujjat serverning xotirasini yeb qo'yadi.
  const lim = Math.min(Math.max(Number(limit) || CONFIG.crm.defaultLimit, 1), CONFIG.crm.maxLimit);
  const off = Math.max(Number(offset) || 0, 0);

  const O = await ordersCol();

  // `$facet` — ma'lumot va umumiy son bitta borishda olinadi. Ikkita
  // alohida so'rov bo'lsa, ular orasida yangi buyurtma kelib, `total`
  // sahifalarga mos kelmay qolardi.
  const [page] = await O.aggregate([
    { $match: filter },
    {
      // ── NAVBAT DOIM BIRINCHI ──────────────────────────────────
      //
      // Limit yakuniy ustunlarga ketib qolmasin: tasdiqlangan kartalar
      // navbatdagilardan ko'p bo'lsa, ular limitni to'ldirib, qo'ng'iroq
      // kutayotgan buyurtma javobga UMUMAN tushmasdi. Navbat esa
      // panelning butun ma'nosi — u hech qachon kesilmasligi kerak.
      $addFields: {
        _navbatda: {
          $cond: [
            { $and: [{ $eq: ['$confirmationStatus', 'pending'] }, { $eq: ['$status', 'collecting'] }] },
            1, 0,
          ],
        },
      },
    },
    { $sort: { _navbatda: -1, updatedAt: -1 } },
    {
      $facet: {
        data: [
          { $skip: off },
          { $limit: lim },
          {
            $lookup: {
              from: 'users',
              localField: 'userId',
              foreignField: '_id',
              as: 'user',
              pipeline: [{ $project: { firstName: 1, lastName: 1, phoneNumber: 1 } }],
            },
          },
          // `preserveNullAndEmptyArrays` — bazada o'chirilgan foydalanuvchiga
          // ishora qiladigan buyurtmalar bor (29 ta). Usiz ular javobdan
          // butunlay tushib qolardi, ya'ni operator ularni hech qachon
          // ko'rmasdi.
          { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
          {
            $lookup: {
              from: 'products',
              localField: 'products.productId',
              foreignField: '_id',
              as: 'productDocs',
              pipeline: MAHSULOT_HAMKORLARI_BILAN,
            },
          },
          MANBA_LOOKUP,
        ],
        total: [{ $count: 'n' }],
      },
    },
  ]).toArray();

  const total = page?.total?.[0]?.n || 0;
  const data = (page?.data || []).map(shapeOrder);
  await muvaffaqiyatlilarniQosh(O, data);

  return {
    data,
    meta: { total, limit: lim, offset: off, hasNextPage: off + data.length < total },
  };
}

// ── Mijozning buyurtmalar tarixi ─────────────────────────────────
/**
 * "Muvaffaqiyatli" buyurtma — mijozga YETKAZILGANI.
 *
 * Tasdiqlangani emas: tasdiqlangan buyurtma hali yo'lda qaytib kelishi
 * mumkin. Operator uchun savol "bu mijoz zakazini oladimi" — bunga faqat
 * yetkazilganlar javob beradi.
 */
const MUVAFFAQIYATLI = 'delivered';

/**
 * Taxtadagi har kartaga mijozning muvaffaqiyatli buyurtmalari sonini
 * qo'shadi.
 *
 * ── BITTA QO'SHIMCHA SO'ROV, KARTA BOSHIGA EMAS ──────────────────
 *
 * Taxta so'rovining ichida har karta uchun `$lookup` qilinsa, 100 ta
 * karta 100 marta `orders` ni kezardi. Bu yerda sahifadagi hamma mijoz
 * bitta `$in` bilan bir marta guruhlanadi.
 *
 * Mijozi o'chirilgan buyurtmada (`userId` yo'q) son `null` qoladi —
 * interfeys bu qatorni umuman ko'rsatmaydi, "0 ta" deb yolg'on
 * aytmaydi.
 */
async function muvaffaqiyatlilarniQosh(O, data) {
  const ids = [...new Set(data.map((o) => o.userId).filter(Boolean))].map((id) => new ObjectId(id));
  if (!ids.length) return;

  const rows = await O.aggregate([
    { $match: { userId: { $in: ids }, status: MUVAFFAQIYATLI } },
    { $group: { _id: '$userId', n: { $sum: 1 } } },
  ]).toArray();
  const soni = new Map(rows.map((r) => [String(r._id), r.n]));

  for (const o of data) {
    o.successCount = o.userId ? (soni.get(o.userId) || 0) : null;
  }
}

/**
 * Mijozning barcha buyurtmalari — eng yangisi tepada, bo'lak-bo'lak.
 *
 * Bo'lak kichik (sukut 4 ta): ro'yxat buyurtma oynasining ichida turadi
 * va operatorga odatda oxirgi bir-ikkitasi kerak. Qolgani "Yana" bilan
 * ochiladi.
 *
 * FAQAT O'QIYDI va taxta shartlariga bog'liq emas: tarixda tasdiqlangan,
 * yetkazilgan va bekor qilingan buyurtmalar ham ko'rinishi kerak.
 */
export async function getCustomerOrders(userId, { limit, offset } = {}) {
  const _id = toId(userId, 'mijoz raqami');
  const lim = Math.min(Math.max(Number(limit) || 4, 1), 20);
  const off = Math.max(Number(offset) || 0, 0);

  const O = await ordersCol();
  const [page] = await O.aggregate([
    { $match: { userId: _id } },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        data: [
          { $skip: off },
          { $limit: lim },
          {
            $lookup: {
              from: 'products',
              localField: 'products.productId',
              foreignField: '_id',
              as: 'productDocs',
              pipeline: [{ $project: MAHSULOT_MAYDONLARI }],
            },
          },
        ],
        total: [{ $count: 'n' }],
        success: [{ $match: { status: MUVAFFAQIYATLI } }, { $count: 'n' }],
      },
    },
  ]).toArray();

  const total = page?.total?.[0]?.n || 0;
  const data = (page?.data || []).map((o) => ({
    _id: String(o._id),
    orderNumber: o.orderNumber,
    status: o.status,
    confirmationStatus: o.confirmationStatus,
    deliveryType: o.deliveryType,
    finalAmount: o.finalAmount ?? 0,
    cancelReason: o.cancelReason || null,
    createdAt: o.createdAt,
    products: mahsulotlar(o).map((p) => ({
      title: p.title, image: p.image, count: p.count,
    })),
  }));

  return {
    data,
    meta: {
      total,
      success: page?.success?.[0]?.n || 0,
      limit: lim,
      offset: off,
      hasNextPage: off + data.length < total,
    },
  };
}

/**
 * Hujjatni interfeys kutgan ko'rinishga keltiradi.
 *
 * Mahsulot ma'lumoti `$lookup` dan alohida massiv bo'lib keladi — uni shu
 * yerda qatorlarga biriktiramiz. Buni aggregation ichida `$map` bilan ham
 * qilsa bo'lardi, lekin u yerda kod uch barobar uzun va o'qib
 * bo'lmaydigan bo'lardi; bu yerda esa oddiy `find`.
 */
/**
 * Buyurtma qatorlarini mahsulot hujjati bilan biriktiradi.
 *
 * Ataylab alohida: Pochtalar bo'limi ham xuddi shu ro'yxatni so'raydi
 * (`getOrderItems`). Ikki joyda takrorlansa, variantni topish sharti
 * (rang + model) bittasida tuzatilib, ikkinchisida eskirib qolardi.
 */
function mahsulotlar(o) {
  const byId = new Map((o.productDocs || []).map((p) => [String(p._id), p]));
  const manbaNomi = new Map((o.sourceDocs || []).map((l) => [String(l._id), l.name]));

  return (o.products || []).map((row) => {
    const p = byId.get(String(row.productId));
    const variant = (p?.variants || []).find(
      (v) => (v.colorLabel ?? null) === (row.colorLabel ?? null)
        && (v.modelLabel ?? null) === (row.modelLabel ?? null),
    );
    // `$lookup` massiv tartibini saqlamaydi — asosiy hamkor birinchi
    // turishi uchun `hamkorIds` tartibi bo'yicha qayta teriladi.
    const nomlar = new Map((p?.hamkorDocs || []).map((l) => [String(l._id), l.name]));
    const manba = row.sourceLocation ? String(row.sourceLocation) : null;
    return {
      productId: String(row.productId),
      count: row.count,
      colorLabel: row.colorLabel ?? null,
      modelLabel: row.modelLabel ?? null,
      title: p?.title || 'Mahsulot topilmadi',
      image: p?.images?.[0] || null,
      price: variant?.price ?? null,
      partners: (p?.hamkorIds || []).map((id) => ({
        _id: String(id),
        name: nomlar.get(String(id)) || 'Nomsiz filial',
      })),
      sourceLocation: manba,
      sourceLocationName: manba ? (manbaNomi.get(manba) || nomlar.get(manba) || null) : null,
    };
  });
}

function shapeOrder(o) {
  return {
    _id: String(o._id),
    orderNumber: o.orderNumber,
    status: o.status,
    confirmationStatus: o.confirmationStatus,
    confirmedAt: o.confirmedAt || null,
    confirmedByName: o.confirmedByName || null,
    canceledByName: o.canceledByName || null,
    cancelReason: o.cancelReason || null,

    crmStage: o.crmStage ?? null,
    crmStageAt: o.crmStageAt ?? null,
    crmStageByName: o.crmStageByName ?? null,

    // ── Qo'ng'iroq rejasi ──────────────────────────────────────
    // Maydoni yo'q eski hujjat `0` / `null` deb o'qiladi — migratsiya
    // kerak emas, bunday buyurtma shunchaki "hali qo'ng'iroq
    // qilinmagan" holatida ko'rinadi.
    crmAttempts: o.crmAttempts ?? 0,
    crmNextCallAt: o.crmNextCallAt ?? null,
    crmOwnerName: o.crmOwnerName ?? null,
    crmOwnerLogin: o.crmOwnerLogin ?? null,
    crmHistory: (o.crmHistory || []).map((h) => ({
      at: h.at,
      action: h.action,
      byName: h.byName ?? null,
      note: h.note ?? null,
      from: h.from ?? null,
      to: h.to ?? null,
      attempt: h.attempt ?? null,
    })),

    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    deliveryType: o.deliveryType,

    // Qabul qiluvchi boshqa odam bo'lishi mumkin — interfeys shuni ustun
    // qo'yadi, chunki qo'ng'iroq aynan shu raqamga ketadi.
    recipientName: o.recipientName || null,
    recipientPhone: o.recipientPhone || null,
    userId: o.userId ? String(o.userId) : null,
    user: o.user
      ? {
        firstName: o.user.firstName || '',
        lastName: o.user.lastName || '',
        phoneNumber: o.user.phoneNumber || '',
      }
      : null,

    location: o.location
      ? { lat: o.location.lat ?? null, long: o.location.long ?? null, address: o.location.address || '' }
      : null,
    pickupOffice: o.pickupOffice ? { name: o.pickupOffice.name || '', address: o.pickupOffice.address || '' } : null,
    pickupPoint: o.pickupPoint ? { name: o.pickupPoint.name || '', address: o.pickupPoint.address || '' } : null,

    products: mahsulotlar(o),

    totalAmount: o.totalAmount ?? 0,
    deliveryFee: o.deliveryFee ?? 0,
    discountAmount: o.discountAmount ?? 0,
    finalAmount: o.finalAmount ?? 0,
    promoCode: o.promoCode || null,
    note: o.note || null,
    shipmentBarcode: o.shipmentBarcode || null,
    // Buyurtma jismonan harakatdami — yakuniy ustundan qaytarish shunga
    // bog'liq (`HARAKATSIZ`). Interfeys ko'chirish nishonlarini shundan
    // hisoblaydi, server esa baribir o'zi tekshiradi.
    harakatda: Boolean(o.externalShipmentId || o.shipmentBarcode || o.courierId
      || (Array.isArray(o.collectedLocations) && o.collectedLocations.length)),

    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

/**
 * Bitta buyurtmaning TARKIBI — Pochtalar bo'limi uchun.
 *
 * ── NEGA KERAK ─────────────────────────────────────────────
 *
 * Kuzatuv API'si jo'natmaning holatini beradi, mijoz NIMA buyurtma
 * qilganini emas: javobidagi `order` obyektida faqat summa, to'lov turi
 * va sanalar bor (tekshirildi). Operator esa "bo'limga borib oling" deb
 * qo'ng'iroq qilayotganda mijoz aynan nimani kutayotganini aytishi
 * kerak — aks holda u CRM bo'limiga o'tib, buyurtmani qidirib topishi
 * kerak bo'lardi.
 *
 * Shuning uchun tarkib O'Z bazamizdan o'qiladi: `orderId` ni gateway
 * javobining o'zi beradi va u shu Mongo'dagi `orders._id`.
 *
 * ── FAQAT O'QIYDI, TAXTA SHARTLARIGA BOG'LIQ EMAS ─────────────
 *
 * `navbatShart` bu yerda ishlatilmaydi: jo'natmasi ochilgan buyurtma
 * allaqachon tasdiqlangan va yig'ishga ketgan, ya'ni o'sha shart
 * hech bir qatorga mos kelmasdi.
 */
export async function getOrderItems(orderId) {
  const _id = toId(orderId, 'buyurtma raqami');
  const O = await ordersCol();

  const [doc] = await O.aggregate([
    { $match: { _id } },
    { $limit: 1 },
    {
      $lookup: {
        from: 'products',
        localField: 'products.productId',
        foreignField: '_id',
        as: 'productDocs',
        pipeline: [{ $project: MAHSULOT_MAYDONLARI }],
      },
    },
  ]).toArray();

  // Panel sinov bazasida ishlayotgan bo'lsa, gateway bergan `orderId`
  // bu yerda umuman bo'lmaydi. Xato aniq bo'lsin: interfeys uni
  // "tarkib yo'q" deb jimgina ko'rsatmasin.
  if (!doc) throw new ApiError(404, 'Buyurtma bu bazada topilmadi');

  return {
    _id: String(doc._id),
    orderNumber: doc.orderNumber || null,
    products: mahsulotlar(doc),
    totalAmount: doc.totalAmount ?? 0,
    deliveryFee: doc.deliveryFee ?? 0,
    discountAmount: doc.discountAmount ?? 0,
    finalAmount: doc.finalAmount ?? 0,
    promoCode: doc.promoCode || null,
    note: doc.note || null,
    createdAt: doc.createdAt || null,
  };
}

// ── Navbatdagi kartaga tegadigan amallarning umumiy sharti ───────
/**
 * Faqat qo'ng'iroq kutayotgan buyurtmaga tegish mumkin.
 *
 * Ansiz allaqachon tasdiqlangan yoki bekor qilingan buyurtmaga CRM
 * bosqichi yozilib qolardi: karta yakuniy ustunda turgani holda "Qayta
 * aloqa (2)" bosqichiga ega bo'lardi va hisobot buzilardi.
 */
const navbatShart = (_id) => ({ _id, ...NAVBAT, ...TOLOV_KUTILMAYDI });

const NAVBAT_XATOSI = 'Buyurtmani boshqa operator allaqachon tasdiqlagan yoki bekor qilgan';

// ── "Javob bermadi" — rejadagi keyingi urinish ───────────────────
/**
 * Mijoz telefonni ko'tarmadi: urinishlar soni oshadi, karta keyingi
 * "Qayta aloqa" ustuniga o'tadi va keyingi qo'ng'iroq vaqti belgilanadi.
 *
 * ── HAMMASI BITTA ATOMIK AMALDA ──────────────────────────────────
 *
 * Yangi bosqich eskisidan hisoblanadi, shuning uchun quvur ishlatilgan
 * (fayl boshidagi izohga qarang). Quvurning bosqichlari KETMA-KET
 * bajariladi: ikkinchi bosqich birinchisi yozgan `crmAttempts` ni
 * allaqachon ko'radi, uchinchisi esa ikkinchisi yozgan `crmStage` ni.
 *
 * ── UCHINCHI URINISHDA BEKOR QILINMAYDI ──────────────────────────
 *
 * Karta "Qayta aloqa (3)" da qoladi va operatorning tasdig'ini kutadi.
 * Avtomatik bekor qilish ATAYLAB yo'q: bekor qilish ombor qoldig'ini
 * qaytaradi, promokodni tiklaydi va mijozga bildirishnoma yuboradi —
 * ya'ni orqaga qaytarib bo'lmaydigan amal. Tasodifan ikki marta bosilgan
 * tugma tufayli mijozga "buyurtmangiz bekor qilindi" degan xabar ketib
 * qolmasin.
 */
export async function noAnswer(orderId, operator, note) {
  const _id = toId(orderId, 'buyurtma raqami');
  const izohMatni = izoh(note);
  const now = new Date();
  const O = await ordersCol();

  // Reja quvurdagi `$switch` uchun tayyorlanadi: urinish -> bosqich va
  // urinish -> keyingi qo'ng'iroq vaqti. Reja o'zgarsa (masalan 4-urinish
  // qo'shilsa) faqat `CALLBACK_PLAN` tahrirlanadi, quvur o'zgarmaydi.
  const bosqichShoxlari = CALLBACK_PLAN.map((p) => ({
    case: { $eq: ['$crmAttempts', p.attempt] },
    then: p.stage,
  }));
  const vaqtShoxlari = CALLBACK_PLAN.map((p) => ({
    case: { $eq: ['$crmAttempts', p.attempt] },
    then: p.afterMs == null ? null : new Date(now.getTime() + p.afterMs),
  }));

  /**
   * Bosqichga MOS keladigan urinish soni.
   *
   * ── NEGA KERAK: ESKI KARTALAR ────────────────────────────────
   *
   * Reja joriy qilinishidan oldin ko'chirilgan kartada `crmStage`
   * ("callback1") bor, lekin `crmAttempts` yo'q. Faqat `crmAttempts` ga
   * qaralsa, bunday kartada "Javob bermadi" bosilganda sanoq 0 dan 1 ga
   * o'sardi va karta o'zi turgan ustunda QOLIB ketardi — operator esa
   * uning keyingisiga o'tishini kutardi.
   *
   * Shuning uchun boshlang'ich nuqta sifatida ikkalasining KATTASI
   * olinadi: karta qaysi ustunda tursa, urinish hech bo'lmaganda
   * shuncha bo'lgan.
   */
  const bosqichUrinishi = {
    $switch: {
      branches: CALLBACK_PLAN.map((p) => ({ case: { $eq: ['$crmStage', p.stage] }, then: p.attempt })),
      default: 0,
    },
  };

  const doc = await O.findOneAndUpdate(
    navbatShart(_id),
    [
      // 1. Urinishlar soni. `$min` — rejadagi oxirgi urinishdan oshmaydi:
      //    "Qayta aloqa (3)" dagi kartada tugma baribir bosilishi mumkin
      //    va u holda sanoq 4, 5, 6 bo'lib ketardi.
      {
        $set: {
          crmAttempts: {
            $min: [
              { $add: [{ $max: [{ $ifNull: ['$crmAttempts', 0] }, bosqichUrinishi] }, 1] },
              MAX_ATTEMPTS,
            ],
          },
        },
      },
      // 2. Bosqich va keyingi qo'ng'iroq — YANGI urinish soniga qarab.
      {
        $set: {
          crmStage: { $switch: { branches: bosqichShoxlari, default: CALLBACK_PLAN.at(-1).stage } },
          crmNextCallAt: { $switch: { branches: vaqtShoxlari, default: null } },
          crmStageAt: now,
          // `crmStageBy` sxemada `users._id` ga ishora qiladi, lekin
          // panelga kirish `vazifa` tizimi orqali — u yerdagi hisob Mongo
          // foydalanuvchisi EMAS. Yolg'on ObjectId yozgandan ko'ra `null`
          // qoldirib, kim ekanini matn maydonida saqlaymiz.
          crmStageBy: null,
          crmStageByName: { $literal: operator?.name || operator?.login || null },
          ...masul(operator),
          updatedAt: now,
        },
      },
      // 3. Tarix — ikkinchi bosqich yozgan bosqich va urinish soni bilan.
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now,
          action: 'no_answer',
          operator,
          note: izohMatni,
          to: '$crmStage',
          attempt: '$crmAttempts',
        })),
      },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) throw new ApiError(409, `Urinish yozilmadi — ${NAVBAT_XATOSI}`);
  return doc;
}

// ── Bosqichni qo'lda ko'chirish ──────────────────────────────────
/**
 * Kartani "qayta aloqa" ustunlari orasida ko'chiradi.
 *
 * Bu — rejadan CHETGA CHIQISH yo'li: operator mijoz bilan gaplashgan
 * bo'lishi va kartani o'zi kerakli ustunga qo'yishi mumkin. Shuning
 * uchun bu yerda urinishlar soni OSHMAYDI, balki ustunga TENGLASHADI:
 * aks holda "Qayta aloqa (2)" da turgan kartada "1-urinish" deb yozilib,
 * ikkalasi bir-biriga zid ko'rinardi.
 *
 * `null` — kartani "Yangi buyurtma" ustuniga qaytaradi va rejani
 * butunlay tozalaydi (aks holda karta yangi ustunda tursa-da, pastida
 * eski "Ko'chirildi" vaqti va keyingi qo'ng'iroq qolib ketardi).
 */
export async function setCrmStage(orderId, stage, operator, note) {
  if (stage !== null && !CRM_STAGES.includes(stage)) {
    throw bad(`Bosqich noto'g'ri — ${CRM_STAGES.join(', ')} yoki bo'sh bo'lishi kerak`);
  }

  const _id = toId(orderId, 'buyurtma raqami');
  const izohMatni = izoh(note);
  const now = new Date();
  const reja = stage === null ? null : PLAN_BY_STAGE[stage];
  const O = await ordersCol();

  const doc = await O.findOneAndUpdate(
    navbatShart(_id),
    [
      {
        $set: {
          crmStage: stage,
          crmStageAt: stage === null ? null : now,
          crmStageBy: null,
          crmStageByName: stage === null
            ? null
            : { $literal: operator?.name || operator?.login || null },
          crmAttempts: reja ? reja.attempt : 0,
          crmNextCallAt: reja?.afterMs == null ? null : new Date(now.getTime() + reja.afterMs),
          ...masul(operator),
          updatedAt: now,
        },
      },
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now,
          action: 'stage',
          operator,
          note: izohMatni,
          to: stage,
          attempt: reja ? reja.attempt : 0,
        })),
      },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) throw new ApiError(409, `Bosqichni o‘zgartirib bo‘lmadi — ${NAVBAT_XATOSI}`);
  return doc;
}

// ── Izoh ─────────────────────────────────────────────────────────
/**
 * Holatni o'zgartirmasdan tarixga izoh qo'shadi.
 *
 * Kerak, chunki qo'ng'iroqning natijasi doim "javob berdi / bermadi"
 * bo'lmaydi: "mijoz kechqurun qayta qo'ng'iroq qilishni so'radi" degan
 * ma'lumot keyingi operatorga kerak, lekin u kartani hech qayerga
 * ko'chirmaydi.
 */
export async function addNote(orderId, note, operator) {
  const izohMatni = izoh(note);
  if (!izohMatni) throw bad('Izoh bo‘sh — nima yozmoqchi ekaningizni kiriting');

  const _id = toId(orderId, 'buyurtma raqami');
  const now = new Date();
  const O = await ordersCol();

  // Izoh yakuniy ustundagi kartaga ham yozilaveradi: "nega bekor
  // qilindi" degan savolga javob aynan shu yerda qoladi. Shuning uchun
  // bu yerda `navbatShart` emas, faqat `_id` tekshiriladi.
  const doc = await O.findOneAndUpdate(
    { _id },
    [
      { $set: { ...masul(operator), updatedAt: now } },
      { $set: tarixgaQosh(tarixYozuvi({ at: now, action: 'note', operator, note: izohMatni })) },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) throw new ApiError(404, 'Buyurtma topilmadi — ro‘yxatni yangilang');
  return doc;
}

// ── Tasdiqlash ───────────────────────────────────────────────────
/**
 * Buyurtmani tasdiqlaydi — shundan keyin u yig'ish oqimiga tushadi.
 *
 * `crmStage` va `crmAttempts` ATAYLAB tozalanmaydi: karta baribir
 * "Tasdiqlandi" ustuniga o'tadi (ustun `confirmationStatus` dan
 * hisoblanadi), saqlangan bosqich esa "bu mijozni tasdiqlashga nechta
 * qo'ng'iroq ketgan" degan ma'lumotni yo'qotmaydi.
 *
 * `crmNextCallAt` esa tozalanadi: buyurtma tasdiqlangach qo'ng'iroq
 * kutmayapti, eski vaqt qolsa hisobotda "kechikkan qo'ng'iroq" bo'lib
 * sanalardi.
 *
 * Ombor qoldig'iga TEGMAYDI: qoldiq buyurtma yaratilganda kamaytirilgan,
 * tasdiqlash uni qayta kamaytirsa ikki baravar yechilardi.
 *
 * ── HAMKOR TANLOVI (`sources`) ───────────────────────────────────
 *
 * `sources[i]` — `products[i]` qaysi hamkordan olinishi (location id).
 * Kuryer panelidagi tasdiqlash bilan bir xil: tanlov `products[].sourceLocation`
 * ga yoziladi va kuryerning "Yig'ib olish" ro'yxati shunga qarab guruhlaydi.
 * Yagona hamkorli qator o'zi to'ldiriladi, bir nechta hamkorlisi tanlanmasa
 * rad etiladi.
 */
export async function confirmOrder(orderId, operator, note, sources) {
  const _id = toId(orderId, 'buyurtma raqami');
  const izohMatni = izoh(note);
  const now = new Date();
  const O = await ordersCol();

  const order = await O.findOne(navbatShart(_id), { projection: { products: 1 } });
  if (!order) throw new ApiError(409, `Tasdiqlab bo‘lmadi — ${NAVBAT_XATOSI}`);
  const yangiQatorlar = await manbalarniQoy(order.products || [], sources);

  // Tarkib o'qilgandan beri o'zgarmagan bo'lsin — tanlov aynan shu
  // qatorlarga tegishli (`products` to'liq tengligi bilan tekshiriladi).
  const doc = await O.findOneAndUpdate(
    { ...navbatShart(_id), products: order.products },
    [
      {
        $set: {
          products: { $literal: yangiQatorlar },
          confirmationStatus: 'confirmed',
          confirmedAt: now,
          confirmedBy: null,                       // sabab `noAnswer` dagidek
          confirmedByName: { $literal: operator?.name || operator?.login || null },
          crmNextCallAt: null,
          ...masul(operator),
          updatedAt: now,
        },
      },
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now, action: 'confirm', operator, note: izohMatni, to: 'confirmed',
        })),
      },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) throw new ApiError(409, `Tasdiqlab bo‘lmadi — ${NAVBAT_XATOSI} yoki tarkibi o‘zgargan`);
  return doc;
}

/** Mahsulot hujjatidagi hamkorlar — `HAMKOR_IDLARI` ning JS dagi nusxasi. */
const hamkorlari = (p) => (p?.locations?.length ? p.locations : p?.location ? [p.location] : [])
  .map(String);

/** Qatorlarning mahsulot hujjatlari (nom va hamkorlar). */
async function qatorMahsulotlari(rows) {
  const P = await productsCol();
  const docs = await P.find(
    { _id: { $in: rows.map((r) => r.productId).filter(Boolean) } },
    { projection: { title: 1, location: 1, locations: 1 } },
  ).toArray();
  return new Map(docs.map((p) => [String(p._id), p]));
}

const qatorNomi = (row, p) => {
  const variant = [row.colorLabel, row.modelLabel].filter(Boolean).join(', ');
  return `${p?.title || 'mahsulot'}${variant ? ` (${variant})` : ''}`;
};

/** `sources` ni tekshirib, har qatorga `sourceLocation` qo'yadi. */
async function manbalarniQoy(rows, sources) {
  if (sources != null && (!Array.isArray(sources) || sources.length !== rows.length)) {
    throw bad('Hamkor tanlovi buyurtma tarkibiga mos emas — oynani yangilab qayta urining');
  }
  const byId = await qatorMahsulotlari(rows);

  return rows.map((row, i) => {
    const p = byId.get(String(row.productId));
    const ids = hamkorlari(p);
    let manba = sources?.[i] == null || sources[i] === '' ? null : String(sources[i]);

    if (manba && !ids.includes(manba)) {
      throw bad(`«${qatorNomi(row, p)}» uchun tanlangan hamkor bu mahsulotga biriktirilmagan — oynani yangilang`);
    }
    if (!manba && ids.length === 1) [manba] = ids;
    if (!manba && ids.length > 1) {
      throw bad(`«${qatorNomi(row, p)}» qaysi hamkordan olinishini tanlang`);
    }

    // Hamkori yo'q qatorda maydon umuman yozilmaydi — do'kon backendi
    // bunday qatorni avvalgidek asosiy filial bo'yicha yig'adi.
    const { sourceLocation: _eski, ...qolgan } = row;
    return manba ? { ...qolgan, sourceLocation: new ObjectId(manba) } : qolgan;
  });
}

// ── Mahsulot tugagan ─────────────────────────────────────────────
/**
 * Tasdiqlash oynasida mahsulot hech bir hamkorda yo'q deb belgilandi.
 *
 * Kuryer panelidagi "Tugagan" bilan bir xil natija:
 *   1. buyurtma "Mahsulot tugagan: …" sababi bilan bekor qilinadi;
 *   2. qolgan qatorlarning qoldig'i qaytadi, promokod tiklanadi,
 *      mijozga bildirishnoma ketadi (`cancelOrder` dagidek);
 *   3. tugagan variantning qoldig'i 0 qilinadi — ilovada "tugagan"
 *      ko'rinadi va boshqa mijoz uni buyurtma qila olmaydi.
 *
 * `rows` — tugagan qatorlarning `products` dagi o'rni.
 */
export async function outOfStockOrder(orderId, rows, operator) {
  const _id = toId(orderId, 'buyurtma raqami');
  const now = new Date();
  const O = await ordersCol();

  const order = await O.findOne(navbatShart(_id), { projection: { products: 1 } });
  if (!order) throw new ApiError(409, `Bekor qilib bo‘lmadi — ${NAVBAT_XATOSI}`);

  const qatorlar = order.products || [];
  const tugagan = [...new Set(Array.isArray(rows) ? rows : [])];
  if (!tugagan.length || tugagan.some((i) => !Number.isInteger(i) || i < 0 || i >= qatorlar.length)) {
    throw bad('Qaysi mahsulot tugaganini tanlang');
  }

  const byId = await qatorMahsulotlari(qatorlar);
  const sabab = `Mahsulot tugagan: ${tugagan.map((i) => qatorNomi(qatorlar[i], byId.get(String(qatorlar[i].productId)))).join('; ')}`
    .slice(0, 500);

  const doc = await O.findOneAndUpdate(
    { ...navbatShart(_id), products: order.products },
    [
      {
        $set: {
          status: 'canceled',
          cancelReason: { $literal: sabab },
          canceledByName: { $literal: operator?.name || operator?.login || null },
          crmNextCallAt: null,
          ...masul(operator),
          updatedAt: now,
        },
      },
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now, action: 'cancel', operator, note: sabab, to: 'canceled',
        })),
      },
    ],
    { returnDocument: 'after' },
  );
  if (!doc) throw new ApiError(409, `Bekor qilib bo‘lmadi — ${NAVBAT_XATOSI} yoki tarkibi o‘zgargan`);

  // `cancelOrder` dagi tartib: holat yozilgandan keyin, har biri alohida.
  // Tugagan qatorning qoldig'i qaytarilmaydi — u baribir 0 qilinadi.
  const qaytadigan = qatorlar.filter((_, i) => !tugagan.includes(i));
  await restoreStock({ products: qaytadigan }).catch((e) => console.error(`[tugagan] qoldiq qaytmadi: ${e.message}`));
  await qoldiqniNolla(tugagan.map((i) => qatorlar[i]), now)
    .catch((e) => console.error(`[tugagan] ⚠️ qoldiq 0 qilinmadi: ${e.message}`));
  await restorePromo(doc).catch((e) => console.error(`[tugagan] promokod qaytmadi: ${e.message}`));
  await notifyCanceled(doc, sabab).catch((e) => console.error(`[tugagan] bildirishnoma yozilmadi: ${e.message}`));

  console.log(`[tugagan] ${doc.orderNumber} bekor qilindi — ${sabab} · ${operator?.name || operator?.login}`);
  return doc;
}

/** Variant qoldig'ini 0 qiladi (rang + model juftligi bo'yicha, `restoreStock` dagidek). */
async function qoldiqniNolla(rows, now) {
  const P = await productsCol();
  for (const row of rows) {
    if (!row?.productId) continue;
    await P.updateOne(
      { _id: row.productId },
      { $set: { 'variants.$[v].stock': 0, updatedAt: now } },
      { arrayFilters: [{ 'v.colorLabel': row.colorLabel ?? null, 'v.modelLabel': row.modelLabel ?? null }] },
    );
  }
}

// ── Bekor qilish ─────────────────────────────────────────────────
/**
 * Buyurtmani bekor qiladi: holatni yozadi, ombor qoldig'ini va promokodni
 * qaytaradi, mijozga bildirishnoma qo'yadi.
 *
 * ── TARTIB MUHIM ─────────────────────────────────────────────────
 *
 * Avval HOLAT o'zgaradi (shartli, atomik), keyin qoldiq qaytariladi.
 * Teskari tartibda ikki operator bir vaqtda bekor qilganda qoldiq IKKI
 * MARTA qaytarilardi: ikkalasi ham qoldiqni oshirib, keyin biri holat
 * o'zgarishida yutqazardi. Bu yerda esa qoldiqqa faqat YUTGAN so'rov
 * tegadi.
 */
export async function cancelOrder(orderId, cancelReason, operator) {
  const sabab = String(cancelReason || '').trim();
  if (!sabab) {
    throw bad('Bekor qilish sababini yozing — usiz buyurtma bekor qilinmaydi');
  }
  if (sabab.length > 500) throw bad('Sabab juda uzun — 500 belgidan oshmasin');

  const _id = toId(orderId, 'buyurtma raqami');
  const now = new Date();
  const O = await ordersCol();

  // Shart: hali bekor qilinmagan bo'lsin. Yetkazilgan buyurtmani bekor
  // qilish ham ma'nosiz, shuning uchun u ham chiqarib tashlanadi.
  const doc = await O.findOneAndUpdate(
    { _id, status: { $nin: ['canceled', 'delivered'] } },
    [
      {
        $set: {
          status: 'canceled',
          cancelReason: { $literal: sabab },
          canceledByName: { $literal: operator?.name || operator?.login || null },
          crmNextCallAt: null,
          ...masul(operator),
          updatedAt: now,
        },
      },
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now, action: 'cancel', operator, note: sabab, to: 'canceled',
        })),
      },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) {
    throw new ApiError(409,
      'Bekor qilib bo‘lmadi — buyurtma allaqachon bekor qilingan yoki yetkazilgan');
  }

  // Quyidagilar asosiy amaldan KEYIN va alohida: biri yiqilsa ham
  // buyurtma bekor qilingan bo'lib qoladi. Aks holda operator "xato" deb
  // qayta bosardi va qoldiq ikki marta qaytarilardi.
  await restoreStock(doc).catch((e) => console.error(`[cancel] qoldiq qaytmadi: ${e.message}`));
  await restorePromo(doc).catch((e) => console.error(`[cancel] promokod qaytmadi: ${e.message}`));
  await notifyCanceled(doc, sabab).catch((e) => console.error(`[cancel] bildirishnoma yozilmadi: ${e.message}`));

  return doc;
}

// ── Yakuniy ustundan qaytarish ───────────────────────────────────
/**
 * Jo'natma ochilmagan va yig'ish boshlanmagan buyurtma sharti.
 *
 * Ikkala qaytarish amali ham faqat shunday buyurtmaga ruxsat etiladi:
 * jo'natmasi ochilgan (shtrix-kod bor) yoki yig'ilishi boshlangan
 * buyurtma jismonan harakatda — uni qo'ng'iroq navbatiga qaytarish
 * ombor va tashuvchi bilan ziddiyat tug'dirardi. Bunday buyurtmani
 * faqat bekor qilish mumkin.
 */
const HARAKATSIZ = {
  externalShipmentId: { $in: [null, ''] },
  shipmentBarcode: { $in: [null, ''] },
  courierId: null,
  $or: [{ collectedLocations: { $exists: false } }, { collectedLocations: { $size: 0 } }],
};

/** Qaytariladigan nishon: navbat ustunlaridan biri (`null` — "Yangi"). */
function navbatBosqichi(stage) {
  if (stage !== null && !CRM_STAGES.includes(stage)) {
    throw bad(`Bosqich noto'g'ri — ${CRM_STAGES.join(', ')} yoki bo'sh bo'lishi kerak`);
  }
  return stage === null ? null : PLAN_BY_STAGE[stage];
}

/** Navbat bosqichining maydonlari — `setCrmStage` dagi bilan bir xil. */
const bosqichMaydonlari = (stage, reja, operator, now) => ({
  crmStage: stage,
  crmStageAt: stage === null ? null : now,
  crmStageBy: null,
  crmStageByName: stage === null ? null : { $literal: operator?.name || operator?.login || null },
  crmAttempts: reja ? reja.attempt : 0,
  crmNextCallAt: reja?.afterMs == null ? null : new Date(now.getTime() + reja.afterMs),
});

/**
 * TASDIQNI QAYTARISH — "Tasdiqlandi" dan navbat ustuniga.
 *
 * Mijoz tasdiqlagandan keyin fikrini o'zgartirishi yoki operator
 * adashib tasdiqlab qo'yishi mumkin. Buyurtma hali yig'ilmagan bo'lsa
 * (`HARAKATSIZ`), u qaytadan `pending` bo'ladi va tanlangan ustunga
 * tushadi.
 *
 * Ombor va promokodga TEGMAYDI: tasdiqlash ularga tegmagan edi (qoldiq
 * buyurtma yaratilganda yechilgan va hamon band), ya'ni qaytarishda
 * ham tegadigan narsa yo'q.
 */
export async function unconfirmOrder(orderId, stage, operator, note) {
  const reja = navbatBosqichi(stage);
  const _id = toId(orderId, 'buyurtma raqami');
  const izohMatni = izoh(note);
  const now = new Date();
  const O = await ordersCol();

  const doc = await O.findOneAndUpdate(
    { _id, confirmationStatus: 'confirmed', status: 'collecting', ...TOLOV_KUTILMAYDI, ...HARAKATSIZ },
    [
      {
        $set: {
          confirmationStatus: 'pending',
          confirmedAt: null,
          confirmedBy: null,
          confirmedByName: null,
          ...bosqichMaydonlari(stage, reja, operator, now),
          ...masul(operator),
          updatedAt: now,
        },
      },
      {
        $set: tarixgaQosh(tarixYozuvi({
          at: now, action: 'unconfirm', operator, note: izohMatni,
          from: 'confirmed', to: stage, attempt: reja ? reja.attempt : 0,
        })),
      },
    ],
    { returnDocument: 'after' },
  );

  if (!doc) {
    throw new ApiError(409,
      'Tasdiqni qaytarib bo‘lmadi — buyurtma yig‘ishga yoki yo‘lga chiqqan, yoki boshqa operator uni o‘zgartirgan. Endi faqat bekor qilish mumkin.');
  }
  return doc;
}

/**
 * BEKOR QILINGANNI TIKLASH — "Bekor qilindi" dan navbatga yoki "Tasdiqlandi" ga.
 *
 * Bekor qilish qoldiqni va promokodni QAYTARGAN edi (`cancelOrder`, do'kon
 * adminkasi ham, BTS avto-bekori ham). Shuning uchun tiklash ularni
 * yana band qiladi — aks holda buyurtma "tirik" bo'lib, mahsulot esa
 * omborda "bo'sh" turardi va uni boshqa mijozga sotib yuborishardi.
 *
 * ── TARTIB — `createOrder` dagi kabi ─────────────────────────────
 *
 *   1. qoldiq SHARTLI yechiladi (`stock >= count`). Birortasi yetmasa —
 *      yechilganlari qaytariladi va buyurtma tiklanmaydi;
 *   2. buyurtma shartli qayta ochiladi (`status: 'canceled'` — ikki
 *      operator bir vaqtda bossa faqat bittasi o'tadi, ikkinchisining
 *      yechgan qoldig'i qaytariladi);
 *   3. promokod qayta band qilinadi (yiqilsa buyurtma baribir tiklangan).
 *
 * Jo'natmasi ochilgan bo'lsa tiklanmaydi (`HARAKATSIZ`): tashuvchidagi
 * jo'natma allaqachon yopilgan yoki qaytgan — uni do'kon adminkasidan
 * qayta rasmiylashtirish kerak.
 *
 * Mijozga bildirishnoma YUBORILMAYDI — do'konda bunday xabar turi yo'q.
 * Operator baribir unga qo'ng'iroq qiladi (karta navbatga tushadi).
 */
export async function reopenOrder(orderId, target, operator, note) {
  const tasdiq = target === 'confirmed';
  const stage = tasdiq ? null : target;
  const reja = tasdiq ? null : navbatBosqichi(stage);
  const _id = toId(orderId, 'buyurtma raqami');
  const izohMatni = izoh(note);
  const now = new Date();
  const O = await ordersCol();

  const shart = { _id, status: 'canceled', ...HARAKATSIZ };
  const order = await O.findOne(shart, { projection: { products: 1, promoCodeId: 1, userId: 1, orderNumber: 1 } });
  if (!order) {
    const bor = await O.findOne({ _id }, { projection: { status: 1 } });
    if (!bor) throw new ApiError(404, 'Buyurtma topilmadi — ro‘yxatni yangilang');
    if (bor.status !== 'canceled') throw new ApiError(409, 'Buyurtma allaqachon tiklangan — ro‘yxatni yangilang');
    throw new ApiError(409, 'Bu buyurtmaning jo‘natmasi ochilgan edi — uni do‘kon adminkasidan qayta rasmiylashtiring');
  }

  // 1. Qoldiq
  const qatorlar = (order.products || []).filter((r) => r?.productId && r?.count);
  const yechilgan = [];
  for (const row of qatorlar) {
    if (await qoldiqYech(row, now)) { yechilgan.push(row); continue; }
    await qoldiqniQaytar(yechilgan, now);
    const P = await productsCol();
    const p = await P.findOne({ _id: row.productId }, { projection: { title: 1 } });
    const variant = [row.colorLabel, row.modelLabel].filter(Boolean).join(', ');
    throw new ApiError(409,
      `Tiklab bo‘lmadi — omborda yetarli emas: «${p?.title || 'mahsulot'}»${variant ? ` (${variant})` : ''}, kerak ${row.count} ta`);
  }

  // 2. Buyurtma
  let doc;
  try {
    doc = await O.findOneAndUpdate(
      shart,
      [
        {
          $set: {
            status: 'collecting',
            confirmationStatus: tasdiq ? 'confirmed' : 'pending',
            confirmedAt: tasdiq ? now : null,
            confirmedBy: null,
            confirmedByName: tasdiq ? { $literal: operator?.name || operator?.login || null } : null,
            cancelReason: null,
            canceledByName: null,
            ...(tasdiq ? { crmNextCallAt: null } : bosqichMaydonlari(stage, reja, operator, now)),
            ...masul(operator),
            updatedAt: now,
          },
        },
        {
          $set: tarixgaQosh(tarixYozuvi({
            at: now, action: 'reopen', operator, note: izohMatni,
            from: 'canceled', to: tasdiq ? 'confirmed' : stage,
            attempt: reja ? reja.attempt : null,
          })),
        },
      ],
      { returnDocument: 'after' },
    );
  } catch (e) {
    await qoldiqniQaytar(yechilgan, now);
    throw e;
  }
  if (!doc) {
    await qoldiqniQaytar(yechilgan, now);
    throw new ApiError(409, 'Buyurtmani shu orada boshqa operator tiklagan — ro‘yxatni yangilang');
  }

  // 3. Promokod
  if (order.promoCodeId && order.userId) {
    const PC = await promocodesCol();
    await PC.updateOne(
      { _id: order.promoCodeId },
      { $addToSet: { usedBy: order.userId }, $set: { updatedAt: now } },
    ).catch((e) => console.error(`[reopen] promokod band qilinmadi: ${e.message}`));
  }

  console.log(`[reopen] ${order.orderNumber} tiklandi → ${tasdiq ? 'confirmed' : (stage || 'new')} · ${operator?.name || operator?.login}`);
  return doc;
}

/** Bitta qatorning qoldig'ini SHARTLI yechadi (`stock >= count`). */
async function qoldiqYech(row, now) {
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
    { arrayFilters: [{ 'v.colorLabel': row.colorLabel ?? null, 'v.modelLabel': row.modelLabel ?? null }] },
  );
  return r.modifiedCount === 1;
}

/** Yechilgan qoldiqni qaytaradi (kompensatsiya). */
async function qoldiqniQaytar(rows, now) {
  if (!rows.length) return;
  await restoreStock({ products: rows }).catch((e) =>
    console.error(`[reopen] ⚠️ qoldiq qaytarilmadi: ${e.message} — ${now.toISOString()}`));
}

/**
 * Ombor qoldig'ini qaytaradi.
 *
 * Variantlarda `_id` YO'Q (bazada 853/853 mahsulotda shunday), shuning
 * uchun kerakli variant `colorLabel` + `modelLabel` juftligi bo'yicha
 * topiladi — `arrayFilters` aynan shuning uchun ishlatilgan. Massiv
 * o'rni (`variants.0.stock`) bo'yicha yozish xavfli bo'lardi: mahsulot
 * kartochkasida variant qo'shilsa, o'rinlar siljib, qoldiq boshqa
 * variantga tushardi.
 */
async function restoreStock(order) {
  const P = await productsCol();
  const now = new Date();

  for (const row of order.products || []) {
    if (!row?.productId || !row?.count) continue;
    await P.updateOne(
      { _id: row.productId },
      {
        $inc: { 'variants.$[v].stock': row.count },
        $set: { updatedAt: now },
      },
      {
        arrayFilters: [{
          'v.colorLabel': row.colorLabel ?? null,
          'v.modelLabel': row.modelLabel ?? null,
        }],
      },
    );
  }
}

/**
 * Promokodni mijozga qaytaradi.
 *
 * `$pull` ishlatilgan: mijoz kodni bekor qilingan buyurtmada "ishlatgan"
 * bo'lib qolmasin, aks holda bir martalik promokod behuda yonib ketardi.
 */
async function restorePromo(order) {
  if (!order.promoCodeId || !order.userId) return;
  const PC = await promocodesCol();
  await PC.updateOne(
    { _id: order.promoCodeId },
    { $pull: { usedBy: order.userId }, $set: { updatedAt: new Date() } },
  );
}

/**
 * Mijozga bildirishnoma qo'yadi.
 *
 * Hujjat shakli bazadagi mavjud bildirishnomalarga AYNAN mos: mijozning
 * ilovasi shu maydonlarni o'qiydi, `data.orderId` esa u yerda string
 * sifatida saqlanadi (ObjectId emas — bazadagi qolgan 467 ta hujjatda
 * ham shunday).
 */
async function notifyCanceled(order, sabab) {
  if (!order.userId) return;
  const N = await notificationsCol();
  const now = new Date();

  await N.insertOne({
    title: 'Buyurtma bekor qilindi',
    body: `${order.orderNumber} raqamli buyurtmangiz bekor qilindi. Sabab: ${sabab}`,
    type: 'order',
    isBroadcast: false,
    senderId: null,
    recipientIds: [order.userId],
    readBy: [],
    hiddenBy: [],
    data: {
      event: 'order_status_changed',
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      status: 'canceled',
      cancelReason: sabab,
      finalAmount: order.finalAmount,
    },
    createdAt: now,
    updatedAt: now,
  });
}
