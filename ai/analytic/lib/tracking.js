// BTS / UzPost jo'natmalarini TASHUVCHI API'sidan jonli tekshirish.
//
// OperatorCRM'ning "Pochtalar" bo'limi bilan bir xil manba (operator/src/tracking.js):
// gateway.connectmobile.uz/api/tracking — backend'ning kuzatuv API'si. U JWT
// so'ramaydi, faqat oq ro'yxatdagi IP'ga (shu server) javob beradi.
// `?live=true` bo'lganda backend BTS/UzPost API'siga haqiqiy so'rov yuboradi va
// javobni `live` blokida qaytaradi. Hech narsa YOZILMAYDI (na bazaga, na tashuvchiga).
//
// Gateway jonli so'rovlar ZICHLIGINI cheklaydi (operator o'lchagan: 8 parallelda
// 10/40 rad etilgan va bir daqiqa hammasi yiqilgan). Shuning uchun bir vaqtda
// ko'pi bilan 2 ta so'rov ketadi; cheklov xabari kelsa — qolgani so'ralmaydi.
require('./db'); // .env ni yuklaydi
const URL_BASE = (process.env.TRACKING_URL || 'https://gateway.connectmobile.uz/api/tracking').replace(/\/+$/, '');
const API_KEY = process.env.TRACKING_API_KEY || '';
const TIMEOUT_MS = 25000;
const CONCURRENCY = 2;
const MAX_LIVE = 60;

async function so(path, { method = 'GET', body } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(URL_BASE + path, {
      method, signal: ctrl.signal, body: body ? JSON.stringify(body) : undefined,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(API_KEY ? { 'X-Api-Key': API_KEY } : {}) },
    });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'Kuzatuv API javob bermadi (25 s)' : `Kuzatuv API'ga ulanib bo'lmadi: ${e.message}`);
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Error("Kuzatuv API 403: server IP'si oq ro'yxatda yo'q");
  if (res.status === 429) throw Object.assign(new Error("Kuzatuv API cheklovi: juda ko'p so'rov"), { limited: true });
  if (!res.ok) throw Object.assign(new Error(data.message || `Kuzatuv API xatosi ${res.status}`), { status: res.status });
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v != null && String(v).trim() !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// Javobni ixchamlash: model uchun kerakli maydonlar (telefon chiqarilmaydi)
function compact(d) {
  const s = d.shipment || {}, l = d.live;
  return {
    orderNumber: d.orderNumber, orderId: d.orderId, carrier: d.carrierLabel || d.carrier,
    order: d.order && { status: d.order.statusLabel || d.order.status, payment: `${d.order.paymentMethod}/${d.order.paymentStatus}`, finalAmount: d.order.finalAmount, createdAt: d.order.createdAt, handedOffAt: d.order.handedOffAt },
    stored: { externalId: s.externalId, barcode: s.barcode, statusCode: s.statusCode, statusRaw: s.statusRaw, statusLabel: s.statusLabel, state: s.state, stateLabel: s.stateLabel, isFinal: s.isFinal, cost: s.cost, costSource: s.costSource, trackingUrl: s.trackingUrl },
    live: l ? (l.ok
      ? { ok: true, checkedAt: l.checkedAt, statusCode: l.statusCode, statusRaw: l.statusRaw, statusLabel: l.statusLabel, state: l.state, stateLabel: l.stateLabel, differsFromStored: l.differsFromStored }
      : { ok: false, reason: l.reason, checkedAt: l.checkedAt }) : undefined,
    recipient: d.recipient && { name: d.recipient.name, office: d.recipient.officeName, pickupType: d.recipient.pickupType, address: d.recipient.address },
    timeline: d.timeline,
  };
}

// Kalitlar ro'yxatini cheklangan qamrov bilan jonli tekshirish
async function liveMany(keys) {
  const list = [...new Set(keys.map((k) => String(k || '').trim()).filter(Boolean))].slice(0, MAX_LIVE);
  const results = [], errors = [];
  let next = 0, limited = false;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, async () => {
    while (next < list.length && !limited) {
      const key = list[next++];
      try { results.push(compact((await so(`/shipments/${encodeURIComponent(key)}?live=true`)).data)); }
      catch (e) {
        if (e.limited || /ko.p so.rov|too many/i.test(e.message)) limited = true;
        errors.push({ key, error: e.message });
      }
    }
  }));
  const skipped = limited ? list.filter((k) => !results.some((r) => r.orderNumber === k) && !errors.some((e) => e.key === k)) : [];
  return { results, errors, skipped, limited };
}

function summarize(results) {
  const ok = results.filter((r) => r.live?.ok);
  return {
    checked: results.length, liveOk: ok.length,
    liveFailed: results.filter((r) => r.live && !r.live.ok).map((r) => ({ orderNumber: r.orderNumber, reason: r.live.reason })),
    // Haqiqiy o'zgarish = holat nomi boshqa. Faqat kod yo'qolgani (BTS ba'zan kodsiz
    // qaytaradi: "Jo'natish ofisida (300)" → "(—)") o'zgarish hisoblanmaydi.
    sameLabelCodeDiff: ok.filter((r) => r.live.differsFromStored && r.live.statusLabel === r.stored.statusLabel).length,
    changed: ok.filter((r) => r.live.differsFromStored && r.live.statusLabel !== r.stored.statusLabel).map((r) => ({ orderNumber: r.orderNumber, carrier: r.carrier, stored: `${r.stored.statusLabel} (${r.stored.statusCode ?? r.stored.statusRaw ?? '—'})`, live: `${r.live.statusLabel} (${r.live.statusCode ?? r.live.statusRaw ?? '—'})` })),
    byLiveState: ok.reduce((a, r) => ((a[r.live.stateLabel || r.live.state] = (a[r.live.stateLabel || r.live.state] || 0) + 1), a), {}),
  };
}

const LIVE_NOTE = "Bu TASHUVCHI (BTS/UzPost) API'sining hozirgi javobi. Bazaga yozilmaydi; differsFromStored=true — bazadagi holat hali yangilanmagan.";

// ── Vositalar ──
async function trackingCheck({ ids }) {
  const keys = (Array.isArray(ids) ? ids : String(ids || '').split(/[\s,;]+/)).filter(Boolean);
  if (!keys.length) throw new Error('Kamida bitta buyurtma raqami / barkod kerak');
  const t = Date.now();
  const r = await liveMany(keys);
  return { source: URL_BASE, note: LIVE_NOTE, ms: Date.now() - t, summary: summarize(r.results), shipments: r.results, errors: r.errors, skipped: r.skipped, rateLimited: r.limited };
}

async function trackingScan({ carrier, state = 'in_transit', days = 30, limit = 40 }) {
  const n = Math.max(1, Math.min(Number(limit) || 40, MAX_LIVE));
  const from = new Date(Date.now() - Math.max(1, Math.min(Number(days) || 30, 365)) * 864e5).toISOString();
  const list = await so(`/shipments${qs({ carrier, state, from, limit: n, sort: 'newest' })}`);
  const keys = (list.data || []).filter((d) => d.shipment?.externalId).map((d) => d.orderNumber);
  const noShipment = (list.data || []).filter((d) => !d.shipment?.externalId).map((d) => d.orderNumber);
  const t = Date.now();
  const r = await liveMany(keys);
  return {
    source: URL_BASE, note: LIVE_NOTE, filter: { carrier: carrier || 'bts+uzpost', state, days, from }, ms: Date.now() - t,
    listed: list.data?.length || 0, withoutShipment: noShipment,
    summary: summarize(r.results),
    shipments: r.results.map((x) => ({ orderNumber: x.orderNumber, carrier: x.carrier, stored: x.stored.statusLabel, live: x.live?.ok ? x.live.statusLabel : `✗ ${x.live?.reason}`, changed: !!x.live?.ok && x.live.statusLabel !== x.stored.statusLabel, office: x.recipient?.office, handedOffAt: x.order?.handedOffAt })),
    errors: r.errors, skipped: r.skipped, rateLimited: r.limited,
  };
}

async function trackingStats({ days = 30 }) {
  return { source: URL_BASE, note: "Bazada SAQLANGAN holatlar bo'yicha (jonli emas)", ...(await so(`/stats${qs({ days })}`)).data };
}

async function trackingList({ carrier, state, q, from, to, limit = 50, offset }) {
  const r = await so(`/shipments${qs({ carrier, state, q, from, to, limit: Math.min(Number(limit) || 50, 200), offset, sort: 'newest' })}`);
  return { source: URL_BASE, note: "Bazada saqlangan holat (jonli emas)", meta: r.meta, shipments: (r.data || []).map(compact) };
}

module.exports = { trackingCheck, trackingScan, trackingStats, trackingList };
