// YouTube — Data API v3 + Analytics API v2 (Google OAuth). FAQAT O'QISH.
//
// Kanal egasi sahifadagi "YouTube'ni ulash" tugmasi orqali BIR MARTA ruxsat beradi
// (scope: youtube.readonly + yt-analytics.readonly — yozish huquqi umuman so'ralmaydi).
// refresh_token data/youtube.json da (600) turadi, access_token o'zi yangilanadi.
const fs = require('fs');
const path = require('path');
require('./db'); // .env

const FILE = path.resolve(__dirname, '..', 'data', 'youtube.json');
const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
const cfg = () => ({ id: process.env.YT_CLIENT_ID, secret: process.env.YT_CLIENT_SECRET, redirect: process.env.YT_REDIRECT_URI });

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; } };
function save(o) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(o, null, 2), { mode: 0o600 });
  fs.renameSync(FILE + '.tmp', FILE);
}

// ── OAuth ──
function authUrl(state) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: cfg().id, redirect_uri: cfg().redirect, response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'true', state,
  });
  return u.href;
}

async function tokenRequest(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg().id, client_secret: cfg().secret, ...params }),
  });
  const j = await r.json();
  if (j.error) throw new Error(`Google OAuth: ${j.error}${j.error_description ? ' — ' + j.error_description : ''}`);
  return j;
}

async function handleCallback(code) {
  const t = await tokenRequest({ code, redirect_uri: cfg().redirect, grant_type: 'authorization_code' });
  if (!t.refresh_token) throw new Error("Google refresh_token bermadi — ruxsatni qayta bering (myaccount.google.com → Xavfsizlik → Uchinchi tomon ilovalari'dan olib tashlab)");
  const state = { refresh_token: t.refresh_token, access_token: t.access_token, expires_at: Date.now() + (t.expires_in - 60) * 1000, scope: t.scope, connectedAt: new Date().toISOString() };
  save(state);
  const ch = await data('channels', { part: 'snippet,statistics', mine: 'true' });
  const c = ch.items?.[0];
  if (!c) { fs.rmSync(FILE, { force: true }); throw new Error("Bu Google hisobida YouTube kanal topilmadi — kanal egasi hisobi bilan kiring"); }
  save({ ...load(), channel: { id: c.id, title: c.snippet.title, customUrl: c.snippet.customUrl || null } });
  return c;
}

async function accessToken() {
  const s = load();
  if (!s?.refresh_token) throw new Error("YouTube ulanmagan — sahifadagi \"▶ YouTube'ni ulash\" tugmasi orqali kanal egasi ruxsat berishi kerak");
  if (s.access_token && s.expires_at > Date.now()) return s.access_token;
  const t = await tokenRequest({ refresh_token: s.refresh_token, grant_type: 'refresh_token' });
  save({ ...s, access_token: t.access_token, expires_at: Date.now() + (t.expires_in - 60) * 1000 });
  return t.access_token;
}

function status() {
  const s = load();
  return s?.refresh_token ? { connected: true, channel: s.channel || null, connectedAt: s.connectedAt } : { connected: false, configured: !!cfg().id };
}
function disconnect() {
  const s = load();
  if (s?.refresh_token) fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(s.refresh_token)}`, { method: 'POST' }).catch(() => {});
  fs.rmSync(FILE, { force: true });
}

// ── API GET ──
async function api(url, params) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params || {})) if (v != null && v !== '') u.searchParams.set(k, String(v));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(u, { headers: { Authorization: `Bearer ${await accessToken()}` }, signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (j.error) throw new Error(`YouTube API (${j.error.code || r.status}): ${j.error.message || j.error}`);
    return j;
  } catch (e) {
    throw e.name === 'AbortError' ? new Error('YouTube API javob bermadi (30 s)') : e;
  } finally { clearTimeout(timer); }
}
const DATA_RESOURCES = ['channels', 'videos', 'playlistItems', 'playlists', 'search', 'commentThreads', 'comments', 'activities', 'videoCategories', 'i18nRegions'];
function data(resource, params) {
  if (!DATA_RESOURCES.includes(resource)) throw new Error(`resource: ${DATA_RESOURCES.join(' | ')}`);
  return api(`https://www.googleapis.com/youtube/v3/${resource}`, params);
}
// Analytics report → [{ustun: qiymat}]
async function report({ from, to, metrics, dimensions, filters, sort, maxResults, ids = 'channel==MINE' }) {
  const r = await api('https://youtubeanalytics.googleapis.com/v2/reports', { ids, startDate: from, endDate: to, metrics, dimensions, filters, sort, maxResults });
  const cols = (r.columnHeaders || []).map((c) => c.name);
  return (r.rows || []).map((row) => Object.fromEntries(row.map((v, i) => [cols[i], v])));
}

// ── Sana ──
const ymd = (d) => new Date(d.getTime() + 5 * 3600e3).toISOString().slice(0, 10);
function range(from, to) {
  const end = to || ymd(new Date());
  const start = from || ymd(new Date(Date.now() - 28 * 864e5));
  for (const d of [start, end]) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Sana YYYY-MM-DD: "${d}"`);
  return { from: start, to: end };
}
const isoSec = (iso) => { const m = String(iso || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };

// ══ Vositalar ══
const CORE = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares';

async function ytOverview({ from, to }) {
  const p = range(from, to);
  const [ch, totals, daily, byType] = await Promise.all([
    data('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' }),
    report({ ...p, metrics: CORE }),
    report({ ...p, metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost', dimensions: 'day', sort: 'day' }),
    report({ ...p, metrics: 'views,estimatedMinutesWatched,averageViewDuration', dimensions: 'creatorContentType' }).catch(() => []),
  ]);
  const c = ch.items?.[0] || {};
  return {
    period: p,
    channel: { id: c.id, title: c.snippet?.title, customUrl: c.snippet?.customUrl, description: (c.snippet?.description || '').slice(0, 300), createdAt: c.snippet?.publishedAt, ...c.statistics },
    totals: totals[0] || {}, byContentType: byType, daily,
    notes: "Analytics ma'lumoti 2–3 kun kechikadi (oxirgi kunlar 0 yoki kam chiqishi mumkin). averageViewDuration — soniya, estimatedMinutesWatched — daqiqa. creatorContentType: shorts / videoOnDemand / liveStream.",
  };
}

async function ytVideos({ from, to, limit = 25, sort = 'views' }) {
  const p = range(from, to);
  const n = Math.max(1, Math.min(Number(limit) || 25, 200));
  const rows = await report({ ...p, metrics: CORE, dimensions: 'video', sort: '-' + String(sort).replace(/^-/, ''), maxResults: n });
  const ids = rows.map((r) => r.video);
  const meta = {};
  for (let i = 0; i < ids.length; i += 50) {
    const v = await data('videos', { part: 'snippet,contentDetails,statistics', id: ids.slice(i, i + 50).join(',') });
    for (const x of v.items || []) meta[x.id] = x;
  }
  return {
    period: p,
    videos: rows.map((r) => {
      const m = meta[r.video] || {};
      const sec = isoSec(m.contentDetails?.duration);
      return { id: r.video, title: m.snippet?.title, publishedAt: m.snippet?.publishedAt, durationSec: sec, url: `https://youtu.be/${r.video}`, lifetime: m.statistics, ...r };
    }),
    notes: "Ko'rsatkichlar tanlangan davr uchun (lifetime — video umr bo'yi). averageViewPercentage — o'rtacha necha foizi ko'rilgan.",
  };
}

async function ytReport({ from, to, metrics, dimensions, filters, sort, maxResults }) {
  if (!metrics) throw new Error('metrics kerak');
  const p = range(from, to);
  return { period: p, rows: await report({ ...p, metrics, dimensions, filters, sort, maxResults: maxResults ? Math.min(+maxResults, 200) : undefined }) };
}

async function ytData({ resource, params }) {
  const prm = typeof params === 'string' ? JSON.parse(params || '{}') : (params || {});
  return data(String(resource), prm);
}

module.exports = { authUrl, handleCallback, status, disconnect, ytOverview, ytVideos, ytReport, ytData };
