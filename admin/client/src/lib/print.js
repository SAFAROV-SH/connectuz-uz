import { money, fmtDate } from './utils';

// Logotip `client/public/` dan build vaqtida `dist/` ga ko'chiriladi
const LOGO_URL = '/admin/logo.png';

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Buyurtma chekini 75×120 mm qog'ozga chiqaradi.
 *
 * O'lchamlar mm da beriladi va `@page size` bilan mos keladi — shunda
 * brauzer chekni masshtablamaydi. Mahsulot nomi uzun bo'lsa satrga
 * bo'linib ketadi, chek balandligi esa oshib ketmasligi uchun nom
 * maydoni 3 satr bilan cheklanadi.
 */
export function printOrder(order, sellerName) {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) return;

  const row = (label, value) => `
    <tr><td class="l">${esc(label)}</td><td class="v">${esc(value ?? '—')}</td></tr>`;

  const seller = order.seller_name || sellerName || '—';
  const created = order.created_uz || fmtDate(order.created_at);

  win.document.write(`<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><title>${esc(order.id)}</title>
<style>
  @page { size: 75mm 120mm; margin: 0; }

  * { margin: 0; padding: 0; box-sizing: border-box; }

  html, body {
    width: 75mm;
    font-family: "Segoe UI", Roboto, Arial, sans-serif;
    color: #000;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .receipt {
    width: 75mm;
    min-height: 120mm;
    padding: 4mm 4.5mm;
    display: flex;
    flex-direction: column;
  }

  .head { text-align: center; padding-bottom: 1.6mm; }

  /*
   * Logotip 3348×948 (nisbat 3.532). Balandlik ham qat'iy berilgan —
   * shunda rasm yuklanmasidan oldin ham joyi band bo'lib turadi va
   * chop etishda maket sakramaydi.
   */
  .logo {
    display: block;
    width: 46mm;
    height: 13.02mm;
    margin: 0 auto;
    object-fit: contain;
  }
  /* Rasm yuklanmasa — matnli zaxira sarlavha */
  .brand { display: none; font-size: 11pt; font-weight: 800; letter-spacing: .2px; line-height: 1.1; }
  .sub   { font-size: 6.5pt; color: #444; margin-top: .6mm; }

  .rule { border-top: 1px dashed #000; margin: 1.6mm 0; }

  table { width: 100%; border-collapse: collapse; }

  td {
    font-size: 8pt;
    line-height: 1.25;
    padding: .75mm 0;
    vertical-align: top;
  }
  /* Yorliq ustuni qat'iy kenglikda — qiymatlar bir tekis turadi */
  td.l { width: 21mm; color: #333; padding-right: 1.5mm; }
  td.v { font-weight: 600; text-align: right; word-break: break-word; }

  /* Uzun mahsulot nomi: satrlarga bo'linadi, 3 satrdan oshsa qisqaradi */
  td.v.name {
    text-align: left;
    font-weight: 700;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  tr.stacked td { padding-top: .4mm; }

  .money td { font-size: 8.5pt; }
  .total td {
    font-size: 10pt;
    font-weight: 800;
    padding-top: 1.2mm;
    border-top: 1.2px solid #000;
  }

  .free { font-weight: 700; }

  .note {
    font-size: 7.5pt;
    line-height: 1.3;
    margin-top: .8mm;
    word-break: break-word;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .foot {
    margin-top: auto;
    padding-top: 1.6mm;
    border-top: 1px dashed #000;
    text-align: center;
    font-size: 6.5pt;
    color: #333;
  }
</style></head>
<body>
  <div class="receipt">
    <div class="head">
      <img class="logo" src="${LOGO_URL}" alt="Connect Marketplace"
           onerror="this.style.display='none';document.querySelector('.brand').style.display='block';">
      <div class="brand">CONNECT MARKETPLACE</div>
      <div class="sub">Buyurtma cheki</div>
    </div>

    <div class="rule"></div>

    <table>
      ${row('Buyurtma:', order.id)}
      ${row('Mijoz:', order.client_name)}
      ${row('Telefon:', order.client_phone)}
    </table>

    <table>
      <tr class="stacked"><td class="l">Maxsulot:</td></tr>
      <tr class="stacked"><td class="v name" colspan="2">${esc(order.prod_name ?? '—')}</td></tr>
    </table>

    <div class="rule"></div>

    <table class="money">
      ${row('Narxi:', money(order.price))}
      ${row('Zalog:', money(order.zalog_sum))}
      <tr class="total"><td class="l">Qolgan:</td><td class="v">${esc(money(order.remaining_sum))}</td></tr>
    </table>

    <div class="rule"></div>

    <table>
      <tr><td class="l">Yetkazib berish:</td><td class="v free">Bepul</td></tr>
      ${row('Olingan vaqt:', created)}
      ${row('Sotuvchi:', seller)}
    </table>

    ${order.note ? `<div class="note"><b>Izoh:</b> ${esc(order.note)}</div>` : '<table>' + row('Izoh:', '—') + '</table>'}

    <div class="foot">connectuz.uz · Xaridingiz uchun rahmat!</div>
  </div>
</body></html>`);

  win.document.close();
  win.focus();

  /*
   * Chop etishni logotip yuklangandan keyin boshlaymiz — aks holda
   * chek rasmsiz chiqib ketishi mumkin. Bir necha manba (onload,
   * window.load, taymer) ishlatilgani uchun `once` bilan himoyalaymiz.
   */
  let printed = false;
  const doPrint = () => {
    if (printed) return;
    printed = true;
    win.print();
  };

  const img = win.document.querySelector('.logo');
  if (img && !img.complete) {
    img.addEventListener('load', doPrint, { once: true });
    img.addEventListener('error', doPrint, { once: true });
  } else {
    win.addEventListener('load', doPrint, { once: true });
  }
  // Rasm keshda bo'lsa ham, sekin yuklansa ham chek albatta chiqadi
  setTimeout(doPrint, 1500);
}
