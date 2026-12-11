import { CONFIG } from './config.js';

/**
 * TTL + LRU kesh. Marketplace'lar tez-tez so'rovda rate-limit qo'yadi,
 * shuning uchun bir xil so'rov keshdan beriladi (bir necha ms).
 */
export class TtlCache {
  constructor(ttl = CONFIG.cacheTtlMs, max = CONFIG.cacheMax) {
    this.ttl = ttl; this.max = max; this.map = new Map();
    this.hits = 0; this.misses = 0;
  }
  get(key) {
    const e = this.map.get(key);
    if (!e) { this.misses++; return null; }
    if (Date.now() > e.exp) { this.map.delete(key); this.misses++; return null; }
    this.map.delete(key); this.map.set(key, e);   // LRU: eng yangi oxiriga
    this.hits++;
    return e.val;
  }
  set(key, val, ttl = this.ttl) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { val, exp: Date.now() + ttl, at: Date.now() });
    return val;
  }
  ageMs(key) {
    const e = this.map.get(key);
    return e ? Date.now() - e.at : null;
  }
  delete(key) { return this.map.delete(key); }
  clear() { this.map.clear(); }
  stats() { return { size: this.map.size, hits: this.hits, misses: this.misses }; }
}

export const cache = new TtlCache();

/** Bir xil kalitga parallel so'rovlarni bitta bajarilishga birlashtiradi. */
const inflight = new Map();
export function dedupe(key, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => { try { return await fn(); } finally { inflight.delete(key); } })();
  inflight.set(key, p);
  return p;
}
