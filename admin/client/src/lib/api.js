const BASE = '/admin/api';

/** Server qaytargan xatoni status kodi bilan birga tashiydi */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const AUTH_PATHS = ['/auth/', '/portal/auth/'];

/** Sessiya tugaganda ilova bir marta login sahifasiga o'tishi uchun */
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(method, path, body, { raw = false } = {}) {
  const options = {
    method,
    credentials: 'include',
    headers: {},
  };

  if (body instanceof FormData) {
    options.body = body; // Content-Type'ni brauzer o'zi qo'yadi (boundary bilan)
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, options);
  } catch {
    throw new ApiError('Serverga ulanib bo\'lmadi. Internet aloqasini tekshiring', 0);
  }

  // Kirish marshrutlarining 401'i oddiy "parol xato" — sessiyani tozalamaymiz
  if (res.status === 401 && !AUTH_PATHS.some((p) => path.startsWith(p))) {
    onUnauthorized?.();
    throw new ApiError('Sessiya tugadi, qaytadan kiring', 401);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new ApiError(data.error || `Xato yuz berdi (${res.status})`, res.status);
  }
  return raw ? data : data;
}

/** Obyektdan bo'sh bo'lmagan query string yasash */
export const qs = (params = {}) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v !== null && v !== undefined) s.set(k, v);
  }
  const str = s.toString();
  return str ? `?${str}` : '';
};

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  del: (path) => request('DELETE', path),
};
