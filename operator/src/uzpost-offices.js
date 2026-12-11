/**
 * UzPost bo'limlari — TO'LIQ ro'yxat, tashuvchining o'zidan.
 *
 * ── NEGA ───────────────────────────────────────────────────────────
 *
 * Ilgari ro'yxat faqat O'Z buyurtmalarimizdan yig'ilardi: hali hech
 * kimga jo'natmagan bo'lim (masalan "Тошкент почтамти 100000")
 * umuman chiqmasdi. UzPost (Shipox platformasi) esa barcha
 * bo'limlarni OCHIQ endpointda beradi — token kerak emas:
 *
 *   GET https://prodapi.pochta.uz/api/v1/public/warehouses
 *   → data.total = 1775, data.list[] — bitta so'rovda hammasi
 *
 * O'lchandi (2026-10-29): 1775 tadan postcode 1775/1775, jurisdiction
 * 1775/1775, koordinata 1770/1775. `id` — do'kon buyurtmalaridagi
 * `pickupOffice.officeId` ning aynan o'zi (3350884 → Yangibozor).
 *
 * ── KESH ───────────────────────────────────────────────────────────
 *
 * Ro'yxat ~3 MB va kamdan-kam o'zgaradi. Xotirada saqlanadi va
 * `data/uzpost-offices.json` ga yoziladi: UzPost javob bermay qolsa
 * ham oxirgi ro'yxat bilan ishlayveradi. Eskirgani orqa fonda
 * yangilanadi — operator kutib qolmaydi.
 */
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const URL_ = 'https://prodapi.pochta.uz/api/v1/public/warehouses';
const FAYL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'uzpost-offices.json');
const YANGILASH_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 30000;

let katalog = null;      // { at, list }
let yuklanmoqda = null;  // bitta umumiy Promise — parallel so'rovlar takrorlanmasin

/**
 * Qidiruv uchun matnni bir xil ko'rinishga keltirish.
 *
 * Bo'lim nomlari aralash: ruscha kirill ("Кунградский район"),
 * o'zbekcha kirill ("Тошкент почтамти"), lotin ("Qo'ng'irot").
 * Operator esa odatda lotinda yozadi. Hammasi lotinga o'giriladi,
 * tutuq belgilari olib tashlanadi, x/h va q/k tenglashtiriladi —
 * "toshkent", "Тошкент", "qo'ng'irot", "Қўнғирот" bir xil topiladi.
 */
const KIRILL = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};
export const fold = (s) => String(s ?? '')
  .toLowerCase()
  .replace(/[а-яёўқғҳ]/g, (h) => KIRILL[h] ?? h)
  .replace(/[ʻʼ'`’‘]/g, '')
  .replace(/x/g, 'h')
  .replace(/q/g, 'k')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

/** UzPost yozuvi → `pickupOffice` shakli (do'kon yozadigan maydonlar). */
function normallashtir(w) {
  const postcode = w.postcode?.name ? String(w.postcode.name) : null;
  const office = {
    officeId: w.id,
    name: String(w.name || '').trim(),
    address: String(w.address || w.address_ru || '').trim(),
    lat: w.lat ?? null,
    long: w.lon ?? null,
    postcode,
    jurisdictionId: w.jurisdiction?.id ?? null,
    cityCode: null,
    branchCode: null,
  };
  const izlash = fold([
    office.name, w.public_name, office.address, w.address_ru, w.address_en,
    w.jurisdiction?.name, postcode,
  ].filter(Boolean).join(' '));
  return { office, izlash, nom: fold(office.name) };
}

async function tortish() {
  const res = await fetch(URL_, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`UzPost bo'limlari: HTTP ${res.status}`);
  const json = await res.json();
  const list = (json?.data?.list || []).filter((w) => w?.id && w?.name);
  // Bo'sh yoki keskin qisqargan javob — xato deb hisoblanadi, eski
  // ro'yxat almashtirilmaydi.
  if (list.length < 500) throw new Error(`UzPost bo'limlari: faqat ${list.length} ta keldi`);
  const at = Date.now();
  const tmp = `${FAYL}.tmp`;
  await writeFile(tmp, JSON.stringify({ at, list }));
  await rename(tmp, FAYL);
  return { at, list };
}

function ornat({ at, list }) {
  katalog = { at, list: list.map(normallashtir) };
  return katalog;
}

function yangila() {
  if (!yuklanmoqda) {
    yuklanmoqda = tortish()
      .then(ornat)
      .catch((e) => { console.warn('[uzpost-offices]', e.message); return katalog; })
      .finally(() => { yuklanmoqda = null; });
  }
  return yuklanmoqda;
}

/**
 * To'liq ro'yxat yoki `null` (hech qachon yuklanmagan va UzPost ham
 * javob bermasa — chaqiruvchi eski usulga qaytadi).
 */
export async function uzpostKatalog() {
  if (!katalog) {
    try {
      ornat(JSON.parse(await readFile(FAYL, 'utf8')));
    } catch {
      await yangila();
    }
  }
  if (katalog && Date.now() - katalog.at > YANGILASH_MS) yangila();
  return katalog?.list ?? null;
}

/**
 * Katalogdan qidirish.
 *
 * Har bir so'z (token) matnda bo'lishi shart. Tartib: indeks aniq mos
 * → indeks bilan boshlanadi → nomida bor → ko'p ishlatilgan.
 * `mashhur(office)` — o'z buyurtmalarimizdagi soni.
 */
export function uzpostQidir(list, q, mashhur, limit = 50) {
  const so = fold(q);
  const tokenlar = so.split(' ').filter(Boolean);

  const natija = [];
  for (const x of list) {
    if (!tokenlar.every((t) => x.izlash.includes(t))) continue;
    const pc = x.office.postcode || '';
    let ball = Math.min(mashhur(x.office), 50);
    if (pc === so) ball += 1000;
    else if (so && pc.startsWith(so)) ball += 300;
    if (so && x.nom.includes(so)) ball += 100;
    if (so && x.nom.startsWith(so)) ball += 50;
    natija.push({ x, ball });
  }
  natija.sort((a, b) => b.ball - a.ball || a.x.office.name.localeCompare(b.x.office.name));
  return natija.slice(0, limit).map((r) => r.x.office);
}
