// «Linklar» bo'limi — kuzatuv havolalari statistikasi.
//
// Manba: `getter` bazasidagi `refs` jadvali. Uni PHP hisoblagichi
// to'ldiradi — `https://connectuz.uz/getter/index.php?r=<nom>` manzili
// ochilganda o'sha nomning `soni` ustuni bittaga oshadi. Ya'ni har bir
// qator — bitta kuzatuv havolasi va unga necha marta kirilgani.
//
// Panel bu jadvalga TEGMAYDI, faqat o'qiydi (`src/getterDb.js`).
//
// ── NEGA BU YERDA KESH YO'Q ──────────────────────────────────────
//
// Analitika, sharhlar va kalit so'zlar bo'limlari xotirada kesh saqlaydi:
// ular boshqa serverdagi Mongo'dan o'nlab ming hujjat o'qiydi va har
// bosishda so'rov yuborish jonli bazani bo'shatardi.
//
// Bu yerda holat teskari: MySQL SHU serverda, jadvalda hozir 3 ta qator
// (jadval `AUTO_INCREMENT` bo'yicha umuman ~900 gacha o'sgan), so'rov esa
// bitta indekssiz `SELECT` — u millisekunddan kam turadi. Keshning foydasi
// nolga yaqin, zarari esa aniq: sahifaning butun mazmuni «oxirgi so'rov
// hozirgina» degan JONLI hisoblagich. Keshlangan sahifa eskirgan raqam
// ko'rsatib, «hisoblagich ishlamayapti» degan noto'g'ri xulosaga olib
// kelardi. Shuning uchun har so'rov bazadan o'qiydi.
import { CONFIG } from './config.js';
import { select } from './getterDb.js';

const G = CONFIG.getter;

// Jadval nomi KODDA — chaqiruvchidan kelmaydi (SQL matni hech qachon
// so'rov parametridan qurilmaydi).
const SQL = `SELECT \`ref\`, \`soni\`, \`created_at\`, \`updated_at\`
               FROM \`refs\`
              WHERE 1 = 1`;

/** Saralash kalitlari — faqat shu to'rttasi, boshqasi qabul qilinmaydi. */
const SORTS = {
  ref:     (a, b) => a.ref.localeCompare(b.ref, 'uz'),
  count:   (a, b) => a.count - b.count,
  firstAt: (a, b) => a.firstMs - b.firstMs,
  lastAt:  (a, b) => a.lastMs - b.lastMs,
};

const iso = (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString() : null);
const ms = (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.getTime() : 0);

/** Bazadagi xom qatorni interfeys kutadigan ko'rinishga o'giradi. */
function toRow(r) {
  return {
    ref: String(r.ref ?? ''),
    count: Number(r.soni) || 0,
    firstAt: iso(r.created_at),
    lastAt: iso(r.updated_at),
    firstMs: ms(r.created_at),
    lastMs: ms(r.updated_at),
    // Kuzatuv havolasining o'zi — qatordan nusxa olish uchun. Nom
    // manzilga qo'yilgani uchun kodlanadi (`?r=Yangi%20yil`).
    url: `${G.linkBase}?r=${encodeURIComponent(String(r.ref ?? ''))}`,
  };
}

/**
 * Statistika: umumiy ko'rsatkichlar + filtrlangan, saralangan va
 * sahifalangan jadval.
 *
 * KPI va jadval BITTA so'rovdan chiqadi. Ularni alohida funksiyaga
 * ajratish (analitika bo'limidagi kabi) bu yerda bazaga ikki marta
 * borishni anglatardi — kesh yo'qligi uchun.
 */
export async function linkStats({
  page = 1, pageSize = G.pageSize, q = '', sortKey = '', sortDir = '',
} = {}) {
  const all = (await select(SQL)).map(toRow);

  // ── Umumiy ko'rsatkichlar — HAR DOIM to'liq ro'yxat bo'yicha ────
  //
  // Filtr faqat jadvalni toraytiradi. «Jami so'rov» va «ulush» esa
  // filtrga qarab o'zgarmasligi kerak: ulush — butun oqimdagi hissa,
  // ya'ni qidiruv yozilganda 100% ga aylanib qolmaydi.
  const total = all.reduce((s, r) => s + r.count, 0);
  const leader = all.reduce((best, r) => (!best || r.count > best.count ? r : best), null);
  const max = leader?.count || 0;
  const lastMs = all.reduce((m, r) => Math.max(m, r.lastMs), 0);
  const firstMs = all.reduce((m, r) => (r.firstMs && (!m || r.firstMs < m) ? r.firstMs : m), 0);

  const overview = {
    total,
    refs: all.length,
    top: leader ? { ref: leader.ref, count: leader.count } : null,
    lastAt: lastMs ? new Date(lastMs).toISOString() : null,
    firstAt: firstMs ? new Date(firstMs).toISOString() : null,
    avg: all.length ? Math.round(total / all.length) : 0,
  };

  // ── Filtr ──
  const needle = String(q || '').trim().toLowerCase();
  const rows = needle ? all.filter((r) => r.ref.toLowerCase().includes(needle)) : all.slice();

  // ── Saralash ──
  //
  // Sukut — so'rovi ko'pi tepada, teng bo'lsa avval kelgani yuqorida
  // (`getter/stat.php` dagi `ORDER BY soni DESC, created_at ASC` bilan
  // bir xil, ya'ni ikkala sahifada tartib aynan mos tushadi).
  const key = SORTS[sortKey] ? sortKey : 'count';
  const dir = sortDir === 'asc' ? 1 : sortDir === 'desc' ? -1 : (key === 'ref' ? 1 : -1);
  rows.sort((a, b) => SORTS[key](a, b) * dir || a.firstMs - b.firstMs);

  // ── Sahifalash ──
  const size = Math.min(Math.max(Number(pageSize) || G.pageSize, 5), 500);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(Number(page) || 1, 1), pages);
  const from = (current - 1) * size;

  return {
    overview,
    data: {
      rows: rows.slice(from, from + size).map((r, i) => ({
        rank: from + i + 1,
        ref: r.ref,
        count: r.count,
        firstAt: r.firstAt,
        lastAt: r.lastAt,
        url: r.url,
        // Ulush — butun oqimdagi hissa (foiz).
        share: total > 0 ? Number((r.count / total * 100).toFixed(1)) : 0,
        // Chiziq uzunligi esa YETAKCHIGA nisbatan: farq ko'zga tashlansin.
        // Eng kichik qator ham ko'rinib tursin uchun 2% dan kam emas.
        bar: max > 0 ? Math.max(2, Number((r.count / max * 100).toFixed(2))) : 0,
      })),
      total: rows.length,
      // Filtrlangan qatorlarning yig'indisi — jadval ostidagi jamlanma
      // qatori uchun (joriy sahifa emas, butun natija bo'yicha).
      filteredCount: rows.reduce((s, r) => s + r.count, 0),
      page: current,
      pages,
      pageSize: size,
      sortKey: key,
      sortDir: dir === 1 ? 'asc' : 'desc',
      linkBase: G.linkBase,
    },
  };
}
