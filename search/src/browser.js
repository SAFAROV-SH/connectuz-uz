import { chromium } from 'playwright-core';
import { mkdirSync, existsSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, SOURCES } from './config.js';
import { createSemaphore } from './util.js';

// Captcha cookie'lari diskda saqlanadi. Ilova qayta ishga tushganda Uzum
// captcha'ni boshidan o'tkazadi (~10 s) — saqlangan cookie'lar bilan bu
// bosqich butunlay tushib qoladi.
const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');
const statePath = (source) => path.join(STATE_DIR, `${source}.json`);
const freshState = (source) => {
  try {
    const f = statePath(source);
    return existsSync(f) && Date.now() - statSync(f).mtimeMs < CONFIG.stateTtlMs ? f : null;
  } catch { return null; }
};

/**
 * Bitta chromium instansiyasi butun ilova uchun.
 *
 * MUHIM: Uzum (Yandex SmartCaptcha) headless brauzerni aniqlab, "Верификация"
 * sahifasida ushlab qoladi. Shuning uchun headful rejim + xvfb ishlatiladi.
 * Kontekst qayta ishlatiladi — captcha cookie'lari saqlanib, keyingi
 * qidiruvlar ~10 soniya tez bo'ladi.
 */

let browser = null;
let launching = null;
let idleTimer = null;
const contexts = new Map();       // source -> BrowserContext

export const pageSlot = createSemaphore(CONFIG.maxPagesParallel);

function touchIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => closeBrowser('idle'), CONFIG.browserIdleMs);
  idleTimer.unref?.();
}

export async function getBrowser() {
  if (browser?.isConnected()) { touchIdle(); return browser; }
  if (launching) return launching;

  launching = (async () => {
    const b = await chromium.launch({
      channel: 'chromium',
      headless: CONFIG.headless,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-features=IsolateOrigins,site-per-process',
        '--mute-audio',
        '--window-size=1440,900',
        ...(CONFIG.httpProxy ? [`--proxy-server=${CONFIG.httpProxy}`] : []),
      ],
    });
    b.on('disconnected', () => { browser = null; contexts.clear(); });
    browser = b;
    touchIdle();
    return b;
  })();

  try { return await launching; }
  finally { launching = null; }
}

/** Manba uchun (captcha cookie'lari saqlanadigan) doimiy kontekst. */
export async function getContext(source) {
  const existing = contexts.get(source);
  if (existing) {
    try { existing.pages(); touchIdle(); return existing; }
    catch { contexts.delete(source); }
  }
  const b = await getBrowser();
  const saved = freshState(source);
  const ctx = await b.newContext({
    ...(saved ? { storageState: saved } : {}),
    userAgent: CONFIG.userAgent,
    locale: 'uz-UZ',
    timezoneId: 'Asia/Tashkent',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    extraHTTPHeaders: { 'Accept-Language': 'uz-UZ,uz;q=0.9,ru;q=0.8,en;q=0.7' },
  });

  // Avtomatlashtirish izlarini yashirish
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'languages', { get: () => ['uz-UZ', 'uz', 'ru', 'en'] });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    window.chrome = { runtime: {}, loadTimes: () => {}, csi: () => {} };
    const q = window.navigator.permissions?.query;
    if (q) window.navigator.permissions.query = (p) =>
      p.name === 'notifications' ? Promise.resolve({ state: Notification.permission }) : q(p);
  });

  // Trafikni tejash: shrift/media, va CONFIG.blockImages ro'yxatidagi manbalarda
  // rasmlar ham bloklanadi. Rasm MANZILLARI GraphQL/HTML ichida qoladi —
  // faqat fayllar yuklab olinmaydi, shuning uchun kartalar to'liq chiqadi.
  const skipImages = CONFIG.blockImages.includes(source);
  await ctx.route('**/*', (route) => {
    const t = route.request().resourceType();
    if (t === 'font' || t === 'media' || (skipImages && t === 'image')) return route.abort();
    return route.continue();
  });

  contexts.set(source, ctx);
  touchIdle();
  return ctx;
}

/** Kontekstni tashlab yuborish (captcha qayta chiqsa yoki xato bo'lsa). */
export async function resetContext(source) {
  const ctx = contexts.get(source);
  contexts.delete(source);
  try { await ctx?.close(); } catch {}
  // Saqlangan cookie'lar eskirgan bo'lishi mumkin — ular bilan qayta urinmaymiz
  try { rmSync(statePath(source), { force: true }); } catch {}
}

/** Muvaffaqiyatli qidiruvdan keyin cookie'larni saqlaydi (qayta ishga tushirish uchun). */
export async function saveState(source) {
  const ctx = contexts.get(source);
  if (!ctx) return;
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    await ctx.storageState({ path: statePath(source) });
  } catch (e) { console.warn(`[browser] ${source} holatini saqlab bo'lmadi: ${e.message}`); }
}

export async function closeBrowser(reason = 'manual') {
  clearTimeout(idleTimer);
  const b = browser;
  browser = null; contexts.clear();
  if (b) { try { await b.close(); } catch {} console.log(`[browser] yopildi (${reason})`); }
}

/** Sahifa ochib, ish bajarib, doim yopadi. */
export async function withPage(source, fn) {
  return pageSlot(async () => {
    const ctx = await getContext(source);
    const page = await ctx.newPage();
    page.setDefaultTimeout(CONFIG.navTimeout);
    page.setDefaultNavigationTimeout(CONFIG.navTimeout);
    try { return await fn(page); }
    finally { try { await page.close(); } catch {} }
  });
}

export function browserStatus() {
  return {
    connected: !!browser?.isConnected(), contexts: [...contexts.keys()], headless: CONFIG.headless,
    savedState: Object.keys(SOURCES).filter((s) => freshState(s)),
  };
}
