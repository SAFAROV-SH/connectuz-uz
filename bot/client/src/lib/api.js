/* ══════════════════════════════════════════════════════════════
   API qatlami — server bilan gaplashadigan YAGONA joy.

   Barcha yo'llar `/bot/api` ostida. Sessiya cookie da (HttpOnly),
   shuning uchun har bir so'rovda `credentials: 'include'` kerak.
   ══════════════════════════════════════════════════════════════ */

const BASE = '/bot/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    credentials: 'include',
    ...options,
  });

  // Server har doim JSON qaytaradi; qaytarmasa ham sahifa yiqilmasin
  let data;
  try {
    data = await res.json();
  } catch {
    return { success: false, message: 'Server javob bermadi' };
  }
  return data;
}

function json(path, method, body) {
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

/** `?a=1&b=2` — bo'sh qiymatlar tushib qoladi */
function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    p.set(k, v === true ? '1' : String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export const api = {
  // ── Sessiya va profil ──────────────────────────────────────
  session:      ()      => request('/session'),
  authTelegram: (initData) => json('/auth/telegram', 'POST', { init_data: initData }),
  logout:       ()      => json('/logout', 'POST'),
  profile:      ()      => request('/profile'),
  saveProfile:  (body)  => json('/profile', 'PUT', body),

  // ── Katalog ────────────────────────────────────────────────
  home:        ()   => request('/home'),
  products:    (f)  => request(`/products${qs(f)}`),
  product:     (id) => request(`/products/${encodeURIComponent(id)}`),
  search:      (q)  => request(`/search${qs({ q })}`),
  categories:  ()   => request('/categories'),
  conditions:  (category) => request(`/conditions${qs({ category })}`),
  priceRange:  ()   => request('/price-range'),
  banners:     ()   => request('/banners'),

  // ── Savat ──────────────────────────────────────────────────
  cart:        ()   => request('/cart'),
  addToCart:   (id) => json('/cart', 'POST', { product_id: id }),
  removeFromCart: (id) => request(`/cart/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearCart:   ()   => request('/cart', { method: 'DELETE' }),

  // ── Sevimlilar ─────────────────────────────────────────────
  wishlist:     ()   => request('/wishlist'),
  wishlistIds:  ()   => request('/wishlist/ids'),
  toggleWish:   (id) => json('/wishlist/toggle', 'POST', { product_id: id }),

  // ── So'rovlar ──────────────────────────────────────────────
  orders:      ()     => request('/orders'),
  order:       (id)   => request(`/orders/${id}`),
  placeOrder:  (body) => json('/orders', 'POST', body),

  // ── Bildirishnomalar ───────────────────────────────────────
  notifications:  () => request('/notifications'),
  markNotifsRead: () => json('/notifications/read', 'POST'),

  // ── Banner boshqaruvi ──────────────────────────────────────
  adminBanners:   ()  => request('/admin/banners'),
  // Rasm fayl bo'lishi mumkin — FormData o'zi Content-Type qo'yadi
  addBanner:      (fd) => request('/admin/banners', { method: 'POST', body: fd }),
  editBanner:     (id, fd) => request(`/admin/banners/${id}`, { method: 'PUT', body: fd }),
  toggleBanner:   (id) => json(`/admin/banners/${id}/toggle`, 'POST'),
  deleteBanner:   (id) => request(`/admin/banners/${id}`, { method: 'DELETE' }),
};
