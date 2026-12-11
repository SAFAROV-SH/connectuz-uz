/**
 * Namuna bo'limchasi testi — nomdan karta matnini yozish.
 *
 * Ishga tushirish:  node test/sample.js   (yoki `npm run test:sample`)
 *
 * ── BU TEST TARMOQQA HAM, BAZAGA HAM CHIQMAYDI ───────────────────
 *
 * Boshqa bo'lim testlaridan farqi shunda: bu yerda tekshiriladigan
 * narsa — bazaga yozish emas (bo'limcha bazani umuman ko'rmaydi),
 * balki MODEL JAVOBINI matnga aylantirish. Ya'ni sinaladigan hamma
 * narsa — toza funksiyalar, ular uchun kie.ai ham, MongoDB ham kerak
 * emas. `AI_FILTER` o'chirilgan holatda ham to'liq o'tadi.
 *
 * Eng muhim tekshiruv — emoji. Model qaytargan matnda emoji surrogat
 * juftlikdan iborat va uni `u` bayrog'isiz regex bilan kesish belgini
 * YARIMLATIB qo'yadi (`🎮` -> ``). Bu xato ishlab chiqish paytida
 * haqiqatan uchragan, shuning uchun alohida sinaladi.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.MONGO_URI ??= '';          // baza kerak emas — ulanishga urinmasin

const { __test, buildAbout, parseSampleJson, checkSample } = await import(
  path.join(ROOT, 'src/sampleAi.js'));
const { CONFIG } = await import(path.join(ROOT, 'src/config.js'));

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};

console.log('\n─── 1. Tavsif skeleti katalogdagidek yig‘iladi ───');
//
// Skelet 194 ta mahsulotda o'lchangan tartib. Sarlavhalar va belgilar
// KODDA turadi — modeldan kelmaydi, shuning uchun ular har safar aynan
// bir xil bo'lishi kerak.
const about = buildAbout({
  intro: '🔌 Kirish paragrafi.',
  features: ['⚡ Birinchi xususiyat.', '🛡️ Ikkinchi xususiyat.'],
  compatible: ['Android smartfonlar', 'Planshetlar'],
  advantages: ['65W tezkor quvvatlash', '2 metr uzunlik'],
  package: ['Kabel (2 m)'],
  outro: '🎁 Yakuniy jumla.',
});
ok('«Mos qurilmalar» sarlavhasi katalogdagidek', about.includes('📱 Mos qurilmalar:'));
ok('«Afzalliklari» sarlavhasi katalogdagidek', about.includes('🎯 Afzalliklari:'));
ok('«Komplekt» sarlavhasi katalogdagidek', about.includes('📦 Komplekt:'));
ok('moslik qatorlari ✅ bilan', about.includes('✅ Android smartfonlar'));
ok('komplekt qatorlari 📌 bilan', about.includes('📌 Kabel (2 m)'));
ok('bloklar orasida bo‘sh qator bor', about.includes('.\n\n⚡'));
ok('sarlavha va qatori orasida bo‘sh qator YO‘Q', about.includes('Mos qurilmalar:\n✅'));

// Tartib: kirish -> xususiyatlar -> moslik -> afzalliklar -> komplekt -> yakun
const order = ['🔌 Kirish', '⚡ Birinchi', '📱 Mos qurilmalar', '🎯 Afzalliklari', '📦 Komplekt', '🎁 Yakuniy']
  .map((m) => about.indexOf(m));
ok('bloklar tartibi katalogdagidek', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])),
  JSON.stringify(order));

console.log('\n─── 2. Emoji butun qoladi (surrogat juftlik) ───');
//
// `🎮` = 🎮. `u` bayrog'isiz emoji sinfi uning birinchi
// yarmini alohida belgi deb ko'radi va kesib tashlaydi.
const emo = buildAbout({ features: ['🎮 Geymer paragrafi.', '🔌 Simli ulanish.', '💡 RGB yoritish.'] });
ok('🎮 butun qoldi', emo.includes('🎮 Geymer'));
ok('🔌 butun qoldi', emo.includes('🔌 Simli'));
ok('💡 butun qoldi', emo.includes('💡 RGB'));
ok('yolg‘iz surrogat qolmadi', !/[\uD800-\uDFFF]/.test(emo.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')));

console.log('\n─── 3. Ro‘yxat qatorlaridan ortiqcha belgi olinadi ───');
//
// Model ba'zan o'zi ✅ yoki `-` qo'yib yuboradi. Kod ham qo'shsa, ikkita
// belgi yonma-yon tushardi.
const marks = buildAbout({
  compatible: ['✅ iOS smartfonlar', '- Android', '1. Planshetlar'],
  package: ['📌 Kabel'],
});
ok('model qo‘shgan ✅ takrorlanmaydi', marks.includes('✅ iOS smartfonlar') && !marks.includes('✅ ✅'));
ok('ro‘yxat chizig‘i olib tashlanadi', marks.includes('✅ Android'));
ok('raqamlash olib tashlanadi', marks.includes('✅ Planshetlar'));
ok('model qo‘shgan 📌 takrorlanmaydi', marks.includes('📌 Kabel') && !marks.includes('📌 📌'));

// Paragraflarda esa emoji QOLISHI kerak — u yerda belgi kodda qo'yilmaydi
ok('paragraf emojisi saqlanadi', buildAbout({ features: ['📦 Ixcham qadoq.'] }) === '📦 Ixcham qadoq.');

console.log('\n─── 4. Bo‘sh bo‘laklar tashlab ketiladi ───');
ok('bo‘sh moslik bloki chizilmaydi', !buildAbout({ intro: 'a', compatible: [] }).includes('Mos qurilmalar'));
ok('bo‘sh komplekt bloki chizilmaydi', !buildAbout({ intro: 'a', package: ['  '] }).includes('Komplekt'));
ok('butunlay bo‘sh javob bo‘sh matn beradi', buildAbout({}) === '');
ok('bo‘lak umuman berilmasa yiqilmaydi', buildAbout() === '');

console.log('\n─── 5. Model javobini o‘qish ───');
const good = parseSampleJson(JSON.stringify({
  identified: 'HK-5 Pro telefon sovutgichi',
  confidence: 'high',
  sources: ['apple.com', '- uzum.uz'],
  title: 'Telefon uchun magnitli kuller HK-5 Pro — gaming sovutgichi',
  benefits: ['❄️ Yarimo‘tkazgichli sovutish haroratni pasaytiradi',
             '- 🧲 Magnitli mahkamlash telefonni tez o‘rnatadi'],
  about: { intro: '❄️ Kirish.', advantages: ['Magnitli mahkamlash'] },
  notes: 'quvvat topilmadi',
}));
ok('javob o‘qildi', Boolean(good));
ok('nom olindi', good.title.startsWith('Telefon uchun magnitli kuller'));
ok('afzallik qatoridagi ro‘yxat chizig‘i olindi', good.benefits[1].startsWith('🧲'));
ok('afzallik emojisi butun qoldi', good.benefits[0].startsWith('❄️'));
ok('manba ro‘yxati tozalandi', good.sources.includes('uzum.uz'));
ok('ishonch darajasi o‘qildi', good.confidence === 'high');
ok('tavsif yig‘ildi', good.about.includes('🎯 Afzalliklari:'));

ok('JSON ```json ``` ichida bo‘lsa ham o‘qiladi',
  parseSampleJson('```json\n{"title":"Sinov nomi"}\n```')?.title === 'Sinov nomi');
ok('JSON dan oldin izoh bo‘lsa ham o‘qiladi',
  parseSampleJson('Mana javob:\n{"title":"Sinov nomi"}')?.title === 'Sinov nomi');
ok('noma’lum ishonch darajasi `medium` ga tushadi',
  parseSampleJson('{"title":"x","confidence":"juda ishonchli"}')?.confidence === 'medium');

console.log('\n─── 6. Buzuq javob YARIM natija bermaydi ───');
//
// Nusxa olinadigan matnda «yarmi yo'q» holat eng chalg'ituvchisi:
// xodim buni sezmasdan vitrinaga qo'yib yuborardi.
ok('JSON emas — null', parseSampleJson('kechirasiz, topa olmadim') === null);
ok('buzuq JSON — null', parseSampleJson('{"title":"x",,}') === null);
ok('bo‘sh javob — null', parseSampleJson('') === null);
ok('bo‘sh JSON — null', parseSampleJson('{}') === null);
ok('faqat nom bo‘lsa ham javob qaytadi', parseSampleJson('{"title":"Faqat nom"}')?.title === 'Faqat nom');

console.log('\n─── 7. Ogohlantirishlar katalog o‘lchoviga tayanadi ───');
const B = CONFIG.benefits;
const AI = CONFIG.ai;
const warnOf = (r) => checkSample({
  title: '', benefits: [], about: '', confidence: 'high', ...r,
});
ok('nom yo‘qligi aytiladi', warnOf({}).some((w) => /nom yozilmadi/.test(w)));
ok('qisqa nom belgilanadi', warnOf({ title: 'Qisqa' }).some((w) => /nom qisqa/.test(w)));
ok('uzun nom belgilanadi',
  warnOf({ title: 'x'.repeat(AI.sampleTitleMax + 1) }).some((w) => /nom uzun/.test(w)));
ok('kirill harflari belgilanadi',
  warnOf({ title: 'Кабель Type-C 1m uchun original aksessuar' }).some((w) => /kirill/.test(w)));
ok('kam afzallik belgilanadi',
  warnOf({ benefits: ['⚡ bitta'] }).some((w) => /afzallik kam/.test(w)));
ok('ko‘p afzallik belgilanadi',
  warnOf({ benefits: Array(B.manyThreshold + 1).fill('⚡ qator') }).some((w) => /afzallik ko‘p|afzallik ko'p/.test(w)));
ok('uzun afzallik qatori belgilanadi',
  warnOf({ benefits: Array(5).fill('⚡ ' + 'x'.repeat(B.softLineLength + 1)) })
    .some((w) => /belgidan uzun/.test(w)));
ok('qisqa tavsif belgilanadi', warnOf({ about: 'juda qisqa' }).some((w) => /tavsif qisqa/.test(w)));
ok('past ishonch belgilanadi',
  warnOf({ confidence: 'low' }).some((w) => /aniq topilmadi/.test(w)));

// 5–6 qatorli afzallik va ~1400 belgilik tavsif — katalogdagi me'yor.
// Shunday natijada bironta ogohlantirish chiqmasligi kerak.
const clean = checkSample({
  title: 'Powerbank ANKER MagGo 5000mAh — simsiz magnitli tashqi batareya',
  benefits: Array(6).fill('⚡ 65W tezkor quvvatlash telefonni tez to‘ldiradi'),
  about: 'x'.repeat(1400),
  confidence: 'high',
});
ok('me’yordagi natijada ogohlantirish yo‘q', clean.length === 0, JSON.stringify(clean));

console.log('\n─── 8. Ko‘rsatma katalog qoidalarini o‘z ichiga oladi ───');
const S = __test.SYSTEM;
ok('nom uzunligi chegarasi ko‘rsatmada bor', S.includes(`${AI.sampleTitleMin}–${AI.sampleTitleMax} belgi`));
ok('afzallik qatori uzunligi ko‘rsatmada bor', S.includes(`40–${B.softLineLength} belgi`));
ok('«o‘ylab topmang» qoidasi bor', /O'YLAB TOPMANG/.test(S));
ok('lotin yozuvi talab qilinadi', /Kirill harflari ISHLATILMAYDI/.test(S));
ok('narx haqida yozish taqiqlangan', /Narx, chegirma/.test(S));
ok('ishonchli manbalar sanab o‘tilgan', /rasmiy sahifasi/.test(S));

console.log(`\n  ${pass} o‘tdi, ${fail} yiqildi\n`);
if (!fail) console.log('  Bu test na bazaga, na tarmoqqa chiqadi — faqat matn mantiqini sinaydi.\n');
process.exit(fail ? 1 : 0);
