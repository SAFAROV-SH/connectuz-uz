const API = '/ai/api';
const $ = (id) => document.getElementById(id);
const msgs = $('msgs'), log = $('log');

let chatId = null;       // ochiq suhbat
let gen = 0;             // suhbat almashsa eski oqimlar to'xtashi uchun
let activeES = null;
let runningJob = null;
const toolEls = new Map();   // tool_use_id -> element
const pending = new Set();   // kutilayotgan ruxsat so'rovlari

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ── Yordamchilar ──────────────────────────────────────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function inline(s) {
  return s.replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(src) {
  const out = [];
  const parts = esc(src).split(/```[\w-]*\n?/);
  parts.forEach((part, i) => {
    if (i % 2) { out.push('<pre><code>' + part.replace(/\n$/, '') + '</code></pre>'); return; }
    let list = null;
    for (const line of part.split('\n')) {
      const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
      if (li) { if (!list) { list = []; } list.push('<li>' + inline(li[1]) + '</li>'); continue; }
      if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
      const h = line.match(/^(#{1,4})\s+(.*)/);
      if (h) out.push('<h4>' + inline(h[2]) + '</h4>');
      else if (line.trim()) out.push('<p>' + inline(line) + '</p>');
    }
    if (list) out.push('<ul>' + list.join('') + '</ul>');
  });
  return out.join('');
}

function nearBottom() { return log.scrollHeight - log.scrollTop - log.clientHeight < 120; }
function add(cls, html) {
  const stick = nearBottom();
  const d = document.createElement('div');
  d.className = cls; d.innerHTML = html;
  msgs.appendChild(d);
  if (stick) log.scrollTop = log.scrollHeight;
  return d;
}
async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts, headers: { 'Content-Type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (r.status === 401) { showLogin(); throw new Error('auth'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Xato ' + r.status);
  return d;
}

// ── Claude hodisalarini chizish ───────────────────────────────
function toolSummary(t) {
  const i = t.input || {};
  const arg = i.command || i.file_path || i.notebook_path || i.path || i.pattern || i.url || i.query || i.description || i.prompt || '';
  return t.name + (arg ? ' · ' + String(arg).split('\n')[0].slice(0, 200) : '');
}
function toolBody(t) {
  const i = t.input || {};
  if (t.name === 'Bash') return '$ ' + i.command;
  if (t.name === 'Edit') return `--- ${i.file_path}\n- ${i.old_string}\n+ ${i.new_string}`;
  if (t.name === 'Write') return `${i.file_path}\n\n${String(i.content || '').slice(0, 4000)}`;
  return JSON.stringify(i, null, 2);
}
function resultText(c) {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((x) => x.text || (x.type === 'image' ? '[rasm]' : '')).join('\n');
  return JSON.stringify(c, null, 2);
}

function handleEvent(ev) {
  if (ev.type === 'assistant') {
    for (const b of ev.message?.content || []) {
      if (b.type === 'text' && b.text.trim()) add('msg assistant', md(b.text));
      else if (b.type === 'tool_use') {
        const el = add('tool', `<details><summary>🔧 ${esc(toolSummary(b))}</summary><pre>${esc(toolBody(b))}</pre></details>`);
        toolEls.set(b.id, el);
      }
    }
  } else if (ev.type === 'user') {
    for (const b of ev.message?.content || []) {
      if (b.type !== 'tool_result') continue;
      const txt = resultText(b.content).trim();
      const el = toolEls.get(b.tool_use_id);
      if (el) {
        if (b.is_error) el.classList.add('err');
        if (txt) el.querySelector('pre').insertAdjacentHTML('beforeend',
          '\n\n── ' + (b.is_error ? 'xato' : 'natija') + ' ──\n' + esc(txt.slice(0, 30000)));
      }
    }
  } else if (ev.type === 'result' || ev.total_cost_usd !== undefined) {
    const sec = ev.duration_ms ? Math.round(ev.duration_ms / 1000) + ' s' : '';
    const cost = ev.total_cost_usd !== undefined ? ' · $' + ev.total_cost_usd.toFixed(3) : '';
    if (ev.is_error && ev.result) add('error', esc(ev.result));
    add('result', '✓ Tayyor · ' + sec + cost);
  }
}

// ── Ruxsat kartochkasi ────────────────────────────────────────
function approvalBody(a) {
  const i = a.input || {};
  if (a.tool === 'Bash') {
    return (i.description ? `<div class="desc">${esc(i.description)}</div>` : '') + `<pre>$ ${esc(i.command)}</pre>`;
  }
  if (a.tool === 'Edit' || a.tool === 'MultiEdit') {
    const edits = a.tool === 'Edit' ? [i] : i.edits || [];
    const diff = edits.map((e) =>
      String(e.old_string).split('\n').map((l) => `<span class="diff-del">- ${esc(l)}</span>`).join('\n') + '\n' +
      String(e.new_string).split('\n').map((l) => `<span class="diff-add">+ ${esc(l)}</span>`).join('\n')).join('\n⋯\n');
    return `<div class="path">${esc(i.file_path)}</div><pre>${diff}</pre>`;
  }
  if (a.tool === 'Write') {
    return `<div class="path">${esc(i.file_path)} <span class="desc">(fayl to'liq yoziladi)</span></div><pre>${esc(String(i.content).slice(0, 6000))}</pre>`;
  }
  return `<pre>${esc(JSON.stringify(i, null, 2))}</pre>`;
}

function renderApproval(jobId, a) {
  if (document.getElementById('ap-' + a.id)) return;
  pending.add(a.id); updateTitle();
  const el = add('approval', `
    <div class="head">⚠ Ruxsat kerak: ${esc(a.tool)}</div>
    ${approvalBody(a)}
    <div class="actions">
      <button class="allow">✓ Ruxsat berish</button>
      <button class="deny">✕ Rad etish</button>
      <input placeholder="Izoh (ixtiyoriy) — masalan, nima qilish kerakligini yozing">
      <button class="ghost small all" title="Shu suhbatda boshqa so'ramaydi">⚡ Hammasiga ruxsat</button>
    </div>`);
  el.id = 'ap-' + a.id;
  log.scrollTop = log.scrollHeight;
  const send = async (decision) => {
    el.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      await api(`/jobs/${jobId}/approve`, { method: 'POST', body: { approvalId: a.id, decision, message: el.querySelector('input').value } });
      if (decision === 'allow_all') { $('mode').value = 'auto'; }
    } catch (e) { el.querySelectorAll('button').forEach((b) => (b.disabled = false)); alert(e.message); }
  };
  el.querySelector('.allow').onclick = () => send('allow');
  el.querySelector('.deny').onclick = () => send('deny');
  el.querySelector('.all').onclick = () => send('allow_all');
  el.querySelector('input').onkeydown = (e) => { if (e.key === 'Enter') send('deny'); };

  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    const n = new Notification('Connect AI: ruxsat kerak', { body: a.tool + ': ' + (a.input?.command || a.input?.file_path || ''), tag: a.id });
    n.onclick = () => { window.focus(); n.close(); };
  }
}

function approvalDone(r) {
  pending.delete(r.id); updateTitle();
  const el = document.getElementById('ap-' + r.id);
  if (!el) return;
  el.classList.add('done');
  const ok = r.decision === 'allow';
  el.querySelector('.actions').innerHTML = `<span class="verdict" style="color:var(${ok ? '--ok' : '--err'})">${
    ok ? (r.auto ? '✓ Avtomatik ruxsat berildi' : '✓ Ruxsat berildi') : '✕ Rad etildi'}${r.message ? ' — ' + esc(r.message) : ''}</span>`;
}

function updateTitle() {
  document.title = pending.size ? `(${pending.size}) Ruxsat kerak — Connect AI` : 'Connect AI';
}

// ── Oqim ──────────────────────────────────────────────────────
function streamJob(jobId, myGen) {
  return new Promise((resolve) => {
    const es = new EventSource(`${API}/jobs/${jobId}/stream`);
    activeES = es;
    const finish = () => { es.close(); if (activeES === es) activeES = null; resolve(); };
    const guard = (fn) => (e) => { if (myGen !== gen) return finish(); fn(e); };

    es.onmessage = guard((e) => { try { handleEvent(JSON.parse(e.data)); } catch {} });
    es.addEventListener('approval', guard((e) => renderApproval(jobId, JSON.parse(e.data))));
    es.addEventListener('approval_done', guard((e) => approvalDone(JSON.parse(e.data))));
    es.addEventListener('done', guard((e) => {
      const d = JSON.parse(e.data);
      if (d.status === 'stopped') add('stopped', '■ To\'xtatildi');
      else if (d.status === 'error') add('error', 'Jarayon xato bilan tugadi' + (d.exit != null ? ` (kod ${d.exit})` : '') + (d.stderr ? '\n' + esc(d.stderr) : ''));
      finish();
    }));
    es.onerror = () => { if (myGen !== gen) finish(); /* aks holda EventSource o'zi qayta ulanadi */ };
  });
}

function setBusy(jobId) {
  runningJob = jobId;
  $('sendBtn').hidden = !!jobId;
  $('stopBtn').hidden = !jobId;
  $('status').innerHTML = jobId ? '<span class="spin"></span>Claude ishlamoqda…' : '';
}

// ── Suhbatlar ─────────────────────────────────────────────────
async function loadChats() {
  let d;
  try { d = await api('/chats'); } catch { return; }
  $('chatList').innerHTML = d.chats.map((c) => `
    <div class="chat-item ${c.id === chatId ? 'active' : ''}" data-id="${c.id}">
      ${c.running ? '<span class="dot" title="Ishlamoqda"></span>' : ''}
      <span class="t">${esc(c.title)}</span>
      ${c.pending ? `<span class="badge">${c.pending}</span>` : ''}
      <button class="del" title="O'chirish">×</button>
    </div>`).join('') || '<div class="info" style="padding:12px">Hali suhbat yo\'q</div>';
}

$('chatList').onclick = async (e) => {
  const item = e.target.closest('.chat-item');
  if (!item) return;
  if (e.target.classList.contains('del')) {
    if (!confirm('Suhbat o\'chirilsinmi?')) return;
    try { await api('/chats/' + item.dataset.id, { method: 'DELETE' }); } catch (err) { return alert(err.message); }
    if (item.dataset.id === chatId) openChat(null);
    return loadChats();
  }
  openChat(item.dataset.id);
  $('app').classList.remove('open');
};

async function openChat(id) {
  const myGen = ++gen;
  if (activeES) { activeES.close(); activeES = null; }
  chatId = id; toolEls.clear(); pending.clear(); updateTitle(); setBusy(null);
  msgs.innerHTML = '';
  history.replaceState(null, '', id ? '#' + id : location.pathname);
  loadChats();

  if (!id) {
    $('title').textContent = 'Yangi suhbat';
    $('mode').value = store.get('ai_mode') || 'ask';
    msgs.appendChild($('welcome').content.cloneNode(true));
    msgs.querySelectorAll('.chip').forEach((c) => (c.onclick = () => { $('prompt').value = c.textContent; send(); }));
    $('prompt').focus();
    return;
  }
  let chat;
  try { chat = await api('/chats/' + id); } catch (e) { if (e.message !== 'auth') openChat(null); return; }
  if (myGen !== gen) return;
  $('title').textContent = chat.title;
  $('mode').value = chat.mode || 'ask';
  for (const job of chat.jobs) {
    if (myGen !== gen) return;
    add('msg user', esc(job.prompt));
    if (job.status === 'running') setBusy(job.id);
    await streamJob(job.id, myGen);
    if (myGen === gen && job.status === 'running') { setBusy(null); loadChats(); }
  }
  log.scrollTop = log.scrollHeight;
}

async function send() {
  const prompt = $('prompt').value.trim();
  if (!prompt || runningJob) return;
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  let r;
  try {
    r = await api('/run', { method: 'POST', body: { chatId, prompt, model: $('model').value, mode: $('mode').value } });
  } catch (e) { if (e.message !== 'auth') add('error', esc(e.message)); return; }
  $('prompt').value = ''; $('prompt').style.height = '';
  const myGen = chatId === r.chatId ? gen : ++gen;
  if (chatId !== r.chatId) {
    chatId = r.chatId; msgs.innerHTML = '';
    history.replaceState(null, '', '#' + chatId);
    $('title').textContent = prompt.slice(0, 70);
  }
  add('msg user', esc(prompt));
  log.scrollTop = log.scrollHeight;
  setBusy(r.jobId);
  loadChats();
  await streamJob(r.jobId, myGen);
  if (myGen === gen) { setBusy(null); $('prompt').focus(); }
  loadChats();
}

// ── Boshqaruv ─────────────────────────────────────────────────
$('sendBtn').onclick = send;
$('prompt').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth > 760) { e.preventDefault(); send(); }
});
$('prompt').addEventListener('input', function () { this.style.height = 'auto'; this.style.height = this.scrollHeight + 'px'; });
$('stopBtn').onclick = () => runningJob && api(`/jobs/${runningJob}/stop`, { method: 'POST' }).catch(() => {});
$('newBtn').onclick = () => { openChat(null); $('app').classList.remove('open'); };
$('menuBtn').onclick = () => $('app').classList.toggle('open');
$('scrim').onclick = () => $('app').classList.remove('open');
$('model').value = store.get('ai_model') || '';
$('model').onchange = () => store.set('ai_model', $('model').value);
$('mode').onchange = async () => {
  const mode = $('mode').value;
  if (mode === 'auto' && !confirm('To\'liq avtomatik rejimda Claude hech narsa so\'ramay butun serverda istalgan buyruqni bajaradi. Davom etilsinmi?')) {
    $('mode').value = 'ask'; return;
  }
  if (chatId) await api(`/chats/${chatId}/mode`, { method: 'POST', body: { mode } }).catch((e) => alert(e.message));
  else store.set('ai_mode', mode);
};
$('notifBtn').onclick = async () => {
  if (!('Notification' in window)) return alert('Brauzer bildirishnomani qo\'llamaydi');
  const p = await Notification.requestPermission();
  alert(p === 'granted' ? 'Ruxsat kerak bo\'lganda bildirishnoma keladi' : 'Bildirishnoma o\'chiq');
};
$('logoutBtn').onclick = async () => { await fetch(API + '/logout', { method: 'POST' }); showLogin(); };

function showLogin() { $('app').style.display = 'none'; $('login').style.display = 'flex'; $('pw').focus(); }
function showApp() {
  $('login').style.display = 'none'; $('app').style.display = 'flex';
  openChat(location.hash.slice(1) || null);
}
$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  const r = await fetch(API + '/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('pw').value }) });
  if (r.ok) { $('pw').value = ''; $('loginErr').textContent = ''; showApp(); }
  else $('loginErr').textContent = (await r.json()).error;
};

setInterval(() => { if ($('app').style.display === 'flex' && !document.hidden) loadChats(); }, 5000);
fetch(API + '/me').then((r) => r.json()).then((d) => (d.authed ? showApp() : showLogin()));
