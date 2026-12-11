// O'rganilgan bilimlar — agent suhbat davomida `remember` bilan yozadi, keyingi
// har bir suhbatda tizim ko'rsatmasiga qo'shiladi. Fayl: data/knowledge.json
//   scope "shared" — barcha agentlarga (ma'lumot/biznes faktlari)
//   scope "agent"  — faqat o'sha agentga (uslub, format afzalliklari)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = path.resolve(__dirname, '..', 'data', 'knowledge.json');
const MAX_ITEMS = 400;

function list() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return []; }
}
function save(items) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
  fs.renameSync(tmp, FILE);
}

function add({ agent, scope, fact, topic, chatId }) {
  const text = String(fact || '').trim().slice(0, 1200);
  if (!text) throw new Error("Bilim matni bo'sh");
  const items = list();
  const dupe = items.find((i) => i.fact.toLowerCase() === text.toLowerCase());
  if (dupe) return dupe;
  const item = {
    id: crypto.randomBytes(3).toString('hex'), agent, scope: scope || 'shared',
    topic: String(topic || 'boshqa').slice(0, 40), fact: text, chatId: chatId || null, createdAt: new Date().toISOString(),
  };
  items.push(item);
  save(items.slice(-MAX_ITEMS));
  return item;
}

function remove(id) {
  const items = list();
  const next = items.filter((i) => i.id !== id);
  if (next.length === items.length) return false;
  save(next);
  return true;
}

function update(id, fact) {
  const items = list();
  const it = items.find((i) => i.id === id);
  if (!it) return null;
  it.fact = String(fact || '').trim().slice(0, 1200) || it.fact;
  it.updatedAt = new Date().toISOString();
  save(items);
  return it;
}

// Tizim ko'rsatmasiga qo'shiladigan matn
function render(agent) {
  const items = list().filter((i) => i.scope === 'shared' || i.agent === agent);
  if (!items.length) return "(Hozircha o'rganilgan bilim yo'q.)";
  const byTopic = {};
  for (const i of items) (byTopic[i.topic] ||= []).push(i);
  return Object.entries(byTopic).map(([t, xs]) => `### ${t}\n` + xs.map((i) => `- [#${i.id}] ${i.fact}`).join('\n')).join('\n\n');
}

module.exports = { list, add, remove, update, render };
