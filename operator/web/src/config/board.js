/**
 * Taxtaning YAGONA konfiguratsiyasi.
 *
 * Ustunlar, ularning ranglari, nomlari va izohlari faqat shu yerda
 * yoziladi. Interfeysning qolgan qismi (sarlavha, karta, ko'chirish
 * oynasi, bo'sh holat) shu massivdan o'qiydi.
 *
 * ── NEGA BITTA MASSIV ────────────────────────────────────────────
 *
 * Ustun nomi ikkita-uchta joyda takrorlansa, "Qayta aloqa (2)" ni
 * "2-urinish" ga o'zgartirish uchun butun loyihani qidirish kerak
 * bo'lardi va bittasi albatta esdan chiqardi — natijada taxtada bir nom,
 * ko'chirish oynasida boshqa nom turardi.
 *
 * ── RANG NIMANI BILDIRADI ────────────────────────────────────────
 *
 * Rang bosqichning SHOSHILINCHLIGINI bildiradi: ko'kdan qizilga qarab
 * kuchayadi (mijozga qancha ko'p qo'ng'iroq qilingan bo'lsa, shuncha
 * qizilroq), yakunlangan ustunlar esa neytral — ular ustida ish
 * qolmagan, ya'ni ular e'tiborni tortmasligi kerak.
 *
 * Ranglar `oklch` da: bu fazoda yorqinlik ko'z ko'rgan yorqinlikka mos
 * keladi, ya'ni bir xil `L` bilan olingan ko'k va sariq haqiqatan ham
 * bir xil "og'irlikda" ko'rinadi. HSL da sariq ko'kdan sezilarli
 * yorqinroq chiqib, ustunlar bir xil kuchda ko'rinmasdi.
 */

export const COLUMNS = [
  {
    key: 'new',
    title: 'Yangi buyurtma',
    hint: 'Hali qo‘ng‘iroq qilinmagan',
    color: 'oklch(0.52 0.13 256)',        // brand — ko'k-kulrang
    // `null` — `crmStage` bo'sh, ya'ni karta hali hech qayerga
    // ko'chirilmagan. Bu ustun `crmStage` da SAQLANMAYDI.
    stage: null,
    // Qo'ng'iroq navbati: eng ESKISI tepada. Operator birinchi bo'lib
    // eng uzoq kutgan mijozga qo'ng'iroq qilishi kerak.
    sort: 'oldest',
    // Yakuniy ustun emas — kartani bu yerdan ko'chirish mumkin.
    terminal: false,
    // "Ko'chirildi" vaqti bu ustunda HECH QACHON ko'rsatilmaydi.
    movedAtField: null,
  },
  {
    key: 'callback1',
    title: 'Qayta aloqa (1)',
    // Izoh REJANI aytadi: operator kartani ochmasdan turib, bu ustundagi
    // mijozlarga qachon qo'ng'iroq qilinishini bilsin.
    hint: '1 soatdan keyin qayta qo‘ng‘iroq',
    color: 'oklch(0.56 0.12 240)',        // info — ko'k
    stage: 'callback1',
    attempt: 1,
    // ── QAYTA ALOQA USTUNLARI VAQT BO'YICHA SARALANADI ──────────
    //
    // Tepada — qo'ng'iroq vaqti ALLAQACHON kelgan karta. "Oxirgi
    // harakat tepada" bo'lganda, hozirgina ko'chirilgan (ya'ni yana bir
    // soat kutadigan) karta tepaga chiqib, navbati kelgan mijoz esa
    // pastda ko'rinmay qolardi.
    sort: 'nextCall',
    terminal: false,
    movedAtField: 'crmStageAt',
  },
  {
    key: 'callback2',
    title: 'Qayta aloqa (2)',
    hint: '24 soatdan keyin qayta qo‘ng‘iroq',
    color: 'oklch(0.70 0.13 70)',         // warning — sariq
    stage: 'callback2',
    attempt: 2,
    sort: 'nextCall',
    terminal: false,
    movedAtField: 'crmStageAt',
  },
  {
    key: 'callback3',
    title: 'Qayta aloqa (3)',
    hint: 'Oxirgi urinish — bekor qilishga tayyor',
    color: 'oklch(0.55 0.19 25)',         // danger — qizil
    stage: 'callback3',
    attempt: 3,
    // Bu ustunda keyingi qo'ng'iroq YO'Q (reja tugagan), shuning uchun
    // eng uzoq kutgani tepada — u eng ko'p pul ushlab turgan buyurtma.
    sort: 'oldestMoved',
    terminal: false,
    movedAtField: 'crmStageAt',
  },
  {
    key: 'canceled',
    title: 'Bekor qilindi',
    hint: 'Sabab bilan bekor qilingan',
    color: 'oklch(0.54 0.018 260)',       // muted — kulrang
    stage: undefined,                     // `crmStage` da saqlanmaydi
    sort: 'recent',
    // Yakuniy: karta bu yerdan sudralmaydi va ko'chirish tugmasi
    // ko'rinmaydi. Backend baribir taqiqlaydi — tugmani ko'rsatib turib
    // xato berishdan ko'ra uni umuman bermagan yaxshi.
    terminal: true,
    movedAtField: 'updatedAt',
  },
  {
    key: 'confirmed',
    title: 'Tasdiqlandi',
    hint: 'Mijoz tasdiqladi — yig‘ishga ketdi',
    color: 'oklch(0.55 0.13 155)',        // success — yashil
    stage: undefined,
    sort: 'recent',
    terminal: true,
    // Tasdiqlangan vaqt bo'lmasa (eski hujjat) oxirgi o'zgarish vaqti
    // ishlatiladi — karta vaqtsiz qolmasin.
    movedAtField: 'confirmedAt',
    movedAtFallback: 'updatedAt',
  },
];

/** Kalit bo'yicha tez topish uchun. */
export const COLUMN_BY_KEY = Object.fromEntries(COLUMNS.map((c) => [c.key, c]));

/**
 * Karta qaysi ustunda turishini buyurtmaning O'Z maydonlaridan hisoblaydi.
 *
 * ── TARTIB MUHIM ─────────────────────────────────────────────────
 *
 * Bekor qilish BIRINCHI tekshiriladi. Sabab: tasdiqlangandan keyin bekor
 * qilingan buyurtmada `confirmationStatus` HAMON `confirmed` bo'lib
 * qoladi. Tasdiq birinchi tekshirilsa, bunday karta "Tasdiqlandi"
 * ustunida qolib ketardi va operator uni yig'ishga yuborib yuborardi.
 */
export function columnOf(order) {
  // Buyurtmasiz chaqiruv — oyna hali ochilmagan holat. Oynalar
  // (`CancelDialog`, `MoveSheet`) taxta bilan birga DOIM chizilgan
  // turadi va `order` ular ochilgunicha `null` bo'ladi; React esa
  // `useState` boshlang'ich qiymatini "ochiqmi" tekshiruvidan OLDIN
  // hisoblaydi. Bu yerda otilgan xato butun panelni yiqitardi —
  // ekran shunchaki qop-qora bo'lib qolardi.
  if (!order) return 'new';

  if (order.status === 'canceled') return 'canceled';
  if (order.confirmationStatus === 'confirmed') return 'confirmed';

  // Yuborish oqimiga o'tgan buyurtma "yangi" emas.
  //
  // Qo'ng'iroq navbati FAQAT `collecting` holatidagi buyurtmadan iborat.
  // Buyurtma yig'ilib, yo'lga chiqqan yoki yetkazilgan bo'lsa, u
  // tasdiqlash belgisisiz qolgan taqdirda ham qo'ng'iroq kutmayapti —
  // uning ishi allaqachon bajarilgan. Bu tekshiruvsiz shunday buyurtma
  // "Yangi buyurtma" ustunida paydo bo'lardi va operator yo'lda ketayotgan
  // mijozga "buyurtmangizni tasdiqlaysizmi?" deb qo'ng'iroq qilardi.
  if (order.status !== 'collecting') return 'confirmed';

  if (order.crmStage) return order.crmStage;
  return 'new';
}

// ── Qayerga ko'chirsa bo'ladi ────────────────────────────────────
/**
 * Karta qaysi ustunlarga ko'chirilishi mumkin — `{ustun: null | sabab}`.
 * `null` — mumkin; matn — nega mumkin emasligi (ko'chirish oynasida
 * shu matn ko'rinadi, sudralganda ustun ramkasi yonmaydi).
 *
 * Yakuniy ustunlar endi QULF EMAS:
 *   · "Tasdiqlandi" → navbat: tasdiq qaytariladi (buyurtma hali
 *     yig'ilmagan bo'lsa); → "Bekor qilindi": haqiqiy bekor qilish.
 *   · "Bekor qilindi" → istalgan ustun: buyurtma TIKLANADI — qoldiq va
 *     promokod qayta band qilinadi (jo'natmasi ochilmagan bo'lsa).
 *
 * Qoidaning o'zi SERVERDA (`src/orders.js`, `HARAKATSIZ`). Bu yerdagi
 * nusxa faqat tugmani ko'rsatmaslik uchun — server baribir tekshiradi.
 */
export function kochishNishonlari(order) {
  const from = columnOf(order);
  const out = {};
  for (const c of COLUMNS) {
    if (c.key === from) continue;
    out[c.key] = taqiqSababi(order, from, c.key);
  }
  return out;
}

function taqiqSababi(order, from, to) {
  if (from === 'canceled') {
    return order.harakatda ? 'Jo‘natmasi ochilgan edi — do‘kon adminkasidan tiklanadi' : null;
  }
  if (from === 'confirmed') {
    if (order.status === 'delivered') return 'Yetkazilgan buyurtma';
    if (to === 'canceled') return null;
    if (order.status !== 'collecting' || order.harakatda) {
      return 'Yig‘ishga yoki yo‘lga chiqqan — faqat bekor qilish mumkin';
    }
  }
  return null;
}

/** Shu ustunga ko'chirsa bo'ladimi. */
export const kochsaBoladi = (order, to) => Boolean(order) && kochishNishonlari(order)[to] === null;

/** Karta umuman qayergadir ko'chiriladimi (sudrash va tugma uchun). */
export const kochiriladimi = (order) =>
  Boolean(order) && Object.values(kochishNishonlari(order)).some((v) => v === null);

/**
 * Kartaning "Ko'chirildi" vaqti — ustunga qarab boshqa maydondan olinadi.
 *
 * "Yangi buyurtma" ustunida `null`: u yerdagi karta hali ko'chirilmagan,
 * ya'ni ko'rsatadigan vaqt yo'q. Karta shu ustunga QAYTARILSA ham vaqt
 * o'chadi — backend `crmStageAt` ni `null` qiladi.
 */
export function movedAt(order) {
  const col = COLUMN_BY_KEY[columnOf(order)];
  if (!col?.movedAtField) return null;
  return order[col.movedAtField] || (col.movedAtFallback ? order[col.movedAtFallback] : null) || null;
}

// ── Qo'ng'iroq rejasi ────────────────────────────────────────────
/**
 * REJANING O'ZI SERVERDA (`src/orders.js`, `CALLBACK_PLAN`).
 *
 * Bu yerda faqat interfeys uchun kerak bo'lgan narsa bor: nechta urinish
 * borligi va oxirgisi qaysi ustun ekani. Soatlar (1 soat, 24 soat) bu
 * yerda QAYTA YOZILMAGAN — keyingi qo'ng'iroq vaqtini server hisoblab,
 * `crmNextCallAt` da beradi. Aks holda reja ikki joyda turardi va
 * bittasi o'zgartirilganda kartadagi vaqt serverdagi bilan mos kelmay
 * qolardi.
 */
export const MAX_ATTEMPTS = 3;
export const OXIRGI_BOSQICH = 'callback3';

/** Nechanchi urinish ketyapti. Maydoni yo'q eski hujjatda — 0. */
export const urinishlar = (order) => Number(order?.crmAttempts) || 0;

/**
 * Qo'ng'iroq vaqti keldimi.
 *
 * Vaqt YO'Q bo'lsa `false`: "Yangi buyurtma" ustunidagi karta ham,
 * oxirgi bosqichdagisi ham qo'ng'iroq kutmayapti — biri hali rejaga
 * kirmagan, ikkinchisining rejasi tugagan.
 */
export function kechikkan(order, hozir = Date.now()) {
  if (!order?.crmNextCallAt) return false;
  const t = new Date(order.crmNextCallAt).getTime();
  return Number.isFinite(t) && t <= hozir;
}

/**
 * Uchala urinish ham natijasiz tugadimi.
 *
 * Shu holatda kartada "Bekor qilish" tugmasi chiqadi va sabab oldindan
 * to'ldiriladi. Avtomatik bekor qilish ATAYLAB yo'q: bekor qilish ombor
 * qoldig'ini qaytaradi va mijozga bildirishnoma yuboradi, ya'ni orqaga
 * qaytarib bo'lmaydi.
 */
export const bekorgaTayyor = (order) =>
  Boolean(order) && columnOf(order) === OXIRGI_BOSQICH && urinishlar(order) >= MAX_ATTEMPTS;

/** Uchinchi urinishdan keyin taklif qilinadigan sabab. */
export const NO_ANSWER_REASON = '3 marta qo‘ng‘iroq qilindi — javob bo‘lmadi';

/**
 * "Javob bermadi" oynasidagi tayyor izohlar.
 *
 * ── NEGA TAYYOR RO'YXAT ──────────────────────────────────────────
 *
 * Izohni qo'lda yozish har qo'ng'iroqdan keyin bajariladigan ish
 * bo'lsa, operator uni oddiygina yozmay qo'yadi — va tarix bo'sh
 * qoladi. Tayyor variant bitta bosish, ya'ni ma'lumot haqiqatan
 * yig'iladi.
 *
 * Matnlar bir xil yozilgani ham muhim: "ko'tarmadi" va "Ko'tarmadi"
 * hisobotda ikkita alohida sabab bo'lib ketmasin.
 */
export const NO_ANSWER_NOTES = [
  'Ko‘tarmadi',
  'Telefon o‘chiq',
  'Band qildi',
  'Keyinroq qo‘ng‘iroq qilishni so‘radi',
  'Raqam xizmat ko‘rsatmaydi',
];

// ── Harakatlar tarixi ────────────────────────────────────────────
/**
 * Tarixdagi amal -> o'qiladigan matn va rang.
 *
 * Server xom kalit yozadi (`no_answer`), chunki u tilga bog'liq
 * bo'lmasligi kerak: matn o'zgarganda eski yozuvlar o'qilmay qolardi.
 * Tarjima esa faqat shu yerda.
 */
export const TARIX_AMALLARI = {
  // Buyurtmani operatorning O'ZI yaratgan ("Buyurtma yaratish" bo'limi).
  // Do'kon ilovasi orqali kelgan buyurtmada bu yozuv bo'lmaydi — ya'ni
  // tarixning birinchi qatori "qaydan kelgani" ni ham aytadi.
  create: { label: 'Operator yaratdi', color: 'oklch(0.52 0.13 256)' },
  no_answer: { label: 'Javob bermadi', color: 'oklch(0.70 0.13 70)' },
  stage: { label: 'Bosqich o‘zgardi', color: 'oklch(0.56 0.12 240)' },
  note: { label: 'Izoh', color: 'oklch(0.54 0.018 260)' },
  confirm: { label: 'Tasdiqlandi', color: 'oklch(0.55 0.13 155)' },
  cancel: { label: 'Bekor qilindi', color: 'oklch(0.55 0.19 25)' },
  unconfirm: { label: 'Tasdiq qaytarildi', color: 'oklch(0.70 0.13 70)' },
  reopen: { label: 'Tiklandi', color: 'oklch(0.52 0.13 256)' },
};

// ── Yetkazish turlari ────────────────────────────────────────────
export const DELIVERY_TYPES = {
  tezkor: { label: 'Tezkor', color: 'oklch(0.55 0.13 155)' },
  uzpost: { label: 'Standart UzPost', color: 'oklch(0.56 0.12 240)' },
  bts: { label: 'BTS', color: 'oklch(0.70 0.13 70)' },
};

/**
 * Buyurtma holatining (`orders.status`) o'zbekcha nomi va rangi.
 *
 * Support yozishmasidagi va CRM oynasidagi buyurtmalar tarixi SHU
 * jadvaldan o'qiydi — bir joyda "Yetkazildi", boshqasida "Topshirildi"
 * bo'lib qolmasin.
 */
export const ORDER_STATUS = {
  collecting: { label: 'Yig‘ilmoqda', color: 'oklch(0.52 0.13 256)' },
  in_transit: { label: 'Yo‘lda', color: 'oklch(0.56 0.12 240)' },
  delivered: { label: 'Yetkazildi', color: 'oklch(0.55 0.13 155)' },
  canceled: { label: 'Bekor qilindi', color: 'oklch(0.55 0.19 25)' },
};

export const orderStatus = (status) =>
  ORDER_STATUS[status] || { label: status || '—', color: 'var(--text-dim)' };

// ── Sana filtri ──────────────────────────────────────────────────
/**
 * Tayyor oraliqlar.
 *
 * ── VAQT MINTAQASI TUZOG'I ───────────────────────────────────────
 *
 * Chegaralar MAHALLIY yarim tundan hisoblanadi (`new Date(y, m, d)`).
 * `new Date('2026-09-18')` ni brauzer UTC yarim tuni deb o'qiydi —
 * O'zbekistonda (UTC+5) "Bugun" besh soatga siljib, tungi soat 00:00 dan
 * 05:00 gacha kelgan zakazlar kechagi kunga tushib qolardi.
 *
 * Sukut — "3 kun" (`DEFAULT_PRESET`). Operatorning ishi yangi kelgan
 * buyurtmalar ustida: undan eskisi odatda allaqachon yopilgan yoki
 * yuborishga ketgan. Chegarasiz ro'yxat esa har ochilganda oylar
 * davomidagi yuzlab kartani tortib kelardi va navbat ular orasida
 * ko'rinmay qolardi.
 */
// Boshqa bo'limlar ham shu yordamchilarni ishlatadi (`config/tracking.js`).
// Ular ko'chirilsa, bittasida vaqt mintaqasi tuzatilib, ikkinchisida
// qolib ketardi — sana chegarasi esa aynan shu yerda buziladi.
export const kunBoshi = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
export const kunOxiri = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

export const DATE_PRESETS = [
  {
    key: 'all',
    label: 'Hammasi',
    range: () => ({ from: null, to: null }),
  },
  {
    // SUKUT BO'YICHA TANLANGAN — `DEFAULT_PRESET` ga qarang.
    key: 'd3',
    label: '3 kun',
    range: () => {
      const b = new Date();
      b.setDate(b.getDate() - 3);
      return { from: kunBoshi(b), to: kunOxiri(new Date()) };
    },
  },
  {
    key: 'today',
    label: 'Bugun',
    range: () => {
      const n = new Date();
      return { from: kunBoshi(n), to: kunOxiri(n) };
    },
  },
  {
    key: 'yesterday',
    label: 'Kecha',
    // FAQAT kechagi kun — bugun kirmaydi. Shuning uchun yuqori chegara
    // ham kechagi kunning oxiri, `new Date()` emas.
    range: () => {
      const k = new Date();
      k.setDate(k.getDate() - 1);
      return { from: kunBoshi(k), to: kunOxiri(k) };
    },
  },
  {
    key: 'week',
    label: '1 hafta',
    range: () => {
      const b = new Date();
      b.setDate(b.getDate() - 6);
      return { from: kunBoshi(b), to: kunOxiri(new Date()) };
    },
  },
  {
    key: 'month',
    label: '1 oy',
    range: () => {
      const b = new Date();
      b.setMonth(b.getMonth() - 1);
      return { from: kunBoshi(b), to: kunOxiri(new Date()) };
    },
  },
];

/**
 * Taxta ochilganda tanlanadigan oraliq.
 *
 * Bitta joyda: interfeys ham, "faol" tugmani belgilash ham shundan
 * o'qiydi — sukut ikki joyda yozilsa, ular bir-biriga mos kelmay
 * qolardi.
 */
export const DEFAULT_PRESET = 'd3';

/** Sukutdagi oraliqni hisoblab beradi. */
export const defaultRange = () =>
  DATE_PRESETS.find((p) => p.key === DEFAULT_PRESET).range();

/** `<input type="date">` qiymatidan mahalliy kun chegarasini yasaydi. */
export const fromDateInput = (value, oxirimi = false) => {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return oxirimi
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
};

/** Sanani `<input type="date">` kutgan ko'rinishga (mahalliy) o'giradi. */
export const toDateInput = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// ── Bekor qilish sabablari ───────────────────────────────────────
// Tayyor sabablar: operator har safar qo'lda yozmasin, hisobotda esa
// sabablar bir xil yozilsin ("Mijoz voz kechdi" va "mijoz voz kechdi"
// alohida qator bo'lib ketmasin).
export const CANCEL_REASONS = [
  'Mijoz voz kechdi',
  'Telefon o‘chirilgan / javob yo‘q',
  'Manzil noto‘g‘ri',
  'Mahsulot qoldig‘i yo‘q',
  'Mijoz boshqa vaqtga qoldirdi',
  'Takroriy buyurtma',
];
