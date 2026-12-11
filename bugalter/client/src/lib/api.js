// Panel /bugalter prefiksida — API manzili build vaqtidagi base'dan
export const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

async function request(method, url, body) {
  const res = await fetch(`${BASE}/api${url}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (res.status === 401 && !url.startsWith('/auth/')) {
    if (!location.pathname.endsWith('/login')) location.href = `${BASE}/login`;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Xatolik (${res.status})`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b = {}) => request('POST', u, b),
  put: (u, b = {}) => request('PUT', u, b),
  del: (u) => request('DELETE', u),
};

/** ?period=...&from=...&to=... qurish */
export const qs = (obj) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj || {})) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};
