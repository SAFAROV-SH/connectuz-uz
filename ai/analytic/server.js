// Connect Analytic — AI agentlar tarmog'i (birinchisi: Hisobotchi).
// https://connectuz.uz/ai/analytic → nginx → 127.0.0.1:3810
//
// Har bir savol uchun `claude -p` (Opus 5.5) ishga tushadi. U faqat bizning MCP
// vositalarimizni (lib/mcp.js → lib/tools.js) ko'radi: MongoDB'dan FAQAT O'QISH,
// tayyor hisobotlar, hisoblash va bilim xotirasi. Vazifa server jarayonidan
// ajratilgan (detached) — server restart bo'lsa ham javob yozilishda davom etadi,
// natija data/jobs/<id>/out.ndjson ga tushadi va sahifaga SSE orqali uzatiladi.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const knowledge = require('./lib/knowledge');
const youtube = require('./lib/youtube');
const pd = require('./lib/pdtools');

const ROOT = __dirname;
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] = m[2]; // .env ustun: ota jarayon (ConnectAI) PORT/MODEL meros qoldirmasin
}

const PORT = Number(process.env.PORT || 3810);
const BASE = process.env.BASE_PATH || '/ai/analytic';
const PASSWORD = process.env.PASSWORD;
const SECRET = process.env.SESSION_SECRET;
const MODEL = process.env.MODEL || 'claude-opus-5-5';
const EFFORTS = ['medium', 'high', 'xhigh'];
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const CHATS = path.join(DATA, 'chats');
const JOBS = path.join(DATA, 'jobs');
// claude shu papkada ishlaydi: yuqorida CLAUDE.md yo'q, --setting-sources "" bilan
// hech qanday sozlama/xotira yuklanmaydi — agent faqat bizning ko'rsatmani ko'radi.
const RUN_DIR = path.join(DATA, 'run');
const MAX_RUNNING = 4;
// Tasdiqlangan mahsulot rasmlari — OMMAVIY (marketplace shu manzildan ko'rsatadi).
// Yo'lda "/uploads/" bo'lmasligi SHART: backend o'chirishda shu qismdan keyingi yo'lni o'z faylidek o'chiradi.
const MEDIA = path.join(ROOT, 'media');
// Foydalanuvchi Ctrl+V bilan yuborgan referens rasmlar (agent pd_view 'ref:<id>' bilan ko'radi)
const REFS = path.join(DATA, 'refs');
const PUBLIC_MEDIA = `https://connectuz.uz${BASE}/media`;
for (const d of [CHATS, JOBS, RUN_DIR, REFS]) fs.mkdirSync(d, { recursive: true });
if (!PASSWORD || !SECRET) throw new Error('.env: PASSWORD va SESSION_SECRET kerak');

// ── Yordamchilar ───────────────────────────────────────────────
const readJSON = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.writeFileSync(f + '.tmp', JSON.stringify(o, null, 2)); fs.renameSync(f + '.tmp', f); };
const newId = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const validId = (s) => typeof s === 'string' && /^[a-z0-9]{8,40}$/.test(s);
const chatFile = (id) => path.join(CHATS, id + '.json');
const jobDir = (id) => path.join(JOBS, id);

function json(res, code, obj, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(obj));
}
function readBody(req, limit = 200000) { // limit — belgilar
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > limit) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
  });
}

// ── Agentlar ───────────────────────────────────────────────────
const agents = () => readJSON(path.join(ROOT, 'agents', 'agents.json'), []);
const getAgent = (id) => agents().find((a) => a.id === id && a.enabled);

const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
function nowText() {
  const t = new Date(Date.now() + 5 * 3600e3);
  const p = (n) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} (${WEEKDAYS[t.getUTCDay()]}), soat ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}, Toshkent vaqti (UTC+5)`;
}

// Tizim ko'rsatmasi: o'zgarmas qism oldinda (prompt keshi uchun), o'zgaruvchan — oxirida
function systemPrompt(agent) {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').trim();
  return [
    read(`agents/${agent.id}/prompt.md`),
    '# BILIM BAZASI (o\'rgatilgan)\n\n' + (agent.knowledge || ['connect-store.md']).map((f) => read(`knowledge/${f}`)).join('\n\n'),
    '# SUHBATLARDAN O\'RGANILGAN BILIMLAR\nBular foydalanuvchi o\'rgatgan yoki oldin topilgan faktlar — ular bilim bazasidan USTUN.\n\n' + knowledge.render(agent.id),
    `# HOZIR\n${nowText()}. Joriy yil: ${new Date().getUTCFullYear()}.`,
  ].join('\n\n---\n\n');
}

// ── Seans (cookie) ─────────────────────────────────────────────
const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const exp = String(Date.now() + 30 * 864e5); return `${exp}.${sign(exp)}`; };
function isAuthed(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)an_sess=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const loginFails = new Map();

// ── Vazifalar ─────────────────────────────────────────────────
function alive(pgid) {
  if (!pgid) return false;
  try { process.kill(-pgid, 0); return true; } catch { return false; }
}
function jobStatus(id) {
  const dir = jobDir(id);
  const meta = readJSON(path.join(dir, 'meta.json'));
  if (!meta) return null;
  const exit = fs.existsSync(path.join(dir, 'exit')) ? Number(fs.readFileSync(path.join(dir, 'exit'), 'utf8')) : null;
  let status = 'running';
  if (exit !== null) status = meta.stopped ? 'stopped' : exit === 0 ? 'done' : 'error';
  else if (!alive(meta.pgid)) status = meta.stopped ? 'stopped' : 'error';
  return { ...meta, status, exit };
}

// Tugagan vazifaning qisqa ko'rinishi (suhbat tarixini chizish uchun)
function jobSummary(id) {
  const st = jobStatus(id);
  if (!st) return null;
  if (st.status === 'running') return { ...st, text: '', tools: [] };
  const cached = readJSON(path.join(jobDir(id), 'summary.json'));
  if (cached) return { ...st, ...cached };
  let text = '', tools = [], result = null, sessionId = null;
  const texts = [];
  try {
    for (const line of fs.readFileSync(path.join(jobDir(id), 'out.ndjson'), 'utf8').split('\n')) {
      if (!line.startsWith('{')) continue;
      let ev; try { ev = JSON.parse(line); } catch { continue; }
      if (ev.session_id) sessionId = ev.session_id;
      if (ev.type === 'assistant') {
        for (const b of ev.message?.content || []) {
          if (b.type === 'tool_use') tools.push({ name: b.name.replace(/^mcp__connect__/, ''), input: b.input });
          if (b.type === 'text' && b.text.trim()) texts.push(b.text.trim());
        }
      }
      if (ev.type === 'result') result = ev;
    }
  } catch {}
  // Barcha matn bo'laklari (masalan hisobot + remember'dan keyingi "Eslab qoldim")
  text = texts.join('\n\n') || result?.result || '';
  if (st.status === 'stopped' && !text) text = '_(to\'xtatildi)_';
  if (st.status === 'error' && !text) {
    try { text = '⚠️ Xato: ' + fs.readFileSync(path.join(jobDir(id), 'err.log'), 'utf8').slice(-600); } catch { text = '⚠️ Xato'; }
  }
  const sum = { text, tools, sessionId, stats: result ? { ms: result.duration_ms, cost: result.total_cost_usd, turns: result.num_turns } : null };
  writeJSON(path.join(jobDir(id), 'summary.json'), sum);
  return { ...st, ...sum };
}

function lastSession(chat) {
  for (let i = chat.jobs.length - 1; i >= 0; i--) {
    const s = jobSummary(chat.jobs[i]);
    if (s?.sessionId && s.status === 'done') return s.sessionId;
  }
  return null;
}

function runningCount() {
  return fs.readdirSync(JOBS).filter((j) => validId(j) && !fs.existsSync(path.join(jobDir(j), 'exit')))
    .filter((j) => jobStatus(j)?.status === 'running').length;
}

function startJob(chat, prompt, effort, refs = []) {
  const agent = getAgent(chat.agent);
  const id = newId();
  const dir = jobDir(id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'system.md'), systemPrompt(agent));
  writeJSON(path.join(dir, 'mcp.json'), { mcpServers: { connect: {
    command: process.execPath, args: [path.join(ROOT, 'lib', 'mcp.js')],
    env: { AN_AGENT: agent.id, AN_CHAT_ID: chat.id, AN_TOOLS: (agent.tools || []).join(',') },
  } } });

  // Referens rasmlar agentga havola sifatida beriladi (u pd_view bilan ko'radi)
  const fullPrompt = refs.length ? `${prompt}\n\n[Foydalanuvchi ${refs.length} ta referens rasm biriktirdi: ${refs.map((r) => 'ref:' + r).join(', ')} — avval har birini pd_view bilan ko'r va tahlil qil.]` : prompt;
  const args = [
    '-p', fullPrompt,
    '--model', MODEL, '--effort', EFFORTS.includes(effort) ? effort : 'high',
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--system-prompt-file', path.join(dir, 'system.md'),
    // O'rnatilgan vositalar faqat agents.json → builtin da ko'rsatilganlari (masalan WebSearch)
    '--tools', (agent.builtin || []).join(','), '--mcp-config', path.join(dir, 'mcp.json'), '--strict-mcp-config',
    '--allowedTools', ['mcp__connect__*', ...(agent.builtin || [])].join(','), '--setting-sources', '',
  ];
  const resume = lastSession(chat);
  if (resume) args.push('--resume', resume);

  const script = '( "$@" > "$AN_JOB_DIR/out.ndjson" 2> "$AN_JOB_DIR/err.log" < /dev/null; echo $? > "$AN_JOB_DIR/exit" ) &';
  const child = spawn('sh', ['-c', script, 'sh', 'claude', ...args], {
    cwd: RUN_DIR, detached: true, stdio: 'ignore', env: { ...process.env, AN_JOB_DIR: dir },
  });
  child.unref();

  writeJSON(path.join(dir, 'meta.json'), { id, chatId: chat.id, agent: agent.id, prompt, refs, effort, model: MODEL, createdAt: Date.now(), pgid: child.pid });
  chat.jobs.push(id);
  chat.updatedAt = Date.now();
  writeJSON(chatFile(chat.id), chat);
  return id;
}

// ── SSE ────────────────────────────────────────────────────────
function streamJob(req, res, id) {
  const dir = jobDir(id);
  const outFile = path.join(dir, 'out.ndjson');
  let offset = Number(req.headers['last-event-id'] || new URL(req.url, 'http://x').searchParams.get('offset') || 0) || 0;
  let closed = false, lastBeat = Date.now();
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
  res.write('retry: 1500\n\n');
  req.on('close', () => { closed = true; });
  const tick = () => {
    if (closed) return;
    try {
      const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
      if (size > offset) {
        const fd = fs.openSync(outFile, 'r');
        const buf = Buffer.alloc(Math.min(size - offset, 4 * 1024 * 1024));
        fs.readSync(fd, buf, 0, buf.length, offset);
        fs.closeSync(fd);
        let start = 0;
        for (let i = 0; i < buf.length; i++) {
          if (buf[i] !== 10) continue;
          const line = buf.slice(start, i).toString().trim();
          if (line) res.write(`id: ${offset + i + 1}\ndata: ${line}\n\n`);
          start = i + 1;
        }
        offset += start;
      }
    } catch (e) { res.write(`event: servererr\ndata: ${JSON.stringify(e.message)}\n\n`); }
    const st = jobStatus(id);
    const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
    if (st && st.status !== 'running' && offset >= size) {
      const s = jobSummary(id);
      res.write(`event: done\ndata: ${JSON.stringify({ status: st.status, text: s.text, stats: s.stats })}\n\n`);
      return res.end();
    }
    if (Date.now() - lastBeat > 15000) { res.write(': ping\n\n'); lastBeat = Date.now(); }
    setTimeout(tick, 120);
  };
  tick();
}

// ── API ────────────────────────────────────────────────────────
async function api(req, res, url) {
  const parts = url.split('/').filter(Boolean);
  const M = req.method;

  if (url === '/api/agents' && M === 'GET') return json(res, 200, { agents: agents(), model: MODEL });

  if (url === '/api/chats' && M === 'GET') {
    const list = fs.readdirSync(CHATS).filter((f) => f.endsWith('.json'))
      .map((f) => readJSON(path.join(CHATS, f))).filter(Boolean)
      .map((c) => ({ id: c.id, title: c.title, agent: c.agent, updatedAt: c.updatedAt,
        running: c.jobs.length ? jobStatus(c.jobs.at(-1))?.status === 'running' : false }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    return json(res, 200, { chats: list });
  }

  if (parts[1] === 'chats' && validId(parts[2])) {
    const chat = readJSON(chatFile(parts[2]));
    if (!chat) return json(res, 404, { error: 'Suhbat topilmadi' });
    if (parts.length === 3 && M === 'GET') return json(res, 200, { ...chat, jobs: chat.jobs.map(jobSummary).filter(Boolean) });
    if (parts.length === 3 && M === 'DELETE') {
      const last = chat.jobs.at(-1);
      if (last && jobStatus(last)?.status === 'running') return json(res, 409, { error: "Avval javobni to'xtating" });
      for (const j of chat.jobs) fs.rmSync(jobDir(j), { recursive: true, force: true });
      fs.rmSync(chatFile(chat.id), { force: true });
      return json(res, 200, { ok: true });
    }
    if (parts[3] === 'title' && M === 'POST') {
      const { title } = await readBody(req);
      chat.title = String(title || '').trim().slice(0, 100) || chat.title;
      writeJSON(chatFile(chat.id), chat);
      return json(res, 200, { ok: true });
    }
  }

  if (url === '/api/run' && M === 'POST') {
    const body = await readBody(req);
    const refs = (Array.isArray(body.refs) ? body.refs : []).filter((r) => validId(r) && fs.existsSync(path.join(REFS, r + '.jpg'))).slice(0, 8);
    const prompt = String(body.prompt || '').trim().slice(0, 20000) || (refs.length ? 'Referens rasm(lar)ni ko\'rib chiq.' : '');
    if (!prompt) return json(res, 400, { error: "Savol bo'sh" });
    let chat = validId(body.chatId) ? readJSON(chatFile(body.chatId)) : null;
    if (!chat) {
      const agent = getAgent(body.agent || 'hisobotchi');
      if (!agent) return json(res, 400, { error: 'Agent topilmadi yoki hali faol emas' });
      chat = { id: newId(), agent: agent.id, title: prompt.slice(0, 80), createdAt: Date.now(), updatedAt: Date.now(), jobs: [] };
    }
    const last = chat.jobs.at(-1);
    if (last && jobStatus(last)?.status === 'running') return json(res, 409, { error: 'Bu suhbatda javob hali yozilmoqda' });
    if (runningCount() >= MAX_RUNNING) return json(res, 429, { error: `Bir vaqtda ${MAX_RUNNING} tadan ortiq so'rov bo'lmaydi, biroz kuting` });
    const jobId = startJob(chat, prompt, body.effort, refs);
    return json(res, 200, { chatId: chat.id, jobId });
  }

  if (parts[1] === 'jobs' && validId(parts[2])) {
    const id = parts[2];
    if (!fs.existsSync(jobDir(id))) return json(res, 404, { error: 'Topilmadi' });
    if (parts[3] === 'stream' && M === 'GET') return streamJob(req, res, id);
    if (parts[3] === 'stop' && M === 'POST') {
      const metaF = path.join(jobDir(id), 'meta.json');
      const meta = readJSON(metaF);
      writeJSON(metaF, { ...meta, stopped: true });
      try { process.kill(-meta.pgid, 'SIGTERM'); } catch {}
      setTimeout(() => { try { process.kill(-meta.pgid, 'SIGKILL'); } catch {} }, 4000);
      return json(res, 200, { ok: true });
    }
  }

  // ── Referens rasm yuklash (Ctrl+V / sudrab tashlash) ──
  if (url === '/api/refs' && M === 'POST') {
    const { data } = await readBody(req, 16e6);
    const m = String(data || '').match(/^data:image\/(png|jpe?g|webp|gif|avif|heic);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return json(res, 400, { error: 'Rasm formati qabul qilinmadi' });
    const sharp = require('sharp');
    let out;
    try {
      out = await sharp(Buffer.from(m[2], 'base64'), { animated: false, limitInputPixels: 80e6 }).rotate()
        .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#FFFFFF' }).jpeg({ quality: 90 }).toBuffer();
    } catch { return json(res, 400, { error: "Rasmni o'qib bo'lmadi" }); }
    const id = newId();
    fs.writeFileSync(path.join(REFS, id + '.jpg'), out);
    return json(res, 200, { id, url: `api/refs/${id}.jpg` });
  }
  if (parts[1] === 'refs' && /^[a-z0-9]{8,40}\.jpg$/.test(parts[2] || '') && M === 'GET') {
    const f = path.join(REFS, parts[2]);
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
    return fs.createReadStream(f).pipe(res);
  }

  if (url === '/api/knowledge' && M === 'GET') return json(res, 200, { items: knowledge.list().reverse() });
  if (url === '/api/knowledge' && M === 'POST') {
    const { fact, topic, scope, agent } = await readBody(req);
    return json(res, 200, { item: knowledge.add({ fact, topic: topic || 'qo\'lda', scope: scope === 'agent' ? 'agent' : 'shared', agent: agent || 'hisobotchi' }) });
  }
  if (parts[1] === 'knowledge' && /^[0-9a-f]{6}$/.test(parts[2] || '')) {
    if (M === 'DELETE') return json(res, 200, { ok: knowledge.remove(parts[2]) });
    if (M === 'PATCH') { const { fact } = await readBody(req); return json(res, 200, { item: knowledge.update(parts[2], fact) }); }
  }

  // ── Product designer: qoralamalar va TASDIQLASH (bazaga yozuvning yagona yo'li) ──
  // Har qoralama bir yoki bir nechta "manzil"ga chiqarilishi mumkin: 'main' (umumiy images) yoki rang (colorImages guruhi).
  // Manzilni tasdiqlash paytida FOYDALANUVCHI tanlaydi; har manzil uchun eski rasmlar alohida zaxiralanadi.
  const nums = (meta) => Array.from({ length: Math.min(8, Math.max(1, Number(meta.count) || 4)) }, (_, i) => i + 1);
  const targetsOf = (meta) => meta.targets || (['approved', 'rolledback'].includes(meta.status) && meta.publishedUrls
    ? [{ target: meta.color || 'main', prevImages: meta.prevImages || [], publishedUrls: meta.publishedUrls, hdUrls: meta.hdUrls, at: meta.approvedAt, status: meta.status === 'approved' ? 'live' : 'rolledback' }] : []);
  if (parts[1] === 'designs' && validId(parts[2])) {
    const meta = pd.readMeta(parts[2]);
    if (!meta) return json(res, 404, { error: 'Qoralama topilmadi' });
    const dir = path.join(DATA, 'designs', meta.id);
    const db = require('./lib/db');
    if (parts.length === 3 && M === 'GET') {
      const q = meta.chatId ? pd.readQueue(meta.chatId) : { items: [] };
      let pc = { colors: [], colorImages: [] };
      try { pc = await db.productColors(meta.productId); } catch {}
      let mainCount = 0, splitByColor = false;
      try { const pr = await (await db.getDb()).collection('products').findOne({ _id: new db.ObjectId(meta.productId) }, { projection: { images: 1, splitByColor: 1 } }); mainCount = (pr?.images || []).length; splitByColor = !!pr?.splitByColor; } catch {}
      return json(res, 200, { ...meta, hero: undefined, originals: undefined, images: undefined, infos: undefined, targets: targetsOf(meta), mainCount, splitByColor,
        canRestoreMain: (meta.mainCleared || []).some((x) => !x.restoredAt),
        colors: pc.colors.map((c) => ({ label: c, images: pc.colorImages.find((g) => db.normColor(g.colorLabel) === c)?.images?.length || 0 })),
        files: nums(meta).map((n) => ({ n, webp: `api/designs/${meta.id}/file/${n}.webp`, png: `api/designs/${meta.id}/file/${n}.png` })),
        queue: { total: q.items.length, pending: q.items.filter((x) => x.status === 'pending').length } });
    }
    if (parts[3] === 'file' && /^[1-8]\.(png|webp)$|^sheet\.jpg$/.test(parts[4] || '') && M === 'GET') {
      const f = path.join(dir, parts[4]);
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'private, max-age=3600',
        ...(new URL(req.url, 'http://x').searchParams.get('dl') ? { 'Content-Disposition': `attachment; filename="${meta.productId}-${parts[4]}"` } : {}) });
      return fs.createReadStream(f).pipe(res);
    }
    // Manzilni tekshirish: 'main' yoki mahsulot variantlaridagi rang (katta-kichik harf farqsiz)
    const resolveTarget = async (t) => {
      if (!t || t === 'main') return 'main';
      const { colors } = await db.productColors(meta.productId);
      const c = colors.find((x) => x.toLowerCase() === db.normColor(t).toLowerCase());
      if (!c) throw new Error(`"${t}" rangi mahsulot variantlarida yo'q`);
      return c;
    };
    const currentOf = async (target) => {
      if (target === 'main') return (await (await db.getDb()).collection('products').findOne({ _id: new db.ObjectId(meta.productId) }, { projection: { images: 1 }, readPreference: 'primary' }))?.images || [];
      return (await db.productColors(meta.productId)).colorImages.find((g) => db.normColor(g.colorLabel) === target)?.images || [];
    };
    if (parts[3] === 'approve' && M === 'POST') {
      if (!['draft', 'approved', 'rolledback'].includes(meta.status)) return json(res, 409, { error: `Bu qoralama: ${meta.status}` });
      const body = await readBody(req);
      let target;
      try { target = await resolveTarget(body.target ?? meta.color ?? 'main'); } catch (e) { return json(res, 400, { error: e.message }); }
      const targets = targetsOf(meta);
      // "live" yozuv haqiqatan joyida turibdimi? Keyin boshqa rasm ustidan yozilgan bo'lsa — eskirgan deb belgilanadi
      for (const t of targets.filter((x) => x.status === 'live')) {
        if (JSON.stringify(await currentOf(t.target)) !== JSON.stringify(t.publishedUrls)) { t.status = 'replaced'; t.replacedAt = new Date().toISOString(); }
      }
      if (targets.some((t) => t.target === target && t.status === 'live')) return json(res, 409, { error: 'Bu to\'plam shu joyga allaqachon chiqarilgan' });
      // 1) Fayllarni ommaviy papkaga ko'chirish (qayta chiqarishda ham bir xil manzillar)
      const pubDir = path.join(MEDIA, 'p', meta.productId);
      fs.mkdirSync(pubDir, { recursive: true });
      const webp = [], png = [];
      for (const n of nums(meta)) {
        for (const ext of ['webp', 'png']) fs.copyFileSync(path.join(dir, `${n}.${ext}`), path.join(pubDir, `${meta.id}-${n}.${ext}`));
        webp.push(`${PUBLIC_MEDIA}/p/${meta.productId}/${meta.id}-${n}.webp`);
        png.push(`${PUBLIC_MEDIA}/p/${meta.productId}/${meta.id}-${n}.png`);
      }
      // 2) Rasm internetdan haqiqatan ochilishini tekshirish — aks holda bazaga yozilmaydi
      try {
        const r = await fetch(webp[0], { method: 'HEAD' });
        if (!r.ok || !/image\//.test(r.headers.get('content-type') || '')) throw new Error(`HTTP ${r.status}`);
      } catch (e) { return json(res, 502, { error: `Rasm ommaviy manzilda ochilmadi (${e.message}) — bazaga yozilmadi` }); }
      // 3) Zaxira + yozish: faqat tanlangan joy (umumiy images yoki bitta rang guruhi)
      const prevImages = await currentOf(target);
      const w = target === 'main' ? await db.setProductImages(meta.productId, webp) : await db.setProductColorImages(meta.productId, target, webp);
      const verified = JSON.stringify(await currentOf(target)) === JSON.stringify(webp);
      meta.targets = [...targets, { target, prevImages, publishedUrls: webp, hdUrls: png, at: new Date().toISOString(), status: 'live', verified, write: w }];
      Object.assign(meta, { status: 'approved', approvedAt: meta.approvedAt || new Date().toISOString(), publishedUrls: webp, hdUrls: png });
      pd.writeMeta(meta);
      pd.markQueue(meta.chatId, meta.productId, 'approved', meta.id);
      return json(res, 200, { ok: true, target, verified, images: webp, hd: png });
    }
    // Asosiy (umumiy) rasmlarni tozalash — rangli mahsulotda rasmlar faqat ranglarda qolsin. Zaxira meta.mainCleared[] da.
    const mainNow = async () => (await (await db.getDb()).collection('products').findOne({ _id: new db.ObjectId(meta.productId) }, { projection: { images: 1 }, readPreference: 'primary' }))?.images || [];
    if (parts[3] === 'clear-main' && M === 'POST') {
      const prev = await mainNow();
      if (!prev.length) return json(res, 409, { error: "Asosiy rasmlar allaqachon bo'sh" });
      try { await db.clearProductMainImages(meta.productId, prev); } catch (e) { return json(res, 409, { error: e.message }); }
      meta.mainCleared = [...(meta.mainCleared || []), { prevImages: prev, at: new Date().toISOString() }];
      pd.writeMeta(meta);
      return json(res, 200, { ok: true, removed: prev.length });
    }
    if (parts[3] === 'restore-main' && M === 'POST') {
      const last = (meta.mainCleared || []).filter((x) => !x.restoredAt).at(-1);
      if (!last) return json(res, 409, { error: "Qaytariladigan asosiy rasmlar yo'q" });
      if ((await mainNow()).length) return json(res, 409, { error: "Asosiy rasmlar bo'sh emas — ustidan yozilmaydi" });
      await db.setProductImages(meta.productId, last.prevImages);
      last.restoredAt = new Date().toISOString(); pd.writeMeta(meta);
      return json(res, 200, { ok: true, images: last.prevImages });
    }
    if (parts[3] === 'reject' && M === 'POST') {
      if (meta.status !== 'draft') return json(res, 409, { error: `Bu qoralama: ${meta.status}` });
      meta.status = 'rejected'; meta.rejectedAt = new Date().toISOString(); pd.writeMeta(meta);
      pd.markQueue(meta.chatId, meta.productId, 'rejected', meta.id);
      return json(res, 200, { ok: true });
    }
    if (parts[3] === 'rollback' && M === 'POST') {
      const body = await readBody(req);
      const targets = targetsOf(meta);
      const t = targets.find((x) => x.status === 'live' && (!body.target || x.target === body.target));
      if (!t) return json(res, 409, { error: 'Qaytariladigan chiqarilgan rasmlar yo\'q' });
      if (JSON.stringify(await currentOf(t.target)) !== JSON.stringify(t.publishedUrls)) {
        return json(res, 409, { error: `${t.target === 'main' ? 'Asosiy' : `«${t.target}» rang`} rasmlari keyin boshqa joyda o'zgartirilgan — avtomatik qaytarilmaydi` });
      }
      if (t.target === 'main') {
        if (!t.prevImages?.length) return json(res, 409, { error: "Oldingi asosiy rasmlar ro'yxati bo'sh" });
        await db.setProductImages(meta.productId, t.prevImages);
      } else await db.setProductColorImages(meta.productId, t.target, t.prevImages || []);
      t.status = 'rolledback'; t.rolledBackAt = new Date().toISOString();
      meta.targets = targets;
      if (!targets.some((x) => x.status === 'live')) { meta.status = 'rolledback'; meta.rolledBackAt = t.rolledBackAt; }
      pd.writeMeta(meta);
      return json(res, 200, { ok: true, target: t.target, images: t.prevImages || [] });
    }
  }
  if (parts[1] === 'queue' && validId(parts[2]) && M === 'GET') {
    const q = pd.readQueue(parts[2]);
    return json(res, 200, { total: q.items.length, pending: q.items.filter((x) => x.status === 'pending').length, items: q.items });
  }

  if (url === '/api/youtube/connect' && M === 'GET') {
    const exp = String(Date.now() + 10 * 60e3), nonce = crypto.randomBytes(8).toString('hex');
    res.writeHead(302, { Location: youtube.authUrl(`${exp}.${nonce}.${sign(`yt.${exp}.${nonce}`)}`) });
    return res.end();
  }
  if (url === '/api/youtube/status' && M === 'GET') return json(res, 200, youtube.status());
  if (url === '/api/youtube/disconnect' && M === 'POST') { youtube.disconnect(); return json(res, 200, { ok: true }); }

  if (url === '/api/health' && M === 'GET') {
    const t = Date.now();
    try {
      const { getDb } = require('./lib/db');
      const n = await (await getDb()).collection('orders').estimatedDocumentCount();
      return json(res, 200, { mongo: 'ok', ms: Date.now() - t, orders: n });
    } catch (e) { return json(res, 200, { mongo: 'error', error: e.message }); }
  }
  return json(res, 404, { error: 'Topilmadi' });
}

// ── HTTP ───────────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  let url = req.url.split('?')[0];
  if (url === BASE) { res.writeHead(301, { Location: BASE + '/' }); return res.end(); }
  if (!url.startsWith(BASE + '/')) { res.writeHead(404); return res.end(); }
  url = url.slice(BASE.length);
  try {
    if (url === '/api/login' && req.method === 'POST') {
      const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
      const f = loginFails.get(ip);
      if (f && f.until > Date.now()) return json(res, 429, { error: "Ko'p urinish. 15 daqiqadan keyin urinib ko'ring." });
      const { password } = await readBody(req);
      const a = Buffer.from(String(password || '')), b = Buffer.from(PASSWORD);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        loginFails.delete(ip);
        return json(res, 200, { ok: true }, { 'Set-Cookie': `an_sess=${makeToken()}; Path=${BASE}; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 86400}` });
      }
      const n = (f?.n || 0) + 1;
      loginFails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
      return json(res, 401, { error: "Parol noto'g'ri" });
    }
    if (url === '/api/logout' && req.method === 'POST') return json(res, 200, { ok: true }, { 'Set-Cookie': `an_sess=; Path=${BASE}; Max-Age=0` });
    if (url === '/api/me') return json(res, 200, { authed: isAuthed(req) });
    // Ommaviy mahsulot rasmlari (odatda nginx o'zi beradi; bu — zaxira yo'l)
    if (url.startsWith('/media/') && req.method === 'GET') {
      const f = path.join(MEDIA, path.normalize(url.slice('/media/'.length)));
      if (!f.startsWith(MEDIA + path.sep) || !/\.(webp|png)$/.test(f) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)], 'Cache-Control': 'public, max-age=2592000, immutable', 'Access-Control-Allow-Origin': '*' });
      return fs.createReadStream(f).pipe(res);
    }
    // Google qaytaradigan manzil. SameSite=Strict cookie bu yerga KELMAYDI (saytlararo
    // yo'naltirish), shuning uchun himoya — /api/youtube/connect bergan imzoli state.
    if (url === '/api/youtube/callback') {
      const q = new URL(req.url, 'http://x').searchParams;
      const [exp, nonce, sig] = String(q.get('state') || '').split('.');
      const good = exp && nonce && sig && Number(exp) > Date.now() && sig === sign(`yt.${exp}.${nonce}`);
      let to = `${BASE}/?yt=ok`;
      if (!good) to = `${BASE}/?yt=err&m=${encodeURIComponent("Havola eskirgan yoki noto'g'ri — qaytadan ulang")}`;
      else if (q.get('error')) to = `${BASE}/?yt=err&m=${encodeURIComponent('Ruxsat berilmadi: ' + q.get('error'))}`;
      else {
        try { await youtube.handleCallback(String(q.get('code') || '')); }
        catch (e) { to = `${BASE}/?yt=err&m=${encodeURIComponent(e.message)}`; }
      }
      res.writeHead(302, { Location: to }); return res.end();
    }
    if (url.startsWith('/api/')) {
      if (!isAuthed(req)) return json(res, 401, { error: 'Avval kiring' });
      return await api(req, res, url);
    }
    const file = path.join(PUBLIC, url === '/' ? 'index.html' : path.normalize(url));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message }); else res.end();
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`Connect Analytic: http://127.0.0.1:${PORT}${BASE}/`));
