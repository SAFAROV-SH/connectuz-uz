/**
 * Buyurtma yaratish shaklining YAGONA konfiguratsiyasi.
 *
 * Yetkazish turlari, to'lov usullari va bo'sh shaklning boshlang'ich
 * holati shu yerda. Ular komponent ichida yozilsa, "Tezkor" nomini
 * o'zgartirish uchun bir nechta faylni qidirish kerak bo'lardi.
 *
 * ── NARX BU YERDA YO'Q ───────────────────────────────────────────
 *
 * Yetkazish narxi ATAYLAB qayta yozilmagan: uni server hisoblaydi
 * (`src/new-order.js`, `hisoblaFee`) va `POST /orders/quote` javobida
 * beradi. Ikki joyda yozilsa, bittasi o'zgartirilganda ekrandagi summa
 * bazaga yoziladigan summadan farq qilib qolardi — mijoz esa ekrandagi
 * sonni eshitadi.
 */

export const DELIVERY_TYPES = [
  {
    key: 'tezkor',
    label: 'Tezkor',
    hint: 'Shahar ichida, o‘z kuryerimiz bilan',
    color: 'oklch(0.55 0.13 155)',
    // Tezkor yetkazishda olib ketish YO'Q: jonli bazadagi 67 ta tezkor
    // buyurtmaning hammasida `pickupType: null`. Shuning uchun bu
    // tanlanganda "uyga / olib ketish" tugmalari umuman ko'rsatilmaydi.
    pickup: false,
  },
  {
    key: 'uzpost',
    label: 'UzPost',
    hint: 'O‘zbekiston pochtasi',
    color: 'oklch(0.56 0.12 240)',
    pickup: true,
  },
  {
    key: 'bts',
    label: 'BTS',
    hint: 'BTS kuryer xizmati',
    color: 'oklch(0.70 0.13 70)',
    pickup: true,
  },
];

export const PICKUP_TYPES = [
  { key: 'home', label: 'Uyga yetkazish', hint: 'Manzil kerak' },
  { key: 'pickup', label: 'Bo‘limdan olib ketadi', hint: 'Pochta bo‘limi kerak' },
];

/**
 * To'lov usuli.
 *
 * ⚠️ CLICK + TO'LANMAGAN buyurtma taxtada UMUMAN ko'rinmaydi (u hali
 * buyurtma emas, tashlab ketilgan savat deb hisoblanadi). Operator
 * telefon orqali qabul qilgan buyurtmada bu deyarli har doim xato
 * bo'ladi, shuning uchun sukut — naqd, Click tanlanganda esa
 * ogohlantirish chiqadi.
 */
export const PAYMENT_METHODS = [
  { key: 'cod', label: 'Naqd', hint: 'Yetkazilganda to‘laydi' },
  { key: 'click', label: 'Click', hint: 'Onlayn to‘lov' },
];

/** Bo'sh shakl. Bitta joyda: "Tozalash" tugmasi ham shundan o'qiydi. */
export const BOSH_SHAKL = {
  products: [],

  // Mijoz: `userId` — ro'yxatdan tanlangani, `customer` — qo'lda
  // kiritilgani. Ikkalasidan biri to'ldiriladi.
  userId: null,
  customer: { firstName: '', lastName: '', phoneNumber: '' },
  // Tanlangan mijozning ko'rinishi — FAQAT interfeys uchun. Serverga
  // yuborilmaydi: unga `userId` yetarli, qolgan ma'lumotni u bazadan
  // o'zi o'qiydi (brauzerdan kelgan ism bilan yozib qo'yilsa, mijozning
  // haqiqiy ismi ustiga tasodifiy matn tushib qolardi).
  tanlanganMijoz: null,

  deliveryType: 'uzpost',
  pickupType: 'pickup',

  address: '',
  lat: '',
  long: '',
  pickupOffice: null,

  recipientName: '',
  recipientPhone: '',

  paymentMethod: 'cod',
  paymentStatus: 'unpaid',

  promoCode: '',
  // Bo'sh satr emas, `null`: "qoida bo'yicha hisobla" degani. Operator
  // maydonga tegsa, u satrga aylanadi va server o'sha qiymatni oladi.
  deliveryFee: null,
  note: '',
};

/**
 * Shakl serverga yuboriladigan ko'rinishga keltiriladi.
 *
 * Bo'sh satrlar `null` ga aylantiriladi: server uchun "kiritilmagan"
 * va "bo'sh satr" bir xil ma'noda bo'lishi kerak, aks holda bazada
 * `recipientName: ''` paydo bo'lib, u `null` tekshiruvlaridan o'tib
 * ketardi.
 */
export function shaklniYubor(f) {
  const bosh = (v) => (String(v ?? '').trim() === '' ? null : String(v).trim());

  return {
    products: f.products.map((p) => ({
      productId: p.productId,
      count: p.count,
      colorLabel: p.colorLabel ?? null,
      modelLabel: p.modelLabel ?? null,
    })),
    userId: f.userId || null,
    customer: f.userId ? null : {
      firstName: bosh(f.customer.firstName),
      lastName: bosh(f.customer.lastName),
      phoneNumber: bosh(f.customer.phoneNumber),
    },
    deliveryType: f.deliveryType,
    pickupType: f.deliveryType === 'tezkor' ? null : f.pickupType,
    address: bosh(f.address),
    lat: bosh(f.lat),
    long: bosh(f.long),
    pickupOffice: f.deliveryType !== 'tezkor' && f.pickupType === 'pickup' ? f.pickupOffice : null,
    recipientName: bosh(f.recipientName),
    recipientPhone: bosh(f.recipientPhone),
    paymentMethod: f.paymentMethod,
    paymentStatus: f.paymentStatus,
    promoCode: bosh(f.promoCode),
    deliveryFee: f.deliveryFee,
    note: bosh(f.note),
  };
}

/**
 * Shakl yuborishga tayyormi — va tayyor bo'lmasa, NEGA.
 *
 * Xabar matni tugmaning yonida turadi: "Buyurtma yaratish" tugmasi
 * shunchaki o'chib tursa, operator nima yetishmayotganini topolmay
 * butun shaklni qayta o'qib chiqardi.
 */
export function nimaYetishmaydi(f) {
  if (!f.products.length) return 'Mahsulot tanlanmagan';
  if (f.products.some((p) => p.yetarli === false)) return 'Omborda qoldiq yetarli emas';

  if (!f.userId) {
    const tel = String(f.customer.phoneNumber || '').replace(/\D/g, '');
    if (tel.length < 9) return 'Mijozning telefon raqami kiritilmagan';
  }

  if (f.deliveryType !== 'tezkor' && f.pickupType === 'pickup') {
    if (!f.pickupOffice?.name) return 'Pochta bo‘limi tanlanmagan';
  } else if (!String(f.address || '').trim()) {
    return 'Manzil kiritilmagan';
  }

  return null;
}
