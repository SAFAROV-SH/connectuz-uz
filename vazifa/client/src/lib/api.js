// Ilova saytning ildizida ham (/), ichki yo'lda ham (/vazifa) ishlashi kerak —
// prefiksni build vaqtidagi base'dan olamiz.
export const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

// Serverdan keladigan fayl manzillari ("/uploads/...") ham shu prefiksga muhtoj
export const media = (u) => (u && u.startsWith('/') ? BASE + u : u);

const TOKEN_KEY = 'cm-token';
const DISMISSED_KEY = 'cm-dismissed';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

/**
 * Ishdan bo'shatilgan xodim.
 *
 * Server bunday javobni `dismissed: true` belgisi bilan qaytaradi (403). Sessiya
 * darhol uziladi, javob esa brauzer xotirasida qoladi va kirish sahifasi uni o'qib
 * «ishdan bo'shatildingiz» ekranini chizadi — shundagina xodim nima uchun ichkariga
 * o'tolmayotganini biladi. `takeDismissal` o'qigach o'chiradi: ekran bir marta chiqadi.
 */
export const takeDismissal = () => {
  const raw = localStorage.getItem(DISMISSED_KEY);
  localStorage.removeItem(DISMISSED_KEY);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
};

async function request(method, url, body) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api${url}`, { method, headers, body: payload });
  if (res.status === 401 && !url.startsWith('/auth/login')) {
    setToken(null);
    if (!location.pathname.endsWith('/login')) location.href = `${BASE}/login`;
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (res.status === 403 && data?.dismissed) {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(data));
      setToken(null);
      if (!location.pathname.endsWith('/login')) location.href = `${BASE}/login`;
    }
    // Xatolik matnidan tashqari javobning o'zi ham kerak bo'ladi (masalan `dismissed`)
    const err = new Error(data?.error || 'Xatolik yuz berdi');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (u) => request('GET', u),
  post: (u, b) => request('POST', u, b),
  put: (u, b) => request('PUT', u, b),
  del: (u) => request('DELETE', u),
};
