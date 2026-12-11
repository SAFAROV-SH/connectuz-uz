/**
 * AI mos kelish filtrining tahlil qismi — birlik testlari.
 *
 * Bu yerda API CHAQIRILMAYDI: faqat modelning javobini o'qish mantiqi
 * tekshiriladi. Aynan shu joy xavfli — noto'g'ri o'qilgan javob kerakli
 * mahsulotni yo'q qiladi.
 *
 *   node test/relevance.js
 */
import { __test } from '../src/relevance.js';

const { parseVerdicts } = __test;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};
const map = (m) => [...m.entries()].map(([i, v]) => `${i}:${v.keep ? 1 : 0}${v.reason ? ':' + v.reason : ''}`).join(' ');

console.log('\n─── To\'g\'ri javob ───');
{
  const v = parseVerdicts('1|1|shu\n2|0|aksessuar\n3|1|shu', 3);
  ok('uchala qaror o‘qildi', v.size === 3, map(v));
  ok('qiymatlar to‘g‘ri', v.get(1).keep && !v.get(2).keep && v.get(3).keep);
  ok('sabab saqlandi', v.get(2).reason === 'aksessuar');
}

console.log('\n─── Format tebranishlari ───');
{
  const v = parseVerdicts('1. 1 - shu\n2 : 0 : boshqa\n#3|1\n 4 , 0 , model ', 4);
  ok('nuqta/ikki nuqta/vergul/panjara ajratgichlari', v.size === 4, map(v));
  ok('sababsiz qator ham o‘qildi', v.get(3) && v.get(3).keep === true);
}
{
  const v = parseVerdicts('Mana javob:\n1|1|shu\n\n2|0|boshqa\nTayyor.', 2);
  ok('ortiqcha matn e‘tiborsiz qoldiriladi', v.size === 2, map(v));
}

console.log('\n─── XAVFSIZLIK: buzuq javob hech narsani yo‘qotmasin ───');
{
  // Eng xavfli holat: model bitta qatorni tushirib qoldirdi.
  // Eski formatda ("101") bu BARCHA keyingi qarorlarni siljitardi.
  const v = parseVerdicts('1|1|shu\n3|0|boshqa', 3);
  ok('tushib qolgan qator qolganlarini siljitmaydi', v.get(1).keep === true && v.get(3).keep === false);
  ok('tushib qolgan raqam umuman yo‘q (=> mahsulot qoladi)', !v.has(2), map(v));
}
{
  const v = parseVerdicts('', 5);
  ok('bo‘sh javob — hech qanday qaror yo‘q', v.size === 0);
}
{
  const v = parseVerdicts('Kechirasiz, men bu so‘rovga javob bera olmayman.', 5);
  ok('matnli rad javobi — qaror yo‘q', v.size === 0, map(v));
}
{
  const v = parseVerdicts('7|0|boshqa\n99|0|boshqa', 3);
  ok('diapazondan tashqari raqamlar rad etiladi', v.size === 0, map(v));
}
{
  const v = parseVerdicts('2|0|boshqa\n2|1|shu', 3);
  ok('takroriy raqamda birinchisi olinadi', v.size === 1 && v.get(2).keep === false);
}

console.log('\n─── Eski formatga zaxira ───');
{
  const v = parseVerdicts('10110', 5);
  ok('uzunlik AYNAN mos kelsa o‘qiladi', v.size === 5 && v.get(1).keep && !v.get(2).keep && v.get(3).keep);
}
{
  const v = parseVerdicts('1011', 5);
  ok('uzunlik kam bo‘lsa RAD etiladi (siljish xavfi)', v.size === 0, map(v));
}
{
  const v = parseVerdicts('101101', 5);
  ok('uzunlik ortiq bo‘lsa RAD etiladi', v.size === 0, map(v));
}

console.log(`\n════ ${pass} o'tdi · ${fail} yiqildi ════\n`);
process.exit(fail ? 1 : 0);
