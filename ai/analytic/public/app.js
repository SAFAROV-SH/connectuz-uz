// Connect Analytic — sahifa mantiqi (tashqi kutubxonasiz)
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TOOL_LABEL = {
  kpi_snapshot: '📈 KPI', finance_summary: '💰 Moliya', aggregate: '🧮 Agregatsiya', find: '🔎 Qidiruv', count: '🔢 Sanash',
  distinct: '🏷 Qiymatlar', schema: '🗂 Tuzilma', collections: '🗃 Kolleksiyalar', calculate: '➗ Hisob', remember: '🧠 Eslab qolish', forget: '🗑 Unutish',
  ig_overview: '📸 Instagram profil', ig_media: '🎬 Postlar', ig_audience: '👥 Auditoriya', ig_comments: '💬 Izohlar',
  ads_insights: '📣 Reklama', ig_competitor: '🔭 Raqobatchi', meta_graph: '🔗 Graph API',
  yt_overview: '▶ YouTube kanal', yt_videos: '▶ Videolar', yt_report: '▶ Analytics', yt_data: '▶ Data API',
  pd_products: '🔎 Mahsulotlar', pd_palette: '🎨 Palitra', pd_view: '👁 Rasmni ko‘rish', pd_cutout: '✂️ Fonni qirqish', pd_page_images: '🌐 Sahifa rasmlari', pd_design: '🎨 Dizayn yaratish', pd_queue: '📋 Navbat',
  WebSearch: '🌐 Internetdan qidiruv',
  tracking_check: '📮 API: jonli tekshiruv', tracking_scan: '📮 API: ommaviy tekshiruv', tracking_stats: '📮 Kuzatuv statistikasi', tracking_list: '📮 Jo‘natmalar',
};
const toolName = (n) => String(n || '').replace(/^mcp__connect__/, '');
const toolLabel = (n, input) => {
  const t = toolName(n);
  const base = TOOL_LABEL[t] || t;
  return input?.collection ? `${base}: ${input.collection}` : base;
};

const S = { agents: [], agent: null, chatId: null, chats: [], es: null, jobId: null };
const welcomeTpl = $('#welcome').cloneNode(true);

async function api(path, opts = {}) {
  const r = await fetch('api/' + path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('Avval kiring'); }
  if (!r.ok) throw new Error(data.error || `Xato ${r.status}`);
  return data;
}

// ── Kirish ───────────────────────────────────────────────────────
function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#password').focus(); }
$('#loginForm').onsubmit = async (e) => {
  e.preventDefault();
  $('#loginErr').textContent = '';
  try { await api('login', { method: 'POST', body: { password: $('#password').value } }); start(); }
  catch (err) { $('#loginErr').textContent = err.message; }
};
$('#logout').onclick = async () => { await api('logout', { method: 'POST' }).catch(() => {}); location.reload(); };
$('#themeBtn').onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('an_theme', t);
  document.querySelectorAll('.chart').forEach(renderChart);
};

async function start() {
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  const { agents, model } = await api('agents');
  S.agents = agents;
  $('#modelName').textContent = model.replace('claude-', '').replace(/-(\d)-(\d)/, ' $1.$2').replace(/^\w/, (c) => c.toUpperCase());
  $('#effort').value = localStorage.getItem('an_effort') || 'high';
  selectAgent(agents.find((a) => a.enabled));
  renderAgents();
  await loadChats();
  const last = sessionStorage.getItem('an_chat');
  if (last && S.chats.find((c) => c.id === last)) openChat(last);
  health(); setInterval(health, 60000);
  knowledgeCount();
  ytStatus();
  const qp = new URLSearchParams(location.search);
  if (qp.get('yt')) {
    history.replaceState(null, '', location.pathname);
    setTimeout(() => alert(qp.get('yt') === 'ok' ? "✅ YouTube kanal ulandi! Endi Marketolog'dan YouTube tahlilini so'rashingiz mumkin." : '⚠️ YouTube ulanmadi: ' + (qp.get('m') || '')), 300);
  }
}

// ── YouTube ulanishi ────────────────────────────────────────────
let YT = { connected: false };
async function ytStatus() {
  try { YT = await api('youtube/status'); } catch { return; }
  $('#ytState').textContent = YT.connected ? '✓ ' + (YT.channel?.title || 'ulangan') : 'ulash';
  $('#ytState').style.color = YT.connected ? 'var(--good)' : '';
}
$('#ytBtn').onclick = async () => {
  if (!YT.connected) { location.href = 'api/youtube/connect'; return; }
  if (confirm(`YouTube ulangan: ${YT.channel?.title || ''}\n\nUlanishni uzib, ruxsatni bekor qilasizmi?`)) {
    await api('youtube/disconnect', { method: 'POST' }); ytStatus();
  }
};
(async () => { const { authed } = await fetch('api/me').then((r) => r.json()).catch(() => ({})); authed ? start() : showLogin(); })();

async function health() {
  const h = $('#health');
  try {
    const r = await api('health');
    h.className = 'health ' + (r.mongo === 'ok' ? 'ok' : 'bad');
    h.title = r.mongo === 'ok' ? `Baza ulangan · ${r.ms} ms · ${r.orders} buyurtma` : `Baza xatosi: ${r.error}`;
  } catch { h.className = 'health bad'; }
}

// ── Agentlar va suhbatlar ───────────────────────────────────────
function renderAgents() {
  const box = $('#agents'); box.innerHTML = '';
  for (const a of S.agents) {
    const b = el('button', 'agent' + (S.agent?.id === a.id ? ' active' : ''), `<span class="ai">${a.icon}</span><span><b>${esc(a.name)}</b><small>${a.enabled ? esc(a.description) : 'Tez orada'}</small></span>`);
    b.disabled = !a.enabled;
    b.onclick = () => { selectAgent(a); newChat(); };
    box.append(b);
  }
}
function selectAgent(a) {
  S.agent = a;
  $('#attachBtn').classList.toggle('hidden', !a.attachments);
  if (!a.attachments && ATT.length) { ATT = []; renderAtt(); }
  $('#agentIcon').textContent = a.icon; $('#agentName').textContent = a.name;
  renderAgents();
  $('#prompt').placeholder = a.placeholder || 'Qanday hisobot kerak? Masalan: shu hafta eng foydali kategoriya';
  if (!$('#welcome')) return; // suhbat ochiq — salomlashish bloki yo'q
  $('#wIcon').textContent = a.icon; $('#wTitle').textContent = a.name; $('#wDesc').textContent = a.description;
  const q = $('#quick'); q.innerHTML = '';
  for (const it of a.quick || []) { const b = el('button', '', esc(it.label)); b.onclick = () => send(it.prompt); q.append(b); }
}
async function loadChats() {
  const { chats } = await api('chats');
  S.chats = chats;
  const box = $('#chats'); box.innerHTML = '';
  if (!chats.length) box.append(el('div', 'muted small', '&nbsp;Hali suhbat yo\'q'));
  for (const c of chats) {
    const a = S.agents.find((x) => x.id === c.agent);
    const it = el('div', 'chat-item' + (c.id === S.chatId ? ' active' : ''), `<span>${a?.icon || '💬'}</span><span class="t">${esc(c.title)}</span>${c.running ? '<span class="run"></span>' : ''}<button class="del" title="O'chirish">✕</button>`);
    it.onclick = (e) => { if (e.target.classList.contains('del')) return delChat(c.id); openChat(c.id); closeMenu(); };
    box.append(it);
  }
}
async function delChat(id) {
  if (!confirm("Suhbat o'chirilsinmi?")) return;
  try { await api('chats/' + id, { method: 'DELETE' }); if (id === S.chatId) newChat(); loadChats(); } catch (e) { alert(e.message); }
}
function newChat() {
  stopStream();
  S.chatId = null; sessionStorage.removeItem('an_chat');
  $('#chatTitle').textContent = '';
  $('#messages').innerHTML = ''; $('#messages').append(welcomeTpl.cloneNode(true));
  selectAgent(S.agent);
  setBusy(false); loadChats(); $('#prompt').focus(); closeMenu();
}
$('#newChat').onclick = newChat;

async function openChat(id) {
  stopStream();
  const chat = await api('chats/' + id);
  S.chatId = id; sessionStorage.setItem('an_chat', id);
  const a = S.agents.find((x) => x.id === chat.agent);
  if (a) selectAgent(a);
  $('#chatTitle').textContent = '· ' + chat.title;
  const box = $('#messages'); box.innerHTML = '';
  for (const j of chat.jobs) {
    addUser(j.prompt, j.refs || []);
    const bot = addBot();
    if (j.status === 'running') { attach(j.id, bot); continue; }
    finishBot(bot, j.text, j.tools, j.stats, j.status);
  }
  if (!chat.jobs.length || chat.jobs.at(-1).status !== 'running') setBusy(false);
  loadChats(); scrollDown(true);
}

// ── Xabarlar ────────────────────────────────────────────────────
function addUser(text, refs = []) {
  $('#welcome')?.remove();
  const m = el('div', 'msg user');
  if (refs.length) m.append(el('div', 'refs', refs.map((r) => `<a href="api/refs/${r}.jpg" target="_blank"><img src="api/refs/${r}.jpg" alt=""></a>`).join('')));
  m.append(el('div', 'bubble', esc(text)));
  $('#messages').append(m); scrollDown(true);
}
function addBot() {
  const m = el('div', 'msg bot', `<div class="avatar">${S.agent?.icon || '📊'}</div><div class="body"><div class="steps"></div><div class="answer"></div><div class="msg-tools"></div></div>`);
  $('#messages').append(m); return m;
}
function finishBot(bot, text, tools = [], stats, status) {
  const steps = $('.steps', bot); steps.innerHTML = '';
  for (const t of tools || []) { const s = el('span', 'step', esc(toolLabel(t.name, t.input))); s.title = JSON.stringify(t.input, null, 1).slice(0, 1500); steps.append(s); }
  const ans = $('.answer', bot);
  ans.classList.remove('caret');
  ans.innerHTML = md(text || (status === 'error' ? '⚠️ Javob olinmadi' : ''));
  hydrate(ans);
  const tl = $('.msg-tools', bot); tl.innerHTML = '';
  const copy = el('button', '', '📋 Nusxa'); copy.onclick = () => { navigator.clipboard.writeText(text || ''); copy.textContent = '✓ Nusxalandi'; };
  tl.append(copy);
  if (stats) tl.append(el('span', '', `${(stats.ms / 1000).toFixed(1)} s · ${tools.length} so'rov`));
}

function scrollDown(force) {
  const box = $('#messages');
  if (force || box.scrollHeight - box.scrollTop - box.clientHeight < 160) box.scrollTop = box.scrollHeight;
}

// ── Yuborish va oqim ────────────────────────────────────────────
const promptEl = $('#prompt');
promptEl.addEventListener('input', () => { promptEl.style.height = 'auto'; promptEl.style.height = Math.min(promptEl.scrollHeight, 220) + 'px'; });
promptEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').onsubmit = (e) => { e.preventDefault(); const t = promptEl.value.trim(); if (t || ATT.length) send(t); };
$('#effort').onchange = () => localStorage.setItem('an_effort', $('#effort').value);
$('#stopBtn').onclick = async () => { if (S.jobId) await api(`jobs/${S.jobId}/stop`, { method: 'POST' }).catch(() => {}); };

function setBusy(b) {
  $('#sendBtn').classList.toggle('hidden', b); $('#stopBtn').classList.toggle('hidden', !b);
  promptEl.disabled = false;
}

async function send(text) {
  if (S.jobId) return;
  if (ATT.some((a) => !a.id && !a.err)) { alert('Rasm hali yuklanmoqda, bir soniya kuting'); return; }
  const refs = ATT.filter((a) => a.id).map((a) => a.id);
  if (!text && !refs.length) return;
  text = text || "Referens rasm(lar)ni ko'rib chiq.";
  ATT = []; renderAtt();
  promptEl.value = ''; promptEl.style.height = 'auto';
  addUser(text, refs);
  const bot = addBot();
  $('.answer', bot).innerHTML = thinkingHtml('Savol tahlil qilinmoqda');
  setBusy(true);
  try {
    const r = await api('run', { method: 'POST', body: { prompt: text, refs, chatId: S.chatId, agent: S.agent.id, effort: $('#effort').value } });
    if (!S.chatId) { S.chatId = r.chatId; sessionStorage.setItem('an_chat', r.chatId); $('#chatTitle').textContent = '· ' + text.slice(0, 60); }
    attach(r.jobId, bot);
    loadChats();
  } catch (e) {
    $('.answer', bot).innerHTML = `<p style="color:var(--danger)">⚠️ ${esc(e.message)}</p>`;
    setBusy(false);
  }
}
const thinkingHtml = (t) => `<div class="thinking"><span class="dots"><span></span><span></span><span></span></span>${esc(t)}…</div>`;

function stopStream() { if (S.es) S.es.close(); S.es = null; S.jobId = null; }

function attach(jobId, bot) {
  stopStream();
  S.jobId = jobId; setBusy(true);
  const steps = $('.steps', bot), ans = $('.answer', bot);
  const tools = new Map(); // tool_use_id → {el, name, input}
  let segments = [], cur = null, renderT = 0, sawText = false;
  const render = () => {
    renderT = 0;
    const text = segments.join('\n\n');
    if (!text.trim()) return;
    ans.innerHTML = md(text); ans.classList.add('caret'); scrollDown();
  };
  const es = new EventSource(`api/jobs/${jobId}/stream`);
  S.es = es;
  es.onmessage = (m) => {
    let ev; try { ev = JSON.parse(m.data); } catch { return; }
    if (ev.type === 'stream_event') {
      const e = ev.event;
      if (e.type === 'content_block_start') {
        const b = e.content_block;
        if (b.type === 'text') { cur = segments.push('') - 1; }
        else if (b.type === 'thinking' && !sawText) ans.innerHTML = thinkingHtml("O'ylamoqda");
        else if (b.type === 'tool_use') {
          const s = el('span', 'step run', esc(toolLabel(b.name)));
          steps.append(s); tools.set(b.id, { el: s, name: b.name });
          if (!sawText) ans.innerHTML = thinkingHtml('Bazadan ma\'lumot olinmoqda');
        }
      } else if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta' && cur != null) {
        segments[cur] += e.delta.text; sawText = true;
        if (!renderT) renderT = setTimeout(render, 70);
      }
    } else if (ev.type === 'assistant') {
      for (const b of ev.message?.content || []) {
        if (b.type !== 'tool_use') continue;
        let t = tools.get(b.id);
        if (!t) { const s = el('span', 'step run'); steps.append(s); t = { el: s }; tools.set(b.id, t); }
        t.name = b.name; t.input = b.input;
        t.el.textContent = toolLabel(b.name, b.input);
        t.el.title = JSON.stringify(b.input, null, 1).slice(0, 1500);
      }
    } else if (ev.type === 'user') {
      for (const b of ev.message?.content || []) {
        if (b.type !== 'tool_result') continue;
        const t = tools.get(b.tool_use_id);
        if (t) t.el.className = 'step' + (b.is_error ? ' err' : '');
      }
    }
  };
  es.addEventListener('done', (m) => {
    const d = JSON.parse(m.data);
    es.close(); S.es = null; S.jobId = null;
    clearTimeout(renderT);
    const list = [...tools.values()].map((t) => ({ name: toolName(t.name), input: t.input }));
    finishBot(bot, d.text || segments.join('\n\n'), list, d.stats, d.status);
    setBusy(false); loadChats(); knowledgeCount(); scrollDown();
  });
}

// ── Referens rasmlar: Ctrl+V, sudrab tashlash, 📎 ──────────────
let ATT = []; // {key, url (preview), id?, err?}
function renderAtt() {
  const bar = $('#attachBar'); bar.innerHTML = '';
  bar.classList.toggle('hidden', !ATT.length);
  for (const a of ATT) {
    const d = el('div', 'att' + (a.id ? '' : a.err ? ' err' : ' up'), `<img src="${a.url}" alt=""><button type="button" title="Olib tashlash">✕</button>`);
    if (a.err) d.title = a.err;
    $('button', d).onclick = () => { ATT = ATT.filter((x) => x !== a); renderAtt(); };
    bar.append(d);
  }
}
// Brauzerda kichraytirish (eng uzun tomoni 2000 px, JPEG) — tez yuklansin
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); resolve(c.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi"));
    img.src = URL.createObjectURL(file);
  });
}
async function addFiles(files) {
  if (!S.agent?.attachments) return;
  for (const f of [...files].filter((f) => /^image\//.test(f.type))) {
    if (ATT.length >= 8) { alert("Ko'pi bilan 8 ta rasm"); break; }
    const a = { key: Math.random(), url: URL.createObjectURL(f) };
    ATT.push(a); renderAtt();
    try { const data = await shrink(f); const r = await api('refs', { method: 'POST', body: { data } }); a.id = r.id; }
    catch (e) { a.err = e.message; }
    renderAtt();
  }
}
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.items || [])].filter((i) => i.kind === 'file' && /^image\//.test(i.type)).map((i) => i.getAsFile()).filter(Boolean);
  if (files.length && S.agent?.attachments) { e.preventDefault(); addFiles(files); }
});
$('#attachBtn').onclick = () => $('#attachInput').click();
$('#attachInput').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
const mainEl = $('.main');
mainEl.addEventListener('dragover', (e) => { if (S.agent?.attachments && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); mainEl.classList.add('drop'); } });
mainEl.addEventListener('dragleave', (e) => { if (e.target === mainEl || !mainEl.contains(e.relatedTarget)) mainEl.classList.remove('drop'); });
mainEl.addEventListener('drop', (e) => { mainEl.classList.remove('drop'); if (S.agent?.attachments && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

// ── Markdown ────────────────────────────────────────────────────
function inline(s) {
  const codes = [];
  s = esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?!\s)([^_]+?)_(?!\w)/g, '$1<em>$2</em>').replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}
const isNum = (s) => /^[\s−+\-–]*[\d\s.,  ]+\s*(%|so'm|so‘m|ta|dona|\$|x|×|mln|ming|ms|s|kun|p\.p\.)?\s*[▲▼↑↓]?\s*$/i.test(s.replace(/<[^>]+>/g, '')) && /\d/.test(s);

function md(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  let html = '', i = 0;
  const para = [];
  const flush = () => { if (para.length) { html += `<p>${para.map(inline).join('<br>')}</p>`; para.length = 0; } };
  while (i < lines.length) {
    const l = lines[i];
    const fence = l.match(/^\s*```(\w*)/);
    if (fence) {
      flush(); const lang = fence[1]; const buf = []; i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      if (lang === 'chart') html += `<div class="chart" data-spec="${esc(buf.join('\n'))}"></div>`;
      else if (lang === 'design') { let id = ''; try { id = JSON.parse(buf.join('\n')).id; } catch {} html += /^[a-z0-9]{8,40}$/.test(id) ? `<div class="design" data-id="${id}"></div>` : ''; }
      else html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flush();
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(l); i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      const numCol = head.map((_, c) => rows.length && rows.filter((r) => r[c] && isNum(r[c])).length >= Math.ceil(rows.filter((r) => r[c]).length * 0.6));
      html += '<div class="tbl-wrap"><table><thead><tr>' + head.map((h, c) => `<th${numCol[c] ? ' class="num"' : ''}>${inline(h)}</th>`).join('') + '</tr></thead><tbody>'
        + rows.map((r) => '<tr>' + head.map((_, c) => `<td${numCol[c] ? ' class="num"' : ''}>${inline(r[c] ?? '')}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
      continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) { flush(); html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; i++; continue; }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(l)) { flush(); html += '<hr>'; i++; continue; }
    if (/^\s*>/.test(l)) { flush(); const b = []; while (i < lines.length && /^\s*>/.test(lines[i])) b.push(lines[i++].replace(/^\s*>\s?/, '')); html += `<blockquote>${b.map(inline).join('<br>')}</blockquote>`; continue; }
    const li = l.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)/);
    if (li) {
      flush(); const ordered = /\d/.test(li[2]); const items = [];
      while (i < lines.length) {
        const m = lines[i].match(/^(\s*)([-*•]|\d+[.)])\s+(.*)/);
        if (m) { items.push({ d: m[1].length >= 2 ? 1 : 0, t: m[3] }); i++; }
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) { items.at(-1).t += ' ' + lines[i].trim(); i++; }
        else break;
      }
      let out = '', depth = 0;
      const tag = ordered ? 'ol' : 'ul';
      out += `<${tag}>`;
      for (const it of items) {
        if (it.d > depth) { out += '<ul>'; depth = 1; } else if (it.d < depth) { out += '</ul>'; depth = 0; }
        out += `<li>${inline(it.t)}</li>`;
      }
      if (depth) out += '</ul>';
      html += out + `</${tag}>`; continue;
    }
    if (!l.trim()) { flush(); i++; continue; }
    para.push(l); i++;
  }
  flush();
  return html;
}

// Jadval asboblari va grafiklar
function hydrate(root) {
  root.querySelectorAll('.tbl-wrap').forEach((w) => {
    const bar = el('div', 'tbl-tools');
    const csv = el('button', '', '⬇ CSV'); const cp = el('button', '', '📋 Jadval');
    const rows = () => [...w.querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => td.innerText.trim()));
    csv.onclick = () => {
      const data = rows().map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\n');
      const a = el('a'); a.href = URL.createObjectURL(new Blob(['﻿' + data], { type: 'text/csv;charset=utf-8' }));
      a.download = `hisobot-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    };
    cp.onclick = () => { navigator.clipboard.writeText(rows().map((r) => r.join('\t')).join('\n')); cp.textContent = '✓ Nusxalandi'; };
    bar.append(cp, csv); w.after(bar);
  });
  root.querySelectorAll('.chart').forEach(renderChart);
  root.querySelectorAll('.design').forEach(renderDesign);
}

// ── Product designer: qoralama galereyasi va tasdiqlash ─────────
const DESIGN_STATUS = { draft: ['⏳', 'Tasdiqlashingizni kutmoqda'], approved: ['✅', 'Saytga chiqarildi'], rejected: ['✕', 'Rad etildi'], rolledback: ['↩', 'Eski rasmlar qaytarildi'] };
async function renderDesign(box) {
  let d;
  try { d = await api('designs/' + box.dataset.id); } catch (e) { box.innerHTML = `<p class="muted">Qoralama topilmadi: ${esc(e.message)}</p>`; return; }
  const [ic, label] = DESIGN_STATUS[d.status] || ['', d.status];
  const kb = (n) => d.sizes?.[n - 1] ? `WebP ${Math.round(d.sizes[n - 1].webp / 1024)} KB · PNG ${Math.round(d.sizes[n - 1].png / 1024)} KB` : '';
  const kinds = d.kinds || ['ad', 'photo', 'photo', 'photo'];
  const name = (n) => (kinds[n - 1] === 'photo' ? 'Asl foto' : 'Dizayn');
  box.innerHTML = `<div class="d-head"><b>${esc(d.productTitle)}${d.color ? ` <span class="d-color">🎨 ${esc(d.color)} uchun</span>` : ''}</b><span class="d-status s-${d.status}">${ic} ${label}</span></div>
    <div class="d-grid${d.files.length > 4 ? ' many' : ''}">${d.files.map((f) => `<a class="d-card" href="${f.png}" target="_blank" title="HD ko'rish"><img src="${f.webp}" loading="lazy" alt=""><span>${f.n} · ${name(f.n)}</span><small>${kb(f.n)}</small></a>`).join('')}</div>
    <div class="d-actions"></div><div class="d-msg small muted"></div>`;
  const act = $('.d-actions', box), msg = $('.d-msg', box);
  const btn = (txt, cls, fn) => { const b = el('button', 'btn ' + cls, txt); b.onclick = fn; act.append(b); return b; };
  const busy = (on) => act.querySelectorAll('button').forEach((b) => (b.disabled = on));
  // Qayerga: asosiy rasmlar yoki rang guruhi. Rangli mahsulotda tanlash MAJBURIY.
  const tName = (t) => (t === 'main' ? 'Asosiy rasmlar' : `🎨 ${t}`);
  const live = (d.targets || []).filter((t) => t.status === 'live');
  const free = [...(d.colors || []).map((c) => c.label), 'main'].filter((t) => !live.some((x) => x.target === t));
  const pickTarget = () => {
    if (!free.length || !['draft', 'approved', 'rolledback'].includes(d.status)) return null;
    const sel = el('select', 'd-target');
    const def = d.color && free.includes(d.color) ? d.color : (d.colors || []).length ? '' : 'main';
    sel.innerHTML = ((d.colors || []).length ? `<option value="">— Qayerga joylash? —</option>` : '')
      + free.map((t) => { const c = (d.colors || []).find((x) => x.label === t); return `<option value="${esc(t)}"${t === def ? ' selected' : ''}>${esc(tName(t))}${c ? ` (hozir ${c.images} ta rasm)` : ''}</option>`; }).join('');
    act.append(sel);
    return sel;
  };
  const publish = (sel, label) => btn(label, 'primary', async () => {
    const target = sel ? sel.value : 'main';
    if (!target) { msg.textContent = '⚠️ Avval rasmlar qayerga joylanishini tanlang (rang yoki asosiy rasmlar)'; return; }
    if (!confirm(`«${d.productTitle}»\n${tName(target)} bazada shu ${d.files.length} ta rasmga almashtiriladi.\nEski rasmlar zaxiralanadi va kerak bo'lsa qaytarish mumkin.\n\nTasdiqlaysizmi?`)) return;
    busy(true); msg.textContent = 'Yuklanmoqda va bazaga yozilmoqda…';
    try { const r = await api(`designs/${d.id}/approve`, { method: 'POST', body: { target } }); msg.textContent = r.verified ? '' : '⚠️ Yozildi, lekin tekshiruvda farq chiqdi'; renderDesign(box); }
    catch (e) { msg.textContent = '⚠️ ' + e.message; busy(false); }
  });
  if (d.status === 'draft') {
    publish(pickTarget(), '✅ Tasdiqlash va saytga chiqarish');
    btn('✕ Rad etish', '', async () => { busy(true); try { await api(`designs/${d.id}/reject`, { method: 'POST' }); renderDesign(box); } catch (e) { msg.textContent = '⚠️ ' + e.message; busy(false); } });
  } else if (d.status === 'approved' || d.status === 'rolledback') {
    const sel = pickTarget();
    if (sel) publish(sel, live.length ? '🎨 Yana joylash' : '✅ Qayta chiqarish');
  }
  for (const t of live) {
    btn(`↩ Qaytarish: ${tName(t.target)}`, '', async () => {
      if (!confirm(`${tName(t.target)} — oldingi rasmlar qaytarilsinmi?`)) return;
      busy(true); try { await api(`designs/${d.id}/rollback`, { method: 'POST', body: { target: t.target } }); renderDesign(box); } catch (e) { msg.textContent = '⚠️ ' + e.message; busy(false); }
    });
  }
  // Rangli mahsulot: hamma rangda rasm bo'lsa — asosiy rasmlarni tozalash (ilova rang rasmlarini ko'rsatsin)
  const colorsReady = (d.colors || []).length && d.colors.every((c) => c.images > 0);
  if (colorsReady && d.splitByColor && d.mainCount > 0) {
    btn(`🧹 Asosiy rasmlarni tozalash (${d.mainCount} ta)`, '', async () => {
      if (!confirm(`«${d.productTitle}» — asosiy (umumiy) ${d.mainCount} ta rasm olib tashlanadi, rasmlar faqat ranglarda qoladi.\nZaxira saqlanadi, qaytarish mumkin.\n\nDavom etamizmi?`)) return;
      busy(true); try { await api(`designs/${d.id}/clear-main`, { method: 'POST' }); renderDesign(box); } catch (e) { msg.textContent = '⚠️ ' + e.message; busy(false); }
    });
  }
  if (d.canRestoreMain && d.mainCount === 0) {
    btn('↩ Asosiy rasmlarni qaytarish', '', async () => {
      busy(true); try { await api(`designs/${d.id}/restore-main`, { method: 'POST' }); renderDesign(box); } catch (e) { msg.textContent = '⚠️ ' + e.message; busy(false); }
    });
  }
  if (live.length) msg.innerHTML = 'Saytda: ' + live.map((t) => `<b>${esc(tName(t.target))}</b> (<a href="${t.publishedUrls[0]}" target="_blank">1-rasm</a>)`).join(' · ') + ' <span class="muted">· ilovada 5 daqiqagacha kechikib yangilanadi (kesh)</span>';
  const dl = el('button', 'btn ghost', '⬇ HD yuklab olish');
  dl.onclick = () => d.files.forEach((f, i) => setTimeout(() => { const a = el('a'); a.href = f.png + '?dl=1'; a.download = ''; a.click(); }, i * 400));
  act.append(dl);
  if (d.queue?.pending) btn(`▶ Davom etish (${d.queue.pending} ta qoldi)`, 'primary ghost-border', () => send('Davom et — navbatdagi mahsulot.'));
}

// ── Grafik (SVG): line / bar / pie ──────────────────────────────
const SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'];
const cssVar = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const fmt = (n) => (Number.isFinite(+n) ? (+n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : String(n));
function short(n) {
  const a = Math.abs(n);
  if (a >= 1e9) return +(n / 1e9).toFixed(1) + ' mlrd';
  if (a >= 1e6) return +(n / 1e6).toFixed(1) + ' mln';
  if (a >= 1e4) return +(n / 1e3).toFixed(0) + ' ming';
  return fmt(n);
}
function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)); const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function renderChart(box) {
  let spec;
  try { spec = JSON.parse(box.dataset.spec); } catch { box.innerHTML = '<span class="muted small">Grafik ma\'lumoti noto\'g\'ri</span>'; return; }
  const type = spec.type || 'bar';
  let labels = (spec.labels || []).map(String);
  let series = (spec.series || []).filter((s) => Array.isArray(s.data)).slice(0, 8);
  if (!series.length) { box.remove(); return; }
  box.innerHTML = '';
  if (spec.title) box.append(el('div', 'chart-title', esc(spec.title)));
  const colors = SERIES.map(cssVar);
  const surface = cssVar('--surface');
  const tip = el('div', 'tip hidden');

  if (type === 'pie') {
    let items = labels.map((l, i) => ({ l, v: Math.max(0, +series[0].data[i] || 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    if (items.length > 8) { const rest = items.slice(7).reduce((s, x) => s + x.v, 0); items = [...items.slice(0, 7), { l: 'Boshqa', v: rest }]; }
    const total = items.reduce((s, x) => s + x.v, 0) || 1;
    const R = 90, r = 54, cx = 110, cy = 105;
    let a0 = -Math.PI / 2, paths = '';
    items.forEach((x, i) => {
      const a1 = a0 + (x.v / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
      const d = items.length === 1
        ? `M${cx - R},${cy}A${R},${R} 0 1 1 ${cx + R},${cy}A${R},${R} 0 1 1 ${cx - R},${cy}M${cx - r},${cy}A${r},${r} 0 1 0 ${cx + r},${cy}A${r},${r} 0 1 0 ${cx - r},${cy}Z`
        : `M${p(a0, R)}A${R},${R} 0 ${large} 1 ${p(a1, R)}L${p(a1, r)}A${r},${r} 0 ${large} 0 ${p(a0, r)}Z`;
      paths += `<path d="${d}" fill="${colors[i]}" stroke="${surface}" stroke-width="2" data-i="${i}"/>`;
      a0 = a1;
    });
    const legend = items.map((x, i) => `<div style="display:flex;gap:8px;align-items:center;font-size:13px;margin:3px 0"><i style="width:10px;height:10px;border-radius:3px;background:${colors[i]};flex-shrink:0"></i><span style="flex:1;color:var(--text-2)">${esc(x.l)}</span><b style="font-variant-numeric:tabular-nums">${fmt(x.v)}</b><span class="muted" style="width:48px;text-align:right">${(x.v / total * 100).toFixed(1)}%</span></div>`).join('');
    const wrap = el('div', '', `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center"><svg viewBox="0 0 220 210" style="width:220px;max-width:100%">${paths}<text x="${cx}" y="${cy - 2}" text-anchor="middle" style="fill:var(--text);font-size:15px;font-weight:700">${short(total)}</text><text x="${cx}" y="${cy + 15}" text-anchor="middle" style="fill:var(--muted);font-size:11px">jami</text></svg><div style="flex:1;min-width:200px">${legend}</div></div>`);
    box.append(wrap, tip);
    wrap.querySelectorAll('path').forEach((p) => {
      p.onmousemove = (e) => { const x = items[p.dataset.i]; showTip(box, tip, e, `<b>${esc(x.l)}</b>${fmt(x.v)} · ${(x.v / total * 100).toFixed(1)}%`); };
      p.onmouseleave = () => tip.classList.add('hidden');
    });
    return;
  }

  if (series.length >= 2) box.append(el('div', 'legend', series.map((s, i) => `<span><i style="background:${colors[i]}"></i>${esc(s.name || `Qator ${i + 1}`)}</span>`).join('')));
  const n = Math.max(labels.length, ...series.map((s) => s.data.length));
  labels = Array.from({ length: n }, (_, i) => labels[i] ?? String(i + 1));
  const W = 720, H = 250, ml = 58, mr = 14, mt = 12, mb = 30;
  const iw = W - ml - mr, ih = H - mt - mb;
  const vals = series.flatMap((s) => s.data.map(Number)).filter(Number.isFinite);
  const min = Math.min(0, ...vals);
  const max = niceMax(Math.max(...vals, 0));
  const lo = min < 0 ? -niceMax(-min) : 0;
  const y = (v) => mt + ih - ((v - lo) / (max - lo)) * ih;
  let g = '<g class="axis">';
  for (let k = 0; k <= 4; k++) {
    const v = lo + ((max - lo) * k) / 4;
    g += `<line class="gridline" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  }
  const step = iw / n;
  const every = Math.ceil(n / Math.floor(iw / 62));
  const xc = (i) => ml + step * i + step / 2;
  labels.forEach((l, i) => { if (i % every === 0) g += `<text x="${xc(i)}" y="${H - 8}" text-anchor="middle">${esc(l.length > 12 ? l.slice(0, 11) + '…' : l)}</text>`; });
  g += `</g><line class="baseline" x1="${ml}" x2="${W - mr}" y1="${y(0)}" y2="${y(0)}"/>`;

  let marks = '';
  if (type === 'line') {
    series.forEach((s, si) => {
      const pts = s.data.map((v, i) => (Number.isFinite(+v) ? `${xc(i)},${y(+v)}` : null)).filter(Boolean);
      marks += `<polyline points="${pts.join(' ')}" fill="none" stroke="${colors[si]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (n <= 31) s.data.forEach((v, i) => { if (Number.isFinite(+v)) marks += `<circle cx="${xc(i)}" cy="${y(+v)}" r="3" fill="${colors[si]}" stroke="${surface}" stroke-width="2"/>`; });
      // oxirgi qiymat — to'g'ridan-to'g'ri yorliq
      const li = s.data.length - 1;
      if (series.length <= 4 && Number.isFinite(+s.data[li])) marks += `<text class="dlabel" x="${xc(li)}" y="${y(+s.data[li]) - 9}" text-anchor="end">${short(+s.data[li])}</text>`;
    });
    marks += `<line class="xhair" x1="0" x2="0" y1="${mt}" y2="${mt + ih}" stroke="${cssVar('--muted')}" stroke-dasharray="3 3" visibility="hidden"/>`;
  } else {
    const groupW = Math.min(step * 0.78, 64 * series.length);
    const bw = Math.max(2, (groupW - 2 * (series.length - 1)) / series.length);
    series.forEach((s, si) => s.data.forEach((v, i) => {
      v = +v; if (!Number.isFinite(v)) return;
      const x = xc(i) - groupW / 2 + si * (bw + 2);
      const y0 = y(0), y1 = y(v), h = Math.abs(y0 - y1);
      const rr = Math.min(4, bw / 2, h);
      const top = Math.min(y0, y1);
      const d = v >= 0
        ? `M${x},${y0}V${top + rr}Q${x},${top} ${x + rr},${top}H${x + bw - rr}Q${x + bw},${top} ${x + bw},${top + rr}V${y0}Z`
        : `M${x},${y0}V${y1 - rr}Q${x},${y1} ${x + rr},${y1}H${x + bw - rr}Q${x + bw},${y1} ${x + bw},${y1 - rr}V${y0}Z`;
      marks += `<path d="${d}" fill="${colors[si]}"/>`;
    }));
    if (series.length === 1 && n <= 12) series[0].data.forEach((v, i) => { if (Number.isFinite(+v)) marks += `<text class="dlabel" x="${xc(i)}" y="${y(Math.max(0, +v)) - 6}" text-anchor="middle">${short(+v)}</text>`; });
  }
  const svg = el('div', '', `<svg viewBox="0 0 ${W} ${H}">${g}${marks}<rect class="hit" x="${ml}" y="${mt}" width="${iw}" height="${ih}" fill="transparent"/></svg>`);
  box.append(svg, tip);
  const svgEl = $('svg', svg), hit = $('.hit', svg), xh = $('.xhair', svg);
  hit.onmousemove = (e) => {
    const pt = svgEl.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svgEl.getScreenCTM().inverse());
    const i = Math.max(0, Math.min(n - 1, Math.floor((p.x - ml) / step)));
    if (xh) { xh.setAttribute('x1', xc(i)); xh.setAttribute('x2', xc(i)); xh.setAttribute('visibility', 'visible'); }
    showTip(box, tip, e, `<b>${esc(labels[i])}</b>` + series.map((s, si) => `<div><i style="background:${colors[si]}"></i>${esc(s.name || '')} <b style="display:inline">${fmt(s.data[i])}</b></div>`).join(''));
  };
  hit.onmouseleave = () => { tip.classList.add('hidden'); xh?.setAttribute('visibility', 'hidden'); };
}
function showTip(box, tip, e, html) {
  tip.innerHTML = html; tip.classList.remove('hidden');
  const r = box.getBoundingClientRect();
  let x = e.clientX - r.left + 14; const y = e.clientY - r.top + 14;
  if (x + tip.offsetWidth > r.width) x = e.clientX - r.left - tip.offsetWidth - 14;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}

// ── Bilim xotirasi ──────────────────────────────────────────────
async function knowledgeCount() { try { const { items } = await api('knowledge'); $('#kCount').textContent = items.length || ''; } catch {} }
$('#openKnowledge').onclick = () => { $('#kDialog').showModal(); loadKnowledge(); closeMenu(); };
$('#kClose').onclick = () => $('#kDialog').close();
$('#kAdd').onsubmit = async (e) => {
  e.preventDefault(); const v = $('#kFact').value.trim(); if (!v) return;
  await api('knowledge', { method: 'POST', body: { fact: v, agent: S.agent?.id } }); $('#kFact').value = ''; loadKnowledge();
};
async function loadKnowledge() {
  const { items } = await api('knowledge');
  $('#kCount').textContent = items.length || '';
  const box = $('#kList'); box.innerHTML = items.length ? '' : '<p class="muted">Hozircha bo\'sh. Agent suhbat davomida o\'rgangan narsalarini shu yerga yozadi.</p>';
  for (const it of items) {
    const ag = S.agents.find((a) => a.id === it.agent);
    const row = el('div', 'kitem', `<div class="kf"><div class="ft">${esc(it.fact)}</div><div class="km"><span class="tag">${esc(it.topic)}</span><span class="tag">${it.scope === 'agent' ? (ag?.icon || '') + ' faqat ' + esc(ag?.name || it.agent) : '🌐 umumiy'}</span>#${it.id} · ${new Date(it.createdAt).toLocaleString('uz-UZ')}</div></div><button title="Tahrirlash">✎</button><button title="O'chirish">🗑</button>`);
    const [edit, del] = row.querySelectorAll('button');
    del.onclick = async () => { if (confirm("Bu bilim o'chirilsinmi?")) { await api('knowledge/' + it.id, { method: 'DELETE' }); loadKnowledge(); } };
    edit.onclick = () => {
      const ft = $('.ft', row); const ta = el('textarea'); ta.value = it.fact; ta.rows = 3; ft.replaceWith(ta); ta.focus();
      edit.textContent = '✓'; edit.onclick = async () => { await api('knowledge/' + it.id, { method: 'PATCH', body: { fact: ta.value } }); loadKnowledge(); };
    };
    box.append(row);
  }
}

// ── Mobil menyu ─────────────────────────────────────────────────
const closeMenu = () => { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('open'); };
$('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#scrim').classList.add('open'); };
$('#scrim').onclick = closeMenu;
