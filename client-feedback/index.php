<?php
declare(strict_types=1);
session_start();
$_SESSION['cf_token'] ??= bin2hex(random_bytes(16));
header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<meta name="robots" content="noindex">
<title>Fikringiz — Connect Mobile</title>
<link rel="icon" href="logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root {
    --primary: #00afff;
    --primary-active: #0088cc;
    --primary-light: #e0f6ff;
    --accent: #f59e11;
    --accent-light: #fff4d9;
    --success: #22c55e;
    --success-light: #e8f9ee;
    --error: #ef4b4b;
    --fg: #1a2733;
    --muted: #8d97a3;
    --secondary: #4d5a66;
    --border: #e4e8ed;
    --surface: #eef1f6;
    --surface-hover: #e0e5ec;
    --bg: #ffffff;
    --ease: cubic-bezier(.32, .72, 0, 1);
    --radius: 16px;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; background: var(--bg); color: var(--fg); }
  body {
    font-family: Onest, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    font-size: 16px; line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    min-height: 100dvh;
  }
  .wrap { max-width: 560px; margin: 0 auto; padding: 20px 16px calc(32px + env(safe-area-inset-bottom)); }

  header { display: flex; justify-content: center; padding: 8px 0 20px; }
  header img { height: 34px; width: auto; display: block; }

  .hero { text-align: center; margin-bottom: 24px; }
  .badge {
    display: inline-flex; align-items: center; gap: 6px;
    background: var(--primary-light); color: var(--primary-active);
    font-size: 13px; font-weight: 600; padding: 6px 12px; border-radius: 999px;
    margin-bottom: 14px;
  }
  .hero h1 { font-size: 28px; line-height: 1.15; font-weight: 800; letter-spacing: -.02em; margin: 0 0 8px; }
  .hero p { margin: 0 auto; color: var(--secondary); font-size: 15px; max-width: 400px; }

  .progress { height: 6px; background: var(--surface); border-radius: 99px; overflow: hidden; margin: 0 0 20px; }
  .progress > i { display: block; height: 100%; width: 0; background: var(--primary); border-radius: 99px; transition: width .5s var(--ease); }

  .card { min-width: 0;
    border: 1px solid var(--border); border-radius: 20px;
    padding: 20px; margin-bottom: 14px; background: #fff;
    transition: border-color .25s, box-shadow .25s;
  }
  .card.done { border-color: #bfe9ff; }
  .card.invalid { border-color: var(--error); animation: shake .35s; }
  @keyframes shake { 25% { transform: translateX(-5px) } 75% { transform: translateX(5px) } }

  .q { display: flex; gap: 12px; align-items: flex-start; margin-bottom: 16px; }
  .num {
    flex: none; width: 28px; height: 28px; border-radius: 9px;
    display: grid; place-items: center;
    background: var(--surface); color: var(--secondary);
    font-size: 14px; font-weight: 700; transition: background .25s, color .25s;
  }
  .card.done .num { background: var(--primary); color: #fff; }
  .q h2 { font-size: 17px; font-weight: 700; line-height: 1.35; margin: 2px 0 0; }
  .q small { display: block; color: var(--muted); font-size: 13px; font-weight: 400; margin-top: 2px; }

  .opts { display: grid; gap: 10px; }
  .opts.three { grid-template-columns: repeat(3, 1fr); }
  .opts.two { grid-template-columns: repeat(2, 1fr); }
  .opt input { position: absolute; opacity: 0; pointer-events: none; }
  .opt label {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
    min-height: 104px; padding: 14px 8px; text-align: center;
    border: 1.5px solid var(--border); border-radius: var(--radius);
    background: #fff; cursor: pointer; user-select: none;
    font-weight: 600; font-size: 15px; line-height: 1.25;
    transition: border-color .18s, background .18s, transform .18s var(--ease), box-shadow .18s;
  }
  .opt label:hover { background: #f8fafc; }
  .opt label:active { transform: scale(.97); }
  .opt .ico {
    width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center;
    background: var(--surface); color: var(--secondary); transition: background .18s, color .18s, transform .3s var(--ease);
  }
  .opt .ico svg { width: 24px; height: 24px; }
  .opt input:focus-visible + label { outline: 3px solid var(--primary-light); outline-offset: 2px; }
  .opt input:checked + label { border-color: var(--primary); background: var(--primary-light); box-shadow: 0 4px 14px rgba(0,175,255,.15); }
  .opt input:checked + label .ico { background: var(--primary); color: #fff; transform: scale(1.06); }
  .opt.warn input:checked + label { border-color: var(--accent); background: var(--accent-light); box-shadow: 0 4px 14px rgba(245,158,17,.15); }
  .opt.warn input:checked + label .ico { background: var(--accent); }

  .opt.bad input:checked + label { border-color: var(--error); background: #fdecec; box-shadow: 0 4px 14px rgba(239,75,75,.15); }
  .opt.bad input:checked + label .ico { background: var(--error); }
  .opts.compact label { min-height: 0; flex-direction: row; justify-content: flex-start; padding: 12px 14px; gap: 12px; text-align: left; }
  .opts.compact .ico { width: 38px; height: 38px; border-radius: 12px; flex: none; }
  .opts.compact .ico svg { width: 20px; height: 20px; }

  .field { position: relative; }
  textarea, input[type=tel] {
    width: 100%; font: inherit; color: var(--fg);
    background: var(--surface); border: 1.5px solid transparent; border-radius: 14px;
    padding: 14px 16px; outline: none; transition: border-color .18s, background .18s;
  }
  textarea { min-height: 140px; resize: vertical; padding-bottom: 30px; }
  textarea:focus, input[type=tel]:focus { background: #fff; border-color: var(--primary); }
  ::placeholder { color: var(--muted); }
  .counter { position: absolute; right: 14px; bottom: 10px; font-size: 12px; color: var(--muted); pointer-events: none; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
  .chip {
    font: inherit; font-size: 13px; font-weight: 500; color: var(--secondary);
    background: #fff; border: 1px solid var(--border); border-radius: 999px;
    padding: 6px 12px; cursor: pointer; transition: background .15s, border-color .15s, color .15s;
  }
  .chip:hover { border-color: var(--primary); color: var(--primary-active); }
  .phone { margin-top: 12px; }
  .phone label { display: block; font-size: 13px; color: var(--secondary); font-weight: 500; margin: 0 0 6px 2px; }

  .hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }

  .submit-bar { position: sticky; bottom: 0; padding: 12px 0 calc(4px + env(safe-area-inset-bottom)); background: linear-gradient(to top, #fff 70%, rgba(255,255,255,0)); }
  .btn {
    width: 100%; height: 54px; border: 0; border-radius: 14px; cursor: pointer;
    background: var(--primary); color: #fff; font: inherit; font-weight: 700; font-size: 16px;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    transition: background .18s, transform .18s var(--ease), opacity .18s;
    box-shadow: 0 8px 20px rgba(0,175,255,.25);
  }
  .btn:hover { background: var(--primary-active); }
  .btn:active { transform: scale(.98); }
  .btn[disabled] { opacity: .65; cursor: wait; }
  .spinner { width: 18px; height: 18px; border: 2.5px solid rgba(255,255,255,.4); border-top-color: #fff; border-radius: 50%; animation: spin .7s linear infinite; display: none; }
  .btn.loading .spinner { display: block; }
  @keyframes spin { to { transform: rotate(360deg) } }
  .note { text-align: center; font-size: 12px; color: var(--muted); margin: 10px 0 0; }

  .toast {
    position: fixed; left: 50%; top: 16px; transform: translate(-50%, -80px);
    background: var(--error); color: #fff; padding: 12px 18px; border-radius: 14px;
    font-size: 14px; font-weight: 500; box-shadow: 0 8px 24px rgba(7,12,16,.18);
    transition: transform .35s var(--ease); z-index: 10; max-width: calc(100% - 32px);
  }
  .toast.show { transform: translate(-50%, 0); }

  .thanks { display: none; text-align: center; padding: 48px 8px 24px; }
  .thanks.show { display: block; animation: rise .5s var(--ease); }
  @keyframes rise { from { opacity: 0; transform: translateY(16px) } }
  .check { width: 88px; height: 88px; margin: 0 auto 20px; border-radius: 50%; background: var(--success-light); display: grid; place-items: center; }
  .check svg { width: 44px; height: 44px; stroke: var(--success); stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 40; stroke-dashoffset: 40; animation: draw .5s .2s var(--ease) forwards; }
  @keyframes draw { to { stroke-dashoffset: 0 } }
  .thanks h2 { font-size: 26px; font-weight: 800; margin: 0 0 8px; letter-spacing: -.02em; }
  .thanks p { color: var(--secondary); margin: 0 auto 28px; max-width: 360px; }
  .btn.ghost { background: var(--surface); color: var(--fg); box-shadow: none; text-decoration: none; }
  .btn.ghost:hover { background: var(--surface-hover); }

  @media (max-width: 380px) {
    .opts.three label { min-height: 96px; font-size: 14px; }
    .hero h1 { font-size: 24px; }
  }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } .check svg { stroke-dashoffset: 0; } }
</style>
</head>
<body>
<div class="wrap">
  <header><img src="logo.png" alt="Connect Mobile"></header>

  <main id="formView">
    <section class="hero">
      <span class="badge">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
        1 daqiqa vaqtingiz
      </span>
      <h1>Fikringiz biz uchun muhim</h1>
      <p>Buyurtmangiz qanday yetib keldi? Javoblaringiz xizmatimizni yanada yaxshilashga yordam beradi.</p>
    </section>

    <div class="progress" aria-hidden="true"><i id="bar"></i></div>

    <form id="fb" novalidate>
      <input type="hidden" name="token" value="<?= htmlspecialchars($_SESSION['cf_token']) ?>">
      <div class="hp" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></div>

      <!-- 1 -->
      <fieldset class="card" data-q="quality">
        <div class="q"><span class="num">1</span><h2>Mahsulot sifati qanday?</h2></div>
        <div class="opts three" role="radiogroup">
          <div class="opt">
            <input type="radio" name="quality" id="q1" value="alo">
            <label for="q1"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg></span>A'lo</label>
          </div>
          <div class="opt warn">
            <input type="radio" name="quality" id="q2" value="ortacha">
            <label for="q2"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 15h8"/><path d="M9 9h.01"/><path d="M15 9h.01"/></svg></span>O'rtacha</label>
          </div>
          <div class="opt bad">
            <input type="radio" name="quality" id="q3" value="yomon">
            <label for="q3"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><path d="M9 9h.01"/><path d="M15 9h.01"/></svg></span>Yomon</label>
          </div>
        </div>
      </fieldset>

      <!-- 2 -->
      <fieldset class="card" data-q="time">
        <div class="q"><span class="num">2</span><h2>Buyurtmangiz belgilangan vaqtda yetib keldimi?</h2></div>
        <div class="opts two compact" role="radiogroup">
          <div class="opt">
            <input type="radio" name="time" id="t1" value="1-3">
            <label for="t1"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg></span>1–3 kunda</label>
          </div>
          <div class="opt">
            <input type="radio" name="time" id="t2" value="3-5">
            <label for="t2"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg></span>3–5 kunda</label>
          </div>
          <div class="opt warn">
            <input type="radio" name="time" id="t3" value="6-7">
            <label for="t3"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg></span>6–7 kunda</label>
          </div>
          <div class="opt bad">
            <input type="radio" name="time" id="t4" value="kech">
            <label for="t4"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6"/><path d="M12 16h.01"/></svg></span>Kech qoldi</label>
          </div>
        </div>
      </fieldset>

      <!-- 3 -->
      <fieldset class="card" data-q="pickup">
        <div class="q"><span class="num">3</span><h2>Topshirish punktini oson topdingizmi?</h2></div>
        <div class="opts two" role="radiogroup">
          <div class="opt">
            <input type="radio" name="pickup" id="p1" value="oson">
            <label for="p1"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><path d="M9 10l2 2 4-4"/></svg></span>Oson va qulay</label>
          </div>
          <div class="opt warn">
            <input type="radio" name="pickup" id="p2" value="qiynaldim">
            <label for="p2"><span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/><path d="M11 8v3"/><path d="M11 14h.01"/></svg></span>Biroz qiynaldim</label>
          </div>
        </div>
      </fieldset>

      <!-- 4 -->
      <fieldset class="card" data-q="suggestion">
        <div class="q"><span class="num">4</span>
          <h2>Talab va takliflaringiz<small>Nimani yaxshilashimiz kerak? Batafsil yozib qoldiring.</small></h2>
        </div>
        <div class="chips">
          <button type="button" class="chip">Tezroq yetkazish</button>
          <button type="button" class="chip">Qadoqlash</button>
          <button type="button" class="chip">Mahsulot tanlovi</button>
          <button type="button" class="chip">Narxlar</button>
          <button type="button" class="chip">Operator xizmati</button>
        </div>
        <div class="field">
          <textarea name="suggestion" id="sug" maxlength="2000" placeholder="Masalan: buyurtma juda tez keldi, lekin punkt manzili xaritada aniq ko'rinmadi…"></textarea>
          <span class="counter" id="cnt">0 / 2000</span>
        </div>
        <div class="phone">
          <label for="phone">Telefon raqamingiz <span style="color:var(--muted);font-weight:400">(ixtiyoriy — javob berishimiz uchun)</span></label>
          <input type="tel" name="phone" id="phone" inputmode="tel" autocomplete="tel" placeholder="+998 90 123 45 67" maxlength="20">
        </div>
      </fieldset>

      <div class="submit-bar">
        <button class="btn" id="send" type="submit"><span class="spinner"></span><span class="lbl">Fikrni yuborish</span></button>
        <p class="note">Javoblaringiz faqat xizmatni yaxshilash uchun ishlatiladi</p>
      </div>
    </form>
  </main>

  <section class="thanks" id="thanks" aria-live="polite">
    <div class="check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h2>Rahmat!</h2>
    <p>Fikringiz qabul qilindi. Har bir taklifni diqqat bilan o'qib chiqamiz.</p>
    <a class="btn" href="https://connectmobile.uz">Do'konga qaytish</a>
  </section>
</div>

<div class="toast" id="toast" role="alert"></div>

<script>
(() => {
  const form = document.getElementById('fb');
  const bar = document.getElementById('bar');
  const sug = document.getElementById('sug');
  const cnt = document.getElementById('cnt');
  const btn = document.getElementById('send');
  const toast = document.getElementById('toast');
  let toastTimer;

  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  };

  const card = (q) => form.querySelector(`[data-q="${q}"]`);

  const update = () => {
    const d = !!form.quality.value, tm = !!form.time.value, p = !!form.pickup.value, s = sug.value.trim().length > 0;
    card('quality').classList.toggle('done', d);
    card('time').classList.toggle('done', tm);
    card('pickup').classList.toggle('done', p);
    card('suggestion').classList.toggle('done', s);
    bar.style.width = ((d + tm + p + s) / 4 * 100) + '%';
    cnt.textContent = sug.value.length + ' / 2000';
  };

  form.addEventListener('change', (e) => {
    const fs = e.target.closest('.card');
    if (fs) fs.classList.remove('invalid');
    update();
    // Keyingi savolga silliq o'tish
    if (e.target.type === 'radio') {
      const next = fs.nextElementSibling;
      if (next && next.classList.contains('card') && !next.classList.contains('done')) {
        setTimeout(() => next.scrollIntoView({ behavior: 'smooth', block: 'center' }), 220);
      }
    }
  });
  sug.addEventListener('input', update);

  document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => {
    const t = c.textContent + ': ';
    sug.value = sug.value.trim() ? sug.value.replace(/\s*$/, '\n') + t : t;
    sug.focus();
    sug.setSelectionRange(sug.value.length, sug.value.length);
    update();
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    for (const q of ['quality', 'time', 'pickup']) {
      if (!form[q].value) {
        const fs = card(q);
        fs.classList.remove('invalid'); void fs.offsetWidth; fs.classList.add('invalid');
        fs.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast({ quality: 'Iltimos, mahsulot sifatini baholang', time: 'Iltimos, yetkazish muddatini tanlang', pickup: 'Iltimos, 3-savolga javob bering' }[q]);
        return;
      }
    }
    btn.disabled = true; btn.classList.add('loading');
    btn.querySelector('.lbl').textContent = 'Yuborilmoqda…';
    try {
      const res = await fetch('submit.php', { method: 'POST', body: new FormData(form) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Xatolik yuz berdi');
      document.getElementById('formView').style.display = 'none';
      document.getElementById('thanks').classList.add('show');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast(err.message === 'Failed to fetch' ? "Internet aloqasini tekshiring" : err.message);
      btn.disabled = false; btn.classList.remove('loading');
      btn.querySelector('.lbl').textContent = 'Fikrni yuborish';
    }
  });

  update();
})();
</script>
</body>
</html>
