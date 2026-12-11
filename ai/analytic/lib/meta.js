// Meta Graph API — connectmobile_uz Instagram profili va Connect reklama kabineti. FAQAT O'QISH.
//
// TOKEN: target-leads loyihasining MySQL bazasidan (settings.fb_token) jonli o'qiladi —
// u yerda yangilansa bu yerda ham yangisi ishlaydi. Token hech qachon javobga/logga chiqmaydi.
//
// XAVFSIZLIK. Token kuchli (post joylash, reklama boshqarish, xabar yozish) va BOSHQA
// mijozlarning sahifa/kabinetlarini ham ko'radi. Shuning uchun:
//   · faqat GET so'rovlar (yozuv usuli umuman yo'q);
//   · har bir yo'lning birinchi ID'si DOIRA ichida bo'lishi shart: IG profil, FB sahifa,
//     Connect reklama kabineti yoki ularga tegishli obyekt (post, izoh, kampaniya, e'lon).
require('./db'); // .env
const V = process.env.GRAPH_VERSION || 'v23.0';
const IG = process.env.IG_USER_ID;
const PAGE = process.env.FB_PAGE_ID;
const AD = process.env.AD_ACCOUNT_ID; // act_...
const AD_NUM = String(AD || '').replace(/^act_/, '');
const TZ = 5 * 3600; // Toshkent

// ── Token ──
let tokenCache = { v: null, at: 0 };
async function token() {
  if (tokenCache.v && Date.now() - tokenCache.at < 10 * 60e3) return tokenCache.v;
  const mysql = require('mysql2/promise');
  const c = await mysql.createConnection({
    host: process.env.TL_DB_HOST, port: +process.env.TL_DB_PORT || 3306,
    user: process.env.TL_DB_USER, password: process.env.TL_DB_PASS, database: process.env.TL_DB_NAME,
  });
  try {
    const [[row]] = await c.query("SELECT v FROM settings WHERE k='fb_token'");
    if (!row?.v) throw new Error("target-leads'da Facebook token topilmadi");
    tokenCache = { v: row.v, at: Date.now() };
    return row.v;
  } finally { await c.end(); }
}

// ── Graph GET ──
const SECRET_RE = /([?&])(access_token|appsecret_proof)=[^&"]*/g;
function scrub(obj) {
  if (Array.isArray(obj)) return obj.map(scrub);
  if (obj && typeof obj === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'access_token') continue;
      if (k === 'paging') { o.paging = { cursors: v.cursors, hasNext: !!v.next }; continue; }
      o[k] = scrub(v);
    }
    return o;
  }
  return typeof obj === 'string' ? obj.replace(SECRET_RE, '$1$2=***') : obj;
}

async function get(path, params = {}, retry = true) {
  const u = new URL(`https://graph.facebook.com/${V}${path.startsWith('/') ? path : '/' + path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === '') continue;
    if (/^(access_token|appsecret_proof|method|_method)$/i.test(k)) continue; // yozuv/token parametrlari yo'q
    if (/access_token|token/i.test(typeof v === 'object' ? JSON.stringify(v) : String(v))) throw new Error("Token maydonlarini so'rash taqiqlangan");
    u.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  u.searchParams.set('access_token', await token());
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  let j;
  try { j = await (await fetch(u, { signal: ctrl.signal })).json(); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'Meta API javob bermadi (30 s)' : `Meta API'ga ulanib bo'lmadi: ${e.message}`); }
  finally { clearTimeout(timer); }
  if (j.error) {
    const e = j.error;
    if (retry && [4, 17, 32, 613].includes(e.code)) { await new Promise((r) => setTimeout(r, 2500)); return get(path, params, false); }
    if (e.code === 190) tokenCache = { v: null, at: 0 };
    throw new Error(`Meta API (${e.code}${e.error_subcode ? '/' + e.error_subcode : ''}): ${String(e.error_user_msg || e.message).replace(SECRET_RE, '$1$2=***')}`);
  }
  return j;
}

// Sahifalab hammasini yig'ish (limitgacha)
async function getAll(path, params, max = 500, stop) {
  const out = [];
  let after;
  for (let i = 0; i < 40 && out.length < max; i++) {
    const r = await get(path, { ...params, after });
    out.push(...(r.data || []));
    if (stop && r.data?.length && stop(r.data.at(-1))) break;
    after = r.paging?.cursors?.after;
    if (!r.paging?.next || !after) break;
  }
  return out.slice(0, max);
}

// ── Doira (scope) tekshiruvi ──
let mediaSet = { ids: new Set(), at: 0 };
async function ownMedia() {
  if (Date.now() - mediaSet.at < 10 * 60e3 && mediaSet.ids.size) return mediaSet.ids;
  const [media, stories] = await Promise.all([
    getAll(`/${IG}/media`, { fields: 'id', limit: 100 }, 2000),
    get(`/${IG}/stories`, { fields: 'id' }).then((r) => r.data || []).catch(() => []),
  ]);
  mediaSet = { ids: new Set([...media, ...stories].map((m) => m.id)), at: Date.now() };
  return mediaSet.ids;
}
const ownedCache = new Map();
async function assertOwned(id) {
  id = String(id);
  if ([IG, PAGE, AD, AD_NUM].includes(id)) return;
  if (ownedCache.get(id)) return;
  if ((await ownMedia()).has(id)) return ownedCache.set(id, true);
  // Reklama obyekti (kampaniya / adset / e'lon / kreativ) — o'z kabinetimizdanmi?
  const ad = await get(`/${id}`, { fields: 'account_id' }).catch(() => null);
  if (ad?.account_id && String(ad.account_id) === AD_NUM) return ownedCache.set(id, true);
  // IG izohi — bizning postdagimi?
  const cm = await get(`/${id}`, { fields: 'media{id}' }).catch(() => null);
  if (cm?.media?.id && (await ownMedia()).has(cm.media.id)) return ownedCache.set(id, true);
  throw new Error(`"${id}" connectmobile_uz / ConnectAksessuar / Connect reklama kabineti doirasida emas — ruxsat yo'q`);
}

// ── Sana ──
const dayStartUnix = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Sana YYYY-MM-DD bo'lishi kerak: "${s}"`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 - TZ;
};
const ymd = (unix) => new Date((unix + TZ) * 1000).toISOString().slice(0, 10);
function range(from, to) {
  const now = Math.floor(Date.now() / 1000);
  const since = from ? dayStartUnix(from) : now - 28 * 86400;
  const until = Math.min(to ? dayStartUnix(to) + 86400 : now, now);
  if (since >= until) throw new Error('Davr noto\'g\'ri');
  return { since, until };
}
// Insights API: since–until oralig'i ko'pi bilan 30 kun
function chunks(since, until) {
  const out = [];
  for (let s = since; s < until; s += 30 * 86400) out.push([s, Math.min(s + 30 * 86400, until)]);
  return out;
}
// Instagram kunlik qiymat: end_time — kun OXIRI (Tinch okeani vaqti), ya'ni qiymat end_time'dan oldingi kunga tegishli
const valueDay = (endTime) => new Date(new Date(endTime).getTime() - 864e5).toISOString().slice(0, 10);

async function pool(items, n, fn) {
  const res = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; res[k] = await fn(items[k]).catch((e) => ({ error: e.message })); }
  }));
  return res;
}

// ══ Vositalar ══════════════════════════════════════════════════════

const ACCOUNT_METRICS = ['reach', 'views', 'accounts_engaged', 'total_interactions', 'likes', 'comments', 'shares', 'saves', 'replies', 'follows_and_unfollows', 'profile_links_taps'];

async function igOverview({ from, to }) {
  const { since, until } = range(from, to);
  const parts = chunks(since, until);
  const [profile, totals, daily] = await Promise.all([
    get(`/${IG}`, { fields: 'username,name,biography,followers_count,follows_count,media_count,website' }),
    Promise.all(parts.map(([s, u]) => get(`/${IG}/insights`, { metric: ACCOUNT_METRICS.join(','), metric_type: 'total_value', period: 'day', since: s, until: u }))),
    Promise.all(parts.map(async ([s, u]) => {
      const [reach, fol] = await Promise.all([
        get(`/${IG}/insights`, { metric: 'reach', period: 'day', since: s, until: u }).catch(() => null),
        get(`/${IG}/insights`, { metric: 'follower_count', period: 'day', since: s, until: u }).catch(() => null),
      ]);
      return { reach: reach?.data?.[0]?.values || [], fol: fol?.data?.[0]?.values || [] };
    })),
  ]);
  const sum = {};
  for (const t of totals) for (const m of t.data || []) {
    const v = m.total_value?.value;
    if (typeof v === 'number') sum[m.name] = (sum[m.name] || 0) + v;
    else if (m.total_value?.breakdowns) sum[m.name] = m.total_value;
  }
  const days = {};
  for (const d of daily) {
    for (const v of d.reach) (days[valueDay(v.end_time)] ||= {}).reach = v.value;
    for (const v of d.fol) (days[valueDay(v.end_time)] ||= {}).newFollowers = v.value;
  }
  return {
    period: { from: ymd(since), to: ymd(until - 1) },
    profile,
    totals: sum,
    daily: Object.entries(days).sort().map(([date, v]) => ({ date, ...v })),
    notes: [
      'reach / accounts_engaged — NOYOB akkauntlar (reklama ham kiradi). Davr 30 kundan uzun bo\'lsa 30 kunlik bo\'laklar yig\'indisi — noyoblik bo\'yicha taxminiy.',
      'daily.newFollowers — o\'sha kuni obuna bo\'lganlar (Instagram faqat oxirgi 30 kunni beradi). Kunlar Tinch okeani vaqti bo\'yicha.',
      'follows_and_unfollows — breakdown bilan qaytishi mumkin; obunadan chiqishlar ham shu yerda.',
    ],
  };
}

const MEDIA_FIELDS = 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count';
const METRICS_BY_TYPE = {
  REELS: ['reach', 'views', 'saved', 'shares', 'total_interactions', 'likes', 'comments', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time'],
  FEED: ['reach', 'views', 'saved', 'shares', 'total_interactions', 'likes', 'comments', 'profile_visits', 'follows'],
  STORY: ['reach', 'views', 'replies', 'shares', 'total_interactions', 'navigation'],
};
async function mediaInsights(m) {
  const want = METRICS_BY_TYPE[m.media_product_type] || METRICS_BY_TYPE.FEED;
  let r = await get(`/${m.id}/insights`, { metric: want.join(',') }).catch(() => null);
  if (!r) r = await get(`/${m.id}/insights`, { metric: 'reach,views,saved,shares,total_interactions' }).catch((e) => ({ error: e.message }));
  if (r.error) return { insightsError: r.error };
  const o = {};
  for (const x of r.data || []) o[x.name] = x.values?.[0]?.value ?? x.total_value?.value;
  return o;
}

async function igMedia({ from, to, limit = 30, type, with_insights = true }) {
  const lim = Math.max(1, Math.min(Number(limit) || 30, 100));
  const sinceMs = from ? dayStartUnix(from) * 1000 : 0;
  const untilMs = to ? (dayStartUnix(to) + 86400) * 1000 : Infinity;
  let list = await getAll(`/${IG}/media`, { fields: MEDIA_FIELDS, limit: 50 }, 500, (last) => new Date(last.timestamp).getTime() < sinceMs);
  list = list.filter((m) => { const t = new Date(m.timestamp).getTime(); return t >= sinceMs && t < untilMs; });
  if (type) list = list.filter((m) => m.media_product_type === String(type).toUpperCase() || m.media_type === String(type).toUpperCase());
  list = list.slice(0, lim);
  const ins = with_insights ? await pool(list, 4, mediaInsights) : [];
  const rows = list.map((m, i) => {
    const x = ins[i] || {};
    const er = x.reach ? Math.round(((x.total_interactions ?? (m.like_count + m.comments_count)) / x.reach) * 1000) / 10 : null;
    return {
      id: m.id, date: new Date(m.timestamp).toISOString(), type: m.media_product_type, media_type: m.media_type,
      caption: (m.caption || '').slice(0, 160), permalink: m.permalink, likes: m.like_count, comments: m.comments_count,
      ...x, engagementRateByReach: er,
      ...(x.ig_reels_avg_watch_time != null ? { avgWatchSec: Math.round(x.ig_reels_avg_watch_time / 100) / 10 } : {}),
    };
  });
  return {
    count: rows.length, media: rows,
    notes: 'engagementRateByReach = total_interactions / reach × 100. ig_reels_avg_watch_time — ms (avgWatchSec — soniya). Reach reklama orqali ko\'rganlarni ham o\'z ichiga oladi.',
  };
}

async function igAudience({ metric = 'follower_demographics', breakdown = 'age', timeframe = 'this_month' }) {
  const M = ['follower_demographics', 'engaged_audience_demographics', 'reached_audience_demographics'];
  if (!M.includes(metric)) throw new Error(`metric: ${M.join(' | ')}`);
  const r = await get(`/${IG}/insights`, { metric, period: 'lifetime', metric_type: 'total_value', breakdown, timeframe });
  const b = r.data?.[0]?.total_value?.breakdowns?.[0];
  const rows = (b?.results || []).map((x) => ({ key: x.dimension_values.join(' / '), value: x.value })).sort((a, z) => z.value - a.value);
  const total = rows.reduce((s, x) => s + x.value, 0);
  return { metric, breakdown, timeframe, total, rows: rows.map((x) => ({ ...x, percent: total ? Math.round((x.value / total) * 1000) / 10 : 0 })),
    notes: "follower_demographics — obunachilar; engaged — o'zaro ta'sir qilganlar; reached — ko'rganlar. Instagram 100 dan kam obunachi/akkauntli kesimni bermaydi." };
}

async function igComments({ media_id, limit = 50 }) {
  const lim = Math.max(1, Math.min(Number(limit) || 50, 300));
  let medias;
  if (media_id) { await assertOwned(media_id); medias = [{ id: String(media_id) }]; }
  else medias = (await get(`/${IG}/media`, { fields: 'id,permalink,timestamp', limit: 15 })).data || [];
  const lists = await pool(medias, 4, (m) => getAll(`/${m.id}/comments`, { fields: 'id,text,timestamp,like_count,username,replies{text,username,timestamp}', limit: 50 }, lim));
  const out = [];
  medias.forEach((m, i) => (Array.isArray(lists[i]) ? lists[i] : []).forEach((c) => out.push({ mediaId: m.id, permalink: m.permalink, ...c })));
  out.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return { count: Math.min(out.length, lim), comments: out.slice(0, lim) };
}

const ADS_FIELDS = 'campaign_name,adset_name,ad_name,objective,spend,impressions,reach,frequency,clicks,inline_link_clicks,ctr,cpc,cpm,actions,cost_per_action_type';
async function adsInsights({ from, to, level = 'campaign', breakdowns, time_increment, fields }) {
  const { since, until } = range(from, to);
  const L = ['account', 'campaign', 'adset', 'ad'];
  if (!L.includes(level)) throw new Error(`level: ${L.join(' | ')}`);
  const rows = await getAll(`/${AD}/insights`, {
    level, fields: fields || ADS_FIELDS, time_range: { since: ymd(since), until: ymd(until - 1) },
    breakdowns, time_increment, limit: 200,
  }, 1000);
  const acc = await get(`/${AD}`, { fields: 'name,currency,account_status,timezone_name' });
  return { account: acc, period: { from: ymd(since), to: ymd(until - 1) }, level, rows,
    notes: `Pul — ${acc.currency}. actions: link_click, landing_page_view, onsite_conversion.messaging_conversation_started_7d (DM yozishma), post_engagement va h.k. Kabinet sanalari ${acc.timezone_name} bo'yicha.` };
}

async function igCompetitor({ username, media_limit = 12 }) {
  const u = String(username || '').replace(/^@/, '').trim();
  if (!/^[A-Za-z0-9._]{1,30}$/.test(u)) throw new Error('username noto\'g\'ri');
  const n = Math.max(1, Math.min(Number(media_limit) || 12, 50));
  const r = await get(`/${IG}`, { fields: `business_discovery.username(${u}){username,name,biography,followers_count,follows_count,media_count,website,media.limit(${n}){caption,media_type,media_product_type,timestamp,like_count,comments_count,permalink}}` });
  const b = r.business_discovery || {};
  const media = (b.media?.data || []).map((m) => ({ ...m, caption: (m.caption || '').slice(0, 140) }));
  const avg = (k) => (media.length ? Math.round(media.reduce((s, m) => s + (m[k] || 0), 0) / media.length) : null);
  return { ...b, media, avgLikes: avg('like_count'), avgComments: avg('comments_count'),
    notes: "Ommaviy ma'lumot (business_discovery): faqat BIZNES/creator akkauntlar ko'rinadi; reach/views berilmaydi." };
}

async function metaGraph({ path, params }) {
  const p = String(path || '').trim().replace(/^https?:\/\/graph\.facebook\.com\/v[\d.]+/, '').replace(/^\/+/, '');
  if (!p || /[?#\s]/.test(p)) throw new Error("path: '<id>' yoki '<id>/<edge>' (parametrlar params ichida)");
  const [id, ...rest] = p.split('/');
  if (rest.length > 1) throw new Error("Faqat '<id>' yoki '<id>/<edge>' ko'rinishi");
  await assertOwned(id === 'act_' + AD_NUM ? AD : id);
  const prm = typeof params === 'string' ? JSON.parse(params || '{}') : (params || {});
  return { path: '/' + p, result: scrub(await get('/' + p, prm)) };
}

module.exports = { igOverview, igMedia, igAudience, igComments, adsInsights, igCompetitor, metaGraph, scope: { IG, PAGE, AD } };
