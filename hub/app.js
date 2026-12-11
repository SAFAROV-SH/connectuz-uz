(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(icon, text, ms) {
    var el = $('toast');
    el.innerHTML = '<i class="fa-solid ' + icon + '"></i> ';
    el.appendChild(document.createTextNode(text));   // server xabari — HTML emas
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2000);
  }

  /* ---------- Toshkent soati va kun/tun mavzusi ---------- */
  var days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
  var months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  // Toshkent UTC+5, yozgi vaqt yo'q — shuning uchun oddiy siljitish yetarli
  function tashkent(ms) { return new Date((ms || Date.now()) + 5 * 3600e3); }
  function tick() {
    var t = tashkent();
    var h = t.getUTCHours();
    $('time').textContent = pad(h) + ':' + pad(t.getUTCMinutes()) + ':' + pad(t.getUTCSeconds());
    $('date').textContent = days[t.getUTCDay()] + ', ' + t.getUTCDate() + '-' + months[t.getUTCMonth()];
    var night = h >= 18 || h < 6;
    $('clockIcon').className = 'fa-solid ' + (night ? 'fa-moon' : 'fa-sun');
    applyTheme(night);
  }

  /* Mavzu tanlovi: auto | light | dark (brauzer xotirasida) */
  var THEME_KEY = 'hub.theme';
  function getPref() {
    var p;
    try { p = localStorage.getItem(THEME_KEY); } catch (e) {}
    return (p === 'light' || p === 'dark') ? p : 'auto';
  }
  function setPref(p) {
    try {
      if (p === 'auto') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, p);
    } catch (e) {}
    tick();
  }
  function applyTheme(night) {
    var pref = getPref();
    var theme = pref === 'auto' ? (night ? 'dark' : 'light') : pref;
    root.dataset.theme = theme;
    themeMeta.setAttribute('content', theme === 'dark' ? '#0b1120' : '#ffffff');
    $('toggleTheme').innerHTML = '<i class="fa-regular ' + (theme === 'dark' ? 'fa-sun' : 'fa-moon') + '"></i>';
    $('toggleTheme').title = theme === 'dark' ? 'Kunduzgi mavzu' : 'Kechki mavzu';
    document.querySelectorAll('[data-theme-pref]').forEach(function (b) {
      var on = b.dataset.themePref === pref;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    });
  }
  $('toggleTheme').addEventListener('click', function () {
    setPref(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  document.querySelectorAll('[data-theme-pref]').forEach(function (b) {
    b.addEventListener('click', function () { setPref(b.dataset.themePref); });
  });

  tick();
  setInterval(tick, 1000);
  $('year').textContent = new Date().getFullYear();

  /* ---------- Login / parol: shu qurilmada, 30 kun ----------
     Saqlangan vaqt yoziladi; 30 kun o'tgach yozuv o'zi o'chadi va qayta
     kiritish so'raladi. Qayta "Saqlash" muddatni yangidan boshlaydi. */
  var KEY = 'hub.credentials';
  var TTL = 30 * 864e5;

  function load() {
    var c;
    try { c = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!c || !(c.login || c.password)) return null;
    // Eski yozuvda (muddat qo'shilmasdan oldin) vaqt yo'q — hozirdan sanaymiz
    if (!c.savedAt) {
      c.savedAt = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
    }
    if (Date.now() - c.savedAt > TTL) {
      try { localStorage.removeItem(KEY); } catch (e) {}
      return null;
    }
    return c;
  }
  function fmtDate(ms) {
    var t = tashkent(ms);
    return t.getUTCDate() + '-' + months[t.getUTCMonth()] + ' ' + t.getUTCFullYear();
  }
  function fill() {
    var c = load() || {};
    $('login').value = c.login || '';
    $('password').value = c.password || '';
    $('password').type = 'password';
    $('togglePass').innerHTML = '<i class="fa-regular fa-eye"></i>';
    $('openSettings').classList.toggle('has-dot', !!c.savedAt);
    $('credExp').textContent = c.savedAt
      ? fmtDate(c.savedAt + TTL) + ' gacha saqlanadi'
      : 'Shu qurilmada 30 kun saqlanadi';
  }
  fill();
  // Sahifa uzoq ochiq tursa ham muddat o'tganda yashil nuqta o'chsin
  setInterval(function () { if (!$('modal').classList.contains('open')) fill(); }, 60e3);

  var lastFocus;
  function openModal() {
    lastFocus = document.activeElement;
    fill();
    $('modal').classList.add('open');
    $('modal').setAttribute('aria-hidden', 'false');
    setTimeout(function () { $('login').focus(); }, 60);
  }
  function closeModal() {
    $('modal').classList.remove('open');
    $('modal').setAttribute('aria-hidden', 'true');
    if (lastFocus) lastFocus.focus();
  }
  $('openSettings').addEventListener('click', openModal);
  document.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', closeModal); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('modal').classList.contains('open')) closeModal();
  });

  $('credForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var login = $('login').value.trim(), password = $('password').value;
    if (!login || !password) { toast('fa-triangle-exclamation', 'Login va parolni kiriting'); return; }
    try {
      localStorage.setItem(KEY, JSON.stringify({ login: login, password: password, savedAt: Date.now() }));
    } catch (err) {
      toast('fa-triangle-exclamation', 'Brauzer saqlashga ruxsat bermadi');
      return;
    }
    fill();
    closeModal();
    toast('fa-circle-check', 'Saqlandi — 30 kun amal qiladi');
  });

  $('clearCred').addEventListener('click', function () {
    try { localStorage.removeItem(KEY); } catch (err) {}
    fill();
    toast('fa-trash-can', "O'chirildi");
  });

  $('togglePass').addEventListener('click', function () {
    var show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    this.innerHTML = '<i class="fa-regular ' + (show ? 'fa-eye-slash' : 'fa-eye') + '"></i>';
  });

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = $(btn.dataset.copy);
      if (!input.value) { toast('fa-circle-info', "Maydon bo'sh"); return; }
      var done = function () { toast('fa-copy', 'Nusxa olindi'); };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(input.value).then(done);
      } else {
        var t = document.createElement('textarea');
        t.value = input.value; document.body.appendChild(t); t.select();
        document.execCommand('copy'); t.remove(); done();
      }
    });
  });

  /* ---------- Avtomatik kirish ko'prigi ----------
     Panellar connectuz.uz da, seansi ham o'sha domenda. Ko'rinmas iframe
     (connectuz.uz/hub/sso.html) login/parolni postMessage orqali oladi va
     panelning o'z kirish API'sini chaqiradi — cookie/token panel domenida
     qoladi. Parol hech qachon URL'ga tushmaydi. */
  var SSO_ORIGIN = 'https://connectuz.uz';
  var SSO_URL = SSO_ORIGIN + '/hub/sso.html';
  var frame, ready, readyResolve, pending = {}, seq = 0;

  function bridge() {
    if (!ready) {
      ready = new Promise(function (res) { readyResolve = res; });
      frame = document.createElement('iframe');
      frame.src = SSO_URL;
      frame.title = 'sso';
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      document.body.appendChild(frame);
    }
    return ready;
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== SSO_ORIGIN || !frame || e.source !== frame.contentWindow) return;
    var m = e.data || {};
    if (m.type === 'hub-sso-ready') readyResolve();
    else if (m.type === 'hub-sso-result' && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
  });

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) {
      setTimeout(function () { rej(new Error('timeout')); }, ms);
    })]);
  }
  function ssoLogin(panel, c) {
    return withTimeout(bridge(), 8000).then(function () {
      var id = ++seq;
      return withTimeout(new Promise(function (res) {
        pending[id] = res;
        frame.contentWindow.postMessage(
          { type: 'hub-sso-login', id: id, panel: panel, login: c.login, password: c.password },
          SSO_ORIGIN);
      }), 15000).catch(function (err) { delete pending[id]; throw err; });
    });
  }

  /* Kuryer paneli boshqa domenda (connectmobile.uz) va faqat oddiy <form>
     POST'ni qabul qiladi: gateway seansni o'rnatib, panelga 303 bilan
     yo'naltiradi (xato bo'lsa — login sahifasiga xabar bilan). */
  var KURYER_LOGIN = 'https://gateway.connectmobile.uz/api/auth/courier/form-login';
  function kuryerLogin(c) {
    var f = document.createElement('form');
    f.method = 'post';
    f.action = KURYER_LOGIN;
    f.style.display = 'none';
    [['phoneNumber', c.login], ['password', c.password]].forEach(function (p) {
      var i = document.createElement('input');
      i.type = 'hidden'; i.name = p[0]; i.value = p[1];
      f.appendChild(i);
    });
    document.body.appendChild(f);
    f.submit();
  }

  // Login saqlangan bo'lsa ko'prikni oldindan yuklab qo'yamiz — bosilganda kutilmaydi
  if (load()) bridge();

  var busy = false;
  document.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('click', function (e) {
      var panel = card.dataset.panel;
      if (!panel) {
        e.preventDefault();
        toast('fa-circle-info', "Havola tez orada qo'shiladi");
        return;
      }
      // Ctrl/Cmd/o'rta tugma — oddiy havola sifatida yangi oynada ochilsin
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      var c = load();
      if (!c) return;                  // login saqlanmagan — panelning o'z kirish sahifasi
      e.preventDefault();
      if (busy) return;
      busy = true;
      card.classList.add('loading');
      if (panel === 'kuryer') return kuryerLogin(c);
      var go = function () { location.href = card.href; };
      var stop = function () { busy = false; card.classList.remove('loading'); };

      ssoLogin(panel, c).then(function (r) {
        if (r.ok) return go();
        stop();
        if (r.status === 401 || r.status === 403 || r.status === 429) {
          toast('fa-triangle-exclamation', r.error || "Login yoki parol noto'g'ri", 4500);
          if (r.status === 401) setTimeout(openModal, 900);
        } else {
          // Panel javob bermadi — baribir ochamiz, u o'z kirish sahifasini ko'rsatadi
          go();
        }
      }, function () {
        stop();
        go();
      });
    });
  });

  // Orqaga qaytilganda (bfcache) karta "yuklanmoqda" holatida qolib ketmasin
  window.addEventListener('pageshow', function () {
    busy = false;
    document.querySelectorAll('.card.loading').forEach(function (c) { c.classList.remove('loading'); });
  });
})();
