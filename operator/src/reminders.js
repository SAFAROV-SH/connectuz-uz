/**
 * Eslatmalar — operatorlarning ichki vazifalari.
 *
 * ── NIMA UCHUN ───────────────────────────────────────────────────
 *
 * Operator mijoz bilan gaplashadi va masala darhol yopilmaydi: «ertaga
 * ish vaqtida almashtirishni hal qilamiz», «pul qaytganini tekshirib
 * qo'ng'iroq qilamiz». Yoki dasturda, yetkazishda muammo topiladi. Shu
 * zahoti yozib qo'yilmasa, gap mas'ul odamga yetib bormaydi va esdan
 * chiqadi. Eslatma — matn, muddat va MAS'UL odam; bajarilmaguncha faol
 * qoladi va muddati kelganda mas'ulning yon menyusida belgi chiqadi.
 *
 * ── QAYERDA SAQLANADI ────────────────────────────────────────────
 *
 * `data/reminders.json` — panelning O'Z fayli, do'kon bazasiga YOZILMAYDI
 * (`reply-templates.json`, `tracking-hidden.json` bilan bir xil yondashuv).
 * Mijoz va buyurtma bazadan faqat O'QILADI — eslatmaga bog'lash uchun.
 * Ro'yxat UMUMIY: SSE `reminders_changed` signali hammaning ekranini
 * yangilaydi.
 *
 * ── MAS'ULLAR RO'YXATI ───────────────────────────────────────────
 *
 * Vazifa tizimida xodimlar ro'yxatini beradigan endpoint yo'q, shuning
 * uchun panelga SHAXSIY hisob bilan kirgan har bir xodim shu yerda
 * eslab qolinadi (`data/operators.json`). Bo'limning umumiy hisobi
 * ro'yxatga kirmaydi: unga biriktirilgan eslatma hech kimga tegishli
 * bo'lmasdi. «Biriktirilmagan» eslatma — butun jamoaniki.
 *
 * ── VAQT ─────────────────────────────────────────────────────────
 *
 * Muddat brauzerda mahalliy vaqtda tanlanadi va ISO (UTC) ko'rinishida
 * saqlanadi. Server «bugun» chegarasini Toshkent vaqti bilan hisoblaydi
 * (UTC+5, yozgi vaqt yo'q) — README §10 dagi tuzoq.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObjectId } from 'mongodb';
import { ApiError, getOrderItems } from './orders.js';
import { ordersCol, usersCol } from './mongo.js';

// Sinov nusxasi jonli faylga tegmasin — `REMINDERS_DIR` bilan boshqa papka beriladi.
const DATA_DIR = process.env.REMINDERS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const FILE = path.join(DATA_DIR, 'reminders.json');
const OPS_FILE = path.join(DATA_DIR, 'operators.json');

const MAX_TITLE = 140;
const MAX_NOTE = 2000;
const MAX_OPEN = 2000;          // faol eslatmalar chegarasi — xato tsiklga qarshi
const KEEP_DONE = 3000;         // bajarilganlardan eng yangilari saqlanadi
const TZ_OFFSET_MS = 5 * 3600 * 1000;   // Asia/Tashkent

const bad = (m) => new ApiError(400, m);
const newId = () => crypto.randomBytes(6).toString('hex');
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cleanText = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const who = (s) => ({ login: s?.login || null, name: s?.name || s?.login || 'Operator' });

// ── Fayl ─────────────────────────────────────────────────────────
function readJson(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`[eslatma] ${path.basename(file)} o'qilmadi: ${e.message}`);
    return null;
  }
}

/** Vaqtinchalik faylga yozib, keyin almashtiradi — yarim yozilgan fayl qolmasin. */
function writeJson(file, items) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ items }, null, 1));
  renameSync(tmp, file);
}

let cache = null;
const load = () => (cache ??= readJson(FILE) || []);

function save(items) {
  // Bajarilganlar cheksiz o'smasin: eng eski bajarilganlar tushib qoladi.
  const done = items.filter((r) => r.status === 'done');
  if (done.length > KEEP_DONE) {
    const keep = new Set(done.sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)))
      .slice(0, KEEP_DONE).map((r) => r.id));
    items = items.filter((r) => r.status !== 'done' || keep.has(r.id));
  }
  writeJson(FILE, items);
  cache = items;
}

// ── Mas'ullar ────────────────────────────────────────────────────
let ops = null;
const loadOps = () => (ops ??= readJson(OPS_FILE) || []);
const lastWrite = new Map();     // login → oxirgi marta faylga yozilgan vaqt

/**
 * Oraliq qatlam: panelga kirgan xodimni ro'yxatga oladi.
 *
 * Faylga faqat yangi odam, ism o'zgarishi yoki soatiga bir marta
 * yoziladi — har so'rovda disk yozuvi bo'lmasin.
 */
export function noteOperator(req, _res, next) {
  try {
    const s = req.session;
    if (s?.login && s.kind === 'user') {
      const list = loadOps();
      const now = Date.now();
      const i = list.findIndex((o) => o.login === s.login);
      const name = s.name || s.login;
      if (i < 0) {
        list.push({ login: s.login, name, firstSeenAt: new Date(now).toISOString(), lastSeenAt: new Date(now).toISOString() });
        writeJson(OPS_FILE, list);
        lastWrite.set(s.login, now);
      } else if (list[i].name !== name || now - (lastWrite.get(s.login) || 0) > 3600e3) {
        list[i] = { ...list[i], name, lastSeenAt: new Date(now).toISOString() };
        writeJson(OPS_FILE, list);
        lastWrite.set(s.login, now);
      }
    }
  } catch (e) {
    // Ro'yxat — qulaylik. Uning xatosi panel ishini to'xtatmasin.
    console.error(`[eslatma] operator yozilmadi: ${e.message}`);
  }
  next();
}

export function listOperators(session) {
  const list = loadOps().map((o) => ({ login: o.login, name: o.name }));
  // Joriy xodim ro'yxatda bo'lmasa ham (bo'lim hisobi emas) — o'zini tanlay olsin.
  if (session?.login && session.kind === 'user' && !list.some((o) => o.login === session.login)) {
    list.push({ login: session.login, name: session.name || session.login });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

// ── Vaqt ─────────────────────────────────────────────────────────
/** Toshkent bo'yicha bugungi kunning oxiri (keyingi yarim tun), UTC ms. */
function endOfTodayTashkent(now = Date.now()) {
  const local = now + TZ_OFFSET_MS;
  const midnight = local - (local % 86400e3);
  return midnight + 86400e3 - TZ_OFFSET_MS;
}

function parseDue(v) {
  const d = new Date(v);
  if (!v || Number.isNaN(d.getTime())) throw bad('Sana va vaqtni tanlang');
  const t = d.getTime();
  // Bir yildan uzoq yoki bir oydan eski — deyarli har doim xato terilgan sana.
  if (t > Date.now() + 366 * 86400e3) throw bad('Muddat bir yildan uzoq bo‘lmasin');
  if (t < Date.now() - 31 * 86400e3) throw bad('Muddat o‘tmishda — sanani tekshiring');
  return d.toISOString();
}

// ── Bog'lanishlar: mijoz va buyurtma (faqat o'qish) ──────────────
const ORDER_RE = /^(ORD-)?[23456789A-Z]{8}$/;

/**
 * Buyurtmani raqami (`ORD-XXXXXXXX`, prefikssiz ham) yoki `_id` bo'yicha
 * topadi. Eslatma formasidagi avtomatik to'ldirish va «Buyurtmani
 * ochish» oynasi uchun.
 */
export async function findOrder(key) {
  const k = clean(key).toUpperCase();
  if (!k) throw bad('Buyurtma raqamini yozing');
  let shart;
  if (ObjectId.isValid(k) && k.length === 24) shart = { _id: new ObjectId(k.toLowerCase()) };
  else if (ORDER_RE.test(k)) shart = { orderNumber: k.startsWith('ORD-') ? k : `ORD-${k}` };
  else throw bad('Buyurtma raqami ORD-XXXXXXXX ko‘rinishida bo‘lsin');

  const O = await ordersCol();
  const o = await O.findOne(shart, {
    projection: {
      orderNumber: 1, status: 1, confirmationStatus: 1, deliveryStage: 1, deliveryType: 1,
      finalAmount: 1, createdAt: 1, userId: 1, recipientName: 1, recipientPhone: 1, cancelReason: 1,
    },
  });
  if (!o) throw new ApiError(404, 'Bunday buyurtma topilmadi');

  let user = null;
  if (o.userId) {
    user = await (await usersCol()).findOne(
      { _id: o.userId },
      { projection: { firstName: 1, lastName: 1, phoneNumber: 1 } },
    );
  }
  const ism = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return {
    _id: String(o._id),
    orderNumber: o.orderNumber || null,
    status: o.status || null,
    confirmationStatus: o.confirmationStatus || null,
    deliveryStage: o.deliveryStage || null,
    deliveryType: o.deliveryType || null,
    cancelReason: o.cancelReason || null,
    finalAmount: o.finalAmount ?? 0,
    createdAt: o.createdAt || null,
    customer: {
      userId: o.userId ? String(o.userId) : null,
      name: o.recipientName || ism || null,
      phone: o.recipientPhone || user?.phoneNumber || null,
    },
  };
}

/** «Buyurtmani ochish» — qisqa ma'lumot + tarkib. */
export async function orderDetails(key) {
  const brief = await findOrder(key);
  const items = await getOrderItems(brief._id);
  return { ...brief, ...items, customer: brief.customer };
}

function cleanCustomer(c) {
  if (!c || typeof c !== 'object') return null;
  const name = clean(c.name).slice(0, 80);
  const phone = clean(c.phone).replace(/[^\d+]/g, '').slice(0, 20);
  const userId = c.userId && ObjectId.isValid(String(c.userId)) ? String(c.userId) : null;
  if (!name && !phone && !userId) return null;
  return { userId, name: name || null, phone: phone || null };
}

/** Buyurtma raqami berilgan bo'lsa — bazadan tekshiriladi va mijoz bo'sh bo'lsa to'ldiriladi. */
async function resolveLinks(body, prev = {}) {
  let customer = 'customer' in body ? cleanCustomer(body.customer) : (prev.customer || null);
  let order = prev.order || null;

  if ('order' in body) {
    const key = clean(body.order?.number || body.order?.id || body.order || '');
    if (!key) order = null;
    else if (key === prev.order?.number || key === prev.order?.id) order = prev.order;
    else {
      const o = await findOrder(key);
      order = { id: o._id, number: o.orderNumber };
      if (!customer) customer = { ...o.customer };
    }
  }
  return { customer, order };
}

function resolveAssignee(login, session) {
  if (login == null || login === '') return null;
  const op = listOperators(session).find((o) => o.login === String(login));
  if (!op) throw bad('Mas’ul xodim topilmadi — ro‘yxatdan tanlang');
  return op;
}

// ── Ro'yxat ──────────────────────────────────────────────────────
const blob = (r) => [
  r.title, r.note, r.customer?.name, r.customer?.phone, r.order?.number, r.assignee?.name, r.createdBy?.name,
].filter(Boolean).join(' ').toLowerCase();

/**
 * @param {{status?: 'open'|'done', q?: string, assignee?: string}} f
 *   assignee: 'all' (sukut) | 'me' | 'none' | login
 */
export function listReminders(f = {}, session) {
  const all = load();
  const now = Date.now();
  const me = session?.login || null;

  const byAssignee = (r) => {
    const a = String(f.assignee || 'all');
    if (a === 'all') return true;
    if (a === 'me') return r.assignee?.login === me;
    if (a === 'none') return !r.assignee;
    return r.assignee?.login === a;
  };

  const status = f.status === 'done' ? 'done' : 'open';
  const words = clean(f.q).toLowerCase().split(' ').filter(Boolean);
  const phoneQ = clean(f.q).replace(/\D/g, '');

  const base = all.filter(byAssignee);
  const items = base
    .filter((r) => r.status === status)
    .filter((r) => {
      if (!words.length) return true;
      const b = blob(r);
      if (phoneQ.length >= 4 && String(r.customer?.phone || '').includes(phoneQ)) return true;
      return words.every((w) => b.includes(w));
    })
    .sort(status === 'open'
      ? (a, b) => a.dueAt.localeCompare(b.dueAt)
      : (a, b) => String(b.doneAt).localeCompare(String(a.doneAt)))
    .slice(0, status === 'open' ? MAX_OPEN : 200);

  const open = base.filter((r) => r.status === 'open');
  return {
    data: items,
    meta: {
      open: open.length,
      done: base.length - open.length,
      overdue: open.filter((r) => Date.parse(r.dueAt) < now).length,
      now: new Date(now).toISOString(),
    },
  };
}

/**
 * Yon menyudagi belgi: MENGA tegishli (yoki biriktirilmagan) va muddati
 * bugun tugaydigan yoki o'tib ketgan faol eslatmalar.
 */
export function badgeCount(session) {
  const end = endOfTodayTashkent();
  const me = session?.login || null;
  return load().filter((r) => r.status === 'open'
    && (!r.assignee || r.assignee.login === me)
    && Date.parse(r.dueAt) < end).length;
}

// ── Amallar ──────────────────────────────────────────────────────
function find(id) {
  const items = load();
  const i = items.findIndex((r) => r.id === String(id));
  if (i < 0) throw new ApiError(404, 'Eslatma topilmadi — ehtimol boshqa operator o‘chirgan');
  return { items, i, r: items[i] };
}

const hist = (r, session, action, extra = {}) =>
  [...(r.history || []), { at: new Date().toISOString(), by: who(session), action, ...extra }].slice(-50);

export async function createReminder(body = {}, session) {
  const items = load();
  if (items.filter((r) => r.status === 'open').length >= MAX_OPEN) {
    throw bad(`Faol eslatmalar ${MAX_OPEN} tadan oshdi — avval eskilarini yoping`);
  }
  const title = clean(body.title);
  if (!title) throw bad('Nima qilish kerakligini yozing');
  if (title.length > MAX_TITLE) throw bad(`Sarlavha juda uzun: ${title.length} / ${MAX_TITLE}`);
  const note = cleanText(body.note);
  if (note.length > MAX_NOTE) throw bad(`Izoh juda uzun: ${note.length} / ${MAX_NOTE}`);

  const dueAt = parseDue(body.dueAt);
  const assignee = resolveAssignee(body.assignee, session);
  const { customer, order } = await resolveLinks(body);

  const at = new Date().toISOString();
  const r = {
    id: newId(),
    title,
    note: note || null,
    dueAt,
    assignee,
    customer,
    order,
    status: 'open',
    createdAt: at,
    createdBy: who(session),
    updatedAt: at,
    doneAt: null,
    doneBy: null,
    history: [{ at, by: who(session), action: 'created' }],
  };
  save([...load(), r]);
  console.log(`[eslatma] qo'shildi «${r.title}» → ${assignee?.name || 'jamoa'} · ${r.createdBy.name}`);
  return r;
}

export async function updateReminder(id, body = {}, session) {
  const { r } = find(id);
  const next = { ...r };
  const changed = [];

  if ('title' in body) {
    const t = clean(body.title);
    if (!t) throw bad('Nima qilish kerakligini yozing');
    if (t.length > MAX_TITLE) throw bad(`Sarlavha juda uzun: ${t.length} / ${MAX_TITLE}`);
    if (t !== r.title) { next.title = t; changed.push('title'); }
  }
  if ('note' in body) {
    const n = cleanText(body.note);
    if (n.length > MAX_NOTE) throw bad(`Izoh juda uzun: ${n.length} / ${MAX_NOTE}`);
    if ((n || null) !== r.note) { next.note = n || null; changed.push('note'); }
  }
  if ('dueAt' in body) {
    const d = parseDue(body.dueAt);
    if (d !== r.dueAt) { next.dueAt = d; changed.push('dueAt'); }
  }
  if ('assignee' in body) {
    const a = resolveAssignee(body.assignee, session);
    if ((a?.login || null) !== (r.assignee?.login || null)) { next.assignee = a; changed.push('assignee'); }
  }
  if ('customer' in body || 'order' in body) {
    const links = await resolveLinks(body, r);
    if (JSON.stringify(links.customer) !== JSON.stringify(r.customer)) { next.customer = links.customer; changed.push('customer'); }
    if (JSON.stringify(links.order) !== JSON.stringify(r.order)) { next.order = links.order; changed.push('order'); }
  }
  if (!changed.length) return r;

  // Fayl `await` paytida o'zgargan bo'lishi mumkin — joriy holatga yozamiz.
  const cur = find(id);
  next.updatedAt = new Date().toISOString();
  next.history = hist(cur.r, session, 'edited', {
    fields: changed,
    ...(changed.includes('dueAt') ? { from: r.dueAt, to: next.dueAt } : {}),
    ...(changed.includes('assignee') ? { assignee: next.assignee?.name || null } : {}),
  });
  save(cur.items.map((x, k) => (k === cur.i ? { ...cur.r, ...next, status: cur.r.status } : x)));
  console.log(`[eslatma] tahrirlandi «${next.title}» (${changed.join(', ')}) · ${who(session).name}`);
  return { ...cur.r, ...next, status: cur.r.status };
}

/** «Keyinga surish» — alohida yo'l: tarixda surilganlar soni ko'rinsin. */
export function snoozeReminder(id, dueAt, session) {
  const { items, i, r } = find(id);
  if (r.status !== 'open') throw new ApiError(409, 'Eslatma allaqachon bajarilgan');
  const d = parseDue(dueAt);
  if (Date.parse(d) <= Date.now()) throw bad('Yangi vaqt kelajakda bo‘lsin');
  const at = new Date().toISOString();
  const out = {
    ...r,
    dueAt: d,
    snoozes: (r.snoozes || 0) + 1,
    updatedAt: at,
    history: hist(r, session, 'snoozed', { from: r.dueAt, to: d }),
  };
  save(items.map((x, k) => (k === i ? out : x)));
  console.log(`[eslatma] surildi «${r.title}» → ${d} · ${who(session).name}`);
  return out;
}

export function setDone(id, done, comment, session) {
  const { items, i, r } = find(id);
  const want = done ? 'done' : 'open';
  if (r.status === want) {
    throw new ApiError(409, done
      ? `Eslatmani ${r.doneBy?.name || 'boshqa operator'} allaqachon bajargan`
      : 'Eslatma allaqachon faol');
  }
  const izoh = cleanText(comment).slice(0, 500) || null;
  const at = new Date().toISOString();
  const out = {
    ...r,
    status: want,
    doneAt: done ? at : null,
    doneBy: done ? who(session) : null,
    doneComment: done ? izoh : null,
    updatedAt: at,
    history: hist(r, session, done ? 'done' : 'reopened', izoh ? { comment: izoh } : {}),
  };
  save(items.map((x, k) => (k === i ? out : x)));
  console.log(`[eslatma] ${done ? 'bajarildi' : 'qayta ochildi'} «${r.title}» · ${who(session).name}`);
  return out;
}

export function removeReminder(id, session) {
  const { items, r } = find(id);
  save(items.filter((x) => x.id !== r.id));
  console.log(`[eslatma] o'chirildi «${r.title}» · ${who(session).name}`);
  return { id: r.id };
}
