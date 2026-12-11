// Connect AI — brauzerdan yozilgan promptni serverdagi `claude` CLI'ga uzatadi.
//
// Har bir vazifa (job) server jarayonidan AJRATILGAN holda ishlaydi va natijani
// data/jobs/<id>/out.ndjson ga yozadi. Server faylni o'qib, SSE orqali sahifaga
// uzatadi. Shuning uchun sahifa yangilansa yoki server restart bo'lsa (Claude
// o'zini tahrirlab `pm2 restart ConnectAI` qilganda ham) vazifa uzilmaydi.
//
// Ruxsatlar lib/gate.js da (Claude'ning PreToolUse hook'i).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = __dirname;
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const PORT = Number(process.env.PORT || 3800);
const PASSWORD = process.env.AI_PASSWORD;
const SECRET = process.env.SESSION_SECRET;
const BASE = '/ai';
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const CHATS = path.join(DATA, 'chats');
const JOBS = path.join(DATA, 'jobs');
const SETTINGS = path.join(DATA, 'claude-settings.json');
const MAX_RUNNING = 3;
fs.mkdirSync(CHATS, { recursive: true });
fs.mkdirSync(JOBS, { recursive: true });

// Claude uchun sozlama: har bir asbob chaqiruvi gate.js orqali o'tadi.
// /root/.claude/settings.json yuklanmaydi (--setting-sources), chunki undagi keng
// "rm -rf /*" qoidasi istalgan to'liq yo'lni bloklaydi. Bu yerda faqat aniq, halokatli
// amallar taqiqlanadi; qolganini gate.js hal qiladi (ai/ — erkin, tashqarisi — so'raladi).
const HARD_DENY = [
  'rm -rf /', 'rm -fr /', 'rm -rf / *', 'rm -rf --no-preserve-root*', 'rm -rf ~', 'rm -rf ~/',
  ...['/etc', '/usr', '/bin', '/sbin', '/lib', '/boot', '/home', '/var/lib', '/root/.ssh'].flatMap((d) => [`rm -rf ${d}*`, `rm -fr ${d}*`]),
  ...['/root', '/var', '/var/www', '/var/log'].flatMap((d) => [`rm -rf ${d}`, `rm -rf ${d}/`, `rm -fr ${d}`, `rm -fr ${d}/`]),
  'mkfs*', 'dd if=*', 'fdisk *', 'parted *', 'shred *', 'wipefs *', 'shutdown*', 'reboot*', 'halt*',
  'poweroff*', 'init 0*', 'init 6*', 'iptables -F*', 'iptables -X*', 'ufw disable*', 'ufw reset*',
  'userdel *', 'groupdel *', 'passwd *', 'usermod *', 'chmod -R 777 /*', 'chown -R * /',
  'mysql -e DROP DATABASE*', 'mysqladmin drop*', 'history -c*', 'crontab -r*',
].map((c) => `Bash(${c})`);
fs.writeFileSync(SETTINGS, JSON.stringify({
  permissions: {
    deny: [
      ...HARD_DENY,
      'Read(//root/.ssh/**)', 'Read(//root/.claude/.credentials.json)', 'Read(//etc/shadow)', 'Read(//etc/sudoers)',
      'Edit(//root/.ssh/**)', 'Edit(//etc/shadow)', 'Edit(//etc/sudoers)', 'Edit(//etc/passwd)',
    ],
    additionalDirectories: ['/var/www', '/etc/nginx', '/var/log'],
  },
  hooks: {
    PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `node ${path.join(ROOT, 'lib/gate.js')}`, timeout: 3600 }] }],
  },
}, null, 2));

const SYSTEM_PROMPT = `
Sen Connect AI — connectuz.uz serverida (Ubuntu, root) ishlaydigan yordamchisan. Foydalanuvchi senga veb-sahifa orqali yozadi.
- Foydalanuvchiga o'zbek tilida, qisqa va aniq javob ber.
- Ishchi papkang: ${ROOT}. Bu papka ichida yozish, o'chirish va buyruqlar erkin (.env dan tashqari). Butun serverdagi fayllarni o'qish erkin.
- ${ROOT} dan tashqarida fayl o'zgartirish va tizimni o'zgartiradigan buyruqlar uchun foydalanuvchidan ruxsat so'raladi —
  bu avtomatik, sen shunchaki asbobni chaqir. Rad etilsa, aylanib o'tishga urinma.
- Sen o'zingni ham tahrirlay olasan (server.js, public/, lib/gate.js). Batafsil: ${ROOT}/CLAUDE.md.
`.trim();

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
function readBody(req, limit = 500000) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > limit) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
  });
}

// ── Seans (cookie) ─────────────────────────────────────────────
const sign = (v) => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const exp = String(Date.now() + 30 * 864e5); return `${exp}.${sign(exp)}`; };
function isAuthed(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)ai_sess=([^;]+)/);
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

function pendingApprovals(id) {
  const dir = path.join(jobDir(id), 'approvals');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.req.json'))
    .filter((f) => !fs.existsSync(path.join(dir, f.replace('.req.', '.res.'))))
    .map((f) => readJSON(path.join(dir, f))).filter(Boolean);
}

// Oxirgi vazifaning Claude session_id'si — keyingi prompt shu suhbatni davom ettiradi
function lastClaudeSession(chat) {
  for (let i = chat.jobs.length - 1; i >= 0; i--) {
    const f = path.join(jobDir(chat.jobs[i]), 'out.ndjson');
    if (!fs.existsSync(f)) continue;
    const fd = fs.openSync(f, 'r');
    const buf = Buffer.alloc(8192);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const m = buf.slice(0, n).toString().match(/"session_id":"([0-9a-f-]{36})"/);
    if (m) return m[1];
  }
  return null;
}

function runningCount() {
  return fs.readdirSync(CHATS).map((f) => readJSON(path.join(CHATS, f)))
    .filter((c) => c && c.jobs.length && jobStatus(c.jobs.at(-1))?.status === 'running').length;
}

function startJob(chat, prompt, model) {
  const id = newId();
  const dir = jobDir(id);
  fs.mkdirSync(path.join(dir, 'approvals'), { recursive: true });

  const args = [
    '-p', prompt,
    '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'acceptEdits',
    '--setting-sources', 'project,local',
    '--settings', SETTINGS,
    '--append-system-prompt', SYSTEM_PROMPT,
  ];
  if (model && /^[a-z0-9.-]{2,40}$/.test(model)) args.push('--model', model);
  const resume = lastClaudeSession(chat);
  if (resume) args.push('--resume', resume);

  // Ikki marta fork: tashqi sh darhol chiqadi, claude init'ga o'tadi va
  // server (pm2) restart bo'lganda u bilan birga o'ldirilmaydi.
  // detached → yangi jarayon guruhi; pgid orqali butun guruhni to'xtatamiz.
  const script = '( "$@" > "$AI_JOB_DIR/out.ndjson" 2> "$AI_JOB_DIR/err.log" < /dev/null; echo $? > "$AI_JOB_DIR/exit" ) &';
  const child = spawn('sh', ['-c', script, 'sh', 'claude', ...args], {
    cwd: ROOT, detached: true, stdio: 'ignore',
    env: { ...process.env, AI_ROOT: ROOT, AI_JOB_DIR: dir, AI_CHAT_FILE: chatFile(chat.id) },
  });
  child.unref();

  writeJSON(path.join(dir, 'meta.json'), { id, chatId: chat.id, prompt, model: model || null, createdAt: Date.now(), pgid: child.pid });
  chat.jobs.push(id);
  chat.updatedAt = Date.now();
  writeJSON(chatFile(chat.id), chat);
  return id;
}

// ── SSE: vazifa natijasini oqim bilan berish ──────────────────
function streamJob(req, res, id) {
  const dir = jobDir(id);
  const outFile = path.join(dir, 'out.ndjson');
  let offset = Number(req.headers['last-event-id'] || new URL(req.url, 'http://x').searchParams.get('offset') || 0) || 0;
  const sentApprovals = new Set();
  let closed = false, lastBeat = Date.now(), partial = '';

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive',
  });
  res.write('retry: 1500\n\n');
  req.on('close', () => { closed = true; });

  const tick = () => {
    if (closed) return;
    // 1) Yangi qatorlar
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
          const end = offset + i + 1;
          if (line) res.write(`id: ${end}\ndata: ${line}\n\n`);
          start = i + 1;
        }
        offset += start;
      }
    } catch (e) { res.write(`event: servererr\ndata: ${JSON.stringify(e.message)}\n\n`); }

    // 2) Ruxsat so'rovlari
    const pending = pendingApprovals(id);
    for (const a of pending) {
      if (sentApprovals.has(a.id)) continue;
      sentApprovals.add(a.id);
      res.write(`event: approval\ndata: ${JSON.stringify(a)}\n\n`);
    }
    for (const aid of sentApprovals) {
      if (!pending.find((a) => a.id === aid)) {
        sentApprovals.delete(aid);
        const r = readJSON(path.join(dir, 'approvals', aid + '.res.json'), {});
        res.write(`event: approval_done\ndata: ${JSON.stringify({ id: aid, ...r })}\n\n`);
      }
    }

    // 3) Tugadimi
    const st = jobStatus(id);
    const size = fs.existsSync(outFile) ? fs.statSync(outFile).size : 0;
    if (st && st.status !== 'running' && offset >= size) {
      let stderr = '';
      try { stderr = fs.readFileSync(path.join(dir, 'err.log'), 'utf8').slice(-4000); } catch {}
      res.write(`event: done\ndata: ${JSON.stringify({ status: st.status, exit: st.exit, stderr })}\n\n`);
      return res.end();
    }
    if (Date.now() - lastBeat > 15000) { res.write(': ping\n\n'); lastBeat = Date.now(); }
    setTimeout(tick, 250);
  };
  tick();
}

// ── Router ─────────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

async function api(req, res, url) {
  const parts = url.split('/').filter(Boolean); // ['api', ...]
  const M = req.method;

  if (url === '/api/chats' && M === 'GET') {
    const list = fs.readdirSync(CHATS).filter((f) => f.endsWith('.json'))
      .map((f) => readJSON(path.join(CHATS, f))).filter(Boolean)
      .map((c) => ({ id: c.id, title: c.title, mode: c.mode, updatedAt: c.updatedAt,
        running: c.jobs.length ? jobStatus(c.jobs.at(-1))?.status === 'running' : false,
        pending: c.jobs.length ? pendingApprovals(c.jobs.at(-1)).length : 0 }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    return json(res, 200, { chats: list });
  }

  if (parts[1] === 'chats' && validId(parts[2])) {
    const chat = readJSON(chatFile(parts[2]));
    if (!chat) return json(res, 404, { error: 'Suhbat topilmadi' });
    if (parts.length === 3 && M === 'GET') {
      return json(res, 200, { ...chat, jobs: chat.jobs.map((j) => jobStatus(j)).filter(Boolean) });
    }
    if (parts.length === 3 && M === 'DELETE') {
      const last = chat.jobs.at(-1);
      if (last && jobStatus(last)?.status === 'running') return json(res, 409, { error: 'Avval vazifani to\'xtating' });
      for (const j of chat.jobs) fs.rmSync(jobDir(j), { recursive: true, force: true });
      fs.rmSync(chatFile(chat.id), { force: true });
      return json(res, 200, { ok: true });
    }
    if (parts[3] === 'mode' && M === 'POST') {
      const { mode } = await readBody(req);
      chat.mode = mode === 'auto' ? 'auto' : 'ask';
      writeJSON(chatFile(chat.id), chat);
      return json(res, 200, { ok: true, mode: chat.mode });
    }
  }

  if (url === '/api/run' && M === 'POST') {
    const body = await readBody(req);
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return json(res, 400, { error: "Prompt bo'sh" });
    let chat = validId(body.chatId) ? readJSON(chatFile(body.chatId)) : null;
    if (!chat) {
      chat = { id: newId(), title: prompt.slice(0, 70), createdAt: Date.now(), updatedAt: Date.now(),
        mode: body.mode === 'auto' ? 'auto' : 'ask', jobs: [] };
    }
    const last = chat.jobs.at(-1);
    if (last && jobStatus(last)?.status === 'running') return json(res, 409, { error: 'Bu suhbatda vazifa hali bajarilmoqda' });
    if (runningCount() >= MAX_RUNNING) return json(res, 429, { error: `Bir vaqtda ${MAX_RUNNING} tadan ortiq vazifa ishlatib bo'lmaydi` });
    const jobId = startJob(chat, prompt, body.model);
    return json(res, 200, { chatId: chat.id, jobId });
  }

  if (parts[1] === 'jobs' && validId(parts[2])) {
    const id = parts[2];
    if (!fs.existsSync(jobDir(id))) return json(res, 404, { error: 'Vazifa topilmadi' });
    if (parts[3] === 'stream' && M === 'GET') return streamJob(req, res, id);
    if (parts[3] === 'stop' && M === 'POST') {
      const metaF = path.join(jobDir(id), 'meta.json');
      const meta = readJSON(metaF);
      writeJSON(metaF, { ...meta, stopped: true });
      try { process.kill(-meta.pgid, 'SIGTERM'); } catch {}
      setTimeout(() => { try { process.kill(-meta.pgid, 'SIGKILL'); } catch {} }, 5000);
      return json(res, 200, { ok: true });
    }
    if (parts[3] === 'approve' && M === 'POST') {
      const { approvalId, decision, message } = await readBody(req);
      if (!validId(approvalId)) return json(res, 400, { error: 'Noto\'g\'ri so\'rov' });
      const dir = path.join(jobDir(id), 'approvals');
      if (!fs.existsSync(path.join(dir, approvalId + '.req.json'))) return json(res, 404, { error: 'So\'rov topilmadi' });
      const resF = path.join(dir, approvalId + '.res.json');
      if (fs.existsSync(resF)) return json(res, 200, { ok: true, already: true });
      if (decision === 'allow_all') {
        const meta = readJSON(path.join(jobDir(id), 'meta.json'));
        const chat = readJSON(chatFile(meta.chatId));
        if (chat) { chat.mode = 'auto'; writeJSON(chatFile(chat.id), chat); }
      }
      writeJSON(resF, { decision: decision === 'deny' ? 'deny' : 'allow', message: String(message || '').slice(0, 1000), at: Date.now() });
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: 'Topilmadi' });
}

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
        return json(res, 200, { ok: true }, {
          'Set-Cookie': `ai_sess=${makeToken()}; Path=${BASE}; HttpOnly; Secure; SameSite=Strict; Max-Age=${30 * 86400}`,
        });
      }
      const n = (f?.n || 0) + 1;
      loginFails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
      return json(res, 401, { error: "Parol noto'g'ri" });
    }
    if (url === '/api/logout' && req.method === 'POST') {
      return json(res, 200, { ok: true }, { 'Set-Cookie': `ai_sess=; Path=${BASE}; Max-Age=0` });
    }
    if (url === '/api/me') return json(res, 200, { authed: isAuthed(req) });

    if (url.startsWith('/api/')) {
      if (!isAuthed(req)) return json(res, 401, { error: 'Avval kiring' });
      return await api(req, res, url);
    }

    const file = path.join(PUBLIC, url === '/' ? 'index.html' : path.normalize(url));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('404');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message }); else res.end();
  }
});

server.listen(PORT, '127.0.0.1', () => console.log(`Connect AI: http://127.0.0.1:${PORT}${BASE}/`));
