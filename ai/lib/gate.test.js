// gate.js qarorlarini tekshirish: node lib/gate.test.js
const { spawnSync } = require('child_process');
const path = require('path');
const GATE = path.join(__dirname, 'gate.js');
const R = '/var/www/connectuz.uz/ai';

const cases = [
  ['allow', 'Bash', 'rm -rf workspace/test'],
  ['allow', 'Bash', `rm -rf ${R}/workspace/x`],
  ['allow', 'Bash', 'cd workspace && npm install && node index.js'],
  ['allow', 'Bash', 'git add -A && git commit -m x'],
  ['allow', 'Bash', 'pm2 restart ConnectAI'],
  ['allow', 'Bash', 'node --check server.js 2>&1'],
  ['allow', 'Bash', `mkdir -p workspace/a && cp public/app.css workspace/a/ > /dev/null 2>&1`],
  ['ask', 'Bash', 'rm -rf /var/www/turkiyabrend.uz/bots/imageai'],
  ['ask', 'Bash', 'rm -rf ../search'],
  ['ask', 'Bash', 'cd /var/www && rm -rf x'],
  ['ask', 'Bash', 'cd .. && rm -rf search'],
  ['ask', 'Bash', 'rm -rf .'],
  ['ask', 'Bash', `rm -rf ${R}`],
  ['ask', 'Bash', 'rm .env'],
  ['ask', 'Bash', 'rm -rf .git'],
  ['ask', 'Bash', 'rm -rf $HOME'],
  ['ask', 'Bash', 'echo hi > /etc/x'],
  ['ask', 'Bash', 'echo hi >/etc/x'],
  ['ask', 'Bash', 'pm2 restart Vazifa'],
  ['ask', 'Bash', 'npm i -g foo'],
  ['ask', 'Bash', 'node -e "require(\'fs\').rmSync(\'/etc/x\')"'],
  ['ask', 'Bash', 'cp public/app.css ~/x'],
  ['allow', 'Bash', 'curl -s https://connectuz.uz/ai/api/me'],
  ['ask', 'Bash', 'node x.js ../../search'],
  ['ask', 'Bash', 'bash -c "rm -rf /tmp/x"'],
  ['allow', 'Write', `${R}/workspace/a.js`],
  ['ask', 'Write', `${R}/.env`],
  ['ask', 'Edit', '/var/www/connectuz.uz/search/x.js'],
];

let bad = 0;
for (const [want, tool, arg] of cases) {
  const tool_input = tool === 'Bash' ? { command: arg } : { file_path: arg };
  const r = spawnSync('node', [GATE], {
    input: JSON.stringify({ tool_name: tool, tool_input }),
    env: { ...process.env, AI_JOB_DIR: '', AI_CHAT_FILE: '' }, timeout: 3000, encoding: 'utf8',
  });
  let got = JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
  if (got === 'deny') got = 'ask'; // AI_JOB_DIR yo'q bo'lsa "so'rash" → deny
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'OK ' : 'XATO'} ${want.padEnd(5)} ${tool}: ${arg}`);
}
process.exit(bad ? 1 : 0);
