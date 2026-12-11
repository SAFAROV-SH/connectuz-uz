/**
 * KATEGORIYA BO'YICHA MAHSULOT MAYDONLARI
 *
 * Formada qaysi kategoriya uchun aynan qaysi maydon chiqishi shu yerda
 * belgilanadi. Xodimlar paneli ham (`pages/Products.jsx`), hamkor kabineti ham
 * (`partner/Submissions.jsx`) shu bitta ro'yxatdan o'qiydi — shuning uchun
 * ikkalasi hech qachon bir-biridan farq qilib qolmaydi.
 *
 * Yangi kategoriya qo'shish uchun faqat shu faylga bitta massiv yoziladi,
 * formalarga tegish shart emas.
 *
 * MAYDON TURLARI
 *   text        — oddiy matn
 *   number      — raqam (`suffix`, `min`, `max` bilan)
 *   select      — tayyor variantlardan biri
 *   bool        — "Bor / Yo'q" tanlovi; bazaga 1 yoki 0 bo'lib tushadi
 *   select_note — variantlar + "Izoh yozish": izoh tanlansa input ochiladi va
 *                 yozilgan matn shu maydonning O'ZI qiymati bo'ladi
 *                 (alohida `..._note` ustuni ishlatilmaydi)
 *   checkbox    — 1 yoki 0 belgisi
 *
 * QO'SHIMCHA BAYROQLAR
 *   admin: true — maydon faqat xodimlar panelida ko'rinadi. Hamkor uni na
 *                 ko'radi, na yubora oladi — server ham `submissions.js`
 *                 dagi `SUB_FIELDS` da bunday maydonni qabul qilmaydi
 *   wide: true  — maydon ikkala ustunni egallaydi
 */

/** Ekran variantlari iPhone va iPad'da bir xil */
const SCREEN_OPTIONS = [
  "Toza va dog'siz",
  'Orginaliga almashgan',
  'Almashgan',
  "Oynakda kichik chizilgan joyi bor (rasmda ko'rsatilgan)",
];

/** iPhone — 2026-08-11 da kelishilgan ro'yxat */
const IPHONE = [
  {
    key: 'condition',
    label: 'Holat',
    type: 'select',
    options: ['A+', 'A', 'A-'],
  },
  {
    key: 'battery',
    label: 'Batareya',
    type: 'number',
    suffix: '%',
    min: 0,
    max: 100,
    placeholder: '91',
  },
  {
    key: 'box',
    label: 'Karobka',
    type: 'bool',
  },
  {
    key: 'region',
    label: 'Region',
    type: 'text',
    placeholder: 'LL/A',
  },
  {
    key: 'sim',
    label: 'Sim',
    type: 'select',
    options: ["Imea o'tgan", "Imea o'tmagan"],
  },
  {
    key: 'screen',
    label: 'Ekran',
    type: 'select',
    options: SCREEN_OPTIONS,
  },
  {
    key: 'body',
    label: 'Korpus',
    type: 'select',
    options: ["A'lo", 'Kichik petno bor', 'Petno bor'],
  },
  {
    key: 'face_id',
    label: 'Face ID',
    type: 'select',
    options: ['Mavjud', 'Mavjud emas'],
  },
  {
    key: 'buttons',
    label: 'Barcha tugmalar',
    type: 'select',
    options: ['Ishlaydi'],
  },
  {
    // Izoh tanlansa matn aynan `camera` ustuniga yoziladi — kelishuv shunday
    key: 'camera',
    label: 'Kamera',
    type: 'select_note',
    options: ["Toza va dog'siz", 'Almashgan', 'Almashgan orginal'],
    noteLabel: 'Izoh yozish',
    notePlaceholder: 'Kamera holatini yozing',
  },
  {
    key: 'true_tone',
    label: 'True tone',
    type: 'select',
    options: ['Mavjud', 'Mavjud emas'],
  },
  {
    key: 'verified',
    label: 'Connect Verified',
    type: 'checkbox',
    admin: true,
    wide: true,
    hint: "Qurilmani xodim o'z ko'zi bilan tekshirganini bildiradi — kompaniya kafolati",
  },
];

/** iPad — 2026-08-11 da kelishilgan ro'yxat */
const IPAD = [
  {
    key: 'condition',
    label: 'Holat',
    type: 'select',
    options: ['A+', 'A', 'A-'],
  },
  {
    key: 'battery',
    label: 'Batareya',
    type: 'number',
    suffix: '%',
    min: 0,
    max: 100,
    placeholder: '94',
  },
  {
    key: 'box',
    label: 'Karobka',
    type: 'bool',
  },
  {
    key: 'region',
    label: 'Region',
    type: 'text',
    placeholder: 'LL/A',
  },
  {
    key: 'screen',
    label: 'Ekran',
    type: 'select',
    options: SCREEN_OPTIONS,
  },
  {
    // iPad'da bittasi bo'ladi — modeliga qarab Face ID yoki Touch ID.
    // Shuning uchun bitta tanlov, qiymat `face_id` ustuniga yoziladi
    key: 'face_id',
    label: 'Face ID / Touch ID',
    type: 'select',
    options: ['Mavjud', 'Mavjud emas'],
  },
  {
    key: 'speaker',
    label: 'Dinamik',
    type: 'select_note',
    options: ['Stereo', 'Mono'],
    notePlaceholder: 'Dinamik holatini yozing',
  },
  {
    key: 'camera',
    label: 'Kamera',
    type: 'select_note',
    options: ["Toza va dog'siz"],
    notePlaceholder: 'Kamera holatini yozing',
  },
  {
    key: 'buttons',
    label: 'Barcha tugmalar',
    type: 'select_note',
    options: ['Ishlaydi'],
    notePlaceholder: 'Tugmalar holatini yozing',
  },
  {
    key: 'true_tone',
    label: 'True tone',
    type: 'select',
    options: ['Mavjud', 'Mavjud emas'],
  },
  {
    key: 'verified',
    label: 'Connect Verified',
    type: 'checkbox',
    admin: true,
    wide: true,
    hint: "Qurilmani xodim o'z ko'zi bilan tekshirganini bildiradi — kompaniya kafolati",
  },
];

/** MacBook — 2026-08-11 da kelishilgan ro'yxat */
const MACBOOK = [
  {
    key: 'condition',
    label: 'Holat',
    type: 'select',
    options: ['A+', 'A', 'A-'],
  },
  {
    key: 'box',
    label: 'Karobka',
    type: 'bool',
  },
  {
    key: 'battery',
    label: 'Batareya',
    type: 'number',
    suffix: '%',
    min: 0,
    max: 100,
    placeholder: '87',
  },
  {
    key: 'region',
    label: 'Region',
    type: 'text',
    placeholder: 'LL/A',
  },
  {
    key: 'screen',
    label: 'Ekran',
    type: 'select',
    options: SCREEN_OPTIONS,
  },
  {
    key: 'keyboard',
    label: 'Klaviatura',
    type: 'select',
    options: ['Ideal', 'Bilinar bilinmas yaltirash bor', 'Yaltirash bor'],
  },
  {
    // "Bu modelda mavjud emas" 22 belgi — ustun shu sabab 60 gacha
    // kengaytirildi (2026-08-11-widen-spec-columns.sql)
    key: 'touch_id',
    label: 'Touch ID',
    type: 'select',
    options: ['Ishlaydi', 'Ishlamaydi', 'Bu modelda mavjud emas'],
  },
  {
    key: 'ports',
    label: 'Portlar',
    type: 'select_note',
    options: ['Hammasi ishlaydi'],
    notePlaceholder: 'Portlar holatini yozing',
  },
  {
    key: 'charger',
    label: 'Zaryadlovchi',
    type: 'select',
    options: ['Komplektda bor', "Komplektda yo'q"],
  },
  {
    // Qurilmaning umumiy tashqi ko'rinishi — iPhone'dagi "Korpus" bilan
    // bir xil ustun (`body`), shuning uchun ochiq eksportga ham tushadi
    key: 'body',
    label: 'Umumiy holati',
    type: 'select_note',
    options: ["Rasmda ko'rsatilgan"],
    notePlaceholder: 'Umumiy holatini yozing',
    wide: true,
  },
  {
    key: 'verified',
    label: 'Connect Verified',
    type: 'checkbox',
    admin: true,
    wide: true,
    hint: "Qurilmani xodim o'z ko'zi bilan tekshirganini bildiradi — kompaniya kafolati",
  },
];

/**
 * Aksessuarlar — 2026-08-11 da kelishilgan ro'yxat.
 *
 * Qurilma emas, shuning uchun holat/batareya/IMEI kabi maydonlar yo'q:
 * faqat rasm, nom, tavsif va narx. Rasm bilan nom formaning umumiy qismida,
 * narx esa valyutasi bilan birga — shuning uchun bu ro'yxatda faqat tavsif.
 */
const ACCESSORY = [
  {
    // `note` emas, `description`: `note` — xodimlarning ichki izohi va ochiq
    // eksportga chiqmaydi, tavsif esa mijoz ko'radigan matn
    key: 'description',
    label: 'Tavsif',
    type: 'textarea',
    placeholder: 'Mahsulot haqida qisqacha ma’lumot',
    wide: true,
  },
];

/**
 * Ro'yxati kelishilmagan kategoriyalar uchun eski to'liq forma saqlanib
 * qoladi — ular ishlashdan to'xtamasligi kerak. Hozircha barcha kategoriyalar
 * o'z ro'yxatiga ega, bu esa keyin qo'shiladiganlar uchun zaxira.
 */
const LEGACY = [
  { key: 'condition', label: 'Holat', type: 'select', options: ['A+', 'A', 'B+', 'B', 'C'] },
  { key: 'battery', label: 'Batareya', type: 'number', suffix: '%', min: 0, max: 100 },
  { key: 'cycle', label: 'Sikllar soni', type: 'number', min: 0 },
  { key: 'region', label: 'Region', type: 'text', placeholder: 'LL/A' },
  { key: 'imei', label: 'IMEI', type: 'text' },
  { key: 'serial', label: 'Serial raqam', type: 'text' },
  { key: 'screen', label: 'Ekran', type: 'text', placeholder: 'Original / Almashtirilgan' },
  { key: 'body', label: 'Korpus', type: 'text' },
  { key: 'sim', label: 'SIM', type: 'text', placeholder: 'eSIM / Nano' },
  { key: 'face_id', label: 'Face ID', type: 'select', options: ['Ishlaydi', 'Ishlamaydi', 'Qisman'] },
  { key: 'touch_id', label: 'Touch ID', type: 'select', options: ['Ishlaydi', 'Ishlamaydi', 'Qisman'] },
  { key: 'true_tone', label: 'True Tone', type: 'select', options: ['Ishlaydi', 'Ishlamaydi', 'Qisman'] },
  { key: 'buttons', label: 'Tugmalar', type: 'text' },
  { key: 'camera', label: 'Kamera', type: 'text' },
  { key: 'speaker', label: 'Dinamik', type: 'text' },
  { key: 'keyboard', label: 'Klaviatura', type: 'text' },
  { key: 'ports', label: 'Portlar', type: 'text' },
  { key: 'charger', label: 'Zaryadlovchi', type: 'text' },
  { key: 'box', label: 'Karobka', type: 'bool' },
  { key: 'verified', label: 'Tekshirilgan', type: 'checkbox', admin: true, wide: true },
  { key: 'note', label: 'Izoh', type: 'textarea', wide: true },
];

const CATEGORY_SPECS = {
  iPhone: IPHONE,
  iPad: IPAD,
  MacBook: MACBOOK,
  Aksessuarlar: ACCESSORY,
};

/** Kategoriya uchun maydonlar ro'yxati (kelishilmagan bo'lsa — eski forma) */
export const specsFor = (category) => CATEGORY_SPECS[category] ?? LEGACY;

/** Hamkor ko'radigan qism — `admin: true` maydonlar chiqarib tashlanadi */
export const partnerSpecs = (category) => specsFor(category).filter((f) => !f.admin);

/**
 * Bironta kategoriyada uchraydigan barcha maydon kalitlari.
 *
 * Kategoriya almashtirilganda kerak: iPhone'da to'ldirilgan `face_id`
 * MacBook'ga o'tganda ko'rinmay qoladi-yu, bazaga esa yozilib ketardi.
 * Shuning uchun yangi ro'yxatda yo'q kalitlar ataylab tozalanadi.
 *
 * `imei`, `serial`, `name`, narxlar bu yerda ATAYLAB yo'q — ular qurilmaning
 * o'zgarmas ma'lumoti, kategoriya almashgani uchun o'chib ketmasligi kerak.
 */
export const SPEC_KEYS = [...new Set(
  [...Object.values(CATEGORY_SPECS).flat(), ...LEGACY]
    .map((f) => f.key)
    .filter((k) => !['imei', 'serial', 'note'].includes(k)),
)];

/**
 * Maydon turiga mos bo'sh qiymat.
 *
 * Hech bir tanlov oldindan tanlangan holda turmaydi — forma ochilganda
 * hammasi bo'sh bo'ladi va qiymatni faqat foydalanuvchi qo'yadi. Shu sababli
 * `bool` ("Karobka") ham 0 emas, bo'sh satrdan boshlanadi: 0 — bu "Yo'q"
 * degan javob, tanlanmaganlik esa boshqa narsa.
 * Faqat `checkbox` istisno — belgilanmagan katakcha o'zi 0 ni bildiradi.
 */
const emptyOf = (field) => (field.type === 'checkbox' ? 0 : '');

/** Yangi forma uchun boshlang'ich qiymatlar */
export function initialSpecValues(category) {
  return Object.fromEntries(specsFor(category).map((f) => [f.key, emptyOf(f)]));
}

/**
 * Kategoriya almashganda formani tozalash.
 * Yangi ro'yxatda bor maydonlar qiymatini saqlaydi (masalan `condition`
 * ikkala ro'yxatda ham bor), qolganlarini bo'shatadi.
 */
export function reconcileSpecs(form, nextCategory) {
  const fields = specsFor(nextCategory);
  const keep = new Set(fields.map((f) => f.key));
  const out = { ...form };

  for (const key of SPEC_KEYS) {
    if (!keep.has(key)) out[key] = '';
  }
  for (const f of fields) {
    const v = out[f.key];
    // Tanlov ro'yxati kategoriyaga qarab farq qiladi — eski qiymat yangi
    // ro'yxatda bo'lmasa uni tashlab yuboramiz (masalan iPhone'dagi
    // "Petno bor" MacBook'ning "Umumiy holati" ro'yxatida yo'q)
    if (f.type === 'select' && v && !f.options.includes(v)) out[f.key] = '';
  }
  return out;
}
