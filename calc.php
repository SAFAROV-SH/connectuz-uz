
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .calc-wrapper {
    background: linear-gradient(135deg, #0a0f1e 0%, #0d1b3e 50%, #071428 100%);
    min-height: 100vh; padding: 2rem 1.5rem;
    font-family: 'Segoe UI', system-ui, sans-serif; border-radius: 16px;
  }
  .brand-header {
    display: flex; align-items: center; gap: 12px;
    margin-bottom: 2rem; padding-bottom: 1.5rem;
    border-bottom: 1px solid rgba(59,130,246,0.2);
  }
  .brand-icon {
    width: 48px; height: 48px; background: #1d4ed8; border-radius: 12px;
    display: flex; align-items: center; justify-content: center; font-size: 22px; color: #fff;
  }
  .brand-text h1 { font-size: 20px; font-weight: 600; color: #fff; }
  .brand-text p { font-size: 13px; color: #6b90c7; margin-top: 2px; }
  .section-label {
    font-size: 11px; font-weight: 600; color: #3b82f6;
    letter-spacing: 1.5px; text-transform: uppercase; margin-bottom: 8px;
  }
  .input-group { margin-bottom: 1.5rem; }
  .input-wrapper { position: relative; display: flex; align-items: center; }
  .input-prefix { position: absolute; left: 16px; font-size: 18px; font-weight: 600; color: #3b82f6; pointer-events: none; z-index: 1; }
  .main-input {
    width: 100%; background: rgba(255,255,255,0.05);
    border: 1px solid rgba(59,130,246,0.3); border-radius: 12px;
    padding: 14px 16px 14px 36px; font-size: 22px; font-weight: 600; color: #fff; outline: none;
  }
  .main-input:focus { border-color: #3b82f6; }
  .main-input::placeholder { color: rgba(255,255,255,0.2); font-size: 18px; }
  .info-card {
    background: rgba(29,78,216,0.12); border: 1px solid rgba(59,130,246,0.2);
    border-radius: 12px; padding: 14px 16px; margin-bottom: 1.5rem;
    display: flex; align-items: center; gap: 14px;
  }
  .info-card-icon {
    width: 40px; height: 40px; flex-shrink: 0; background: rgba(59,130,246,0.15);
    border-radius: 10px; display: flex; align-items: center; justify-content: center;
    font-size: 18px; color: #60a5fa;
  }
  .info-card-label { font-size: 12px; color: #6b90c7; margin-bottom: 3px; }
  .info-card-value { font-size: 20px; font-weight: 700; color: #fff; }
  .plans-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 1.5rem; }
  .plan-card {
    background: rgba(255,255,255,0.04); border: 1.5px solid rgba(59,130,246,0.15);
    border-radius: 14px; padding: 16px 12px; cursor: pointer;
    transition: all 0.2s; text-align: center; position: relative; overflow: hidden;
  }
  .plan-card:hover { border-color: rgba(59,130,246,0.5); background: rgba(59,130,246,0.08); }
  .plan-card.active { border-color: #3b82f6; background: rgba(59,130,246,0.15); }
  .plan-card.active::before {
    content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: #3b82f6;
  }
  .plan-months { font-size: 28px; font-weight: 700; color: #fff; line-height: 1; }
  .plan-months-label { font-size: 11px; color: #6b90c7; margin-top: 2px; margin-bottom: 10px; }
  .plan-badge {
    display: inline-block; background: rgba(59,130,246,0.2); color: #60a5fa;
    font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 20px;
    border: 1px solid rgba(59,130,246,0.3);
  }
  .plan-card.active .plan-badge { background: #1d4ed8; color: #bfdbfe; border-color: #3b82f6; }
  .selected-tick {
    position: absolute; top: 8px; right: 8px; width: 18px; height: 18px;
    background: #3b82f6; border-radius: 50%; display: none;
    align-items: center; justify-content: center; font-size: 9px; color: #fff;
  }
  .plan-card.active .selected-tick { display: flex; }
  .divider { height: 1px; background: rgba(59,130,246,0.2); margin: 1.5rem 0; }
  .result-section {
    background: rgba(29,78,216,0.15); border: 1px solid rgba(59,130,246,0.35);
    border-radius: 16px; padding: 1.5rem; margin-bottom: 1rem;
  }
  .result-header { display: flex; align-items: center; gap: 10px; margin-bottom: 1.25rem; }
  .result-header i { font-size: 20px; color: #60a5fa; }
  .result-header span { font-size: 13px; font-weight: 600; color: #93c5fd; letter-spacing: 0.5px; text-transform: uppercase; }
  .monthly-amount-block {
    text-align: center; padding: 1.25rem 1rem; background: rgba(0,0,0,0.3);
    border-radius: 12px; margin-bottom: 1rem; border: 1px solid rgba(59,130,246,0.2);
  }
  .monthly-label { font-size: 12px; color: #6b90c7; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 1px; }
  .monthly-value { font-size: 38px; font-weight: 800; color: #60a5fa; letter-spacing: -1px; }
  .monthly-currency { font-size: 20px; font-weight: 600; color: #3b82f6; }
  .breakdown-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .breakdown-item {
    background: rgba(0,0,0,0.2); border-radius: 10px; padding: 12px 14px;
    border: 1px solid rgba(255,255,255,0.05);
  }
  .breakdown-item .b-label { font-size: 11px; color: #6b90c7; margin-bottom: 4px; }
  .breakdown-item .b-value { font-size: 16px; font-weight: 700; color: #fff; }
  .breakdown-item.accent .b-value { color: #34d399; }
  .breakdown-item.warn .b-value { color: #fbbf24; }
  .copy-section {
    margin-top: 1rem; background: rgba(0,0,0,0.25);
    border: 1px solid rgba(59,130,246,0.2); border-radius: 14px; overflow: hidden;
  }
  .copy-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 12px 16px; border-bottom: 1px solid rgba(59,130,246,0.15);
    background: rgba(29,78,216,0.1);
  }
  .copy-header-left { display: flex; align-items: center; gap: 8px; }
  .copy-header-left i { font-size: 16px; color: #60a5fa; }
  .copy-header-left span { font-size: 13px; font-weight: 600; color: #93c5fd; }
  .copy-btn {
    display: flex; align-items: center; gap: 7px;
    background: #1d4ed8; color: #fff; border: none;
    padding: 8px 18px; border-radius: 8px; cursor: pointer;
    font-size: 13px; font-weight: 600; transition: all 0.2s;
  }
  .copy-btn:hover { background: #2563eb; }
  .copy-btn.copied { background: #059669; }
  .message-preview {
    padding: 16px; font-size: 14px; line-height: 1.9;
    color: #cbd5e1; white-space: pre-wrap;
    font-family: 'Segoe UI', system-ui, sans-serif;
  }
  .footer-note {
    text-align: center; font-size: 11px; color: rgba(107,144,199,0.6);
    margin-top: 1rem; display: flex; align-items: center; justify-content: center; gap: 6px;
  }
</style>

<div class="calc-wrapper">
  <h2 class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden">Bo'lib to'lash kalkulyatori</h2>
  <div class="brand-header">
    <div class="brand-icon"><i class="fa-solid fa-calculator"></i></div>
    <div class="brand-text">
      <h1>Bo'lib To'lash Kalkulyatori</h1>
      <p>Professional moliyaviy hisob-kitob tizimi</p>
    </div>
  </div>

  <div class="input-group">
    <div class="section-label"><i class="fa-solid fa-dollar-sign" style="margin-right:6px"></i>Umumiy summa</div>
    <div class="input-wrapper">
      <span class="input-prefix">$</span>
      <input class="main-input" id="totalInput" type="number" placeholder="500" min="0" />
    </div>
  </div>

  <div class="info-card">
    <div class="info-card-icon"><i class="fa-solid fa-hand-holding-dollar"></i></div>
    <div>
      <div class="info-card-label">Boshlang'ich to'lov (40%)</div>
      <div class="info-card-value" id="downPayment">$0.00</div>
    </div>
  </div>

  <div class="section-label" style="margin-bottom:12px"><i class="fa-regular fa-calendar-days" style="margin-right:6px"></i>Bo'lib to'lash sharti</div>
  <div class="plans-grid">
    <div class="plan-card active" data-months="3" data-rate="0.15" onclick="selectPlan(this)">
      <div class="selected-tick"><i class="fa-solid fa-check"></i></div>
      <div class="plan-months">3</div>
      <div class="plan-months-label">OY</div>
      <div class="plan-badge">+15%</div>
    </div>
    <div class="plan-card" data-months="6" data-rate="0.30" onclick="selectPlan(this)">
      <div class="selected-tick"><i class="fa-solid fa-check"></i></div>
      <div class="plan-months">6</div>
      <div class="plan-months-label">OY</div>
      <div class="plan-badge">+30%</div>
    </div>
    <div class="plan-card" data-months="12" data-rate="0.45" onclick="selectPlan(this)">
      <div class="selected-tick"><i class="fa-solid fa-check"></i></div>
      <div class="plan-months">12</div>
      <div class="plan-months-label">OY</div>
      <div class="plan-badge">+45%</div>
    </div>
  </div>

  <div class="divider"></div>

  <div class="result-section">
    <div class="result-header">
      <i class="fa-solid fa-chart-line"></i>
      <span>Hisob-kitob natijasi</span>
    </div>
    <div class="monthly-amount-block">
      <div class="monthly-label"><i class="fa-regular fa-calendar-check" style="margin-right:5px"></i>Har oy</div>
      <div class="monthly-value"><span class="monthly-currency">$</span><span id="monthlyResult">0.00</span></div>
    </div>
    <div class="breakdown-grid">
      <div class="breakdown-item">
        <div class="b-label"><i class="fa-solid fa-percent" style="margin-right:4px;font-size:10px"></i>Foiz summasi</div>
        <div class="b-value" id="interestAmount">$0.00</div>
      </div>
      <div class="breakdown-item accent">
        <div class="b-label"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;font-size:10px"></i>Qolgan summa</div>
        <div class="b-value" id="remainingBase">$0.00</div>
      </div>
      <div class="breakdown-item warn">
        <div class="b-label"><i class="fa-solid fa-coins" style="margin-right:4px;font-size:10px"></i>Jami to'lov</div>
        <div class="b-value" id="totalPayment">$0.00</div>
      </div>
      <div class="breakdown-item">
        <div class="b-label"><i class="fa-regular fa-calendar" style="margin-right:4px;font-size:10px"></i>Muddat</div>
        <div class="b-value" id="selectedMonthsDisplay">3 oy</div>
      </div>
    </div>
  </div>

  <div class="copy-section">
    <div class="copy-header">
      <div class="copy-header-left">
        <i class="fa-regular fa-message"></i>
        <span>Mijozga yuborish uchun xabar</span>
      </div>
      <button class="copy-btn" id="copyBtn" onclick="copyMessage()">
        <i class="fa-regular fa-copy" id="copyIcon"></i>
        <span id="copyText">Nusxalash</span>
      </button>
    </div>
    <div class="message-preview" id="messagePreview">Avval summani kiriting...</div>
  </div>

  <div class="footer-note">
    <i class="fa-solid fa-shield-halved" style="color:#3b82f6;font-size:12px"></i>
    Barcha hisob-kitoblar avtomatik yangilanadi
  </div>
</div>

<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">

<script>
let selectedMonths = 3;
let selectedRate = 0.15;
let currentMessage = '';

const plans = [
  { months: 3, rate: 0.15 },
  { months: 6, rate: 0.30 },
  { months: 12, rate: 0.45 }
];

function selectPlan(el) {
  document.querySelectorAll('.plan-card').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  selectedMonths = parseInt(el.dataset.months);
  selectedRate = parseFloat(el.dataset.rate);
  calculate();
}

function fmt(n) {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtShort(n) {
  return Math.round(n).toLocaleString('en-US');
}

function calculate() {
  const total = parseFloat(document.getElementById('totalInput').value) || 0;
  const down = total * 0.40;
  const remaining = total * 0.60;

  const m3  = (remaining * 1.15) / 3;
  const m6  = (remaining * 1.30) / 6;
  const m12 = (remaining * 1.45) / 12;

  const interest = remaining * selectedRate;
  const withInterest = remaining + interest;
  const monthly = selectedMonths > 0 ? withInterest / selectedMonths : 0;
  const totalPay = down + withInterest;

  document.getElementById('downPayment').textContent = '$' + fmt(down);
  document.getElementById('monthlyResult').textContent = fmt(monthly);
  document.getElementById('interestAmount').textContent = '$' + fmt(interest);
  document.getElementById('remainingBase').textContent = '$' + fmt(remaining);
  document.getElementById('totalPayment').textContent = '$' + fmt(totalPay);
  document.getElementById('selectedMonthsDisplay').textContent = selectedMonths + ' oy';

  if (total > 0) {
    currentMessage =
`✅ Bo'lib to'lash shartlari

💰 Umumiy narx: $${fmt(total)}
🔑 Boshlang'ich to'lov (40%): $${fmt(down)}

📅 3 oy: $${fmtShort(m3)} dan
📅 6 oy: $${fmtShort(m6)} dan
📅 12 oy: $${fmtShort(m12)} dan

💳 Umumiy to'lov: $${fmtShort(totalPay)}`;

    document.getElementById('messagePreview').textContent = currentMessage;
  } else {
    currentMessage = '';
    document.getElementById('messagePreview').textContent = 'Avval summani kiriting...';
  }
}

function copyMessage() {
  if (!currentMessage) return;
  navigator.clipboard.writeText(currentMessage).then(() => {
    const btn = document.getElementById('copyBtn');
    const icon = document.getElementById('copyIcon');
    const text = document.getElementById('copyText');
    btn.classList.add('copied');
    icon.className = 'fa-solid fa-check';
    text.textContent = 'Nusxalandi!';
    setTimeout(() => {
      btn.classList.remove('copied');
      icon.className = 'fa-regular fa-copy';
      text.textContent = 'Nusxalash';
    }, 2500);
  });
}

document.getElementById('totalInput').addEventListener('input', calculate);
calculate();
</script>
