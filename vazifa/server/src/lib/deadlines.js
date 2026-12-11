/**
 * Muddat eslatmalari — vazifa deadline'i yaqinlashganda va o'tganda xabar.
 *
 * Ilgari xodim muddatdan mutlaqo bexabar qolardi: vazifa ro'yxatda «kechikkan»
 * bo'lib turardi, lekin buni ko'rish uchun sahifani ochish kerak edi. Endi ikki
 * xabar keladi:
 *   soon — muddatga `DEADLINE_SOON_MINUTES` (default 60) daqiqa qolganda;
 *   due  — muddat o'tgan zahoti.
 *
 * TAKROR YUBORMASLIK. Har bir yuborilgan xabar `task_alerts` ga yoziladi va u
 * yerda xabar QAYSI muddat uchun ketgani ham saqlanadi. Shu sababli:
 *   • bir xil muddat uchun xabar ikkinchi marta ketmaydi;
 *   • muddat ko'chirilsa yozuvdagi qiymat mos kelmay qoladi va eslatma o'zi
 *     qayta «qurollanadi» — eski yozuvlarni tozalaydigan alohida kod kerak emas.
 *
 * VAQT. Barcha taqqoslash MySQL ichida `NOW()` bilan qilinadi, u esa har ulanishda
 * Toshkent zonasiga o'tkaziladi (`lib/db.js`) — server OS UTC bo'lsa ham hisob to'g'ri.
 *
 * BIR NUSXA. pm2 konfiguratsiyasi `instances: 1, exec_mode: 'fork'` (ecosystem.config.cjs),
 * ya'ni bu tekshiruv bitta jarayonda ishlaydi va xabar ikki marta ketmaydi. Ilova
 * bir necha nusxada ishga tushirilsa, bu yerga qulf (lock) qo'shish kerak bo'ladi.
 */

import { q } from './db.js';
import { notify } from './push.js';

/** Muddatdan qancha vaqt oldin ogohlantirish (daqiqa) */
export const SOON_MINUTES = Math.max(1, Number(process.env.DEADLINE_SOON_MINUTES) || 60);

/** Har qancha vaqtda tekshiriladi */
const TICK_MS = 60 * 1000;

/**
 * Muddati juda ko'p oldin o'tgan vazifalar uchun xabar YUBORILMAYDI.
 *
 * Busiz server bir necha kun o'chib qolsa yoki funksiya birinchi marta ishga
 * tushsa, allaqachon kechikkan o'nlab vazifa bo'yicha bir vaqtda push yog'ilardi.
 * Bunday vazifalar baribir ro'yxatda «kechikkan» bo'lib qizil turadi.
 */
const GRACE_HOURS = 3;

/** "1 soat" / "45 daqiqa" — xabar matni uchun */
const soonLabel = () => (SOON_MINUTES % 60 === 0
  ? `${SOON_MINUTES / 60} soat`
  : `${SOON_MINUTES} daqiqa`);

/** "2026-09-08 18:00:00" → "18:00" */
const hhmm = (v) => String(v || '').slice(11, 16);

const SELECT = `
  SELECT t.id, t.title, t.deadline, t.assignee_id, t.creator_id,
         a.full_name AS assignee_name
    FROM tasks t
    LEFT JOIN users a ON a.id = t.assignee_id
   WHERE t.status <> 'bajarildi'
     AND t.assignee_id IS NOT NULL
     AND t.deadline IS NOT NULL`;

/** Xabar yuborilgani belgilanadi — YUBORISHDAN OLDIN */
const mark = (taskId, kind, deadline) => q(
  `INSERT INTO task_alerts (task_id, kind, deadline) VALUES (?,?,?)
   ON DUPLICATE KEY UPDATE deadline = VALUES(deadline)`,
  [taskId, kind, deadline]);

/**
 * Bir aylanish. Belgi YUBORISHDAN OLDIN qo'yiladi: agar push xizmati xato bersa,
 * eslatma yo'qoladi — lekin har daqiqada qaytadan urinib, bir xil xabarni
 * o'nlab marta yuborishdan ko'ra bu ancha yaxshi.
 */
async function scan() {
  /* ——— Muddat yaqinlashdi ——— */
  const soon = await q(
    `${SELECT}
       AND t.deadline > NOW()
       AND t.deadline <= DATE_ADD(NOW(), INTERVAL ? MINUTE)
       AND NOT EXISTS (SELECT 1 FROM task_alerts x
                        WHERE x.task_id = t.id AND x.kind = 'soon' AND x.deadline = t.deadline)
     LIMIT 200`, [SOON_MINUTES]);

  for (const t of soon) {
    await mark(t.id, 'soon', t.deadline);
    await notify(t.assignee_id, {
      type: 'deadline',
      taskId: t.id,
      title: `Muddatga ${soonLabel()} qoldi`,
      body: `${t.title} — bugun ${hhmm(t.deadline)} gacha`,
      url: `/vazifalar/${t.id}`,
    }).catch((e) => console.error('[muddat] soon:', e.message));
  }

  /* ——— Muddat tugadi ——— */
  const due = await q(
    `${SELECT}
       AND t.deadline <= NOW()
       AND t.deadline > DATE_SUB(NOW(), INTERVAL ? HOUR)
       AND NOT EXISTS (SELECT 1 FROM task_alerts x
                        WHERE x.task_id = t.id AND x.kind = 'due' AND x.deadline = t.deadline)
     LIMIT 200`, [GRACE_HOURS]);

  for (const t of due) {
    await mark(t.id, 'due', t.deadline);
    await notify(t.assignee_id, {
      type: 'deadline',
      taskId: t.id,
      title: 'Muddat tugadi',
      body: `${t.title} — muddati o‘tdi, holatini yangilang`,
      url: `/vazifalar/${t.id}`,
    }).catch((e) => console.error('[muddat] due:', e.message));

    // Vazifani BERGAN odam ham bilishi kerak — ish kechikkanini u nazorat qiladi.
    // O'ziga o'zi qo'ygan vazifada ikkinchi xabar ketmaydi.
    if (t.creator_id && Number(t.creator_id) !== Number(t.assignee_id)) {
      await notify(t.creator_id, {
        type: 'deadline',
        taskId: t.id,
        title: 'Vazifa muddati o‘tdi',
        body: `${t.title} — ${t.assignee_name || 'xodim'}`,
        url: `/vazifalar/${t.id}`,
      }).catch((e) => console.error('[muddat] due(creator):', e.message));
    }
  }

  if (soon.length || due.length) {
    console.log(`[muddat] eslatma: ${soon.length} ta yaqin, ${due.length} ta o‘tgan`);
  }
}

/** Kuzatuvni ishga tushiradi (`server/src/index.js`) */
export function startDeadlineWatcher() {
  const tick = () => scan().catch((e) => console.error('[muddat] xato:', e.message));
  // Ishga tushishi bilan emas, biroz kutib — server to'liq ko'tarilib olsin
  setTimeout(tick, 10_000);
  const timer = setInterval(tick, TICK_MS);
  timer.unref?.();
  console.log(`[muddat] eslatma yoqildi — muddatdan ${soonLabel()} oldin`);
  return timer;
}
