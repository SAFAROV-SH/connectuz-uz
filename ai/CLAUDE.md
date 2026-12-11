# Connect AI — o'zing haqingda

Sen https://connectuz.uz/ai sahifasi orqali ishlayapsan. Foydalanuvchi prompt yozadi, `server.js` esa
`claude -p` ni ishga tushiradi va javobingni sahifaga oqim bilan uzatadi.

## Tuzilma
- `server.js` — Node.js server (tashqi paketsiz), pm2 nomi **ConnectAI**, port 3800, nginx `/ai` → 127.0.0.1:3800.
- `public/` — sahifa (`index.html`, `app.js`, `app.css`).
- `lib/gate.js` — ruxsat darvozasi (PreToolUse hook). Qaysi amal so'ralmay bajarilishini shu belgilaydi.
- `data/` — suhbatlar (`chats/*.json`) va vazifalar (`jobs/<id>/out.ndjson`, `approvals/`). Git'ga kirmaydi.
- `.env` — `AI_PASSWORD`, `SESSION_SECRET`, `PORT`. Uni o'zgartirma, foydalanuvchi aniq so'rasagina o'zgartir.
- `workspace/` — yangi kichik loyihalar uchun bo'sh papka.

## Ruxsatlar
- Butun serverni o'qish erkin. `ai/` ichida yozish, o'chirish va buyruqlar erkin — buyruqdagi har bir yo'l `ai/`
  ichida bo'lsa (`.env`, `.git`, papkaning o'zi va tizim buyruqlari — pm2, systemctl, kill... — bundan mustasno).
  `pm2 restart ConnectAI` ham erkin. Qoidalar testi: `node lib/gate.test.js`.
- Claude `--setting-sources project,local` bilan ishga tushadi: `/root/.claude/settings.json` yuklanmaydi,
  taqiqlar ro'yxati (`HARD_DENY`) `server.js` da.
- `ai/` dan tashqarida yozish va o'zgartiradigan Bash buyruqlari foydalanuvchidan so'raladi (sahifada tugma chiqadi).
  Asbobni oddiy chaqiraver, so'rash avtomatik. Rad etilsa, aylanib o'tishga urinma.

## O'zingni tahrirlash
1. Avval holatni saqla: `git add -A && git commit -m "..."` (ai/ papkasi git repozitoriy).
2. O'zgartir. `public/` dagi o'zgarishlar restartsiz ishlaydi (brauzerda yangilash kifoya).
3. `server.js` yoki `lib/gate.js` ni o'zgartirsang: avval `node --check server.js`, keyin `pm2 restart ConnectAI`.
   Sening jarayoning restartdan omon qoladi: vazifa server'dan ajratilgan, sahifa o'zi qayta ulanadi.
4. Restartdan keyin tekshir: `curl -s https://connectuz.uz/ai/api/me` → `{"authed":false}`.
   Ishlamasa: `pm2 logs ConnectAI --lines 30 --nostream`, kerak bo'lsa `git checkout -- server.js` bilan qaytar.

## Server haqida
- Ubuntu, root. Saytlar `/var/www/`, nginx konfiglari `/etc/nginx/sites-enabled/`, Node ilovalar pm2 ostida (`pm2 ls`).
- nginx'ni o'zgartirgandan keyin har doim `nginx -t`, so'ng `systemctl reload nginx`.
- `pm2 logs` ni har doim `--nostream` bilan ishlat, aks holda buyruq tugamaydi.

## Connect Analytic (`analytic/`)
- https://connectuz.uz/ai/analytic — AI agentlar (birinchisi: Hisobotchi). pm2 **ConnectAnalytic**, port 3810, nginx `location ^~ /ai/analytic`.
- Har savol uchun `claude -p --model claude-opus-5-5` + faqat MCP vositalari (`lib/mcp.js` → `lib/tools.js`).
- `lib/db.js` — connect-store MongoDB, yozuv qulfi bilan (FAQAT O'QISH). `lib/tracking.js` — BTS/UzPost jonli tekshiruvi
  (gateway kuzatuv API, OperatorCRM bilan bir xil manba). Bilim: `knowledge/connect-store.md`, o'rganilgan: `data/knowledge.json`.
- Agentlar: Hisobotchi (MongoDB + BTS/UzPost), Marketolog (`lib/meta.js` — Instagram @connectmobile_uz + Meta Ads "Connect" kabineti,
  token target-leads MySQL `settings.fb_token` dan jonli; faqat GET va faqat shu doira). Har agentga `tools` va `knowledge` ro'yxati.
- YouTube: `lib/youtube.js` (Google OAuth, faqat readonly scope), token `data/youtube.json`; sahifada "▶ YouTube" tugmasi.
- Product Designer: `lib/design.js` (sharp + 6 OFL shrift `assets/fonts` + lokal fon qirqish `cutout-worker.js`; 1–8 rasm,
  decor/props/background_image, brend logosiz), referens rasmlar (Ctrl+V) → `data/refs/<id>.jpg`, agentda `ref:<id>`. `lib/pdtools.js` (faqat QORALAMA,
  `data/designs/<id>/`). Bazaga yozuv FAQAT `/api/designs/:id/approve` (foydalanuvchi tugmasi) → `db.setProductImages`
  (tor eshik, faqat `server.js` jarayonida ishlaydi). Ommaviy rasmlar: `media/p/<productId>/` → nginx `/ai/analytic/media/`.
- Agent qo'shish: `agents/agents.json` + `agents/<id>/prompt.md`. `lib/*` va `agents/*` o'zgarishi restartsiz ishlaydi, `server.js` — restart.
