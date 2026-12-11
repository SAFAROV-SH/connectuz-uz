/**
 * «Izohga mos javob» — AI qoralama (OpenRouter orqali).
 *
 * ── HECH NARSA YUBORMAYDI ────────────────────────────────────────
 *
 * Bu modul faqat MATN qaytaradi. U operatorning javob maydoniga tushadi,
 * operator o'qiydi, tuzatadi va o'zi «Yuborish» ni bosadi. Mijozga AI
 * yozgan narsa tekshiruvsiz bormaydi.
 *
 * ── KALIT BRAUZERGA CHIQMAYDI ────────────────────────────────────
 *
 * `OPENROUTER_API_KEY` faqat serverda (ecosystem.config.cjs). So'rov
 * backend orqali ketadi; javobda, xato matnida va jurnalda kalit yo'q.
 *
 * ── KONTEKST ─────────────────────────────────────────────────────
 *
 * Model izohning o'zidan tashqari do'konning oldingi javoblarini (ohang
 * namunasi), shu mahsulotga yozilgan boshqa izohlarni va operatorlarning
 * tayyor javoblarini ko'radi (`comments.js` → `aiContext`).
 */
import { CONFIG } from './config.js';
import { ApiError } from './orders.js';
import { aiContext, logCommentAction } from './comments.js';
import { listTemplates, KINDS } from './reply-templates.js';

const A = CONFIG.ai;
const MAX_REPLY = 1000;

// Har operator uchun: bir vaqtda bitta so'rov va daqiqasiga 20 tagacha —
// tasodifiy ko'p bosish hisobni yeb qo'ymasin.
const band = new Set();
const tarix = new Map();
const PER_MIN = 20;

function cheklov(login) {
  const now = Date.now();
  const list = (tarix.get(login) || []).filter((t) => now - t < 60000);
  if (band.has(login)) throw new ApiError(429, 'Oldingi javob hali tayyorlanmoqda — biroz kuting');
  if (list.length >= PER_MIN) throw new ApiError(429, 'Juda ko‘p so‘rov — bir daqiqadan keyin urinib ko‘ring');
  list.push(now);
  tarix.set(login, list);
}

const cut = (s, n) => (String(s || '').length > n ? `${String(s).slice(0, n)}…` : String(s || ''));

function systemPrompt() {
  return [
    'Sen — Connect Mobile (connectuz.uz) onlayn do‘konining mijozlar bilan ishlash bo‘yicha mutaxassisisan.',
    'Do‘kon O‘zbekistonda smartfon aksessuarlari, gadjetlar va maishiy texnika sotadi, buyurtmalar BTS va UzPost orqali yetkaziladi.',
    'Vazifang: mahsulot sahifasidagi mijoz izohiga do‘kon nomidan OMMAVIY javob yozish. Javob izoh ostida hammaga ko‘rinadi.',
    '',
    'Qoidalar:',
    '1. Mijoz qaysi tilda va yozuvda yozgan bo‘lsa, o‘sha tilda javob ber (sukut — o‘zbek lotin yozuvi, to‘g‘ri imlo bilan: o‘, g‘, ’).',
    '2. Qisqa: 1–4 gap, 600 belgidan oshmasin. Samimiy, hurmatli, jonli — rasmiyatchiliksiz. 1–2 ta emoji yetarli.',
    '3. Izohning MAZMUNIGA aniq javob ber: mijoz nimani maqtagan yoki nimadan norozi bo‘lsa, o‘shani tilga ol. Umumiy, har izohga mos keladigan gaplardan qoch.',
    '4. Ijobiy izoh — minnatdorchilik bildir, aytilgan aniq jihatni ta’kidla.',
    '5. Salbiy izoh yoki e’tiroz — avval uzr so‘ra va tushunganingni ko‘rsat, keyin yechim taklif qil: ilovadagi Support bo‘limiga yozish yoki YouTube kanalimizdagi foydalanish videolari (agar mavzuga mos bo‘lsa). Mijoz bilan bahslashma, uni ayblama.',
    '6. VA’DA BERMA: pulni qaytarish, almashtirish, chegirma, bonus, aniq muddat — bularni faqat operator hal qiladi. Mahsulot haqida bilmagan faktni to‘qima.',
    '7. Mijoz taklif bersa — rahmat ayt va inobatga olishni ayt.',
    '8. Do‘konning oldingi javoblari ohangiga moslash, lekin ularni so‘zma-so‘z takrorlama.',
    '9. Faqat javob matnini qaytar: qo‘shtirnoqsiz, izohsiz, sarlavhasiz, imzosiz.',
  ].join('\n');
}

function userPrompt(ctx, templates) {
  const c = ctx.comment;
  const ism = c.userName && !/ko‘rsatilmagan|o‘chirilgan/.test(c.userName) ? c.userName.split(' ')[0] : null;
  const parts = [];

  if (ctx.examples.length) {
    parts.push('DO‘KONNING OLDINGI JAVOBLARI (ohang namunasi):');
    ctx.examples.forEach((e, i) => {
      parts.push(`${i + 1}) [${e.rating}★${e.product ? `, ${cut(e.product, 60)}` : ''}] Mijoz: ${cut(e.content, 400)}\n   Do‘kon: ${cut(e.reply, 500)}`);
    });
    parts.push('');
  }

  if (templates.length) {
    parts.push('OPERATORLARNING TAYYOR JAVOBLARI (uslub uchun, {ism} — mijoz ismi):');
    for (const t of templates.slice(0, 12)) parts.push(`- [${KINDS[t.kind] || t.kind}] ${cut(t.text, 300)}`);
    parts.push('');
  }

  if (ctx.productComments.length) {
    parts.push('SHU MAHSULOTGA BOSHQA MIJOZLAR YOZGAN IZOHLAR (kontekst uchun):');
    for (const x of ctx.productComments) parts.push(`- [${x.rating}★] ${cut(x.content, 250)}`);
    parts.push('');
  }

  parts.push('JAVOB YOZILADIGAN IZOH:');
  parts.push(`Mahsulot: ${c.productTitle || 'noma’lum'}`);
  parts.push(`Baho: ${c.rating} / 5`);
  parts.push(`Mijoz ismi: ${ism || 'noma’lum (ism ishlatma, «hurmatli mijoz» de)'}`);
  if (c.hasPhoto) parts.push('Izohga rasm biriktirilgan.');
  parts.push(`Izoh matni: ${c.content ? cut(c.content, 1500) : '(matn yo‘q — faqat baho qo‘yilgan)'}`);
  if (c.reply) parts.push(`Hozirgi javob (yangisini yoz, buni yaxshila): ${cut(c.reply, 600)}`);
  parts.push('');
  parts.push('Shu izohga do‘kon nomidan javob yoz.');
  return parts.join('\n');
}

/** Model javobini tozalaydi: qo'shtirnoq, "Javob:" kabi boshlanma. */
function tozala(s) {
  let t = String(s || '').trim();
  t = t.replace(/^(javob|ответ|reply)\s*:\s*/i, '');
  if (/^["«“].*["»”]$/s.test(t)) t = t.slice(1, -1).trim();
  return t.replace(/\n{3,}/g, '\n\n').slice(0, MAX_REPLY);
}

async function chaqir(messages) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), A.timeoutMs);
  let res;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${A.key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': `${CONFIG.publicUrl}${CONFIG.basePath}`,
        'X-Title': 'Connect Operator',
      },
      body: JSON.stringify({ model: A.model, messages, max_tokens: 600, temperature: 0.7 }),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError(504, 'AI javob bermadi — birozdan keyin qayta urinib ko‘ring');
    console.error(`[ai] tarmoq xatosi: ${e.message}`);
    throw new ApiError(502, 'AI xizmatiga ulanib bo‘lmadi');
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Xato matni jurnalga — kalitsiz (OpenRouter uni javobda qaytarmaydi).
    console.error(`[ai] OpenRouter ${res.status}: ${data?.error?.message || ''}`.slice(0, 300));
    if (res.status === 401) throw new ApiError(502, 'AI kaliti yaroqsiz — administrator OPENROUTER_API_KEY ni tekshirsin');
    if (res.status === 402) throw new ApiError(502, 'OpenRouter hisobida mablag‘ tugagan — administratorga ayting');
    if (res.status === 429) throw new ApiError(429, 'AI hozir band — bir necha soniyadan keyin urinib ko‘ring');
    throw new ApiError(502, 'AI javob tayyorlay olmadi — qayta urinib ko‘ring');
  }
  const text = tozala(data?.choices?.[0]?.message?.content);
  if (!text) throw new ApiError(502, 'AI bo‘sh javob qaytardi — qayta urinib ko‘ring');
  return { text, usage: data.usage || null, model: data.model || A.model };
}

/** Izohga mos javob qoralamasi. */
export async function suggestReply(id, session) {
  if (!A.key) throw new ApiError(503, 'AI sozlanmagan — ecosystem.config.cjs ga OPENROUTER_API_KEY qo‘shilmagan');
  const login = session?.login || 'anon';
  cheklov(login);
  band.add(login);
  try {
    const ctx = await aiContext(id);
    const out = await chaqir([
      { role: 'system', content: systemPrompt() },
      { role: 'user', content: userPrompt(ctx, listTemplates()) },
    ]);
    logCommentAction({
      action: 'ai-draft', id: ctx.comment.id, model: out.model,
      tokens: out.usage ? { in: out.usage.prompt_tokens, out: out.usage.completion_tokens } : null,
      by: { name: session?.name || login, login },
    });
    console.log(`[ai] qoralama ${ctx.comment.id} — ${out.model}, ${out.usage?.total_tokens ?? '?'} token · ${session?.name || login}`);
    return { text: out.text, model: out.model, examples: ctx.examples.length };
  } finally {
    band.delete(login);
  }
}
