/**
 * Tayyor javoblar — Izohlar bo'limidagi javob shablonlari.
 *
 * ── QAYERDA SAQLANADI ────────────────────────────────────────────
 *
 * `data/reply-templates.json` — panelning O'Z fayli, do'kon bazasiga
 * tegmaydi (`tracking-hidden.json` bilan bir xil yondashuv). Ro'yxat
 * UMUMIY: bir operator qo'shgan shablonni hamma ko'radi, SSE signali
 * (`reply_templates_changed`) boshqalarning ekranini darhol yangilaydi.
 *
 * Fayl yo'q bo'lsa — 6 ta boshlang'ich shablon bilan ochiladi. Ularni
 * ham tahrirlash va o'chirish mumkin: shablon operatorlarniki.
 *
 * ── O'RNINI BOSUVCHILAR ──────────────────────────────────────────
 *
 *   {ism}      — mijozning ismi (yo'q bo'lsa «hurmatli mijoz»)
 *   {mahsulot} — mahsulot nomi
 *
 * Ular BRAUZERDA, shablon tanlanganda to'ldiriladi — operator yuborishdan
 * oldin tayyor matnni ko'radi va tuzatadi.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './orders.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DATA_DIR, 'reply-templates.json');

export const KINDS = { mamnun: 'Mamnun mijozga', etiroz: 'E’tirozi bor mijozga' };
const MAX_TITLE = 60;
const MAX_TEXT = 1000;
const MAX_ITEMS = 100;

/**
 * Boshlang'ich shablonlar. Ohang do'konning mavjud javoblaridan olingan:
 * samimiy, «Rahmat! ❤️», muammoda — YouTube videosi yoki Support.
 * Va'da (pul qaytarish, chegirma) yo'q — buni faqat operator bera oladi.
 */
const DEFAULTS = [
  {
    kind: 'mamnun',
    title: 'Rahmat — mahsulot yoqdi',
    text: 'Katta rahmat, {ism}! ❤️ Xaridingiz sizga yoqqanidan juda xursandmiz. Connect Mobile’ni tanlaganingiz uchun minnatdormiz — yana kutib qolamiz! 🙌',
  },
  {
    kind: 'mamnun',
    title: 'Batafsil izoh uchun',
    text: 'Assalomu alaykum, {ism}! Batafsil va iliq izohingiz uchun rahmat 😊 Bunday fikrlar boshqa xaridorlarga ham to‘g‘ri tanlov qilishda yordam beradi. Mahsulot sizga uzoq va sifatli xizmat qilsin!',
  },
  {
    kind: 'mamnun',
    title: 'Taklif uchun rahmat',
    text: 'Rahmat, {ism}! ❤️ Taklifingizni albatta inobatga olamiz — xizmatimizni yaxshilashda aynan shunday fikrlar yordam beradi. Bizni kuzatib boring, yangiliklar ko‘p bo‘ladi ⚡️',
  },
  {
    kind: 'etiroz',
    title: 'Uzr — yordam beramiz',
    text: 'Assalomu alaykum, {ism}. Noqulaylik uchun chin dildan uzr so‘raymiz 🙏 Muammoni tezroq hal qilishimiz uchun ilovadagi Support bo‘limiga yozing — mutaxassisimiz albatta yordam beradi.',
  },
  {
    kind: 'etiroz',
    title: 'Yetkazish / qadoq muammosi',
    text: 'Hurmatli {ism}, buyurtmangizni yetkazishda yuzaga kelgan muammo uchun uzr so‘raymiz. Bu holatni pochta xizmati bilan alohida ko‘rib chiqamiz va takrorlanmasligi uchun choralar ko‘ramiz. Qo‘shimcha savollar bo‘lsa, Support bo‘limiga yozing 🙏',
  },
  {
    kind: 'etiroz',
    title: 'Foydalanish bo‘yicha video',
    text: 'Assalomu alaykum, {ism}! Fikringiz uchun rahmat. Mahsulotdan to‘g‘ri foydalanish bo‘yicha YouTube kanalimizda batafsil video bor — ko‘rib chiqishingizni tavsiya qilamiz. Muammo saqlanib qolsa, Support bo‘limiga yozing, albatta yordam beramiz 🙌',
  },
];

const newId = () => crypto.randomBytes(6).toString('hex');
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cleanText = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const operatorOf = (s) => s?.name || s?.login || 'Operator';

let cache = null;

function load() {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(readFileSync(FILE, 'utf8'));
    cache = Array.isArray(parsed?.items) ? parsed.items : [];
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`[shablon] fayl o'qilmadi, boshlang'ichlari olinadi: ${e.message}`);
    const at = new Date().toISOString();
    cache = DEFAULTS.map((d) => ({ id: newId(), ...d, builtin: true, createdAt: at, createdBy: 'Tizim' }));
  }
  return cache;
}

/** Vaqtinchalik faylga yozib, keyin almashtiradi — yarim yozilgan fayl qolmasin. */
function save(items) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ items }, null, 2));
  renameSync(tmp, FILE);
  cache = items;
}

function validate({ kind, title, text }) {
  if (!KINDS[kind]) throw new ApiError(400, 'Turi noto‘g‘ri — «mamnun» yoki «etiroz» bo‘lishi kerak');
  const t = clean(title);
  const x = cleanText(text);
  if (!t) throw new ApiError(400, 'Shablon nomini yozing');
  if (t.length > MAX_TITLE) throw new ApiError(400, `Nom juda uzun: ${t.length} / ${MAX_TITLE}`);
  if (!x) throw new ApiError(400, 'Javob matnini yozing');
  if (x.length > MAX_TEXT) throw new ApiError(400, `Matn juda uzun: ${x.length} / ${MAX_TEXT}`);
  return { kind, title: t, text: x };
}

export const listTemplates = () => load();

export function addTemplate(body = {}, session) {
  const items = load();
  if (items.length >= MAX_ITEMS) throw new ApiError(400, `Shablonlar soni ${MAX_ITEMS} tadan oshmasin`);
  const v = validate(body);
  const item = { id: newId(), ...v, builtin: false, createdAt: new Date().toISOString(), createdBy: operatorOf(session) };
  save([...items, item]);
  console.log(`[shablon] qo'shildi «${item.title}» · ${item.createdBy}`);
  return item;
}

export function updateTemplate(id, body = {}, session) {
  const items = load();
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) throw new ApiError(404, 'Shablon topilmadi — ehtimol boshqa operator o‘chirgan');
  const v = validate({ ...items[i], ...body });
  const item = { ...items[i], ...v, updatedAt: new Date().toISOString(), updatedBy: operatorOf(session) };
  save(items.map((x, k) => (k === i ? item : x)));
  console.log(`[shablon] tahrirlandi «${item.title}» · ${item.updatedBy}`);
  return item;
}

export function removeTemplate(id, session) {
  const items = load();
  const item = items.find((x) => x.id === id);
  if (!item) throw new ApiError(404, 'Shablon topilmadi — ehtimol boshqa operator o‘chirgan');
  save(items.filter((x) => x.id !== id));
  console.log(`[shablon] o'chirildi «${item.title}» · ${operatorOf(session)}`);
  return { id };
}
