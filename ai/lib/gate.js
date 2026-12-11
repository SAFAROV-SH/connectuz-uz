#!/usr/bin/env node
// Ruxsat darvozasi — Claude Code'ning PreToolUse hook'i.
// Claude har bir asbobni ishlatishdan oldin shu skript chaqiriladi va u
// qaror qiladi: ruxsat, rad yoki foydalanuvchidan so'rash.
//
//   • O'qish (Read/Grep/Glob, xavfsiz Bash buyruqlari) — butun serverda erkin.
//   • AI_ROOT (/var/www/connectuz.uz/ai) ichida yozish, o'chirish, buyruqlar — erkin
//     (.env, .git va papkaning o'zi bundan mustasno).
//   • Qolgan hamma narsa — sahifada "Ruxsat / Rad" so'raladi.
//   • Suhbat rejimi "auto" bo'lsa — hammasi so'ralmay bajariladi.
//
// So'rov va javob diskdagi fayllar orqali: $AI_JOB_DIR/approvals/<id>.req.json
// va <id>.res.json. Shu tufayli server restart bo'lsa ham kutish uzilmaydi.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const AI_ROOT = process.env.AI_ROOT || path.resolve(__dirname, '..');
const JOB_DIR = process.env.AI_JOB_DIR;
const CHAT_FILE = process.env.AI_CHAT_FILE;
const WAIT_MS = 55 * 60 * 1000;

const FREE_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'LS', 'WebFetch', 'WebSearch', 'TodoWrite', 'Task', 'Agent',
  'NotebookRead', 'ToolSearch', 'TaskOutput', 'BashOutput', 'KillShell', 'TaskStop',
  'ListMcpResourcesTool', 'ReadMcpResourceTool', 'Skill', 'Monitor',
]);
const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);

// Hech narsani o'zgartirmaydigan buyruqlar
const SAFE_CMDS = new Set([
  'ls', 'cat', 'head', 'tail', 'grep', 'egrep', 'fgrep', 'rg', 'wc', 'pwd', 'echo', 'printf', 'tree',
  'stat', 'file', 'du', 'df', 'free', 'uptime', 'date', 'whoami', 'id', 'hostname', 'uname',
  'which', 'whereis', 'type', 'ps', 'ss', 'netstat', 'lsof', 'diff', 'sort', 'uniq', 'cut', 'tr',
  'jq', 'basename', 'dirname', 'realpath', 'readlink', 'md5sum', 'sha256sum', 'nproc', 'lscpu',
  'journalctl', 'true', 'test', '[', 'column', 'nl', 'cd',
]);

function insideRoot(p) {
  if (!p) return false;
  let abs = path.resolve(AI_ROOT, String(p));
  // Simlink orqali tashqariga chiqib ketmasin: mavjud eng yaqin ota-papkaning haqiqiy yo'li
  let probe = abs;
  while (!fs.existsSync(probe) && probe !== path.dirname(probe)) probe = path.dirname(probe);
  try { abs = path.join(fs.realpathSync(probe), path.relative(probe, abs)); } catch {}
  return abs === AI_ROOT || abs.startsWith(AI_ROOT + path.sep);
}

function safeSegment(seg) {
  const w = seg.trim().split(/\s+/).filter(Boolean);
  while (w.length && /^[A-Z_][A-Z0-9_]*=/.test(w[0])) w.shift(); // FOO=bar cmd
  if (!w.length) return true;
  const [cmd, sub] = [path.basename(w[0]), w[1]];
  const rest = w.slice(1).join(' ');
  if (SAFE_CMDS.has(cmd)) return true;
  switch (cmd) {
    case 'find': return !/-(delete|exec|execdir|ok|okdir|fprint\w*|fls)\b/.test(rest);
    case 'sed': return !/(^|\s)-[a-zA-Z]*i|--in-place/.test(rest);
    case 'git': return ['status', 'log', 'diff', 'show', 'ls-files', 'rev-parse', 'blame', 'branch', 'remote'].includes(sub)
      && !/\s-(d|D|m|M|c|C)\b|--delete|--move|add|remove|rename|set-url/.test(w.slice(2).join(' '));
    case 'pm2': return ['ls', 'list', 'status', 'jlist', 'prettylist', 'describe', 'show', 'info', 'logs'].includes(sub);
    case 'systemctl': return ['status', 'is-active', 'is-enabled', 'list-units', 'show', 'cat'].includes(sub);
    case 'nginx': return /^-(t|T)$/.test(sub || '');
    case 'npm': return ['ls', 'list', 'view', 'outdated', '-v', '--version'].includes(sub);
    case 'node': return ['-v', '--version', '--check', '-c'].includes(sub);
    case 'curl': return !/\s-(X|d|F|T|o|O|K)\b|--(data|request|upload|output|form|remote-name|config)/.test(' ' + rest);
    case 'docker': return ['ps', 'images', 'logs', 'inspect'].includes(sub);
    case 'top': return /-b/.test(rest);
    default: return false;
  }
}

function safeBash(command) {
  const c = String(command || '');
  // Faylga yo'naltirish, buyruq ichida buyruq — so'raymiz (/dev/null va 2>&1 dan tashqari)
  const stripped = c.replace(/\d?>\s*\/dev\/null|\d?>&\d/g, '');
  if (/[>`]|\$\(|<\(|\btee\b|\bxargs\b|\bsudo\b/.test(stripped)) return false;
  return stripped.split(/&&|\|\||[;|\n]/).every(safeSegment);
}

// AI_ROOT ichidagi ishlar uchun Bash — so'ralmaydi. Shartlar:
//   • tizimni o'zgartiradigan buyruq yo'q (pm2, systemctl, apt, kill, ...);
//   • $VAR, $(...), `...` yo'q (yo'lni oldindan bilib bo'lmaydi);
//   • har bir yo'lga o'xshash so'z (cd nishoni, redirect fayli ham) AI_ROOT ichida;
//   • AI_ROOT'ning o'zi, .env va .git nishon qilinmagan.
const SYSTEM_CMDS = new Set([
  'sudo', 'su', 'pm2', 'systemctl', 'service', 'nginx', 'apt', 'apt-get', 'dpkg', 'snap', 'crontab',
  'kill', 'pkill', 'killall', 'reboot', 'shutdown', 'halt', 'poweroff', 'mount', 'umount', 'docker',
  'docker-compose', 'iptables', 'ufw', 'useradd', 'userdel', 'usermod', 'passwd', 'chpasswd',
  'mysql', 'mysqladmin', 'mysqldump', 'psql', 'redis-cli', 'certbot', 'journalctl', 'ssh', 'scp',
  'sftp', 'mkfs', 'dd', 'fdisk', 'parted', 'shred', 'wipefs', 'chroot', 'nohup', 'setsid', 'at',
  'eval', 'exec', 'source', '.', 'env', 'xargs', 'sh', 'bash', 'zsh', 'dash',
]);
const PROTECTED = ['', '.env', '.git'].map((p) => path.join(AI_ROOT, p).replace(/\/$/, ''));

function aiPath(token, cwd) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(token)) return true; // URL
  const abs = path.resolve(cwd, token.replace(/^~(?=\/|$)/, process.env.HOME || '/root'));
  if (abs === '/dev/null' || abs.startsWith('/dev/fd/')) return true;
  if (PROTECTED.includes(abs.replace(/\/$/, '')) ) return false;
  return insideRoot(abs);
}

function aiOnlyBash(command) {
  const c = String(command || '');
  if (/\$|`|<\(|>\(/.test(c)) return false;
  let cwd = AI_ROOT;
  for (const seg of c.split(/&&|\|\||[;|\n&]/)) {
    const w = seg.trim().split(/\s+/).filter(Boolean).map((t) => t.replace(/^['"]|['"]$/g, ''));
    while (w.length && /^[A-Z_][A-Z0-9_]*=/.test(w[0])) w.shift();
    if (!w.length) continue;
    const cmd = path.basename(w[0]);
    if (cmd === 'pm2' && /^(restart|reload)$/.test(w[1]) && w[2] === 'ConnectAI' && w.length === 3) continue;
    if (SYSTEM_CMDS.has(cmd)) return false;
    if (cmd === 'npm' && w.some((t) => t === '-g' || t === '--global')) return false;
    if (cmd === 'cd') {
      const t = w[1] || '~';
      if (!aiPath(t, cwd)) return false;
      cwd = path.resolve(cwd, t);
      continue;
    }
    for (const raw of w) {
      const t = raw.replace(/^\d*[<>]+&?/, ''); // >file, 2>>file
      if (!t || /^\d+$/.test(t)) continue;
      const pathy = t.startsWith('/') || t.startsWith('~') || t.startsWith('.') || t.includes('/');
      if (pathy && !aiPath(t.replace(/^[^=]*=(?=[/.~])/, ''), cwd)) return false;
      // Kod/qo'shtirnoq ichiga yashiringan yo'llar: node -e "fs.rmSync('/etc/x')"
      for (const m of t.matchAll(/(?<![\w.:/])(?:[/~]|\.\.)[^\s'"(),;:]*/g)) if (!aiPath(m[0], cwd)) return false;
    }
  }
  return true;
}

function chatMode() {
  try { return JSON.parse(fs.readFileSync(CHAT_FILE, 'utf8')).mode || 'ask'; } catch { return 'ask'; }
}

function decide(tool, input) {
  if (chatMode() === 'auto') return 'allow';
  if (FREE_TOOLS.has(tool)) return 'allow';
  if (WRITE_TOOLS.has(tool)) return aiPath(String(input.file_path || input.notebook_path || '/'), AI_ROOT) ? 'allow' : 'ask';
  if (tool === 'Bash') return safeBash(input.command) || aiOnlyBash(input.command) ? 'allow' : 'ask';
  return 'ask';
}

function out(decision, reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
  }));
  process.exit(0);
}

function askUser(tool, input) {
  if (!JOB_DIR) return out('deny', "Ruxsat so'rash imkoni yo'q");
  const dir = path.join(JOB_DIR, 'approvals');
  fs.mkdirSync(dir, { recursive: true });
  const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  fs.writeFileSync(path.join(dir, id + '.req.json'), JSON.stringify({ id, tool, input, createdAt: Date.now() }));
  const resFile = path.join(dir, id + '.res.json');
  const started = Date.now();

  const timer = setInterval(() => {
    let res = null;
    try { res = JSON.parse(fs.readFileSync(resFile, 'utf8')); } catch {}
    if (!res && chatMode() === 'auto') {
      res = { decision: 'allow' };
      fs.writeFileSync(resFile, JSON.stringify({ ...res, auto: true, at: Date.now() }));
    }
    if (!res && Date.now() - started > WAIT_MS) {
      res = { decision: 'deny', message: 'Javob kutish vaqti tugadi' };
      fs.writeFileSync(resFile, JSON.stringify({ ...res, at: Date.now() }));
    }
    if (!res) return;
    clearInterval(timer);
    if (res.decision === 'allow') out('allow', 'Foydalanuvchi ruxsat berdi');
    out('deny', 'Foydalanuvchi rad etdi' + (res.message ? ': ' + res.message : '') +
      '. Bu amalni boshqa yo\'l bilan aylanib o\'tishga urinma; kerak bo\'lsa foydalanuvchidan so\'ra.');
  }, 400);
}

let raw = '';
process.stdin.on('data', (c) => (raw += c)).on('end', () => {
  let ev;
  try { ev = JSON.parse(raw); } catch { return out('deny', "Hook ma'lumoti o'qilmadi"); }
  const input = ev.tool_input || {};
  const d = decide(ev.tool_name, input);
  if (d === 'allow') return out('allow', 'Siyosat bo\'yicha ruxsat');
  askUser(ev.tool_name, input);
});
