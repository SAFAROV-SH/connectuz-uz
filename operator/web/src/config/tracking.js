/**
 * Pochtalar bo'limining konfiguratsiyasi va HOLAT MODELI.
 *
 * ── ENG MUHIM QARORI: GURUH ENDI PANELDA HISOBLANADI ─────────────
 *
 * Kuzatuv API har jo'natma uchun holatni ikki darajada beradi:
 *
 *   statusLabel  tashuvchining ANIQ holati   "Olishga tayyor"
 *   state        8 ta qo'pol guruhdan biri   "Yo'lda"
 *
 * Ilgari panel guruhni API'dan olardi va bu bitta og'riqli xatoga olib
 * kelardi: API lug'atida `ready_for_issue` ning guruhi `in_transit`.
 * Ya'ni pochta bo'limida MIJOZNI KUTAYOTGAN jo'natma "Yo'lda" kartasi
 * ichida sanalardi. Operator "hali yo'lda" deb aytardi, holbuki mijoz
 * borib olsa bo'lardi; jo'natma esa bo'limda yotib, muddati tugab,
 * orqaga qaytardi.
 *
 * ── NEGA ENDI BUNI PANELDA QILSA BO'LADI ─────────────────────────
 *
 * Avval bunga bitta jiddiy e'tiroz bor edi: guruh serverda hisoblansa,
 * kartaga bosilganda serverdan boshqa to'plam kelardi va sanoq ro'yxatga
 * mos kelmay qolardi.
 *
 * Bu e'tiroz endi kuchda emas: `state` serverga UMUMAN yuborilmaydi,
 * ro'yxat to'liq yuklanadi va kartalar ham, filtr ham SHU fayldagi
 * `holatGuruhi()` dan chiqadi. Manba bitta, ya'ni ular hech qachon
 * bir-biridan farq qila olmaydi.
 *
 * ── GURUHLAR "MEN NIMA QILISHIM KERAK" BO'YICHA ──────────────────
 *
 * Tashuvchining ichki bosqichlari ("Qopga joylandi", "Saralash
 * markazida") operator uchun bitta narsani anglatadi: kutasan.
 * Shuning uchun guruhlar jo'natma QAYERDA ekaniga emas, operator NIMA
 * QILISHI kerakligiga qarab tuzilgan.
 */
import { kunBoshi, kunOxiri } from './board';

/**
 * Rang kaliti → rang.
 *
 * Qiymatlar taxtadagi ranglar bilan AYNAN bir xil: bitta panelda
 * "yetkazildi" yashili ikki xil bo'lmasin.
 */
export const TONES = {
  success: 'oklch(0.55 0.13 155)',
  warning: 'oklch(0.70 0.13 70)',
  danger: 'oklch(0.55 0.19 25)',
  info: 'oklch(0.56 0.12 240)',
  muted: 'oklch(0.54 0.018 260)',
  brand: 'oklch(0.52 0.13 256)',
};

/** Noma'lum kalit kelsa ham interfeys buzilmasin. */
export const toneColor = (tone) => TONES[tone] || TONES.muted;

/** Xom statusni kalitga keltiradi: API pastki chiziqsiz solishtiradi. */
const kalit = (xom) => String(xom || '').trim().toLowerCase().replace(/[\s_-]+/g, '');

// ── Panelning holat guruhlari ────────────────────────────────────
/**
 * ── 5 TA GURUH (2026-11-01, foydalanuvchi talabi) ────────────────
 *
 * Jo'natmaning hayot yo'li bo'yicha, chapdan o'ngga:
 *
 *   Kuryerda        yig'ishdan to pochtaga topshirilguncha — jo'natma
 *                   ochilmagan yoki tashuvchi hali olib ketmagan
 *   Yo'lda          pochta qabul qilgandan to topshirish punktigacha
 *   Olishga tayyor  punktga yetib kelgan, mijozni kutmoqda
 *   Yetkazilgan     mijozga topshirilgan
 *   Qaytarilgan     punktdan (yoki yo'ldan) qaytgan / qaytyapti
 *
 * Qolgan holatlar — "Muammo", "Noma'lum", "Bekor qilindi", "Qotib
 * qolgan" — OLIB TASHLANDI. Bekor qilingan (lekin qaytmagan) va hali
 * CRM navbatida turgan (tasdiqlanmagan) buyurtmalar bu bo'limga umuman
 * kirmaydi (`yashirin`). Muammoli yetkazish urinishi va tanilmagan
 * status jo'natma hali tashuvchida ekanini bildiradi — "Yo'lda".
 */
export const GURUHLAR = [
  {
    key: 'kuryerda',
    label: 'Kuryerda',
    hint: 'Yig‘ilmoqda yoki pochtaga hali topshirilmagan — mahsulot bizda',
    tone: 'info',
  },
  {
    key: 'yolda',
    label: 'Yo‘lda',
    hint: 'Pochta qabul qilgan, topshirish punktiga ketyapti',
    tone: 'warning',
  },
  {
    key: 'tayyor',
    label: 'Olishga tayyor',
    hint: 'Punktga yetib kelgan — mijozga qo‘ng‘iroq qilib "borib oling" deyish kerak',
    tone: 'brand',
    harakat: true,
  },
  {
    key: 'yetkazilgan',
    label: 'Yetkazilgan',
    hint: 'Mijozga topshirilgan',
    tone: 'success',
  },
  {
    key: 'qaytarilgan',
    label: 'Qaytarilgan',
    hint: 'Punktdan qaytgan yoki qaytyapti — omborga qabul qilish kerak',
    tone: 'danger',
    harakat: true,
  },
  // ── Ro'yxatga KIRMAYDI ──
  { key: 'bekor', label: 'Bekor qilingan', hint: '', tone: 'muted', yashirin: true },
  { key: 'tasdiqlanmagan', label: 'CRM navbatida', hint: '', tone: 'muted', yashirin: true },
];

export const GURUH_BY_KEY = Object.fromEntries(GURUHLAR.map((g) => [g.key, g]));

/** Sanoq kartasi chiqadigan guruhlar — aynan 5 ta. */
export const KORINADIGAN_GURUHLAR = GURUHLAR.filter((g) => !g.yashirin);

/** Qator ro'yxatga kiradimi (bekor qilingan va tasdiqlanmaganlar — yo'q). */
export const royxatgaKiradi = (row) => !GURUH_BY_KEY[holatGuruhi(row)]?.yashirin;

/**
 * BO'LIMDA MIJOZNI KUTAYOTGAN jo'natmalar.
 *
 * Bu ro'yxat bo'limning butun ma'nosi: aynan shu holatdagi jo'natma
 * hech kim tegmasa muddati tugab orqaga qaytadi, ya'ni eng ko'p pul
 * shu yerda yo'qoladi.
 */
const OLISHGA_TAYYOR = new Set(['readyforissue', 'readyforpickup']);

/**
 * OPERATOR ARALASHUVI KERAK bo'lgan statuslar.
 *
 * `failed` guruhidagilarning hammasi, ustiga API "yo'lda" deb
 * biladigan, lekin aslida urinish MUVAFFAQIYATSIZ tugaganlari:
 * `first_delivery_attempt` — kuryer keldi, mijozni topmadi. API uni
 * `in_transit` deydi va u "Yo'lda" ichida ko'rinmay ketardi.
 *
 * `partially_delivered` ham shu yerda: API uni `delivered` deydi, ya'ni
 * qisman yetkazilgani to'liq yetkazilgandek sanalardi.
 */
const MUAMMO = new Set([
  'firstdeliveryattempt',
  'recipientnotavailable',
  'badrecipientaddress',
  'recipientmobileswitchedoff',
  'recipientmobilenoresponse',
  'deliveryonhold',
  'onhold',
  'postponed',
  'codnotready',
  'deliveryfailed',
  'faileddelivery',
  'failed',
  'lost',
  'damaged',
  'itemislostordamaged',
  'partiallydelivered',
]);

/**
 * BTS kodi 800 — "Yetkazish ofisida".
 *
 * Uyga yetkazishda bu haqiqatan "yo'lda": kuryer ertaga olib chiqadi.
 * OLIB KETISH buyurtmasida esa bu "bo'limga yetib keldi, mijoz kelib
 * olsin" degani — ya'ni `ready_for_issue` bilan bir xil ma'no.
 *
 * Shuning uchun u faqat olib ketish buyurtmalarida "Olishga tayyor" ga
 * o'tadi. (Eslatma: BTS bu kodni amalda bizga yubormayapti — u faqat
 * 100, 300, 1200, 1400 ni beradi. Qoida BTS to'liq kod yuborishni
 * boshlaganda o'zi ishlab ketsin deb yozib qo'yilgan.)
 */
const BTS_YETKAZISH_OFISI = 800;

/**
 * Jo'natma BIZGA QAYTYAPTIMI.
 *
 * ── QOIDA: FAQAT TASHUVCHI AYTGANI ───────────────────────────────
 *
 * Qaytish deb FAQAT tashuvchining o'zi "qaytaryapman" degan holat
 * hisoblanadi (`returned_to_origin`, `returning`, `to_be_returned` va
 * h.k. — hammasida `return` o'zagi bor, boshqa hech bir statusda u
 * uchramaydi).
 *
 * ── NEGA "TOPSHIRILGAN + BEKOR" QOIDASI NOTO'G'RI EDI ────────────
 *
 * Avval shunday hisoblanardi va 23 ta chiqardi. Har biri tashuvchidan
 * jonli so'ralganda ma'lum bo'ldi: 9 tasini UzPost BEKOR qilgan (yo'lga
 * umuman chiqmagan), 5 tasini esa BTS umuman bilmaydi. Ya'ni bekor
 * qilingan buyurtmaning mahsuloti ko'p hollarda hech qayerga ketmagan
 * va qaytadigan narsa yo'q — ularni "qaytyapti" deb ko'rsatish
 * omborchini yo'q posilkani kutishga majbur qilardi.
 *
 * `state` ga emas, XOM statusga qaraladi: buyurtma bekor qilingan bo'lsa
 * guruhni buyurtma holati bosib ketadi va jo'natma qaytayotgani
 * ko'rinmay qolardi.
 */
export function qaytyaptimi(row) {
  if (!row) return false;
  if (row.shipment?.state === 'returned') return true;
  return kalit(row.shipment?.statusRaw).includes('return');
}

/** Bo'limda mijozni kutyaptimi. */
export function olishgaTayyormi(row) {
  const s = row?.shipment;
  if (!s) return false;

  const k = kalit(s.statusRaw);
  if (OLISHGA_TAYYOR.has(k)) return true;

  // Olib ketish buyurtmasidagi maxsus holatlar.
  if (row.recipient?.pickupType !== 'pickup') return false;
  if (s.statusCode === BTS_YETKAZISH_OFISI) return true;
  // Lug'atda yo'q, lekin jonlida uchraydi: "Yetkazishga tayyor".
  return k === 'readyfordelivery';
}

/** Operator aralashuvi kerakmi. */
export function muammomi(row) {
  const s = row?.shipment;
  if (!s) return false;
  if (s.state === 'failed') return true;
  return MUAMMO.has(kalit(s.statusRaw));
}

/** Tashuvchi jo'natmani mijozga topshirganini aytdimi. */
const TOPSHIRILDI = new Set(['issuedtorecipient', 'issued', 'delivered', 'completed']);
const BTS_TOPSHIRILDI = 1200;
/** BTS 1400 "Muddati tugadi" — punktda yotib muddati o'tgan, jismonan qaytadi. */
const BTS_MUDDATI_TUGADI = 1400;

const jonatmaBor = (s) => Boolean(s?.barcode || s?.externalId) && s?.state !== 'not_created';

/**
 * Jo'natmaning PANEL guruhi — 5 tadan biri yoki yashirin (`bekor`,
 * `tasdiqlanmagan`).
 *
 * ── MANBALAR ─────────────────────────────────────────────────────
 *
 *   order.status / confirmationStatus / deliveryStage — do'kon bazasi
 *     (server gateway qatoriga qo'shadi, `src/tracking.js` → `boyit`);
 *   shipment.statusRaw / statusCode / state — tashuvchi (jonli
 *     tekshiruv bilan yangilangan).
 *
 * ── TARTIB MUHIM ─────────────────────────────────────────────────
 *
 * 1. Qaytish birinchi: qaytgan buyurtma bazada `canceled` bo'ladi,
 *    gateway ham `canceled` deydi — lekin mahsulot qaytgan.
 * 2. Yetkazilgan: do'kon `delivered` degan yoki tashuvchi topshirdi.
 * 3. BTS "Muddati tugadi" — yetkazilmagan bo'lsa, qaytadi.
 * 4. Qolgan bekor qilinganlar va CRM navbatidagilar — ro'yxatga kirmaydi.
 * 5. Punktda kutyapti → Olishga tayyor.
 * 6. Jo'natma yo'q yoki tashuvchi hali olmagan → Kuryerda.
 * 7. Qolgani tashuvchining qo'lida → Yo'lda.
 */
export function holatGuruhi(row) {
  const o = row?.order || {};
  const s = row?.shipment || null;
  const k = kalit(s?.statusRaw);

  if (o.deliveryStage === 'returned' || qaytyaptimi(row)) return 'qaytarilgan';

  if (o.status === 'delivered'
    || s?.state === 'delivered'
    || s?.statusCode === BTS_TOPSHIRILDI
    || TOPSHIRILDI.has(k)) return 'yetkazilgan';

  if (s?.statusCode === BTS_MUDDATI_TUGADI) return 'qaytarilgan';

  if (o.status === 'canceled' || (s?.state === 'canceled' && o.status !== 'in_transit')) return 'bekor';
  if (o.confirmationStatus === 'pending') return 'tasdiqlanmagan';

  if (olishgaTayyormi(row)
    || (o.deliveryStage === 'ready_for_pickup' && row?.recipient?.pickupType === 'pickup')) return 'tayyor';

  if (!jonatmaBor(s) || s.state === 'created' || o.deliveryStage === 'accepted') return 'kuryerda';

  return 'yolda';
}

/** Guruhning rangi — jadval yorlig'i va sanoq kartasi uchun bitta manba. */
export const guruhRangi = (row) => toneColor(GURUH_BY_KEY[holatGuruhi(row)]?.tone);

/**
 * Qatordagi qo'shimcha "qaytyapti" belgisi.
 *
 * Tashuvchi "qaytarildi" deganda status matni buni allaqachon aytadi.
 * Belgi faqat status boshqa narsa ko'rsatganda kerak: buyurtma bekor
 * qilingan bo'lsa statusda "Bekor qilindi" turadi, holbuki jo'natma
 * qaytyapti.
 */
export const qaytishBelgisi = (row) =>
  (holatGuruhi(row) === 'qaytarilgan' && !/qayt/i.test(holatMatni(row?.shipment, row?.recipient?.pickupType))
    ? 'qaytyapti' : null);

// ── Qotib qolgan jo'natmalar ─────────────────────────────────────
/**
 * Necha kundan beri hech narsa o'zgarmagan.
 *
 * ── NEGA BU ALOHIDA O'LCHOV ──────────────────────────────────────
 *
 * Status "Yo'lda" bo'lishi mumkin va u to'g'ri ko'rinadi — lekin agar
 * u 35 kundan beri o'zgarmayotgan bo'lsa, jo'natma yo'lda emas, qotib
 * qolgan. Statusning o'zi buni HECH QACHON aytmaydi: tashuvchi
 * "qotib qoldim" degan status yubormaydi.
 */
export const QOTDI_KUN = 7;

export function kunlar(row, hozir = Date.now()) {
  const t = new Date(row?.order?.updatedAt || row?.order?.createdAt || 0).getTime();
  if (!Number.isFinite(t) || !t) return null;
  return Math.floor((hozir - t) / 86400000);
}

/** Yakunlanmagan, lekin uzoq vaqtdan beri qimirlamagan jo'natma. */
export function qotdimi(row, hozir = Date.now()) {
  const g = holatGuruhi(row);
  if (g === 'yetkazilgan' || g === 'qaytarilgan' || GURUH_BY_KEY[g]?.yashirin) return false;
  const k = kunlar(row, hozir);
  return k != null && k >= QOTDI_KUN;
}

// ── Qidiruv — PANELDA ────────────────────────────────────────────
/**
 * ── NEGA SERVERGA YUBORILMAYDI ───────────────────────────────────
 *
 * Kuzatuv API'sining `q` parametri FAQAT buyurtma raqamini qidiradi.
 * Tekshirildi (2026-09-20): `q=ORD-BH2MDY6Y` bitta qator qaytardi,
 * `q=+998915689779` esa — aynan o'sha buyurtmaning telefoni — nol
 * qator. Ism bo'yicha ham nol.
 *
 * Ro'yxat esa panelda TO'LIQ yuklanadi (bo'laklar o'zi yuklanadi,
 * sukutdagi oraliq — "Hammasi"). Ya'ni qidiruvni shu yerda qilish
 * ham tezroq (so'rovsiz, harf yozilishi bilan), ham KENGROQ: telefon,
 * ism, punkt nomi va shtrix-kod bo'yicha ham topadi.
 *
 * ── TELEFONNING OXIRGI 4 RAQAMI ──────────────────────────────────
 *
 * Mijoz telefonda "oxirgi to'rt raqami 9779" deb aytadi — to'liq
 * raqamni eslab o'tirmaydi. Shuning uchun raqamli so'rov telefonning
 * ICHIDAN qidiriladi (`includes`), boshidan emas: "9779" ham,
 * "915689779" ham, "+998 91 568 97 79" ham bir xil topadi.
 */
const faqatRaqam = (s) => String(s || '').replace(/\D/g, '');

/** Qatorning qidiriladigan matni va raqamlari — bir marta hisoblanadi. */
export function qidiruvKaliti(row) {
  const matn = [
    row.orderNumber,
    row.shipment?.barcode,
    row.shipment?.externalId,
    row.recipient?.name,
    row.recipient?.officeName,
    row.recipient?.address,
    row.recipient?.branchCode,
  ].filter(Boolean).join(' ').toLowerCase();

  const raqam = [
    faqatRaqam(row.recipient?.phone),
    faqatRaqam(row.shipment?.barcode),
    faqatRaqam(row.shipment?.externalId),
    faqatRaqam(row.recipient?.branchCode),
  ].filter(Boolean).join(' ');

  return { matn, raqam };
}

/**
 * Qator so'rovga mos keladimi.
 *
 * `kalitlar` — oldindan hisoblangan xarita (`Map`). Uni har qidiruvda
 * qaytadan yasash 260 ta qator uchun sezilmaydi, lekin har harf
 * yozilganda qaytadan hisoblanardi — shuning uchun tashqarida bir
 * marta tayyorlanadi.
 */
export function qidiruvMos(row, so, kalitlar) {
  if (!so) return true;
  const k = kalitlar?.get(row.orderId) || qidiruvKaliti(row);

  const raqamli = faqatRaqam(so);
  // Uchtadan qisqa raqam deyarli hamma qatorga mos keladi — bunday
  // qidiruv natija emas, shovqin beradi. Shuning uchun u matn
  // sifatida qidiriladi.
  if (raqamli.length >= 3 && raqamli.length === so.replace(/[\s+()-]/g, '').length) {
    return k.raqam.includes(raqamli);
  }

  return k.matn.includes(so.toLowerCase().trim());
}

// ── Tashuvchilar ─────────────────────────────────────────────────
// API faqat `bts` va `uzpost` ni ko'radi: tezkor yetkazishda tashqi
// tashuvchi ham, kuzatadigan raqam ham yo'q.
export const CARRIERS = [
  { key: '', label: 'Hammasi' },
  { key: 'bts', label: 'BTS' },
  { key: 'uzpost', label: 'UzPost' },
];

// ── Sana oraliqlari ──────────────────────────────────────────────
/**
 * Chegaralar MAHALLIY yarim tundan hisoblanadi (`kunBoshi` / `kunOxiri`).
 * `new Date('2026-09-18')` ni brauzer UTC yarim tuni deb o'qiydi —
 * O'zbekistonda (UTC+5) "Bugun" besh soatga siljib, tungi jo'natmalar
 * kechagi kunga tushib qolardi.
 *
 * Oraliq buyurtma YARATILGAN vaqtga qo'llanadi (API shunday ishlaydi).
 */
export const DATE_PRESETS = [
  { key: 'all', label: 'Hammasi', range: () => ({ from: null, to: null }) },
  {
    key: 'today',
    label: 'Bugun',
    range: () => { const n = new Date(); return { from: kunBoshi(n), to: kunOxiri(n) }; },
  },
  {
    key: 'yesterday',
    label: 'Kecha',
    // FAQAT kechagi kun — bugun kirmaydi, shuning uchun yuqori chegara
    // ham kechagi kunning oxiri.
    range: () => {
      const k = new Date(); k.setDate(k.getDate() - 1);
      return { from: kunBoshi(k), to: kunOxiri(k) };
    },
  },
  {
    key: 'week',
    label: '7 kun',
    range: () => {
      const b = new Date(); b.setDate(b.getDate() - 6);
      return { from: kunBoshi(b), to: kunOxiri(new Date()) };
    },
  },
  {
    key: 'month',
    label: '1 oy',
    range: () => {
      const b = new Date(); b.setMonth(b.getMonth() - 1);
      return { from: kunBoshi(b), to: kunOxiri(new Date()) };
    },
  },
];

/**
 * Sukut — "1 oy" (foydalanuvchi tanlovi).
 *
 * ESLATMA: sanoq kartalari faqat OYNAGA TUSHGAN qatorlarni sanaydi,
 * ya'ni sondan eskisi kartaga ham, jadvalga ham kirmaydi. Bir oydan
 * eski jo'natmani qidirayotgan operator "Hammasi" ni bosishi kerak —
 * u ro'yxatning birinchi tugmasi bo'lib turibdi.
 *
 * Ilgari "7 kun" edi, keyin "Hammasi" ga o'tkazilgandi (sanoq to'liq
 * ko'rinsin deb); endi kundalik ish oynasi tanlandi — oylar
 * davomidagi yuzlab yakunlangan jo'natma navbatni bosib ketmasin.
 */
export const DEFAULT_PRESET = 'month';
export const defaultRange = () =>
  DATE_PRESETS.find((p) => p.key === DEFAULT_PRESET).range();

// ── Jadval ustunlari ─────────────────────────────────────────────
// Nomlar bitta joyda: sarlavha ham, mobil ko'rinishdagi yorliq ham
// shu ro'yxatdan o'qiydi.
export const COLUMNS = [
  { key: 'orderNumber', label: 'Buyurtma' },
  { key: 'state', label: 'Holat' },
  { key: 'recipient', label: 'Qabul qiluvchi' },
  { key: 'place', label: 'Qayerga' },
  { key: 'barcode', label: 'Shtrix-kod' },
  { key: 'amount', label: 'Summa' },
  { key: 'age', label: 'Harakatsiz' },
];

/** Saralash tartiblari — API qabul qiladigan qiymatlar. */
export const SORTS = [
  { key: 'newest', label: 'Eng yangi' },
  { key: 'oldest', label: 'Eng eski' },
  { key: 'updated', label: 'Oxirgi o‘zgarish' },
];

// ── Sahifalash ───────────────────────────────────────────────────
/**
 * Bitta so'rovda nechta jo'natma olinadi.
 *
 * Kuzatuv API'si `limit` ni 200 da cheklaydi (undan oshsa 422 qaytaradi),
 * shuning uchun "hammasini bitta so'rovda olish" yo'li YO'Q — ro'yxat
 * `offset` bilan bo'lib olinadi. API ruxsat etgan ENG KATTA qiymat
 * olingan: ro'yxat to'liq yuklanishi shart, ya'ni bo'lak qancha katta
 * bo'lsa, so'rov shuncha kam.
 */
export const PAGE_SIZE = 200;

/**
 * Bitta `batch` so'rovidagi eng ko'p jo'natma — API tomonidagi chegara.
 *
 * Ro'yxatda bundan ko'p qator bo'lishi mumkin, ya'ni "hammasini
 * belgilash" bu chegaradan oshib ketishi mumkin. Shuning uchun son bu
 * yerda turadi va interfeys uni oldindan tekshiradi — so'rov behuda
 * tashqariga chiqib, xato bo'lib qaytmasin.
 */
export const BATCH_MAX = 100;

/**
 * Sanoq kartalari uchun avtomatik yuklanadigan eng ko'p bo'lak.
 *
 * Kartalardagi son BUTUN ro'yxat ustidan hisoblanadi, ya'ni yarmi
 * yuklangan holat yaramaydi: karta avval "12" deb turib, keyin "23" ga
 * sakrab o'zgarardi. To'siq faqat cheksiz aylanishdan saqlaydi:
 * 25 bo'lak x 200 = 5000 yozuv, bugungi hajmdan (264) yigirma barobar
 * ko'p. Unga yetilsa ro'yxat CHALA ekani sarlavhada ochiq yoziladi.
 */
export const MAX_AVTO_SAHIFA = 25;

// ── Ko'rsatiladigan status matni ─────────────────────────────────
/**
 * API bilmagan statuslarning VAQTINCHALIK tarjimasi.
 *
 * Bu jadval printsipial ravishda BO'SH bo'lishi kerak — statuslar
 * ro'yxati kuzatuv API'sining `/dictionary` javobida turadi. Lekin
 * tashuvchi lug'atga kirmagan status yuborsa, panel xom qiymatni
 * (`ready_for_delivery`) ko'rsatishga majbur bo'ladi va operator uni
 * o'qiy olmaydi.
 *
 * Har bir qator — gateway lug'atiga qo'shilishi kerak bo'lgan
 * kamchilik; qo'shilgach bu yerdan O'CHIRILADI (API tarjimasi baribir
 * USTUN turadi, ya'ni jadval eskirsa ham zarar qilmaydi).
 */
export const NOMALUM_STATUS = {
  // 2026-09-19: jonlida 1 ta jo'natmada uchradi, lug'atda yo'q.
  // `guruh` — API uni `unknown` deb beradi, ya'ni tarjimasiz qolsa
  // jo'natma "Noma'lum" kartasiga tushib, operator uchun yo'qolardi.
  // Uyga yetkazishda "Yetkazishga tayyor" — bu yo'lda degani; olib
  // ketishda esa u yuqorida `olishgaTayyormi()` da ushlanadi.
  ready_for_delivery: { label: 'Yetkazishga tayyor', guruh: 'yolda' },
  // UzPost (Shipox) — jo'natma yopildi; jonli bazada 6/6 holatda buyurtma `delivered`.
  completed: { label: 'Yakunlandi', guruh: 'yetkazilgan' },
};

/** Vaqtinchalik jadvaldan yozuv topadi (xom qiymat ham, kalit ham bo'yicha). */
const nomalumYozuv = (xom) => NOMALUM_STATUS[kalit(xom)] || NOMALUM_STATUS[xom] || null;

/**
 * Matn TARJIMA emas, xom mashina kalitimi?
 *
 * ── NEGA BU TEKSHIRUV KERAK ──────────────────────────────────────
 *
 * Operator ekranida `ready_for_delivery` degan yozuv chiqib qoldi.
 * Sabab: gateway'ning JONLI javobida `knownStatus` maydoni UMUMAN
 * yo'q, panel esa uni saqlangan qiymat ustiga yozib, `undefined`
 * qilib qo'yardi. `knownStatus !== false` sharti esa `undefined` da
 * ham o'tadi — ya'ni tarjimasiz status "tarjima qilingan" deb
 * hisoblanib, xom kalit to'g'ridan-to'g'ri ekranga chiqardi.
 *
 * Bayroqqa ishonish o'rniga MATNNING O'ZIGA qaraymiz: `snake_case`
 * ko'rinishidagi, faqat kichik lotin harfi va pastki chiziqdan iborat
 * matn — bu tarjima emas, kalit. BTS'ning "Yetkazildi" si bu qoidaga
 * tushmaydi (bosh harf bor, pastki chiziq yo'q), ya'ni haqiqiy
 * tarjimalar zarar ko'rmaydi.
 */
const xomKalitmi = (matn) => /^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(String(matn || '').trim());

/** API matni ishlatishga yaroqlimi. */
const tarjimaBor = (shipment) => Boolean(shipment?.statusLabel)
  && shipment.knownStatus !== false
  && !xomKalitmi(shipment.statusLabel);

/**
 * TASHUVCHI SO'ZINI OPERATOR TILIGA O'GIRISH.
 *
 * API tarjimasi to'g'ri, lekin u tashuvchining ICHKI atamasi: operator
 * "Biriktirilmagan" ni o'qib, nimaga biriktirilmaganini va o'zi nima
 * qilishi kerakligini bilmaydi.
 *
 * `created` guruhidagi uchala status ham BITTA narsani anglatadi —
 * jo'natma ochilgan, lekin tashuvchi uni hali olib ketmagan, ya'ni
 * mahsulot hamon BIZDA:
 *
 *   uzpost `unassigned`  "Biriktirilmagan"  — 11 ta
 *   bts kod 100          "Jo'natuvchida"    — 10 ta
 *   bts (kodsiz/xomsiz)  "Yaratildi"        —  2 ta
 *
 * Bitta ma'noga bitta matn: uchalasi bir xil yoziladi, aks holda
 * operator ular orasida farq bor deb o'ylab qidirardi. Xom status
 * yo'qolmaydi — u tafsilot oynasida turadi.
 *
 * Qoida XOM QIYMATGA emas, GURUHGA bog'langan: yuqoridagi uchtadan
 * bittasida `statusRaw` ham, `statusCode` ham `null` (BTS shunday
 * yuboradi), ya'ni kalit bo'yicha jadval uni topa olmasdi.
 */
const BIZDA_MATN = 'Tashuvchi hali olmagan';

/**
 * Jadval va tafsilot oynasida ko'rsatiladigan holat matni.
 *
 * ── ANIQ STATUS, QO'POL GURUH EMAS ───────────────────────────────
 *
 * Bu yerda tashuvchining ANIQ holati ko'rsatiladi ("Saralash
 * markazida"), guruh emas ("Yo'lda"). Guruh kartalar va filtr uchun
 * kerak, lekin qatorda u operatordan ma'lumotni yashirardi: BTS da
 * "Jo'natish ofisida", "Saralash markazida" va "Kuryer yetkazmoqda" —
 * uchalasi ham "Yo'lda" bo'lib ko'rinardi.
 *
 * Tartib: aniqlashtirish → API tarjimasi → vaqtinchalik jadval → guruh.
 */
export function holatMatni(shipment, pickupType) {
  if (!shipment) return '—';
  // Qaytgan jo'natmada gateway "Bekor qilindi" deydi (buyurtma bekor
  // qilingani uchun) — operatorga tashuvchining haqiqati kerak.
  if (kalit(shipment.statusRaw).includes('return')) return 'Qaytarildi';
  if (shipment.statusCode === BTS_MUDDATI_TUGADI) return 'Muddati tugadi — qaytadi';

  // Olib ketish buyurtmasida "Yetkazildi" chalg'itadi — pastga qarang.
  const aniq = olibKetildimi(shipment, pickupType);
  if (aniq) return aniq;

  // Aniqlashtirish API tarjimasidan USTUN turadi — yuqoridagi
  // `BIZDA_MATN` izohiga qarang.
  if (shipment.state === 'created') return BIZDA_MATN;

  if (tarjimaBor(shipment)) return shipment.statusLabel;

  const zaxira = nomalumYozuv(shipment.statusRaw);
  if (zaxira) return zaxira.label;

  const xom = shipment.statusRaw;

  // Tarjimasi umuman yo'q: xom qiymat ko'rsatiladi va yonida
  // ogohlantirish belgisi chiqadi (`knownStatus === false`).
  return shipment.statusLabel || xom || shipment.stateLabel || '—';
}

/**
 * Qatordagi holat matni — GURUHGA mos.
 *
 * Do'kon buyurtmani `delivered` deb yopgan, tashuvchi esa eski holatda
 * qolib ketgan bo'lishi mumkin ("Tashuvchi hali olmagan", "Olishga
 * tayyor"). "Yetkazilgan" kartasida bunday matn chalg'itadi — tashuvchining
 * xom holati tafsilot oynasidagi vaqt chizig'ida ko'rinadi.
 */
export function qatorMatni(row) {
  const pickup = row?.recipient?.pickupType;
  if (holatGuruhi(row) === 'yetkazilgan') return pickup === 'pickup' ? 'Mijoz olib ketdi' : 'Yetkazildi';
  return holatMatni(row?.shipment, pickup);
}

/** Tarjimasi topilmadimi — ogohlantirish belgisi shunga qarab chiqadi. */
export const holatNomalum = (shipment) =>
  Boolean(shipment)
  && !tarjimaBor(shipment)
  && shipment.state !== 'created'
  && !nomalumYozuv(shipment.statusRaw);

/**
 * "Yetkazildi" MI yoki "mijoz olib ketdi" MI.
 *
 * ── NEGA BU FARQ MUHIM ───────────────────────────────────────────
 *
 * Buyurtmaning 221 tasi (326 dan) — OLIB KETISH: jo'natma pochta yoki
 * BTS bo'limiga boradi, mijoz o'zi borib oladi. Bunday buyurtmada
 * "Yetkazildi" ikki xil o'qiladi: "bo'limga yetib bordi" ham, "mijoz
 * olib ketdi" ham.
 *
 * ── QAYSI BIRI EKANI TEKSHIRILDI ─────────────────────────────────
 *
 * BTS ning o'z kuzatuv sahifasida to'liq hodisalar ro'yxati ko'rinadi.
 * Uchta yetkazilgan jo'natmada tartib bir xil: "Belgilangan joyga etib
 * keldi" → "Qabul qiluvchiga sms yuborildi" → "Jo'natma yetkazib
 * berildi" (kod 1200 shu yerda). Oxirgi ikkisi orasida 20 daqiqadan
 * 6 soatgacha farq bor — demak 1200 mijoz haqiqatan olib ketgan payt.
 */
function olibKetildimi(shipment, pickupType) {
  if (pickupType !== 'pickup') return null;
  if (shipment.state !== 'delivered') return null;

  // ── BITTA MA'NOGA BITTA MATN ────────────────────────────────
  //
  // Bu yerda tashuvchining xom qiymati ajratilmaydi: olib ketish
  // buyurtmasida `delivered` (BTS 1200), `issued` va
  // `issued_to_recipient` — hammasi bitta narsani anglatadi, mijoz
  // mahsulotni qo'liga olgan.
  //
  // Ilgari faqat umumiy "yetkazildi" aniqlashtirilardi va natijada
  // jonlida 24 ta qator "Mijoz olib ketdi", 23 tasi esa "Mijozga
  // topshirildi" deb turardi — bir xil holat, ikki xil yozuv.
  // Operator ro'yxatni ko'z bilan kezganda bu farqni MA'NOLI deb
  // o'ylab, orasida nima farq borligini qidirardi.
  return 'Mijoz olib ketdi';
}

/**
 * Yakunlangan jo'natma AYNAN nima bilan yakunlangani.
 *
 * Tafsilot oynasida ko'rsatiladi. Qisqa yorliq ("Mijoz oldi") savolni
 * yopadi, lekin "buni kim va nimaga asoslanib aytyapti" degan savol
 * qoladi — ayniqsa operator mijozga "siz olgansiz" deb aytishga
 * to'g'ri kelganda. Shuning uchun bu yerda SHARTI yozib qo'yiladi.
 */
export function yakunIzohi(row) {
  const s = row?.shipment;
  if (!s || holatGuruhi(row) !== 'yetkazilgan') return null;

  const pickup = row.recipient?.pickupType === 'pickup';
  const manba = s.statusCode != null
    ? `${row.carrierLabel || 'Tashuvchi'} kodi ${s.statusCode}`
    : `${row.carrierLabel || 'Tashuvchi'}: ${s.statusRaw || '—'}`;

  return pickup
    ? `Mijoz mahsulotni bo‘limdan OLIB KETGAN (${manba}). Bu "bo‘limga yetib keldi" degani emas — `
      + 'bo‘limda kutayotgan jo‘natma "Olishga tayyor" guruhida turadi.'
    : `Kuryer mijozga yetkazib bergan (${manba}).`;
}
