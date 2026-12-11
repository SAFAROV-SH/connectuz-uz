/**
 * Sotish narxi hisobi.
 *
 * Bu modul — tizimning yagona narx mantiqi manbai. U toza funksiya:
 * DOM'ga ham, React'ga ham bog'lanmagan, shuning uchun test qilish oson va
 * interfeys o'zgarganda hisob buzilmaydi.
 *
 * Xarajatlar ikki xil:
 *   FOIZ  — soliq, Click, Pochta e-com: tan narxdan olinadi;
 *   SUMMA — pochta harajati va qadoqlash: har bir sotuvga qat'iy qo'shiladi.
 *
 * Minimal foyda POG'ONALI: summa qanchalik katta bo'lsa, foiz shunchalik
 * past. Eng quyi pog'onada foizdan tashqari mutlaq quyi chegara ham bor
 * (10 000 so'm) — aks holda arzon mahsulotda foyda qadoqlash va pochta
 * xarajatini ham qoplamay qolardi.
 */

export const PROFIT_TIERS = [
  { upTo: 50_000,    rate: 0.30, min: 10_000 },
  { upTo: 150_000,   rate: 0.25, min: 0 },
  { upTo: 500_000,   rate: 0.20, min: 0 },
  { upTo: 1_000_000, rate: 0.15, min: 0 },
  { upTo: Infinity,  rate: 0.10, min: 0 },
];

const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * @param {object} input
 * @param {number} input.tan         Tan narx (so'm)
 * @param {number} input.soliq       Soliq foizi
 * @param {number} input.click       Click komissiyasi foizi
 * @param {number} input.pochtaEcom  Pochta e-com xizmati foizi
 * @param {number} input.pochta      Pochta harajati (so'm, foiz emas)
 * @param {number} input.qadoq       Qadoqlash (so'm, foiz emas)
 */
export function computePrice({ tan, soliq, click, pochtaEcom, pochta, qadoq }) {
  const t = num(tan);
  const sp = num(soliq), cp = num(click), pp = num(pochtaEcom);
  const pc = num(pochta), qd = num(qadoq);

  const soliqSum      = t * sp / 100;
  const clickSum      = t * cp / 100;
  const pochtaEcomSum = t * pp / 100;
  const xarajat = soliqSum + clickSum + pochtaEcomSum + pc + qd;

  // Foyda tan narxdan emas, tan narx + xarajatlar ustidan hisoblanadi:
  // aks holda komissiyalar foydani yeb qo'yardi.
  const asos = t + xarajat;

  let foyda = 0, foydaFoiz = 0;
  if (asos > 0) {
    const tier = PROFIT_TIERS.find((x) => asos <= x.upTo);
    foyda = Math.max(asos * tier.rate, tier.min);
    foydaFoiz = Math.round(tier.rate * 100);
  }

  const umumiy = asos + foyda;

  return {
    tan: t,
    soliq: soliqSum,
    click: clickSum,
    pochtaEcom: pochtaEcomSum,
    pochta: pc,
    qadoq: qd,
    xarajat,
    asos,
    foyda,
    foydaFoiz,
    umumiy,
    // Tan narx ustiga qo'yilgan umumiy ustama foizi
    ustamaPct: t > 0 ? ((xarajat + foyda) / t) * 100 : 0,
  };
}
