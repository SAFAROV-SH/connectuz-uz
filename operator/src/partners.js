/**
 * Hamkorlar — operator uchun kontaktlar ma'lumotnomasi.
 *
 * ── IKKI MANBA ───────────────────────────────────────────────────
 *
 * 1. POCHTA (va boshqa xizmat) HAMKORLARI — `data/partners.json`.
 *    Panelning o'z fayli: operatorlar o'zi qo'shadi va tahrirlaydi
 *    (call-center raqami, mas'ul menejer, Telegram). Shu faylda
 *    «Doimiy ma'lumotlar» ham turadi — operator uchun qoidalar
 *    («jo'natma kechiksa — Baxtiyor Jo'rayevga yozing»).
 *
 * 2. MAHSULOT HAMKORLARI — FAQAT O'QILADI. Product manager ularni
 *    `search` panelining «Yetkazib beruvchilar» bo'limida yuritadi:
 *    hamkor = do'kon bazasidagi `locations` hujjati, telefon / mas'ul /
 *    biriktirish esa o'sha panelning `.state/suppliers.json` faylida.
 *    Bu yerda xuddi o'sha qoidalar bilan yig'iladi (`search/src/suppliers.js`
 *    → `buildModel`): biriktirilgan nuqtalar — filiallar, brendlar —
 *    hamkorning mahsulotlaridan. Tahrir faqat o'sha sahifada.
 *
 * Do'kon bazasiga hech narsa YOZILMAYDI.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './orders.js';
import { getDb } from './mongo.js';

const DATA_DIR = process.env.PARTNERS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DATA_DIR, 'partners.json');
// Product manager kartalari — `search` panelining fayli (faqat o'qiladi).
const PM_CARDS = process.env.PM_SUPPLIERS_FILE || '/var/www/connectuz.uz/search/.state/suppliers.json';

export const CATEGORIES = {
  pochta: 'Pochta hamkorlari',
  boshqa: 'Boshqa hamkorlar',
};

const MAX = { name: 80, label: 40, number: 30, cname: 80, role: 120, note: 600, pnote: 1000, title: 120, text: 1500 };
const MAX_PHONES = 6;
const MAX_CONTACTS = 8;
const MAX_PARTNERS = 200;
const MAX_NOTES = 300;

const bad = (m) => new ApiError(400, m);
const newId = () => crypto.randomBytes(6).toString('hex');
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cleanText = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const who = (s) => s?.name || s?.login || 'Operator';

function lim(v, max, nom) {
  if (v.length > max) throw bad(`${nom} juda uzun: ${v.length} / ${max}`);
  return v;
}

/**
 * Telefon: O'zbek raqami `+998 71 207 08 09` ko'rinishiga keltiriladi,
 * qisqa raqam (call-center: `1165`) o'zgarmaydi.
 */
export function normalizePhone(raw) {
  const s = clean(raw);
  if (!s) return null;
  let d = s.replace(/\D/g, '');
  if (/^\d{3,6}$/.test(s.replace(/[\s-]/g, ''))) return d;              // qisqa raqam
  if (d.length === 9) d = `998${d}`;
  if (d.length === 12 && d.startsWith('998')) {
    return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  }
  if (s.startsWith('+') && d.length >= 8 && d.length <= 15) return `+${d}`;
  throw bad(`Telefon raqami noto‘g‘ri: «${s.slice(0, 30)}»`);
}

/** Telegram: `https://t.me/x`, `t.me/x`, `@x`, `x` → `@x`. */
export function normalizeTelegram(raw) {
  let s = clean(raw);
  if (!s) return null;
  s = s.replace(/^https?:\/\//i, '').replace(/^(t|telegram)\.me\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(s)) throw bad(`Telegram nomi noto‘g‘ri: «${String(raw).slice(0, 40)}»`);
  return `@${s}`;
}

// ── Boshlang'ich ma'lumot (foydalanuvchi bergan) ─────────────────
function seed() {
  const at = new Date().toISOString();
  const uz = newId();
  const bts = newId();
  return {
    partners: [
      {
        id: uz, name: 'UzPost', category: 'pochta',
        phones: [{ label: 'Call Center', number: '1165' }],
        contacts: [{
          id: newId(), name: 'Baxtiyor Jo‘rayev', role: 'Pochta bo‘yicha muammolar menejeri',
          phone: null, telegram: '@bahtiyor1976',
          note: 'Jo‘natma belgilangan muddatdan kechiksa yoki shunga o‘xshash pochta muammolari bo‘lsa, yozing.',
        }],
        note: null, createdAt: at, createdBy: 'Tizim', updatedAt: at, updatedBy: 'Tizim',
      },
      {
        id: bts, name: 'BTS Pochta', category: 'pochta',
        phones: [{ label: 'Call Center', number: '+998 71 207 08 09' }],
        contacts: [], note: null, createdAt: at, createdBy: 'Tizim', updatedAt: at, updatedBy: 'Tizim',
      },
    ],
    notes: [
      {
        id: newId(), partnerId: uz, title: 'Muammo yuzaga kelsa',
        text: 'Kechikkan jo‘natma yoki boshqa pochta muammosi bo‘yicha Baxtiyor Jo‘rayevga Telegram orqali yozing: @bahtiyor1976',
        createdAt: at, createdBy: 'Tizim', updatedAt: at, updatedBy: 'Tizim',
      },
    ],
  };
}

// ── Fayl ─────────────────────────────────────────────────────────
let cache = null;

function load() {
  if (cache) return cache;
  try {
    const d = JSON.parse(readFileSync(FILE, 'utf8'));
    cache = { partners: Array.isArray(d?.partners) ? d.partners : [], notes: Array.isArray(d?.notes) ? d.notes : [] };
  } catch (e) {
    if (e.code !== 'ENOENT') {
      // Buzilgan faylni boshlang'ich ma'lumot bilan USTIDAN yozmaymiz — xato ko'rinsin.
      console.error(`[hamkor] partners.json o'qilmadi: ${e.message}`);
      throw new ApiError(500, 'Hamkorlar fayli o‘qilmadi — administratorga xabar bering');
    }
    cache = seed();
    save(cache);
  }
  return cache;
}

function save(next) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 1));
  renameSync(tmp, FILE);
  cache = next;
}

// ── Tekshirish ───────────────────────────────────────────────────
function cleanPartner(body = {}) {
  const name = lim(clean(body.name), MAX.name, 'Nom');
  if (!name) throw bad('Hamkor nomini yozing');
  const category = CATEGORIES[body.category] ? body.category : 'pochta';

  const phones = (Array.isArray(body.phones) ? body.phones : [])
    .map((p) => ({ label: lim(clean(p?.label), MAX.label, 'Telefon yorlig‘i') || null, number: normalizePhone(p?.number) }))
    .filter((p) => p.number);
  if (phones.length > MAX_PHONES) throw bad(`Telefon ko‘pi bilan ${MAX_PHONES} ta`);

  const contacts = (Array.isArray(body.contacts) ? body.contacts : []).map((c) => ({
    id: /^[0-9a-f]{12}$/.test(String(c?.id)) ? String(c.id) : newId(),
    name: lim(clean(c?.name), MAX.cname, 'Kontakt ismi') || null,
    role: lim(clean(c?.role), MAX.role, 'Lavozim') || null,
    phone: normalizePhone(c?.phone),
    telegram: normalizeTelegram(c?.telegram),
    note: lim(cleanText(c?.note), MAX.note, 'Kontakt izohi') || null,
  })).filter((c) => c.name || c.phone || c.telegram || c.note);
  if (contacts.length > MAX_CONTACTS) throw bad(`Kontakt ko‘pi bilan ${MAX_CONTACTS} ta`);
  for (const c of contacts) {
    if (!c.name && (c.phone || c.telegram)) throw bad('Kontaktning ismini yozing');
  }

  const note = lim(cleanText(body.note), MAX.pnote, 'Izoh') || null;
  return { name, category, phones, contacts, note };
}

function cleanNote(body = {}, partners) {
  const title = lim(clean(body.title), MAX.title, 'Sarlavha');
  const text = lim(cleanText(body.text), MAX.text, 'Matn');
  if (!title && !text) throw bad('Qoida matnini yozing');
  const partnerId = body.partnerId ? String(body.partnerId) : null;
  if (partnerId && !partners.some((p) => p.id === partnerId)) throw bad('Hamkor topilmadi — ro‘yxatdan tanlang');
  return { title: title || null, text: text || null, partnerId };
}

// ── O'qish ───────────────────────────────────────────────────────
export function listPartners() {
  const d = load();
  return { partners: d.partners, notes: d.notes, categories: CATEGORIES };
}

// ── Amallar: hamkor ──────────────────────────────────────────────
export function addPartner(body, session) {
  const d = load();
  if (d.partners.length >= MAX_PARTNERS) throw bad(`Hamkorlar ${MAX_PARTNERS} tadan oshmasin`);
  const v = cleanPartner(body);
  if (d.partners.some((p) => p.name.toLowerCase() === v.name.toLowerCase())) throw bad(`«${v.name}» allaqachon bor`);
  const at = new Date().toISOString();
  const p = { id: newId(), ...v, createdAt: at, createdBy: who(session), updatedAt: at, updatedBy: who(session) };
  save({ ...d, partners: [...d.partners, p] });
  console.log(`[hamkor] qo'shildi «${p.name}» · ${who(session)}`);
  return p;
}

export function updatePartner(id, body, session) {
  const d = load();
  const old = d.partners.find((p) => p.id === String(id));
  if (!old) throw new ApiError(404, 'Hamkor topilmadi — ehtimol boshqa operator o‘chirgan');
  const v = cleanPartner({ ...old, ...body });
  if (d.partners.some((p) => p.id !== old.id && p.name.toLowerCase() === v.name.toLowerCase())) throw bad(`«${v.name}» allaqachon bor`);
  const p = { ...old, ...v, updatedAt: new Date().toISOString(), updatedBy: who(session) };
  save({ ...d, partners: d.partners.map((x) => (x.id === p.id ? p : x)) });
  console.log(`[hamkor] tahrirlandi «${p.name}» · ${who(session)}`);
  return p;
}

/** Hamkor o'chadi; uning qoidalari YO'QOLMAYDI — umumiy qoidaga aylanadi. */
export function removePartner(id, session) {
  const d = load();
  const old = d.partners.find((p) => p.id === String(id));
  if (!old) throw new ApiError(404, 'Hamkor topilmadi — ehtimol boshqa operator o‘chirgan');
  save({
    partners: d.partners.filter((p) => p.id !== old.id),
    notes: d.notes.map((n) => (n.partnerId === old.id ? { ...n, partnerId: null, partnerName: old.name } : n)),
  });
  console.log(`[hamkor] o'chirildi «${old.name}» · ${who(session)}`);
  return { id: old.id };
}

// ── Amallar: doimiy ma'lumot (qoida) ─────────────────────────────
export function addNote(body, session) {
  const d = load();
  if (d.notes.length >= MAX_NOTES) throw bad(`Qoidalar ${MAX_NOTES} tadan oshmasin`);
  const v = cleanNote(body, d.partners);
  const at = new Date().toISOString();
  const n = { id: newId(), ...v, createdAt: at, createdBy: who(session), updatedAt: at, updatedBy: who(session) };
  save({ ...d, notes: [...d.notes, n] });
  console.log(`[hamkor] qoida qo'shildi «${n.title || n.text.slice(0, 40)}» · ${who(session)}`);
  return n;
}

export function updateNote(id, body, session) {
  const d = load();
  const old = d.notes.find((n) => n.id === String(id));
  if (!old) throw new ApiError(404, 'Qoida topilmadi — ehtimol boshqa operator o‘chirgan');
  const v = cleanNote({ ...old, ...body }, d.partners);
  const n = { ...old, ...v, partnerName: v.partnerId ? undefined : old.partnerName, updatedAt: new Date().toISOString(), updatedBy: who(session) };
  save({ ...d, notes: d.notes.map((x) => (x.id === n.id ? n : x)) });
  console.log(`[hamkor] qoida tahrirlandi «${n.title || ''}» · ${who(session)}`);
  return n;
}

export function removeNote(id, session) {
  const d = load();
  const old = d.notes.find((n) => n.id === String(id));
  if (!old) throw new ApiError(404, 'Qoida topilmadi — ehtimol boshqa operator o‘chirgan');
  save({ ...d, notes: d.notes.filter((n) => n.id !== old.id) });
  console.log(`[hamkor] qoida o'chirildi «${old.title || ''}» · ${who(session)}`);
  return { id: old.id };
}

// ── Mahsulot hamkorlari (product manager sahifasidan) ───────────
const sid = (v) => (v == null ? null : String(v));
const brandKey = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');

function readPmCards() {
  try {
    const d = JSON.parse(readFileSync(PM_CARDS, 'utf8'));
    return { cards: d && typeof d.cards === 'object' ? d.cards : {}, updatedAt: d?.updatedAt || null };
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`[hamkor] PM kartalari o'qilmadi: ${e.message}`);
    return { cards: {}, updatedAt: null };   // PM hali hech narsa kiritmagan
  }
}

let snap = null;
let loading = null;
const SNAP_TTL = 5 * 60e3;

async function loadSnap() {
  const db = await getDb();
  const [locations, brands, products] = await Promise.all([
    db.collection('locations').find({}, { projection: { name: 1, address: 1, isActive: 1 } }).toArray(),
    db.collection('brands').find({}, { projection: { title: 1 } }).toArray(),
    db.collection('products').find({}, { projection: { brand: 1, location: 1, locations: 1, status: 1 } }).toArray(),
  ]);
  return { at: Date.now(), locations, brands, products };
}

async function getSnap(fresh) {
  if (snap && !fresh && Date.now() - snap.at < SNAP_TTL) return snap;
  if (!loading) loading = loadSnap().then((s) => (snap = s)).finally(() => { loading = null; });
  return loading;
}

/**
 * Product manager kartalari + bazadagi nuqtalar.
 *
 * Birlashtirish qoidasi `search` dagi bilan bir xil: `mergeInto` bo'lgan
 * nuqta asosiy hamkorning FILIALI; bir daraja, eskirgan havola e'tiborsiz.
 * Arxivlangan hamkorlar ko'rsatilmaydi.
 */
export async function productPartners({ fresh = false } = {}) {
  const s = await getSnap(fresh);
  const { cards, updatedAt } = readPmCards();
  const locIds = new Set(s.locations.map((l) => sid(l._id)));
  const rootOf = (id) => {
    const m = cards[id]?.mergeInto;
    return m && locIds.has(m) && m !== id && !cards[m]?.mergeInto ? m : id;
  };
  const brandTitle = new Map(s.brands.map((b) => [sid(b._id), String(b.title || '').trim()]));

  const acc = new Map();   // rootId -> {products, active, brands: Map}
  for (const l of s.locations) {
    const r = rootOf(sid(l._id));
    if (!acc.has(r)) acc.set(r, { products: 0, active: 0, brands: new Map() });
  }
  for (const p of s.products) {
    const ids = (p.locations?.length ? p.locations : p.location ? [p.location] : []).map(sid);
    const roots = new Set(ids.filter((x) => locIds.has(x)).map(rootOf));
    for (const r of roots) {
      const a = acc.get(r);
      a.products++;
      if (p.status) a.active++;
      const t = brandTitle.get(sid(p.brand));
      // «noBrand» — bazadagi «brendsiz» belgisi, haqiqiy brend emas.
      if (t && !/^no\s*brand$/i.test(t)) {
        const k = brandKey(t);
        const b = a.brands.get(k) || { title: t, count: 0 };
        b.count++;
        a.brands.set(k, b);
      }
    }
  }

  const locById = new Map(s.locations.map((l) => [sid(l._id), l]));
  const rows = [];
  for (const [id, a] of acc) {
    const loc = locById.get(id);
    const card = cards[id] || {};
    if (card.status === 'archived') continue;
    const branches = s.locations
      .filter((l) => rootOf(sid(l._id)) === id)
      .sort((x, y) => (sid(x._id) === id ? -1 : sid(y._id) === id ? 1 : 0))
      .map((l) => {
        const c = cards[sid(l._id)] || {};
        return {
          id: sid(l._id),
          name: c.displayName || l.name,
          address: c.address || l.address || null,
          landmark: c.landmark || null,
          main: sid(l._id) === id,
        };
      });
    rows.push({
      id,
      name: card.displayName || loc.name,
      status: card.status || 'active',
      phones: card.phones || [],
      telegram: card.telegram || null,
      contactName: card.contactName || null,
      address: card.address || loc.address || null,
      landmark: card.landmark || null,
      workHours: card.workHours || null,
      terms: card.terms || null,
      note: card.note || null,
      brands: [...a.brands.values()].sort((x, y) => y.count - x.count || x.title.localeCompare(y.title)),
      products: a.products,
      activeProducts: a.active,
      branches,
    });
  }
  rows.sort((x, y) => y.activeProducts - x.activeProducts || x.name.localeCompare(y.name));
  return {
    data: rows,
    meta: {
      source: 'Product manager sahifasi (Narx Radar → Yetkazib beruvchilar)',
      cardsUpdatedAt: updatedAt,
      withPhone: rows.filter((r) => r.phones.length).length,
      cachedAt: new Date(s.at).toISOString(),
    },
  };
}
