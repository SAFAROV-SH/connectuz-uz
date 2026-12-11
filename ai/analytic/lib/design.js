// Product designer dvigateli — marketplace uchun 4 ta rasm (3:4, 1200×1600).
// Tashqi API YO'Q: rasmlar shu serverda yig'iladi —
//   · fonni olib tashlash: @imgly/background-removal-node (ONNX, lokal) — cutout-worker.js da;
//   · kompozitsiya, soya, gradient, WebP/PNG: sharp (libvips);
//   · tipografiya: Pango + sayt shrifti Onest (assets/fonts).
// 1-rasm — reklama (kam matn), 2–4 — mahsulotning asl surati, tozalangan va bir xil uslubda.
// Natija QORALAMA (data/designs/<id>/) — bazaga faqat foydalanuvchi tasdiqlaganda yoziladi (server.js).
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const { execFile } = require('child_process');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
// Shriftlar (OFL): kalit → [oila nomi, fayl]
const FONTS = {
  onest: ['Onest', 'Onest.ttf'], montserrat: ['Montserrat', 'Montserrat.ttf'], unbounded: ['Unbounded', 'Unbounded.ttf'],
  playfair: ['Playfair Display', 'PlayfairDisplay.ttf'], bebas: ['Bebas Neue', 'BebasNeue.ttf'], manrope: ['Manrope', 'Manrope.ttf'],
};
const CACHE = path.join(ROOT, 'data', 'pd-cache');
const DESIGNS = path.join(ROOT, 'data', 'designs');
for (const d of [CACHE, DESIGNS]) fs.mkdirSync(d, { recursive: true });

const W = 1200, H = 1600;
const C = { ink: '#1A2733', ink2: '#4D5A66', accent: '#00AFFF', amber: '#F59E11', soft: '#EEF1F6', magenta: '#AE299C', green: '#22C55E' };
const sha = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 20);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : d);
const clampN = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
const escMarkup = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ── Xavfsiz yuklash (SSRF himoyasi: ichki tarmoq manzillari yopiq) ──
function privateIp(ip) {
  if (net.isIPv6(ip)) return /^(::1|fc|fd|fe80|::ffff:(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\.)/i.test(ip) || ip === '::';
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}
async function safeFetch(url, { accept = 'image', max = 20e6 } = {}) {
  let u = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https?:$/.test(u.protocol)) throw new Error('Faqat http/https');
    const { address } = await dns.lookup(u.hostname);
    if (privateIp(address)) throw new Error('Ichki tarmoq manziliga ruxsat yo\'q');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    let r;
    try {
      r = await fetch(u, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36', Accept: accept === 'image' ? 'image/*' : 'text/html,*/*' } });
    } finally { clearTimeout(t); }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), u); continue; }
    if (!r.ok) throw new Error(`Yuklab bo'lmadi: HTTP ${r.status}`);
    const len = +r.headers.get('content-length') || 0;
    if (len > max) throw new Error('Fayl juda katta');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > max) throw new Error('Fayl juda katta');
    return { buf, type: r.headers.get('content-type') || '', finalUrl: u.href };
  }
  throw new Error('Yo\'naltirish juda ko\'p');
}

// Rasmni normal PNG ko'rinishida keshlash (EXIF aylantirish bilan)
async function loadImage(src) {
  if (/^draft:/.test(src)) return fs.readFileSync(draftFile(src));
  if (/^ref:/.test(src)) return fs.readFileSync(refFile(src));
  const f = path.join(CACHE, sha(src) + '.png');
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const { buf } = await safeFetch(src);
  const png = await sharp(buf, { animated: false, limitInputPixels: 60e6 }).rotate().png().toBuffer();
  fs.writeFileSync(f, png);
  return png;
}

// draft:<id>/<n> → fayl yo'li
function draftFile(ref) {
  const m = String(ref).match(/^draft:([a-z0-9]{8,40})\/([1-8])$/);
  if (!m) throw new Error('draft havolasi: draft:<id>/<1-8>');
  return path.join(DESIGNS, m[1], `${m[2]}.png`);
}

// ref:<id> → foydalanuvchi sahifaga qo'ygan (Ctrl+V) referens rasm
const REFS = path.join(ROOT, 'data', 'refs');
function refFile(ref) {
  const m = String(ref).match(/^ref:([a-z0-9]{8,40})$/);
  if (!m) throw new Error('referens havolasi: ref:<id>');
  const f = path.join(REFS, m[1] + '.jpg');
  if (!fs.existsSync(f)) throw new Error('Referens rasm topilmadi');
  return f;
}

// ── Fonni olib tashlash (alohida jarayonda, natija keshlanadi) ──
let cutQueue = Promise.resolve();
function cutout(src) {
  const run = async () => {
    const out = path.join(CACHE, sha(src) + '-cut.png');
    if (!fs.existsSync(out)) {
      const inp = path.join(CACHE, sha(src) + '.png');
      if (!fs.existsSync(inp)) fs.writeFileSync(inp, await loadImage(src));
      await new Promise((res, rej) => execFile(process.execPath, [path.join(__dirname, 'cutout-worker.js'), inp, out, 'small'],
        { cwd: ROOT, timeout: 180000, maxBuffer: 1e6 }, (e, so, se) => (e ? rej(new Error('Fon olib tashlanmadi: ' + (se || e.message).slice(0, 200))) : res())));
    }
    // Shaffoflikni tozalash: mayda "chang"lar (median) va yarim-shaffof qoldiqlar (kontrast) yo'qoladi
    const ref = path.join(CACHE, sha(src) + '-cut2.png');
    if (!fs.existsSync(ref)) {
      // (sharp amallarni o'z tartibida bajaradi, shuning uchun alfa alohida xom bufer sifatida ishlanadi)
      const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const n = info.width * info.height, a = Buffer.alloc(n);
      const LO = 70, HI = 200; // model qoldirgan yarim-shaffof "tutun" → 0, ishonchli qism → 255
      for (let i = 0; i < n; i++) { const v = data[i * 4 + 3]; a[i] = v <= LO ? 0 : v >= HI ? 255 : Math.round(((v - LO) * 255) / (HI - LO)); }
      const raw1 = { raw: { width: info.width, height: info.height, channels: 1 } };
      const alpha = await sharp(await sharp(a, raw1).median(5).toColourspace('b-w').raw().toBuffer(), raw1).blur(0.7).toColourspace('b-w').raw().toBuffer();
      for (let i = 0; i < n; i++) data[i * 4 + 3] = alpha[i];
      await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toFile(ref);
    }
    // Shaffof chetlarni kesish
    const trimmed = await sharp(ref).trim({ threshold: 10 }).png().toBuffer().catch(() => fs.readFileSync(ref));
    return trimmed;
  };
  const p = cutQueue.then(run, run); // bir vaqtda bitta (RAM kam)
  cutQueue = p.catch(() => {});
  return p;
}

// Rasm haqida: o'lcham, chet rangi bir xilmi (oddiy fon), shaffoflik
async function inspect(buf) {
  const img = sharp(buf);
  const m = await img.metadata();
  const s = await img.stats();
  // chetlardagi 4 px chiziq — fon bir xil rangdami?
  const edge = await sharp(buf).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const px = [];
  for (let i = 0; i < 64; i++) for (const [x, y] of [[i, 0], [i, 63], [0, i], [63, i]]) px.push(edge.slice((y * 64 + x) * 3, (y * 64 + x) * 3 + 3));
  const mean = [0, 1, 2].map((c) => px.reduce((a, p) => a + p[c], 0) / px.length);
  const varc = px.reduce((a, p) => a + [0, 1, 2].reduce((b, c) => b + (p[c] - mean[c]) ** 2, 0), 0) / px.length;
  return { width: m.width, height: m.height, hasAlpha: !!m.hasAlpha, sharpness: Math.round(s.sharpness * 100) / 100,
    edgeColor: '#' + mean.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), plainBackground: varc < 120 };
}

// ── Tipografiya (Pango + Onest) ──
async function text(markup, { size = 40, width = 1000, align = 'left', spacing = 0, font = 'onest' }) {
  const [fam, file] = FONTS[font] || FONTS.onest;
  const buf = await sharp({ text: { text: markup, font: `${fam} ${size}`, fontfile: path.join(ROOT, 'assets', 'fonts', file), rgba: true, dpi: 72, width, align, wrap: 'word', spacing } }).png().toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width, h: m.height };
}
const span = (s, { color, weight = 400, size, ls } = {}) =>
  `<span foreground="${color}" font_weight="${weight}"${size ? ` size="${Math.round(size * 1024)}"` : ''}${ls ? ` letter_spacing="${ls}"` : ''}>${escMarkup(s)}</span>`;

// Tabletka (badge): matn + yumaloq fon
async function pill(label, { bg, fg, size = 30, padX = 22, padY = 12, border }) {
  const t = await text(span(label, { color: fg, weight: 600 }), { size, width: 900 });
  const w = t.w + padX * 2, h = t.h + padY * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${h / 2}" fill="${bg}"${border ? ` stroke="${border}" stroke-width="2"` : ''}/></svg>`;
  const buf = await sharp(Buffer.from(svg)).composite([{ input: t.buf, left: padX, top: padY }]).png().toBuffer();
  return { buf, w, h };
}

// ── Fonlar (SVG, matnsiz) ──
function background(theme, accent, glow) {
  const g = glow || { cx: 0.5, cy: 0.62, r: 0.48 };
  const radial = (color, op, c = g) => `<radialGradient id="r${sha(color + op + c.cx).slice(0, 4)}" cx="${c.cx}" cy="${c.cy}" r="${c.r}"><stop offset="0" stop-color="${color}" stop-opacity="${op}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
  const rid = (color, op, c = g) => `url(#r${sha(color + op + c.cx).slice(0, 4)})`;
  let defs = '', body = '';
  if (theme === 'brand') {
    defs = `<linearGradient id="b" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#22BCFF"/><stop offset="1" stop-color="#0062E6"/></linearGradient>${radial('#FFFFFF', 0.32)}`;
    body = `<rect width="${W}" height="${H}" fill="url(#b)"/><path d="M-100 ${H * 0.78} L${W + 100} ${H * 0.52} L${W + 100} ${H + 50} L-100 ${H + 50}Z" fill="#FFFFFF" fill-opacity="0.08"/><rect width="${W}" height="${H}" fill="${rid('#FFFFFF', 0.32)}"/>`;
  } else if (theme === 'dark' || theme === 'gaming') {
    const c2 = theme === 'gaming' ? C.magenta : accent;
    defs = `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1220"/><stop offset="1" stop-color="#1A2733"/></linearGradient>${radial(accent, 0.55)}${radial(c2, 0.35, { cx: 0.85, cy: 0.9, r: 0.45 })}`;
    let grid = '';
    if (theme === 'gaming') for (let x = 0; x <= W; x += 80) grid += `<line x1="${x}" y1="${H * 0.55}" x2="${W / 2 + (x - W / 2) * 2.2}" y2="${H}" stroke="${accent}" stroke-opacity="0.10" stroke-width="2"/>`;
    if (theme === 'gaming') for (let i = 0; i < 7; i++) { const y = H * 0.55 + (i * i * 18); grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${accent}" stroke-opacity="0.08" stroke-width="2"/>`; }
    body = `<rect width="${W}" height="${H}" fill="url(#b)"/>${grid}<rect width="${W}" height="${H}" fill="${rid(c2, 0.35, { cx: 0.85, cy: 0.9, r: 0.45 })}"/><rect width="${W}" height="${H}" fill="${rid(accent, 0.55)}"/>`;
  } else { // light
    defs = `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E6ECF4"/></linearGradient>${radial(accent, 0.22)}`;
    body = `<rect width="${W}" height="${H}" fill="url(#b)"/><path d="M${W * 0.55} -50 L${W + 50} -50 L${W + 50} ${H * 0.42}Z" fill="${accent}" fill-opacity="0.07"/><path d="M-50 ${H * 0.86} L${W * 0.5} ${H + 50} L-50 ${H + 50}Z" fill="${accent}" fill-opacity="0.06"/><rect width="${W}" height="${H}" fill="${rid(accent, 0.22)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
}

// ── Rang nazariyasi: mahsulot ranglaridan palitra ─────────────────
const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}
const lumRgb = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const lum = (h) => lumRgb(toRgb(h));
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const mix = (a, b, t) => toHex(toRgb(a).map((v, i) => v + (toRgb(b)[i] - v) * t));

// Mahsulot (qirqilgan, shaffof fonli) ranglari: dominant ranglar, o'rtacha yorug'lik, kalit (eng to'yingan sezilarli) rang
async function productColors(cut) {
  const { data, info } = await sharp(cut).resize(96, 96, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = new Map();
  let n = 0, L = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    if (data[i * 4 + 3] < 200) continue;
    const rgb = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    const k = (rgb[0] >> 4) * 256 + (rgb[1] >> 4) * 16 + (rgb[2] >> 4);
    const b = bins.get(k) || { s: [0, 0, 0], n: 0 };
    rgb.forEach((v, j) => { b.s[j] += v; }); b.n++; bins.set(k, b);
    n++; L += lumRgb(rgb);
  }
  if (!n) return { colors: [], luminance: 0.5, key: null, tone: 'mid' };
  // yaqin rang qutilarini birlashtirish
  const groups = [];
  for (const b of [...bins.values()].sort((x, y) => y.n - x.n)) {
    const c = b.s.map((v) => v / b.n);
    const g = groups.find((q) => Math.hypot(...q.c.map((v, j) => v - c[j])) < 48);
    if (g) { g.c = g.c.map((v, j) => (v * g.n + c[j] * b.n) / (g.n + b.n)); g.n += b.n; } else groups.push({ c, n: b.n });
  }
  const colors = groups.sort((a, b) => b.n - a.n).filter((g) => g.n / n >= 0.03).slice(0, 6).map((g) => {
    const [h, s, l] = rgbToHsl(g.c);
    return { hex: toHex(g.c), share: Math.round((g.n / n) * 100) / 100, hue: Math.round(h), sat: Math.round(s * 100) / 100, light: Math.round(l * 100) / 100 };
  });
  const keyC = colors.filter((c) => c.sat >= 0.28 && c.light > 0.12 && c.light < 0.9 && c.share >= 0.05).sort((a, b) => b.sat * Math.sqrt(b.share) - a.sat * Math.sqrt(a.share))[0] || null;
  const luminance = Math.round((L / n) * 1000) / 1000;
  return { colors, luminance, key: keyC, tone: luminance > 0.45 ? 'light' : luminance < 0.08 ? 'dark' : 'mid' };
}

// Berilgan tus uchun mahsulotdan yaqqol ajraladigan fon: yorug' mahsulot → chuqur fon, qorong'i → och fon
function bgFor(hue, sat, prodLum, prefer) {
  const opts = [
    { top: hslToHex(hue, sat < 0.2 ? sat : Math.max(sat, 0.35), 0.92), bottom: hslToHex(hue, sat < 0.2 ? sat : Math.max(sat, 0.4), sat < 0.2 ? 0.82 : 0.78), dark: false, kind: 'light' },
    { top: hslToHex(hue, sat, 0.30), bottom: hslToHex(hue + 8, sat * 0.95, 0.13), dark: true, kind: 'dark' },
    // to'yingan o'rta tus (qorong'i mahsulot uchun yorqin rangli fon)
    { top: hslToHex(hue, Math.max(sat, 0.7), 0.62), bottom: hslToHex(hue + 10, Math.max(sat, 0.7), 0.48), dark: false, kind: 'vivid' },
  ].map((o) => ({ ...o, contrast: Math.round(ratio(prodLum, (lum(o.top) + lum(o.bottom)) / 2) * 100) / 100 }));
  const pick = opts.find((o) => o.kind === prefer && o.contrast >= 2.2);
  if (pick) return pick;
  return opts[0].contrast >= opts[1].contrast ? opts[0] : opts[1];
}
function finishPalette(name, why, bg, accentHue, accentSat = 0.85) {
  const midLum = (lum(bg.top) + lum(bg.bottom)) / 2;
  let accent = hslToHex(accentHue, accentSat, bg.dark ? 0.62 : 0.45);
  for (let l = bg.dark ? 0.62 : 0.45; ratio(lum(accent), midLum) < 3 && l > 0.1 && l < 0.9; l += bg.dark ? 0.06 : -0.06) accent = hslToHex(accentHue, accentSat, l);
  const ink = bg.dark || ratio(lum(bg.top), 1) > ratio(lum(bg.top), 0) ? '#FFFFFF' : hslToHex(accentHue, 0.35, 0.13);
  if (/^studio-/.test(name)) name = 'studio-' + bg.kind;
  return { name, why, bg_top: bg.top, bg_bottom: bg.bottom, accent, ink, dark: bg.dark, contrast: bg.contrast };
}
// Mahsulotga mos 5 xil palitra (har biri mahsulotdan kontrast bilan ajraladi)
function suggestPalettes(pc) {
  const P = pc.luminance, out = [];
  if (pc.key) {
    const { hue: h, sat: s } = pc.key;
    out.push(finishPalette('tonal', 'mahsulot rangining o\'zi — chuqur/och tus (monoxrom, premium)', bgFor(h, Math.min(0.7, s), P), h + 180, 0.7));
    out.push(finishPalette('complementary', 'qarama-qarshi rang — mahsulot rangi "yonadi"', bgFor(h + 180, 0.5, P, 'vivid'), h, Math.max(0.6, s)));
    out.push(finishPalette('analogous', 'qo\'shni tus — yumshoq, uyg\'un', bgFor(h + 35, 0.5, P), h - 20, 0.8));
    out.push(finishPalette('studio-dark', 'neytral qorong\'i studiya, aksent — mahsulot rangi', bgFor(h, 0.12, P, 'dark'), h, Math.max(0.6, s)));
    out.push(finishPalette('studio-light', 'neytral och studiya, aksent — mahsulot rangi', bgFor(h + 20, 0.14, P, 'light'), h, Math.max(0.6, s)));
  } else {
    // Rangsiz mahsulot (qora, oq, kumush, grafit) — tusni kayfiyatga qarab tanlash uchun bir nechta yo'nalish
    for (const [name, h, s, why, pref] of [
      ['navy', 218, 0.55, 'chuqur ko\'k — texnologik, ishonchli', null],
      ['sand', 34, 0.4, 'issiq qum/bej — premium, lifestyle', null],
      ['sage', 140, 0.22, 'yumshoq yashil — tabiiy, sokin', null],
      ['coral', 10, 0.65, 'marjon/terrakota — energik, yosh', null],
      ['violet', 268, 0.5, 'binafsha — gaming, zamonaviy', null],
    ]) out.push(finishPalette(name, why, bgFor(h, s, P, pref), h + 15, 0.75)); // aksent — fonning o'z tusi (tone-on-tone, nafis)
  }
  return out;
}

// Palitra asosidagi fon: bir nechta kompozitsion uslub (mahsulot o'rni hisobga olinadi)
function paletteBackground(pal, style, rect) {
  const { bg_top: t, bg_bottom: b, accent: a, dark } = pal;
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2, R = Math.max(rect.w, rect.h);
  const hi = mix(t, dark ? '#FFFFFF' : '#FFFFFF', dark ? 0.18 : 0.6);
  const lo = mix(b, '#000000', dark ? 0.35 : 0.1);
  const base = `<linearGradient id="g" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${t}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const spot = `<radialGradient id="s" cx="${cx / W}" cy="${cy / H}" r="${(R * 0.62) / H}"><stop offset="0" stop-color="${hi}" stop-opacity="${dark ? 0.55 : 0.9}"/><stop offset="1" stop-color="${hi}" stop-opacity="0"/></radialGradient>`;
  const vig = `<radialGradient id="v" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${dark ? 0.35 : 0.06}"/></radialGradient>`;
  let defs = base + spot + vig, body = `<rect width="${W}" height="${H}" fill="url(#g)"/>`;
  if (style === 'diagonal') {
    body += `<path d="M${W * 0.35} -60 L${W + 60} -60 L${W + 60} ${H * 0.55}Z" fill="${a}" fill-opacity="${dark ? 0.16 : 0.12}"/>`
      + `<path d="M-60 ${H * 0.7} L${W * 0.75} ${H + 60} L-60 ${H + 60}Z" fill="${lo}" fill-opacity="0.35"/>`
      + `<path d="M-60 ${H * 0.62} L${W + 60} ${H * 0.30} L${W + 60} ${H * 0.36} L-60 ${H * 0.68}Z" fill="${a}" fill-opacity="${dark ? 0.22 : 0.16}"/>`;
  } else if (style === 'arc') {
    defs += `<linearGradient id="d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset="1" stop-color="${mix(a, t, 0.55)}"/></linearGradient>`;
    body += `<circle cx="${cx}" cy="${cy}" r="${R * 0.5}" fill="url(#d)" fill-opacity="${dark ? 0.35 : 0.85}"/>`
      + `<circle cx="${cx}" cy="${cy}" r="${R * 0.62}" fill="none" stroke="${a}" stroke-opacity="0.25" stroke-width="3"/>`;
  } else if (style === 'podium') {
    const pw = rect.w * 0.95, py = rect.y + rect.h * 0.97, ph = Math.max(70, pw * 0.16), depth = 140;
    defs += `<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(b, '#000000', dark ? 0.25 : 0.06)}"/><stop offset="1" stop-color="${mix(b, '#000000', dark ? 0.45 : 0.14)}"/></linearGradient>`;
    body += `<rect x="${cx - pw / 2}" y="${py}" width="${pw}" height="${depth}" fill="url(#p)"/>`
      + `<ellipse cx="${cx}" cy="${py + depth}" rx="${pw / 2}" ry="${ph / 2}" fill="${mix(b, '#000000', dark ? 0.45 : 0.14)}"/>`
      + `<ellipse cx="${cx}" cy="${py}" rx="${pw / 2}" ry="${ph / 2}" fill="${hi}"/>`;
  } else if (style === 'split') {
    const fy = rect.y + rect.h * 0.88;
    defs += `<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(b, '#000000', dark ? 0.2 : 0.06)}"/><stop offset="1" stop-color="${lo}"/></linearGradient>`;
    body += `<rect y="${fy}" width="${W}" height="${H - fy}" fill="url(#f)"/><rect y="${fy - 2}" width="${W}" height="3" fill="${a}" fill-opacity="0.35"/>`;
  } else if (style === 'waves') {
    for (let i = 0; i < 4; i++) {
      const y0 = H * (0.66 + i * 0.09);
      body += `<path d="M-50 ${y0} C ${W * 0.3} ${y0 - 140}, ${W * 0.7} ${y0 + 120}, ${W + 50} ${y0 - 40} L${W + 50} ${H + 50} L-50 ${H + 50}Z" fill="${i % 2 ? a : lo}" fill-opacity="${0.08 + i * 0.04}"/>`;
    }
  }
  if (style !== 'minimal') body += `<rect width="${W}" height="${H}" fill="url(#s)"/>`;
  body += `<rect width="${W}" height="${H}" fill="url(#v)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
}
const BG_STYLES = ['spotlight', 'diagonal', 'arc', 'podium', 'split', 'waves', 'minimal'];
function normPalette(p) {
  if (!p || typeof p !== 'object') return null;
  const t = hex(p.bg_top, null), b = hex(p.bg_bottom, t);
  if (!t) return null;
  const dark = (lum(t) + lum(b)) / 2 < 0.22;
  const accent = hex(p.accent, dark ? '#FFFFFF' : C.ink);
  const ink = hex(p.ink, dark ? '#FFFFFF' : C.ink);
  return { bg_top: t, bg_bottom: b, accent, ink, dark };
}

// Mahsulot atrofidagi fon bilan mahsulot o'rtasidagi yorug'lik kontrasti (WCAG nisbati)
async function regionContrast(bgPng, rect, prodLum) {
  const x = Math.max(0, Math.round(rect.x - rect.w * 0.08)), y = Math.max(0, Math.round(rect.y - rect.h * 0.08));
  const w = Math.min(W - x, Math.round(rect.w * 1.16)), h = Math.min(H - y, Math.round(rect.h * 1.16));
  const s = await sharp(bgPng).extract({ left: x, top: y, width: Math.max(1, w), height: Math.max(1, h) }).removeAlpha().stats();
  const bl = lumRgb(s.channels.slice(0, 3).map((c) => c.mean));
  return Math.round(ratio(bl, prodLum) * 100) / 100;
}

// Claude yozgan maxsus fon SVG'ini tekshirish: matn, skript, tashqi havola yo'q
function sanitizeSvg(svg) {
  const s = String(svg || '');
  if (s.length > 200000) throw new Error('background_svg juda katta');
  if (!/^\s*<svg[\s>]/i.test(s)) throw new Error('background_svg <svg> bilan boshlanishi kerak');
  if (/<\s*(script|foreignObject|image|text|style)\b|on\w+\s*=|(href|src)\s*=\s*["'](?!#)/i.test(s)) {
    throw new Error("background_svg da <text>, <image>, <script>, <style> va tashqi havolalar mumkin emas (matn alohida beriladi)");
  }
  return s;
}

// Mahsulot qatlami: soya + mahsulot (cutout) — berilgan qutiga sig'dirilgan
async function productLayer(cut, box, { shadow = 'soft', rotate = 0, dark = false, glow = null }) {
  let img = sharp(cut);
  if (rotate) img = img.rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const fitted = await img.resize(Math.round(box.w), Math.round(box.h), { fit: 'inside', kernel: 'lanczos3', withoutEnlargement: false }).sharpen({ sigma: 0.6 }).png().toBuffer();
  const m = await sharp(fitted).metadata();
  const left = Math.round(box.x + (box.w - m.width) / 2), top = Math.round(box.y + (box.h - m.height) / 2);
  const layers = [];
  if (shadow !== 'none') {
    const alpha = await sharp(fitted).extractChannel('alpha').toBuffer();
    if (shadow === 'floor') {
      const ew = Math.round(m.width * 0.8), eh = Math.max(24, Math.round(m.width * 0.09));
      const ell = `<svg xmlns="http://www.w3.org/2000/svg" width="${ew + 120}" height="${eh + 120}"><ellipse cx="${(ew + 120) / 2}" cy="${(eh + 120) / 2}" rx="${ew / 2}" ry="${eh / 2}" fill="#000" fill-opacity="${dark ? 0.55 : 0.28}"/></svg>`;
      layers.push({ input: await sharp(Buffer.from(ell)).blur(18).png().toBuffer(), left: Math.round(left + m.width / 2 - (ew + 120) / 2), top: Math.round(top + m.height - (eh + 120) / 2 - eh * 0.1) });
    }
    // yumshoq tushuvchi soya (mahsulot shakli bo'yicha)
    const sh = await sharp({ create: { width: m.width, height: m.height, channels: 3, background: dark ? '#000000' : '#1A2733' } })
      .joinChannel(await sharp(alpha).linear(dark ? 0.6 : 0.32, 0).toBuffer()).png().toBuffer();
    const pad = 60;
    const blurred = await sharp(sh).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).blur(26).png().toBuffer();
    layers.push({ input: blurred, left: left - pad, top: top - pad + Math.round(m.height * 0.035) });
  }
  if (glow) { // qorong'i fonda mahsulot chetini ajratib turadigan nur
    const pad = 80;
    const a0 = await sharp(fitted).extractChannel('alpha').toColourspace('b-w').png().toBuffer();
    const alpha = await sharp(await sharp(a0).extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#000000' }).png().toBuffer()).blur(34).linear(0.85, 0).toColourspace('b-w').png().toBuffer();
    const am = await sharp(alpha).metadata();
    const g = await sharp({ create: { width: am.width, height: am.height, channels: 3, background: glow } }).joinChannel(alpha).png().toBuffer();
    layers.push({ input: g, left: left - pad, top: top - pad });
  }
  layers.push({ input: fitted, left, top });
  return { layers, rect: { x: left, y: top, w: m.width, h: m.height } };
}

// ── Bezaklar (decor): dvigatel chizadigan vektor obyektlar — 3D shar, halqa, kub, blob, nur... ──
const DECOR_SHAPES = ['sphere', 'ring', 'blob', 'capsule', 'cube', 'circle', 'dots', 'grid', 'streak', 'bokeh', 'arc', 'wave', 'sparkle'];
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function decorSvg(items, defColor) {
  let defs = '', body = '';
  items.forEach((d, i) => {
    const shape = DECOR_SHAPES.includes(d.shape) ? d.shape : 'circle';
    const x = clampN(d.x, -0.3, 1.3, 0.5) * W, y = clampN(d.y, -0.3, 1.3, 0.5) * H, s = clampN(d.size, 0.01, 1.6, 0.15) * W;
    const c1 = hex(d.color, defColor), c2 = hex(d.color2, mix(c1, '#FFFFFF', 0.6)), c3 = mix(c1, '#000000', 0.45);
    const op = clampN(d.opacity, 0.03, 1, 1), rot = clampN(d.rotate, -360, 360, 0);
    const bl = clampN(d.blur, 0, 60, shape === 'bokeh' ? 6 : 0);
    const id = 'd' + i, R = rng((Number(d.seed) || 0) * 7919 + i * 104729 + 17);
    if (bl) defs += `<filter id="f${i}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${bl}"/></filter>`;
    let g = '';
    if (shape === 'sphere') {
      defs += `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5" fx="0.34" fy="0.3"><stop offset="0" stop-color="${c2}"/><stop offset="0.55" stop-color="${c1}"/><stop offset="1" stop-color="${c3}"/></radialGradient>`;
      g = `<circle cx="${x}" cy="${y}" r="${s / 2}" fill="url(#${id})"/>`;
    } else if (shape === 'ring') {
      defs += `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="0.5" stop-color="${c1}"/><stop offset="1" stop-color="${c3}"/></linearGradient>`;
      g = `<circle cx="${x}" cy="${y}" r="${s * 0.41}" fill="none" stroke="url(#${id})" stroke-width="${s * 0.18}"/>`;
    } else if (shape === 'circle') {
      g = `<circle cx="${x}" cy="${y}" r="${s / 2}" fill="${c1}"/>`;
    } else if (shape === 'blob') {
      defs += `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
      const n = 8, pts = Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2, r = (s / 2) * (0.72 + R() * 0.38); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
      const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      let p = `M${mid(pts[n - 1], pts[0]).join(' ')}`;
      for (let k = 0; k < n; k++) p += ` Q${pts[k].join(' ')} ${mid(pts[k], pts[(k + 1) % n]).join(' ')}`;
      g = `<path d="${p}Z" fill="url(#${id})"/>`;
    } else if (shape === 'capsule') {
      defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="0.6" stop-color="${c1}"/><stop offset="1" stop-color="${c3}"/></linearGradient>`;
      const h = s * 0.36;
      g = `<rect x="${x - s / 2}" y="${y - h / 2}" width="${s}" height="${h}" rx="${h / 2}" fill="url(#${id})"/>`;
    } else if (shape === 'cube') {
      const a = s / 2, b = a * 0.58;
      g = `<path d="M${x} ${y - a} L${x + a} ${y - a + b} L${x} ${y - a + 2 * b} L${x - a} ${y - a + b}Z" fill="${c2}"/>`
        + `<path d="M${x - a} ${y - a + b} L${x} ${y - a + 2 * b} L${x} ${y + a} L${x - a} ${y + a - b}Z" fill="${c1}"/>`
        + `<path d="M${x + a} ${y - a + b} L${x} ${y - a + 2 * b} L${x} ${y + a} L${x + a} ${y + a - b}Z" fill="${c3}"/>`;
    } else if (shape === 'dots') {
      const st = s / 8, r = Math.max(2, s * 0.018);
      for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) g += `<circle cx="${x - s / 2 + a * st}" cy="${y - s / 2 + b * st}" r="${r}" fill="${c1}"/>`;
    } else if (shape === 'grid') {
      const st = s / 8;
      for (let a = 0; a <= 8; a++) g += `<line x1="${x - s / 2 + a * st}" y1="${y - s / 2}" x2="${x - s / 2 + a * st}" y2="${y + s / 2}" stroke="${c1}" stroke-width="2"/><line x1="${x - s / 2}" y1="${y - s / 2 + a * st}" x2="${x + s / 2}" y2="${y - s / 2 + a * st}" stroke="${c1}" stroke-width="2"/>`;
    } else if (shape === 'streak') {
      defs += `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c2}" stop-opacity="0"/><stop offset="0.5" stop-color="${c2}"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></linearGradient>`;
      g = `<ellipse cx="${x}" cy="${y}" rx="${s / 2}" ry="${Math.max(2, s * 0.014)}" fill="url(#${id})"/>`;
    } else if (shape === 'bokeh') {
      for (let k = 0; k < 9; k++) { const a = R() * Math.PI * 2, rr = R() * s / 2; g += `<circle cx="${x + Math.cos(a) * rr}" cy="${y + Math.sin(a) * rr}" r="${s * (0.03 + R() * 0.09)}" fill="${c2}" fill-opacity="${(0.3 + R() * 0.5).toFixed(2)}"/>`; }
    } else if (shape === 'arc') {
      const r = s / 2, a0 = (200 * Math.PI) / 180, a1 = (340 * Math.PI) / 180;
      g = `<path d="M${x + r * Math.cos(a0)} ${y + r * Math.sin(a0)} A${r} ${r} 0 0 1 ${x + r * Math.cos(a1)} ${y + r * Math.sin(a1)}" fill="none" stroke="${c1}" stroke-width="${Math.max(4, s * 0.04)}" stroke-linecap="round"/>`;
    } else if (shape === 'wave') {
      let p = `M${x - s / 2} ${y}`;
      for (let k = 1; k <= 48; k++) p += ` L${x - s / 2 + (s * k) / 48} ${y + Math.sin((k / 48) * Math.PI * 4) * s * 0.06}`;
      g = `<path d="${p}" fill="none" stroke="${c1}" stroke-width="${Math.max(3, s * 0.015)}" stroke-linecap="round"/>`;
    } else if (shape === 'sparkle') {
      const r = s / 2, q = r * 0.16;
      g = `<path d="M${x} ${y - r} Q${x + q} ${y - q} ${x + r} ${y} Q${x + q} ${y + q} ${x} ${y + r} Q${x - q} ${y + q} ${x - r} ${y} Q${x - q} ${y - q} ${x} ${y - r}Z" fill="${c2}"/>`;
    }
    body += `<g opacity="${op}" transform="rotate(${rot} ${x} ${y})"${bl ? ` filter="url(#f${i})"` : ''}>${g}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
}

// ── Rekvizitlar (props): internetdagi REAL obyekt rasmlari (barg, muz, suv sachrashi, o'yin elementlari...) ──
async function propLayers(props) {
  const out = [];
  for (const p of props) {
    if (!p?.src) continue;
    const src0 = p.cutout === false ? await loadImage(String(p.src)) : await cutout(String(p.src));
    let img = sharp(await sharp(src0).ensureAlpha().resize({ width: Math.round(clampN(p.w, 0.03, 1.6, 0.25) * W) }).png().toBuffer());
    if (p.flip) img = img.flop();
    const rot = clampN(p.rotate, -180, 180, 0);
    if (rot) img = img.rotate(rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
    let b = await img.png().toBuffer();
    const bl = clampN(p.blur, 0, 40, 0);
    if (bl >= 0.3) b = await sharp(b).blur(bl).png().toBuffer();
    const op = clampN(p.opacity, 0.05, 1, 1);
    if (op < 1) b = await sharp(b).ensureAlpha().linear([1, 1, 1, op], [0, 0, 0, 0]).png().toBuffer();
    const m = await sharp(b).metadata();
    out.push({ input: b, left: Math.round(clampN(p.x, -0.3, 1.3, 0.5) * W - m.width / 2), top: Math.round(clampN(p.y, -0.3, 1.3, 0.5) * H - m.height / 2), _layer: p.layer === 'front' ? 'front' : 'back' });
  }
  return out;
}

// ── Fon sifatida real foto (sahna: stol, o'yin xonasi, tabiat...) — xiralashtirilgan, tus berilgan ──
async function photoBackground(bi) {
  let img = sharp(await loadImage(String(bi.src))).resize(W, H, { fit: 'cover', position: sharp.strategy.attention });
  const bl = clampN(bi.blur, 0, 60, 10);
  if (bl >= 0.3) img = img.blur(bl);
  img = img.modulate({ brightness: 1 - clampN(bi.darken, -0.7, 0.8, 0), saturation: clampN(bi.saturation, 0, 2, 1) });
  let buf = await img.flatten({ background: '#000000' }).png().toBuffer();
  if (bi.tint) buf = await sharp(buf).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${hex(bi.tint, '#000000')}" fill-opacity="${clampN(bi.tint_opacity, 0, 1, 0.35)}"/></svg>`) }]).png().toBuffer();
  return buf;
}

async function regionLum(buf, x, y, w, h) {
  x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
  w = Math.max(1, Math.min(W - x, Math.round(w))); h = Math.max(1, Math.min(H - y, Math.round(h)));
  const s = await sharp(buf).extract({ left: x, top: y, width: w, height: h }).removeAlpha().stats();
  return lumRgb(s.channels.slice(0, 3).map((c) => c.mean));
}

// Xususiyat kartochkasi (infografika qatori): nuqta + matn, yumaloq fon
async function featureCard(label, { bg, fg, dot, size = 32, font, maxW }) {
  const t = await text(span(label, { color: fg, weight: 600 }), { size, width: maxW - 90, font });
  const w = Math.min(maxW, t.w + 92), h = Math.max(t.h + 30, size + 34);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="20" fill="${bg}"/><circle cx="36" cy="${h / 2}" r="9" fill="${dot}"/></svg>`;
  const buf = await sharp(Buffer.from(svg)).composite([{ input: t.buf, left: 62, top: Math.round((h - t.h) / 2) }]).png().toBuffer();
  return { buf, w, h };
}

// ══ REKLAMA / SAHNA RASMI ════════════════════════════════════════
// Qatlamlar: fon (palitra | foto | SVG) → orqa bezak/rekvizit → mahsulot (soya, nur) → oldi bezak/rekvizit → matn.
const LAYOUTS = ['center', 'left', 'bottom', 'side', 'none'];
async function renderHero(spec) {
  const pal = normPalette(spec.palette);
  const theme = pal ? 'palette' : spec.background_image ? 'photo' : ['light', 'brand', 'dark', 'gaming'].includes(spec.theme) ? spec.theme : 'light';
  let accent = pal ? pal.accent : hex(spec.accent, C.accent);
  const font = FONTS[spec.font] ? spec.font : 'onest';
  const bodyFont = FONTS[spec.font_body] ? spec.font_body : font === 'bebas' || font === 'unbounded' || font === 'playfair' ? 'manrope' : font;
  const rgba = (h, a) => `rgba(${toRgb(h).join(',')},${a})`;
  const headline = String(spec.headline || '').trim().slice(0, 60);
  const subline = String(spec.subline || '').trim().slice(0, 90);
  const badges = (Array.isArray(spec.badges) ? spec.badges : []).slice(0, 4).map((b) => String(b).slice(0, 24)).filter(Boolean);
  const features = (Array.isArray(spec.features) ? spec.features : []).slice(0, 5).map((b) => String(b).slice(0, 60)).filter(Boolean);
  const hasText = headline || subline || badges.length || features.length;
  let layout = LAYOUTS.includes(spec.layout) ? spec.layout : 'center';
  if (!hasText) layout = 'none';
  const align = layout === 'left' || layout === 'side' ? 'left' : 'centre';
  const M = 88;
  let textW = layout === 'side' ? Math.round(W * 0.45) - M : W - M * 2;
  const tagH = spec.corner_tag ? 72 : 0;

  // 1) Matn — avval o'lchash uchun (rang keyin fon yorug'ligiga qarab aniqlanadi)
  const buildText = async (ink, acc, dark) => {
    const blocks = [];
    if (headline) {
      let size = clampN(spec.headline_size, 44, 150, layout === 'side' ? 80 : 96), t;
      const hl = font === 'bebas' ? headline.toUpperCase() : headline;
      for (;;) {
        t = await text(span(hl, { color: hex(spec.headline_color, ink), weight: font === 'bebas' ? 400 : 800, ls: font === 'bebas' ? 0 : -1024 }), { size, width: textW, align, spacing: -Math.round(size * 0.12), font });
        if (t.h <= size * 2.7 || size <= 48) break;
        size -= 6;
      }
      blocks.push({ ...t, gap: 18 });
    }
    if (subline) blocks.push({ ...(await text(span(subline, { color: acc, weight: 600 }), { size: clampN(spec.subline_size, 26, 64, layout === 'side' ? 36 : 42), width: textW, align, font: bodyFont })), gap: 26 });
    if (badges.length) {
      const st = { bg: dark ? 'rgba(255,255,255,0.14)' : rgba(ink, 0.07), fg: ink, border: dark ? 'rgba(255,255,255,0.32)' : rgba(ink, 0.2) };
      const ps = await Promise.all(badges.map((b) => pill(b, { ...st, size: 28 })));
      blocks.push({ row: ps, w: ps.reduce((a, p) => a + p.w, 0) + 14 * (ps.length - 1), h: Math.max(...ps.map((p) => p.h)), gap: 22 });
    }
    for (const f of features) {
      const c = await featureCard(f, { bg: dark ? 'rgba(255,255,255,0.12)' : rgba('#FFFFFF', 0.78), fg: ink, dot: acc, size: 34, font: bodyFont, maxW: textW });
      blocks.push({ ...c, gap: 14 });
    }
    return blocks;
  };
  let blocks = hasText ? await buildText('#000000', '#000000', false) : [];
  const measure = () => blocks.reduce((a, b) => a + b.h + b.gap, 0) - (blocks.at(-1)?.gap || 0);
  let blockH = measure();

  // 2) Joylashuv
  const scale = clampN(spec.product_scale, 0.3, 1.2, 0.9);
  let prodBox, textTop;
  if (layout === 'none') { textTop = 0; prodBox = { x: M, y: M + tagH, w: W - 2 * M, h: H - 2 * M - tagH }; }
  else if (layout === 'bottom') { textTop = H - 96 - blockH; prodBox = { x: M, y: 96 + tagH, w: W - 2 * M, h: textTop - 50 - 96 - tagH }; }
  else if (layout === 'side') {
    // eniga keng mahsulot tor ustunga sig'maydi — matn tepada qolib, mahsulot pastga tushadi
    const ar = await sharp(await (spec.cutout === false ? loadImage(spec.product_image) : cutout(spec.product_image))).metadata().then((m) => m.width / m.height);
    if (ar > 1.15) { layout = 'left'; textW = W - M * 2; blocks = await buildText('#000000', '#000000', false); blockH = measure(); textTop = 96 + tagH; const top = textTop + blockH + 50; prodBox = { x: M - 20, y: top, w: W - 2 * M + 40, h: H - 70 - top }; }
    else { textTop = Math.max(110 + tagH, (H - blockH) / 2); prodBox = { x: W * 0.47, y: 110, w: W * 0.53 - 40, h: H - 220 }; }
  }
  else { textTop = 96 + tagH; const top = textTop + blockH + 50; prodBox = { x: M - 20, y: top, w: W - 2 * M + 40, h: H - 70 - top }; }
  const bw = prodBox.w * scale, bh = prodBox.h * scale;
  prodBox = { x: prodBox.x + (prodBox.w - bw) / 2 + clampN(spec.product_offset_x, -500, 500, 0), y: prodBox.y + (prodBox.h - bh) / 2 + clampN(spec.product_offset_y, -500, 500, 0), w: bw, h: bh };

  // 3) Mahsulot(lar)
  const srcs = [spec.product_image, ...(Array.isArray(spec.extra_images) ? spec.extra_images.slice(0, 3) : [])].filter(Boolean);
  if (!srcs.length) throw new Error('product_image kerak');
  const cuts = await Promise.all(srcs.map((s) => (spec.cutout === false ? loadImage(s) : cutout(s))));
  const mainBox = cuts.length > 1 ? { ...prodBox, w: prodBox.w * 0.74 } : prodBox;
  let dark = pal ? pal.dark : theme === 'photo' ? false : theme !== 'light';
  const layerOpts = { shadow: spec.shadow || 'soft', rotate: clampN(spec.rotate, -30, 30, 0) };
  let main = await productLayer(cuts[0], mainBox, { ...layerOpts, dark });

  // 4) Fon
  const bgStyle = BG_STYLES.includes(spec.bg_style) ? spec.bg_style : 'spotlight';
  let bg;
  if (spec.background_image?.src) bg = await photoBackground(spec.background_image);
  else {
    const bgSvg = spec.background_svg ? sanitizeSvg(spec.background_svg) : pal ? paletteBackground(pal, bgStyle, main.rect)
      : background(theme, accent, { cx: (main.rect.x + main.rect.w / 2) / W, cy: (main.rect.y + main.rect.h / 2) / H, r: 0.5 });
    bg = await sharp(Buffer.from(bgSvg)).resize(W, H, { fit: 'cover' }).png().toBuffer();
  }
  const decor = (Array.isArray(spec.decor) ? spec.decor : []).slice(0, 30);
  const props = await propLayers((Array.isArray(spec.props) ? spec.props : []).slice(0, 10));
  const decorBuf = async (layer) => { const it = decor.filter((d) => (d.layer === 'front' ? 'front' : 'back') === layer); return it.length ? sharp(Buffer.from(decorSvg(it, accent))).png().toBuffer() : null; };
  const back = [await decorBuf('back'), ...props.filter((p) => p._layer === 'back')].filter(Boolean).map((x) => (Buffer.isBuffer(x) ? { input: x, left: 0, top: 0 } : x));
  let base = back.length ? await sharp(bg).composite(await clipLayers(back)).png().toBuffer() : bg;

  // 5) Fon yorug'ligi → matn rangi va mahsulot kontrasti
  const textLum = hasText ? await regionLum(base, align === 'left' ? M : (W - textW) / 2, textTop, textW, Math.max(60, blockH)) : 0.5;
  const pc = await productColors(cuts[0]);
  const contrast = Math.round(ratio(await regionLum(base, main.rect.x - main.rect.w * 0.08, main.rect.y - main.rect.h * 0.08, main.rect.w * 1.16, main.rect.h * 1.16), pc.luminance) * 100) / 100;
  if (!pal) dark = textLum < 0.2;
  const tDark = textLum < 0.2;
  const ink = hex(spec.ink, pal && !spec.background_image && !spec.decor?.length ? pal.ink : tDark ? '#FFFFFF' : '#14181F');
  if (!pal && !spec.accent) accent = tDark ? '#FFFFFF' : '#14181F';
  const glow0 = spec.glow === false ? null : spec.glow_color ? hex(spec.glow_color, accent) : spec.glow === true ? mix(accent, '#FFFFFF', 0.4) : theme === 'dark' || theme === 'gaming' || theme === 'brand' ? accent : null;
  let autoGlow = false;
  if (glow0 || (contrast < 1.8 && spec.glow !== false && dark)) {
    autoGlow = !glow0;
    main = await productLayer(cuts[0], mainBox, { ...layerOpts, dark, glow: glow0 || mix(accent, '#FFFFFF', 0.5) });
  }
  const prodLayers = [...main.layers];
  for (let i = 1; i < cuts.length; i++) {
    const ex = await productLayer(cuts[i], { x: prodBox.x + prodBox.w * 0.56, y: prodBox.y + prodBox.h * (0.34 + 0.16 * (i - 1)), w: prodBox.w * 0.44, h: prodBox.h * 0.52 }, { shadow: 'soft', dark });
    prodLayers.push(...ex.layers);
  }

  // 6) Matn (yakuniy rangda) + o'qilishi uchun yumshoq parda (foto/bezakli fonda)
  const textComps = [];
  if (hasText) {
    const acc = hex(spec.subline_color, ratio(lum(accent), textLum) >= 3 ? accent : ink);
    blocks = await buildText(ink, acc, tDark);
    const busy = spec.background_image || decor.length || props.length;
    if (spec.scrim === true || (spec.scrim !== false && busy)) {
      const c = tDark ? '#000000' : '#FFFFFF', o = tDark ? 0.5 : 0.65;
      const sv = layout === 'bottom'
        ? `<linearGradient id="s" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient><rect y="${textTop - 140}" width="${W}" height="${H - textTop + 140}" fill="url(#s)"/>`
        : layout === 'side'
          ? `<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient><rect width="${W * 0.62}" height="${H}" fill="url(#s)"/>`
          : `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient><rect width="${W}" height="${textTop + blockH + 160}" fill="url(#s)"/>`;
      textComps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${sv.split('</linearGradient>')[0]}</linearGradient></defs>${sv.split('</linearGradient>')[1]}</svg>`), left: 0, top: 0 });
    }
    let ty = textTop;
    const x0 = align === 'left' ? M : null;
    for (const b of blocks) {
      if (b.row) { let bx = x0 ?? Math.round((W - b.w) / 2); for (const p of b.row) { textComps.push({ input: p.buf, left: bx, top: Math.round(ty) }); bx += p.w + 14; } }
      else textComps.push({ input: b.buf, left: x0 ?? Math.round((W - b.w) / 2), top: Math.round(ty) });
      ty += b.h + b.gap;
    }
  }
  if (spec.corner_tag) {
    const tagBg = hex(spec.corner_tag_color, accent);
    const p = await pill(String(spec.corner_tag).slice(0, 20), { bg: tagBg, fg: lum(tagBg) > 0.4 ? '#111111' : '#FFFFFF', size: 28 });
    textComps.push({ input: p.buf, left: W - M - p.w, top: 82 });
  }

  const front = [await decorBuf('front'), ...props.filter((p) => p._layer === 'front')].filter(Boolean).map((x) => (Buffer.isBuffer(x) ? { input: x, left: 0, top: 0 } : x));
  const all = [...prodLayers, ...front, ...textComps].map((c) => ({ input: c.input, left: Math.round(c.left), top: Math.round(c.top) }));
  const buf = await sharp(base).composite(await clipLayers(all)).flatten({ background: '#FFFFFF' }).png().toBuffer();
  const info = {
    theme, layout, font, bg_style: pal && !spec.background_image ? bgStyle : null, accent, contrast, autoGlow,
    decor: decor.length, props: props.length, background_image: !!spec.background_image,
    product: { luminance: pc.luminance, tone: pc.tone, key: pc.key?.hex || null },
    warning: contrast < 1.8 ? `Mahsulot fon bilan qo'shilib ketyapti (kontrast ${contrast}, kerak ≥ 2). Fonni ${pc.tone === 'light' ? "to'qroq" : pc.tone === 'dark' ? 'ochroq' : "to'qroq yoki ochroq"} qil, darken/tint yoki glow ishlat.` : null,
  };
  return { buf, info };
}

// pd_palette: mahsulot ranglari + mosh palitralar + har birining kichik namunasi (ko'rib tanlash uchun)
async function paletteStudy(src) {
  const cut = await cutout(src);
  const pc = await productColors(cut);
  const pals = suggestPalettes(pc);
  const tw = 300, th = 400, gap = 12;
  const tiles = [];
  for (const [i, p] of pals.entries()) {
    const box = { x: W * 0.14, y: H * 0.2, w: W * 0.72, h: H * 0.64 };
    const pl = await productLayer(cut, box, { shadow: 'soft', dark: p.dark });
    const bgSvg = paletteBackground(p, ['spotlight', 'arc', 'diagonal', 'podium', 'split'][i % 5], pl.rect);
    const bg = await sharp(Buffer.from(bgSvg)).png().toBuffer();
    const full = await sharp(bg).composite(await clipLayers(pl.layers)).flatten({ background: '#FFFFFF' }).png().toBuffer();
    const label = await text(span(`${i + 1}. ${p.name}`, { color: p.ink, weight: 700 }), { size: 64, width: 1100 });
    const labeled = await sharp(full).composite(await clipLayers([{ input: label.buf, left: 48, top: 40 }])).png().toBuffer();
    tiles.push(await sharp(labeled).resize(tw, th).png().toBuffer());
  }
  const sheet = await sharp({ create: { width: tiles.length * tw + (tiles.length + 1) * gap, height: th + gap * 2, channels: 3, background: '#C9D1DB' } })
    .composite(tiles.map((t, i) => ({ input: t, left: gap + i * (tw + gap), top: gap }))).jpeg({ quality: 82 }).toBuffer();
  return { product: pc, palettes: pals, sheet };
}

// Kanvasdan chiqib ketgan qatlamlarni kesish (sharp chegaradan tashqari qismni qabul qilmaydi)
async function clipLayers(layers) {
  const out = [];
  for (const l of layers) {
    const m = await sharp(l.input).metadata();
    const x0 = Math.max(0, l.left), y0 = Math.max(0, l.top);
    const x1 = Math.min(W, l.left + m.width), y1 = Math.min(H, l.top + m.height);
    if (x1 <= x0 || y1 <= y0) continue;
    if (x0 === l.left && y0 === l.top && x1 - x0 === m.width && y1 - y0 === m.height) { out.push(l); continue; }
    const input = await sharp(l.input).extract({ left: x0 - l.left, top: y0 - l.top, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
    out.push({ input, left: x0, top: y0 });
  }
  return out;
}

// ══ 2–4-RASM: asl surat, toza ko'rinishda ══════════════════════════
async function renderClean(src, { mode = 'white', scale = 0.84, shadow = 'soft', tint } = {}) {
  if (mode === 'keep' || mode === 'cover') {
    const buf = await loadImage(src);
    if (mode === 'cover') return sharp(buf).resize(W, H, { fit: 'cover', position: sharp.strategy.attention, kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).flatten({ background: '#FFFFFF' }).png().toBuffer();
    // keep: rasm to'liq ko'rinadi, bo'sh joy o'zining xira kengaytmasi bilan to'ldiriladi
    const fg = await sharp(buf).resize(W, H, { fit: 'inside', kernel: 'lanczos3' }).sharpen({ sigma: 0.6 }).png().toBuffer();
    const fm = await sharp(fg).metadata();
    const bgb = await sharp(buf).resize(W, H, { fit: 'cover' }).blur(40).modulate({ brightness: 1.05, saturation: 0.8 }).png().toBuffer();
    return sharp(bgb).composite([{ input: fg, left: Math.round((W - fm.width) / 2), top: Math.round((H - fm.height) / 2) }]).flatten({ background: '#FFFFFF' }).png().toBuffer();
  }
  const cut = await cutout(src);
  const s = clampN(scale, 0.5, 0.95, 0.84);
  const box = { x: (W - W * s) / 2, y: (H - H * s) / 2, w: W * s, h: H * s };
  const p = await productLayer(cut, box, { shadow });
  // tint — mahsulot/hero palitrasidagi juda och tus (4 rasm bir oila bo'lib ko'rinsin)
  const th = mode === 'tint' ? rgbToHsl(toRgb(hex(tint, C.soft))) : null;
  const tc = th ? hslToHex(th[0], Math.min(th[1], 0.45), 0.94) : null; // har doim juda och tus (to'q palitradan ham)
  const top = tc || (mode === 'light' ? C.soft : '#FFFFFF');
  const bot = tc ? mix(tc, '#000000', 0.07) : mode === 'light' ? '#E3E9F1' : '#F3F5F9';
  const bg = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/></svg>`)).png().toBuffer();
  return sharp(bg).composite(await clipLayers(p.layers)).flatten({ background: '#FFFFFF' }).png().toBuffer();
}

// ── Saqlash va ko'rib chiqish ──
async function saveVariant(buf, dir, n) {
  await sharp(buf).png({ compressionLevel: 9, adaptiveFiltering: true }).toFile(path.join(dir, `${n}.png`));
  await sharp(buf).webp({ quality: 84, effort: 6, smartSubsample: true }).toFile(path.join(dir, `${n}.webp`));
  return { png: fs.statSync(path.join(dir, `${n}.png`)).size, webp: fs.statSync(path.join(dir, `${n}.webp`)).size };
}
// 4 ta rasm yonma-yon (modelga ko'rib baholash uchun)
async function contactSheet(bufs, cw = 360) {
  const ch = Math.round(cw * H / W), gap = 14, cols = Math.min(4, bufs.length), rows = Math.ceil(bufs.length / cols);
  const parts = await Promise.all(bufs.map((b) => sharp(b).resize(cw, ch).png().toBuffer()));
  return sharp({ create: { width: cols * cw + (cols + 1) * gap, height: rows * ch + (rows + 1) * gap, channels: 3, background: '#C9D1DB' } })
    .composite(parts.map((p, i) => ({ input: p, left: gap + (i % cols) * (cw + gap), top: gap + Math.floor(i / cols) * (ch + gap) }))).jpeg({ quality: 82 }).toBuffer();
}
// Modelga ko'rsatish uchun kichraytirilgan JPEG
async function previewJpeg(buf, max = 1024, checker = false) {
  let img = sharp(buf).resize(max, max, { fit: 'inside', withoutEnlargement: true });
  if (checker) img = img.flatten({ background: '#B8C2CE' }); // shaffof joylar ko'rinsin
  return img.flatten({ background: '#FFFFFF' }).jpeg({ quality: 82 }).toBuffer();
}

// HTML sahifadagi rasmlar (internetdan asl foto topish uchun)
async function pageImages(url) {
  const { buf, finalUrl } = await safeFetch(url, { accept: 'html', max: 5e6 });
  const html = buf.toString('utf8');
  const found = new Map();
  const add = (u, why) => { try { const a = new URL(u.replace(/&amp;/g, '&'), finalUrl).href; if (/^https?:/.test(a) && !/\.svg(\?|$)|sprite|icon|logo|favicon|pixel|1x1/i.test(a) && !found.has(a)) found.set(a, why); } catch {} };
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*content=["']([^"']+)/gi)) add(m[1], 'og');
  for (const m of html.matchAll(/<img[^>]+?(?:data-src|data-original|src)=["']([^"']+)["']/gi)) add(m[1], 'img');
  for (const m of html.matchAll(/["'](https?:\/\/[^"'\s]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s]*)?)["']/gi)) add(m[1], 'url');
  const title = (html.match(/<title[^>]*>([^<]{0,200})/i) || [])[1] || '';
  return { page: finalUrl, title: title.trim(), images: [...found].slice(0, 60).map(([u, why]) => ({ url: u, from: why })) };
}

module.exports = { W, H, C, FONTS, DECOR_SHAPES, LAYOUTS, REFS, loadImage, cutout, inspect, renderHero, renderClean, paletteStudy, BG_STYLES, saveVariant, contactSheet, previewJpeg, pageImages, draftFile, DESIGNS, sha };
