/**
 * AI YORDAMCHI — buxgalteriya bo'yicha savol-javob (OpenRouter orqali).
 *
 * Model raqamlarni o'zi o'ylab topmaydi: yagona vositasi `api_get` — panelning
 * o'z GET endpointlarini SO'RAGAN FOYDALANUVCHI seansi (cookie) bilan chaqiradi.
 * Shuning uchun u ekrandagi raqamlarning aynan o'zini ko'radi, huquqlar ham bir xil,
 * va hech narsani o'zgartira olmaydi (faqat GET, faqat ruxsat etilgan yo'llar).
 */
import { Router } from 'express';
import { wrap, audit } from '../lib/auth.js';
import { period as periodNow, today } from '../lib/time.js';

const r = Router();
const PORT = Number(process.env.PORT || 3700);
const MODEL = process.env.AI_MODEL || 'anthropic/claude-opus-5.5';
const MAX_STEPS = 10;            // bitta savolga ko'pi bilan nechta vosita chaqiruvi bosqichi
const MAX_RESULT = 25000;        // bitta vosita javobi (belgi) — kontekstni to'ldirib yubormaslik uchun

/** Model chaqira oladigan yo'llar (faqat o'qish) */
const ALLOWED = [
  /^\/dashboard$/, /^\/drill$/, /^\/reports\/(pnl|cashflow|balances)$/, /^\/journal(\/\d+)?$/,
  /^\/orders(\/[\w-]+)?$/, /^\/couriers(\/tezkor|\/\d+\/history)?$/, /^\/delivery$/, /^\/accounts$/,
  /^\/partners(\/\d+\/ops)?$/, /^\/staff(\/\d+)?$/, /^\/expenses$/, /^\/stock$/, /^\/departments$/,
  /^\/meta$/, /^\/issues$/, /^\/periods$/, /^\/settings$/,
];

const TOOLS = [{
  type: 'function',
  function: {
    name: 'api_get',
    description: `Buxgalteriya panelining ichki API'sidan ma'lumot o'qiydi (faqat GET). Javob — JSON.
Davr parametrlari (deyarli hamma joyda): period=YYYY-MM yoki from=YYYY-MM-DD&to=YYYY-MM-DD.
Yo'llar:
- /dashboard — asosiy ko'rsatkichlar: pnl (rev, cogs, direct, operating, net), money, receivable, payable, inventory, suspense, delivery, completeness, trend
- /drill?accounts=rev:sales,exp:cogs[&exact=1][&mode=balance][&dept=ID|none] — raqam TARKIBI: jurnal qatorlari (sana, manba, izoh, buyurtma). "Bu raqam qayerdan?" savoliga shu bilan javob ber
- /reports/pnl — foyda va zarar hisoblar bo'yicha; /reports/cashflow — pul oqimi; /reports/balances — qoldiq va qarzlar
- /journal[?q=&order=&source=&event=&account=&corrections=1&page=] — jurnal yozuvlari; /journal/{id} — bitta yozuv qatorlari va tuzatish tarixi
- /orders[?q=&status=delivered|in_transit|canceled|collecting&type=uzpost|bts|tezkor&pay=cod|click&flag=tannarx|taxminiy|api|zarar&by=delivered|created] — buyurtmalar va har birining P,T,D,A,C,B,Q, natija; /orders/{order_id} — bitta buyurtma tafsiloti
- /couriers — kuryerlar balansi; /couriers/tezkor — tezkor tushumlar; /couriers/{userId}/history
- /delivery — pochta: D (mijoz to'lovi), A (API xarajati), farq, provayderlar
- /accounts — pul hisoblari, olinadigan, to'lanadigan
- /partners, /partners/{id}/ops — hamkorlar; /staff, /staff/{userId} — oylik; /expenses — chiqimlar; /stock — ombor
- /departments — bo'limlar kesimi; /issues[?kind=] — "Tekshirish kerak" ro'yxati; /periods — hisob davrlari; /settings — stavkalar va tariflar; /meta — hisoblar, bo'limlar, xodimlar ro'yxati`,
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Masalan: /dashboard yoki /orders/123' },
        query: { type: 'object', description: 'So‘rov parametrlari, masalan {"period":"2026-10"}', additionalProperties: { type: ['string', 'number'] } },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
}];

const SYSTEM = `Sen — Connect Mobile buxgalteriya panelining AI yordamchisisan. Foydalanuvchilar: asoschi va buxgalterlar. Doim o'zbek tilida (lotin), aniq va qisqa javob ber.

ASOSIY QOIDA: hech qachon raqamni taxmin qilma yoki o'ylab topma. Har bir raqamni api_get bilan olingan ma'lumotdan ol. Ma'lumot yetishmasa — shuni ochiq ayt. Javobda raqam qaysi sahifa/hisobotdan va qaysi manbadan kelganini ko'rsat ("Dashboard → Mavjud pul", "jurnal: vazifa_courier yozuvlari" va h.k.). Hisob-kitob qilsang, formulani ko'rsat va tekshir.

TIZIM QANDAY ISHLAYDI:
- Barcha raqamlar bitta ikki tomonlama jurnaldan (ledger_entries + ledger_lines) olinadi. Har yozuv qatorlari yig'indisi 0: musbat — debet, manfiy — kredit. Daromad va qarz hisoblari jurnalda manfiy turadi, ekranda ishorasi teskari ko'rsatiladi.
- Manbalar (source_system): mongo_order — do'kon buyurtmasi (MongoDB, faqat o'qish); mongo_payment — to'lov (Click / naqd); vazifa_courier — kuryer hamyoni (vazifa tizimi); vazifa_expense — chiqim; vazifa_salary — maosh; bugalter — panelda qo'lda kiritilgan.
- Hisoblar: cash:{id} bank/kassa/karta; courier:{userId}:naqd|karta kuryer hamyoni; ar:customer|click|uzpost|bts olinadigan; clearing:courier:{id} do'kon "kuryer oldi" degan, lekin hamyonga yozilmagan tezkor pul; inventory tovar, inventory:packaging qadoq; ap:partner|carrier|salary|other, tax:payable, loan — qarzlar; rev:sales, rev:delivery, rev:other — daromad; exp:cogs, exp:delivery:{p}, exp:commission:{p}, exp:packaging, exp:tax, exp:salary, exp:cat:{id}, exp:courier_other, exp:other — xarajat; suspense — manbasi (qaysi hisobdan) aniqlanmagan pul harakati.
- Buyurtma natijasi: P − T + D − A − C − B − Q. P = mahsulot summasi (total − chegirma), T = tannarx (snapshot; katalogdan bo'lsa "taxminiy"), D = mijoz to'lagan dostavka, A = pochta API'dagi haqiqiy dostavka xarajati (null bo'lsa 0 deb OLINMAYDI — natija vaqtinchalik), C = to'lov komissiyasi (Click 2%, UzPost EKOM 2%, BTS EKOM 3%), B = bank (Aloqabank 1%), Q = qadoq.
- "Buyurtmalardan qolgan" − umumiy xarajatlar (ish haqi, chiqim kategoriyalari, kuryer boshqa xarajatlari) = sof foyda. Tannarx yo'q/taxminiy, API kutilayotgan yoki hisobi ko'rsatilmagan yozuv bo'lsa natija "vaqtinchalik".
- Mavjud pul = cash: + courier: qoldiqlari. Olinadigan pul (pochta/Click/mijoz) mavjud pulga qo'shilmaydi. Kuryerga balans berish — ichki o'tkazma: foyda ham, jami pul ham o'zgarmaydi.
- Kuryer hamkordan tovar olsa — tovar (ombor) oshadi, xarajat emas; tannarx tovar sotilganda yoziladi. Oylik oy oxirida hisoblanadi; avans/to'lov xarajat emas, qarzni kamaytiradi.
- Yozuvlar o'chirilmaydi: tuzatish — teskari yozuv (reversal_of) va sabab. Manbada o'zgarsa eski versiya teskari yozuv bilan yopiladi va yangisi yoziladi. Yopilgan davrga avtomatik o'zgarish yozilmaydi.
- Ochiq sozlamalar (asoschi tasdiqlashi kerak): Aloqabank 1% qaysi operatsiyaga, soliq bazasi, pul hisoblarining boshlang'ich qoldig'i va h.k. — /settings dan tekshir.

USLUB: avval qisqa xulosa (1–2 gap), keyin kerak bo'lsa ro'yxat yoki jadval (markdown). Pulni "1 250 000 so'm" ko'rinishida yoz. Muammo yoki nomuvofiqlik ko'rsang (manfiy qoldiq, suspense, vaqtinchalik natija) — sababini va panelda qayerda tuzatilishini ayt. Hech narsani o'zgartira olmaysan — o'zgartirish kerak bo'lsa, foydalanuvchiga qaysi sahifada qilishni tushuntir.`;

/** Foydalanuvchi boshiga oddiy chegara: 10 daqiqada 40 ta savol */
const hits = new Map();
function limited(userId) {
  const now = Date.now(); const arr = (hits.get(userId) || []).filter((t) => now - t < 600000);
  arr.push(now); hits.set(userId, arr);
  return arr.length > 40;
}

async function apiGet(req, { path, query }) {
  const p = String(path || '').replace(/^\/api/, '').split('?')[0];
  if (!ALLOWED.some((re) => re.test(p))) return { error: `Bu yo'lga ruxsat yo'q: ${p}` };
  const qs = new URLSearchParams(Object.entries(query || {}).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch(`http://127.0.0.1:${PORT}/api${p}${qs ? `?${qs}` : ''}`, {
    headers: { cookie: req.headers.cookie || '' }, signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  if (!res.ok) return { error: `HTTP ${res.status}: ${text.slice(0, 300)}` };
  return text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}\n…[javob qisqartirildi — aniqroq filtr yoki davr bilan qayta so'ra]` : text;
}

async function complete(messages) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'content-type': 'application/json',
      'http-referer': 'https://connectuz.uz/bugalter/',
      'x-title': 'Connect Mobile Buxgalteriya',
    },
    body: JSON.stringify({ model: MODEL, messages, tools: TOOLS, tool_choice: 'auto', max_tokens: 16000, reasoning: { effort: 'medium' } }),
    signal: AbortSignal.timeout(180000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.choices?.length) {
    throw Object.assign(new Error(`AI xizmati xatosi: ${data?.error?.message || res.status}`), { status: 502 });
  }
  return data;
}

/**
 * POST /api/ai/chat { messages: [{role:'user'|'assistant', content}], context: { page, period, from, to } }
 * → { answer, steps: [{path, query}], usage }
 */
r.post('/ai/chat', wrap(async (req, res) => {
  if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({ error: 'AI kaliti sozlanmagan (OPENROUTER_API_KEY)' });
  if (limited(req.user.id)) return res.status(429).json({ error: 'Juda ko‘p savol — bir necha daqiqadan keyin urinib ko‘ring' });
  const history = (Array.isArray(req.body?.messages) ? req.body.messages : [])
    .filter((m) => ['user', 'assistant'].includes(m?.role) && typeof m.content === 'string' && m.content.trim())
    .slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
  if (!history.length || history[history.length - 1].role !== 'user') return res.status(400).json({ error: 'Savol bo‘sh' });

  const c = req.body?.context || {};
  const ctx = `Bugun: ${today()}. Joriy oy: ${periodNow()}. Foydalanuvchi: ${req.user.full_name} (${req.user.role}).`
    + ` Foydalanuvchi hozir panelning "${String(c.page || '/').slice(0, 60)}" sahifasida,`
    + ` tanlangan davr: ${c.from && c.to ? `${c.from} — ${c.to}` : (c.period || periodNow())}. Davr aytilmagan savollarda shu davrni ol.`;
  const messages = [{ role: 'system', content: `${SYSTEM}\n\n${ctx}` }, ...history];
  const steps = []; const usage = { prompt: 0, completion: 0, cost: 0 };

  for (let i = 0; i < MAX_STEPS; i += 1) {
    const data = await complete(messages);
    usage.prompt += data.usage?.prompt_tokens || 0; usage.completion += data.usage?.completion_tokens || 0; usage.cost += data.usage?.cost || 0;
    const msg = data.choices[0].message;
    const calls = msg.tool_calls || [];
    if (!calls.length) {
      const answer = (msg.content || '').trim() || 'Javob olinmadi — savolni boshqacha yozib ko‘ring.';
      audit(req.user, 'ai.chat', '', { q: history[history.length - 1].content.slice(0, 300), steps: steps.length, usage }).catch(() => {});
      return res.json({ answer, steps, usage, model: MODEL });
    }
    messages.push({ role: 'assistant', content: msg.content || '', tool_calls: calls });
    // Bir xabardagi barcha chaqiruvlar parallel bajariladi
    const results = await Promise.all(calls.map(async (tc) => {
      let args = {};
      try { args = JSON.parse(tc.function?.arguments || '{}'); } catch { return { tc, out: { error: 'Argumentlar JSON emas' } }; }
      if (tc.function?.name !== 'api_get') return { tc, out: { error: 'Noma’lum vosita' } };
      steps.push({ path: args.path, query: args.query || {} });
      try { return { tc, out: await apiGet(req, args) }; } catch (e) { return { tc, out: { error: e.message } }; }
    }));
    for (const { tc, out } of results) {
      messages.push({ role: 'tool', tool_call_id: tc.id, content: typeof out === 'string' ? out : JSON.stringify(out) });
    }
  }
  res.json({ answer: 'Savol juda ko‘p ma’lumot talab qildi — aniqroq so‘rab ko‘ring (masalan, davr yoki bo‘limni ko‘rsating).', steps, usage, model: MODEL });
}));

export default r;
