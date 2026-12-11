// Panel orqali qo'shilgan sharhlar jurnali — `.state/reviews.jsonl`.
//
// NEGA KERAK. Sharh hujjatiga «buni panel qo'shdi» degan maydon yozilmaydi:
// u jonli do'kon bazasi va uning ilovasi kutmagan maydon chalkashlik
// tug'dirishi mumkin. Lekin kim, qachon, qaysi sharhni qo'shgani izsiz
// yo'qolmasligi kerak — shuning uchun yozuv BIZNING tomonda qoladi.
//
// Format: har bir yozuv alohida qator (JSONL). Fayl faqat OXIRIGA
// qo'shiladi, hech qachon qayta yozilmaydi — bitta buzuq qator qolganini
// yo'qotmaydi.
import { appendFileSync, readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');
const FILE = path.join(STATE_DIR, 'reviews.jsonl');

/**
 * Jurnalga bitta yozuv qo'shadi.
 *
 * Xatolik YUTILADI: sharh allaqachon bazaga tushgan, jurnal esa yordamchi.
 * Diskdagi muammo tufayli foydalanuvchiga «sharh qo'shilmadi» deb aytish
 * noto'g'ri bo'lardi — u qo'shilgan.
 */
export function appendJournal(entry) {
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    appendFileSync(FILE, JSON.stringify(entry) + '\n');
  } catch (e) {
    console.warn(`[sharh] jurnalga yozilmadi: ${e.message}`);
  }
}

/**
 * Panel orqali qo'shilgan SHARHLARNING identifikatorlari.
 * Ro'yxatda «panel orqali» belgisini qo'yish uchun ishlatiladi.
 *
 * Jurnalda mijoz yozuvlari ham bor (`kind: 'user'`) — ular boshqa
 * kolleksiyaga tegishli, shuning uchun chetlab o'tiladi. Aks holda
 * mijoz identifikatori tasodifan sharhnikiga to'g'ri kelib qolishi
 * mumkin edi.
 */
export function journalEntries(kind) {
  try {
    const out = [];
    for (const line of readFileSync(FILE, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line);
        if ((e.kind || 'comment') === kind) out.push(e);
      } catch {}
    }
    return out;
  } catch { return []; }
}

/**
 * Bitta mahsulotning ENG OXIRGI tahriri — berilgan tur bo'yicha.
 *
 * Jurnalda har bir tahrirning OLDINGI qiymati (`before`) saqlanadi, shuning
 * uchun uni qaytarib olish mumkin. Fayl faqat oxiriga qo'shilgani uchun
 * eng oxirgi yozuv — eng oxirgi holat.
 *
 * `kind` MAJBURIY va bo'limlar aralashmaydi: bitta mahsulotning kalit
 * so'zi ham, afzalligi ham tahrirlangan bo'lishi mumkin va ularning
 * `before` qiymatlari butunlay boshqa narsa (massiv va matn). Turi
 * tekshirilmasa, afzallikni qaytarish kalit so'zlar ro'yxatini yozib
 * yuborardi.
 */
export function lastEdit(kind, productId) {
  const list = journalEntries(kind).filter((e) => e.id === String(productId));
  return list.length ? list[list.length - 1] : null;
}

/** Kalit so'zlar uchun qisqartma — eski chaqiruvlar shu nom bilan yozilgan. */
export const lastKeywordEdit = (productId) => lastEdit('keywords', productId);

export function journalIds(kind = 'comment') {
  try {
    const ids = new Set();
    for (const line of readFileSync(FILE, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line);
        if ((e.kind || 'comment') === kind && e.id) ids.add(String(e.id));
      } catch {}
    }
    return ids;
  } catch { return new Set(); }        // fayl hali yo'q — normal holat
}
