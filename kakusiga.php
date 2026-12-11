<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">

<style>
*{box-sizing:border-box;margin:0;padding:0}
:root{
  /* Premium Kechki Rejim Ranglari */
  --bg:#0b0f17;          /* Chuqur to'q fon */
  --surface:#151f32;     /* Kartochkalar asosi */
  --surface2:#1d2a44;    /* Inputlar va ichki bloklar foni */
  --border:#22314d;      /* Nozik ajratuvchi chiziqlar */
  --border2:#2d3f61;     /* Aktiv holatdagi chiziqlar */
  
  /* Matn ranglari */
  --text1:#f8fafc;       /* Asosiy oq matn */
  --text2:#94a3b8;       /* Ikkinchi darajali matn */
  --text3:#64748b;       /* Tushuntirish matnlari */
  
  /* Rangli elementlarning to'q rejimga moslashtirilgan variantlari */
  --indigo:#7c3aed;
  --indigo-light:rgba(124, 58, 237, 0.15);
  --indigo-mid:#a78bfa;
  
  --teal:#0ea5a0;
  --teal-light:rgba(14, 165, 160, 0.15);
  
  --orange:#f07030;
  --orange-light:rgba(240, 112, 48, 0.15);
  
  --pink:#d946a0;
  --pink-light:rgba(217, 70, 160, 0.15);
  
  --red:#f43f5e;
  --red-light:rgba(244, 63, 94, 0.15);
  
  --green:#10b981;
  --green-light:rgba(16, 185, 129, 0.15);
  
  --usd:#f59e0b;
  --usd-light:rgba(245, 158, 11, 0.15);
  
  --r:14px;--rl:20px;
}
.app{
  background:var(--bg);
  min-height:100vh;
  padding: 32px 15% 64px; 
  font-family:'Inter',sans-serif;
  color:var(--text1);
}
.inner{
  max-width: 100%; 
  margin:0 auto;
}

.page-header{text-align:center;margin-bottom:28px}
.page-badge{display:inline-flex;align-items:center;gap:8px;background:var(--indigo-light);color:var(--indigo-mid);font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;padding:6px 16px;border-radius:20px;margin-bottom:12px}
.page-title{font-family:'Space Grotesk',sans-serif;font-size:32px;font-weight:700;color:var(--text1);letter-spacing:-.03em;line-height:1.1;margin-bottom:6px}
.page-sub{font-size:14px;color:var(--text2);line-height:1.5}

.rate-bar{
  display:flex;align-items:center;justify-content:space-between;
  background:var(--surface);border:1px solid var(--border);border-radius:14px;
  padding:14px 20px;margin-bottom:24px;gap:14px;
}
.rate-left{display:flex;align-items:center;gap:10px}
.rate-flag{width:34px;height:34px;border-radius:8px;background:var(--usd-light);color:var(--usd);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700}
.rate-label{font-size:11px;font-weight:600;color:var(--text3);letter-spacing:.07em;text-transform:uppercase}
.rate-val{font-family:'Space Grotesk',sans-serif;font-size:18px;font-weight:700;color:var(--text1)}
.rate-date{font-size:12px;color:var(--text3);text-align:right}

.calc-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1.1fr;
  gap: 20px;
  align-items: start;
}

.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--rl);padding:24px;margin-bottom:0}
.card-header{display:flex;align-items:center;gap:12px;margin-bottom:18px}
.card-icon{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}
.card-icon.indigo{background:var(--indigo-light);color:var(--indigo-mid)}
.card-icon.teal{background:var(--teal-light);color:var(--teal)}
.card-label-big{font-size:15px;font-weight:600;color:var(--text2)}

.tan-tabs{display:flex;gap:8px;margin-bottom:16px}
.tan-tab{
  flex:1;display:flex;align-items:center;justify-content:center;gap:6px;
  padding:10px 14px;border-radius:10px;border:1.5px solid var(--border);
  background:var(--surface2);cursor:pointer;transition:all .15s;
  font-size:14px;font-weight:600;color:var(--text2);
}
.tan-tab.active.usd{border-color:var(--usd);background:var(--usd-light);color:var(--usd)}
.tan-tab.active.som{border-color:var(--indigo);background:var(--indigo-light);color:var(--indigo-mid)}
.tan-tab:hover:not(.active){background:var(--surface);border-color:var(--border2)}

.input-section{margin-bottom:0}
.input-group{margin-bottom:14px}
.input-label{font-size:11px;font-weight:600;color:var(--text3);letter-spacing:.06em;text-transform:uppercase;margin-bottom:8px}
.input-row{display:flex;align-items:center;gap:10px}
.input-row input{
  flex:1;background:var(--surface2);border:1.5px solid var(--border);border-radius:10px;
  padding:12px 16px;font-family:'Space Grotesk',sans-serif;
  font-size:24px;font-weight:700;color:var(--text1);outline:none;transition:border-color .15s;width: 100%;
}
.input-row input:focus{border-color:var(--indigo)}
.currency-tag{font-size:13px;font-weight:600;padding:6px 14px;border-radius:20px;white-space:nowrap}
.currency-tag.som{background:var(--indigo-light);color:var(--indigo-mid)}
.currency-tag.usd{background:var(--usd-light);color:var(--usd)}

.converted-box{
  display:flex;align-items:center;justify-content:space-between;
  background:var(--surface2);border:1px dashed var(--border);
  border-radius:10px;padding:12px 16px;margin-top:2px;
}
.conv-label{font-size:13px;color:var(--text3);display:flex;align-items:center;gap:6px}
.conv-val{font-family:'Space Grotesk',sans-serif;font-size:16px;font-weight:700;color:var(--text2)}

.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.k-card{background:var(--surface2);border:1px solid var(--border);border-radius:var(--rl);padding:14px 16px;}
.k-card:focus-within{background:var(--surface);border-color:var(--indigo)}
.k-top{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.k-dot{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0}
.k-dot.ind{background:var(--indigo-light);color:var(--indigo-mid)}
.k-dot.tel{background:var(--teal-light);color:var(--teal)}
.k-dot.ora{background:var(--orange-light);color:var(--orange)}
.k-dot.pnk{background:var(--pink-light);color:var(--pink)}
.k-name{font-size:13px;font-weight:600;color:var(--text2)}
.k-row{display:flex;align-items:center;gap:6px}
.k-row input{background:var(--surface);border:1.5px solid var(--border);border-radius:8px;padding:8px 10px;font-family:'Inter',sans-serif;font-size:15px;font-weight:600;color:var(--text1);outline:none;width:100%;}
.k-row input:focus{border-color:var(--indigo)}
.unit-pill{font-size:11px;font-weight:600;padding:4px 9px;border-radius:20px}
.unit-pill.pct{background:var(--indigo-light);color:var(--indigo-mid)}
.unit-pill.som{background:var(--border);color:var(--text2)}

.result-card{background:var(--surface);border:1px solid var(--border);border-radius:var(--rl);overflow:hidden;margin-bottom:0}
.result-header{padding:16px 24px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px}
.result-header-icon{width:32px;height:32px;border-radius:8px;background:var(--indigo-light);color:var(--indigo-mid);display:flex;align-items:center;justify-content:center;font-size:13px}
.result-title{font-size:15px;font-weight:600;color:var(--text2)}
.result-rows{padding:8px 24px}
.r-row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)}
.r-row:last-child{border-bottom:none}
.r-left{display:flex;align-items:center;gap:10px;font-size:14px;color:var(--text2)}
.r-icon{width:26px;height:26px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:11px;flex-shrink:0}
.r-icon.ind{background:var(--indigo-light);color:var(--indigo-mid)}
.r-icon.tel{background:var(--teal-light);color:var(--teal)}
.r-icon.ora{background:var(--orange-light);color:var(--orange)}
.r-icon.pnk{background:var(--pink-light);color:var(--pink)}
.r-icon.grn{background:var(--green-light);color:var(--green)}
.r-val{font-size:14px;font-weight:600;color:var(--text1)}

.foyda-row {
  background-color: var(--green-light);
  padding: 12px 14px;
  border-radius: 8px;
  margin: 10px 0;
  border-bottom: none !important;
}
.foyda-row .r-left { color: var(--green); font-weight: 700; font-size: 14px; }
.foyda-row .r-val { color: var(--green); font-size: 16px; font-weight: 700; }

.totals-block{background:var(--surface2);border-top:1px solid var(--border);padding:20px 24px 24px}
.tot-row{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.tot-row:last-child{margin-bottom:0}
.tot-left{display:flex;align-items:center;gap:8px}
.tot-badge{width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:13px}
.tot-badge.red{background:var(--red-light);color:var(--red)}
.tot-badge.grn{background:var(--green-light);color:var(--green)}
.tot-label{font-size:14px;font-weight:500;color:var(--text2)}
.xarajat-num{font-family:'Space Grotesk',sans-serif;font-size:20px;font-weight:700;color:var(--red);letter-spacing:-.02em}
.umumiy-num{font-family:'Space Grotesk',sans-serif;font-size:28px;font-weight:700;color:var(--text1);letter-spacing:-.03em}
.umumiy-usd{font-size:14px;font-weight:500;color:var(--text3);margin-top:2px;text-align:right}
.divider-line{height:1px;background:var(--border);margin:14px 0}
.footer-row{display:flex;justify-content:space-between;align-items:center}
.footer-hint{font-size:11px;color:var(--text3)}
.ustama-pill{display:inline-flex;align-items:center;gap:6px;background:var(--indigo-light);color:var(--indigo-mid);font-size:11px;font-weight:700;padding:4px 12px;border-radius:20px}

@media(min-width: 851px) {
  #komissiyaCard { order: 1; }
  #tanNarxCard { order: 2; }
  #natijaCard { order: 3; }
}

@media(max-width:1100px){
  .app{padding: 24px 5% 48px;}
}

@media(max-width:850px){
  .app{padding: 20px 16px 40px;}
  .calc-grid { grid-template-columns: 1fr; gap: 16px; }
  #tanNarxCard { order: 1; }
  #komissiyaCard { order: 2; }
  #natijaCard { order: 3; }
}

@media(max-width:480px){
  .page-title{font-size:24px}
  .card{padding:16px}
  .input-row input{font-size:20px;padding:10px 12px}
  .grid2{gap:8px}
  .k-card{padding:10px 12px}
  .result-rows{padding:2px 14px}
  .totals-block{padding:16px}
  .umumiy-num{font-size:24px}
}
</style>

<div class="app">
  <h2 class="sr-only">Kattalashtirilgan Mahsulot Narxi Kalkulyatori</h2>
  <div class="inner">

    <div class="page-header">
      <div class="page-badge"><i class="fa-solid fa-calculator"></i> Pro Versiya</div>
      <div class="page-title">Narx hisob-kitobi</div>
      <div class="page-sub">Kengaytirilgan o'lchamli va qulay 3 ustunli interfeys</div>
    </div>

    <div class="rate-bar" id="rateBar">
      <div class="rate-left">
        <div class="rate-flag">$</div>
        <div class="rate-info">
          <div class="rate-label">USD kursi (O'rnatilgan)</div>
          <div class="rate-val" id="rateVal">Yuklanmoqda...</div>
        </div>
      </div>
      <div class="rate-date" id="rateDate"></div>
    </div>

    <div class="calc-grid">
      
      <div class="card" id="komissiyaCard">
        <div class="card-header">
          <div class="card-icon teal"><i class="fa-solid fa-sliders"></i></div>
          <span class="card-label-big">Komissiyalar</span>
        </div>
        <div class="grid2">
          <div class="k-card">
            <div class="k-top"><div class="k-dot ind"><i class="fa-solid fa-percent"></i></div><span class="k-name">Soliq</span></div>
            <div class="k-row"><input type="number" id="soliq" value="1" min="0" max="100" step="0.1" oninput="calc()"><span class="unit-pill pct">%</span></div>
          </div>
          <div class="k-card">
            <div class="k-top"><div class="k-dot tel"><i class="fa-solid fa-mobile-screen"></i></div><span class="k-name">Click</span></div>
            <div class="k-row"><input type="number" id="click" value="3" min="0" max="100" step="0.1" oninput="calc()"><span class="unit-pill pct">%</span></div>
          </div>
          <div class="k-card">
            <div class="k-top"><div class="k-dot ora"><i class="fa-solid fa-building-columns"></i></div><span class="k-name">Bank</span></div>
            <div class="k-row"><input type="number" id="bank" value="1" min="0" max="100" step="0.1" oninput="calc()"><span class="unit-pill pct">%</span></div>
          </div>
          <div class="k-card">
            <div class="k-top"><div class="k-dot pnk"><i class="fa-solid fa-box"></i></div><span class="k-name">Qadoq</span></div>
            <div class="k-row"><input type="number" id="qadoq" value="3500" min="0" oninput="calc()"><span class="unit-pill som">so'm</span></div>
          </div>
        </div>
      </div>

      <div class="card" id="tanNarxCard">
        <div class="card-header">
          <div class="card-icon indigo"><i class="fa-solid fa-tag"></i></div>
          <span class="card-label-big">Tan narx</span>
        </div>

        <div class="tan-tabs">
          <div class="tan-tab active usd" id="tabUsd" onclick="switchMode('usd')">
            <i class="fa-solid fa-dollar-sign"></i> USD dollar
          </div>
          <div class="tan-tab som" id="tabSom" onclick="switchMode('som')">
            <i class="fa-solid fa-coins"></i> UZS so'm
          </div>
        </div>

        <div id="usdSection" class="input-section">
          <div class="input-group">
            <div class="input-label"><i class="fa-solid fa-dollar-sign" style="color:var(--usd)"></i> Dollar miqdori</div>
            <div class="input-row">
              <input type="number" id="usdInput" value="10" min="0" step="0.01" oninput="calc()" placeholder="0.00">
              <span class="currency-tag usd">USD $</span>
            </div>
          </div>
          <div class="converted-box" id="usdConvBox">
            <span class="conv-label"><i class="fa-solid fa-arrow-down"></i> Kurs bo'yicha so'mda:</span>
            <span class="conv-val" id="usdConvVal">— so'm</span>
          </div>
        </div>

        <div id="somSection" class="input-section" style="display:none">
          <div class="input-group">
            <div class="input-label"><i class="fa-solid fa-coins" style="color:var(--indigo-mid)"></i> So'm miqdori</div>
            <div class="input-row">
              <input type="number" id="somInput" value="100000" min="0" oninput="calc()" placeholder="0">
              <span class="currency-tag som">UZS so'm</span>
            </div>
          </div>
        </div>
      </div>

      <div class="result-card" id="natijaCard">
        <div class="result-header">
          <div class="result-header-icon"><i class="fa-solid fa-receipt"></i></div>
          <span class="result-title">Natija hisobi</span>
        </div>
        <div class="result-rows">
          <div class="r-row">
            <span class="r-left"><span class="r-icon ind"><i class="fa-solid fa-percent"></i></span><span id="lSoliq">Soliq</span></span>
            <span class="r-val" id="rSoliq">—</span>
          </div>
          <div class="r-row">
            <span class="r-left"><span class="r-icon tel"><i class="fa-solid fa-mobile-screen"></i></span><span id="lClick">Click</span></span>
            <span class="r-val" id="rClick">—</span>
          </div>
          <div class="r-row">
            <span class="r-left"><span class="r-icon ora"><i class="fa-solid fa-building-columns"></i></span><span id="lBank">Bank</span></span>
            <span class="r-val" id="rBank">—</span>
          </div>
          <div class="r-row">
            <span class="r-left"><span class="r-icon pnk"><i class="fa-solid fa-box"></i></span>Qadoqlash</span>
            <span class="r-val" id="rQadoq">—</span>
          </div>
          <div class="r-row foyda-row">
            <span class="r-left"><span class="r-icon grn" style="background:var(--surface);"><i class="fa-solid fa-wallet"></i></span><span id="lFoyda">Minimal foyda</span></span>
            <span class="r-val" id="rFoyda">—</span>
          </div>
        </div>
        <div class="totals-block">
          <div class="tot-row">
            <div class="tot-left">
              <div class="tot-badge red"><i class="fa-solid fa-arrow-trend-up"></i></div>
              <span class="tot-label">Jami xarajatlar</span>
            </div>
            <span class="xarajat-num" id="rXarajat">—</span>
          </div>
          <div class="divider-line"></div>
          <div class="tot-row" style="align-items:flex-start">
            <div class="tot-left" style="padding-top:4px">
              <div class="tot-badge grn"><i class="fa-solid fa-circle-check"></i></div>
              <span class="tot-label">Minimal sotish narxi</span>
            </div>
            <div style="text-align:right">
              <div class="umumiy-num" id="rUmumiy">—</div>
              <div class="umumiy-usd" id="rUmumiyUsd"></div>
            </div>
          </div>
          <div class="footer-row" style="margin-top:14px">
            <span class="footer-hint">mantiq: (tan narx + xarajat) + belgilangan fiksirlangan foyda</span>
            <span class="ustama-pill"><i class="fa-solid fa-chart-simple"></i><span id="pctPill">0.0%</span></span>
          </div>
        </div>
      </div>

    </div>

  </div>
</div>

<script>
var usdRate = 12140;
let mode = 'usd';

function initRate() {
  document.getElementById('rateVal').innerHTML =
    `<span style="color:var(--usd);font-family:'Space Grotesk',sans-serif;font-weight:700">${usdRate} so'm</span>`;
  document.getElementById('rateDate').textContent = "Statik resurs";
  calc();
}

function switchMode(m) {
  mode = m;
  document.getElementById('usdSection').style.display = m === 'usd' ? '' : 'none';
  document.getElementById('somSection').style.display = m === 'som' ? '' : 'none';
  document.getElementById('tabUsd').className = 'tan-tab' + (m==='usd'?' active usd':'');
  document.getElementById('tabSom').className = 'tan-tab' + (m==='som'?' active som':'');
  calc();
}

function fmt(n) { return Math.round(n).toLocaleString('ru-RU') + " so'm"; }
function fmtUsd(n) { return '≈ $' + n.toFixed(2); }

function getTanNarx() {
  if (mode === 'usd') {
    const usd = parseFloat(document.getElementById('usdInput').value) || 0;
    const som = usd * usdRate; 
    document.getElementById('usdConvVal').textContent = fmt(som);
    return som;
  } else {
    return parseFloat(document.getElementById('somInput').value) || 0;
  }
}

function calc() {
  const tan = getTanNarx();
  const sp = parseFloat(document.getElementById('soliq').value) || 0;
  const cp = parseFloat(document.getElementById('click').value) || 0;
  const bp = parseFloat(document.getElementById('bank').value) || 0;
  const qd = parseFloat(document.getElementById('qadoq').value) || 0;

  const soliq   = tan * sp / 100;
  const click   = tan * cp / 100;
  const bank    = tan * bp / 100;
  const xarajat = soliq + click + bank + qd;

  const asosiySumma = tan + xarajat;

  let foyda = 0;

  // Yangi kengaytirilgan mantiq:
  if (asosiySumma > 0) {
    if (asosiySumma <= 20000) {
      foyda = 20000;
    } else if (asosiySumma <= 30000) {
      foyda = 23000;
    } else if (asosiySumma <= 50000) {
      foyda = 32000;
    } else if (asosiySumma <= 100000) {
      foyda = 45000;
    } else if (asosiySumma <= 150000) {
      foyda = 60000;
    } else if (asosiySumma <= 200000) {
      foyda = 80000;
    } else {
      // 200 000 dan yuqori barcha summalar uchun (shu jumladan 300 000 gacha)
      foyda = 95000;
    }
  }

  const umumiy = asosiySumma + foyda;
  const pct = tan > 0 ? (((xarajat + foyda) / tan) * 100).toFixed(1) : '0.0';

  document.getElementById('lSoliq').textContent = `Soliq (${sp}%)`;
  document.getElementById('lClick').textContent = `Click (${cp}%)`;
  document.getElementById('lBank').textContent  = `Bank (${bp}%)`;
  document.getElementById('lFoyda').textContent = `Minimal foyda`;

  document.getElementById('rSoliq').textContent   = fmt(soliq);
  document.getElementById('rClick').textContent   = fmt(click);
  document.getElementById('rBank').textContent    = fmt(bank);
  document.getElementById('rQadoq').textContent   = fmt(qd);
  document.getElementById('rFoyda').textContent   = fmt(foyda);
  
  document.getElementById('rXarajat').textContent = fmt(xarajat);
  document.getElementById('rUmumiy').textContent  = fmt(umumiy);
  document.getElementById('pctPill').textContent  = `${pct}% ustama`;

  const usdEl = document.getElementById('rUmumiyUsd');
  if (usdRate && umumiy > 0) {
    usdEl.textContent = fmtUsd(umumiy / usdRate);
    usdEl.style.display = '';
  } else {
    usdEl.style.display = 'none';
  }
}

initRate();
</script>