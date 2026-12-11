/**
 * Mavjud avatarlarni bir yo'la siqish — bir marta ishlatiladigan skript.
 *
 *   npm run avatars           — nima o'zgarishini ko'rsatadi, fayllarga tegmaydi
 *   npm run avatars -- --yes  — haqiqatan siqadi
 *
 * Asl fayllar `uploads/avatars/_asl/` ga KO'CHIRILADI, o'chirilmaydi: siqilgan
 * rasm yoqmasa qaytarish mumkin. Bazadagi yo'l yangi faylga yangilanadi.
 *
 * Bir necha marta ishlatsa ham xavfsiz — `.webp` bo'lib bo'lgan fayllar
 * o'tkazib yuboriladi.
 */

import fs from 'fs';
import path from 'path';
import { q, pool, ROOT } from './db.js';
import { processAvatar, imageInfo } from './image.js';
import { avatarName } from './upload.js';

const UP = path.join(ROOT, process.env.UPLOAD_DIR || 'uploads');
const DIR = path.join(UP, 'avatars');
const BACKUP = path.join(DIR, '_asl');

const apply = process.argv.includes('--yes');
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

const run = async () => {
  const users = await q("SELECT id, full_name, avatar FROM users WHERE avatar IS NOT NULL AND avatar <> ''");
  if (!users.length) { console.log('Avatar topilmadi.'); return; }

  if (apply) fs.mkdirSync(BACKUP, { recursive: true });
  console.log(apply ? '► Siqish boshlandi\n' : '► Sinov rejimi (fayllarga tegilmaydi). Bajarish uchun: npm run avatars -- --yes\n');

  let before = 0, after = 0, done = 0;

  for (const u of users) {
    const rel = u.avatar.replace('/uploads/', '');
    const src = path.join(UP, rel);

    if (!fs.existsSync(src)) { console.log(`  ⨯ ${u.full_name}: fayl yo'q (${rel})`); continue; }
    if (src.endsWith('.webp')) { console.log(`  • ${u.full_name}: allaqachon siqilgan`); continue; }

    const raw = await fs.promises.readFile(src);
    let out, info;
    try {
      out = await processAvatar(raw);
      info = await imageInfo(out);
    } catch (e) {
      console.log(`  ⨯ ${u.full_name}: o'qib bo'lmadi — ${e.message}`);
      continue;
    }

    const was = await imageInfo(raw).catch(() => ({}));
    before += raw.length; after += out.length; done++;
    console.log(`  ✓ ${u.full_name}: ${kb(raw.length)} → ${kb(out.length)}`
      + `  (${was.width || '?'}×${was.height || '?'} → ${info.width}×${info.height})`);

    if (!apply) continue;

    const name = avatarName();
    await fs.promises.writeFile(path.join(DIR, name), out);
    await q('UPDATE users SET avatar = ? WHERE id = ?', [`/uploads/avatars/${name}`, u.id]);
    // Asl fayl zaxiraga — o'chirmaymiz, kerak bo'lsa qaytariladi
    await fs.promises.rename(src, path.join(BACKUP, path.basename(src)));
  }

  if (!done) { console.log('\nSiqiladigan fayl yo‘q.'); return; }
  const saved = before - after;
  console.log(`\n  Jami: ${kb(before)} → ${kb(after)}   (${Math.round((saved / before) * 100)}% kamaydi, ${kb(saved)} tejaldi)`);
  if (apply) console.log(`  Asl fayllar: ${BACKUP}`);
};

run()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
