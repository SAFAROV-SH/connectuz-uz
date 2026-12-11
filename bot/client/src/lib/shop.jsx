/* ══════════════════════════════════════════════════════════════
   Do'konning umumiy holati.

   Ilova bo'ylab kerak bo'ladigan narsalar shu yerda turadi:
   kim kirgan, savatda nechta, qaysi mahsulot sevimlilarda,
   va toast ko'rsatish. Har bir sahifa buni qayta so'ramaydi.

   Telegram ichida kirish shu yerda avtomatik bo'ladi — parol
   ham, ro'yxatdan o'tish ham yo'q (`initTelegram`).
   ══════════════════════════════════════════════════════════════ */
import {
  createContext, useContext, useState, useEffect, useCallback, useRef, useMemo,
} from 'react';
import { api } from './api.js';

const ShopContext = createContext(null);

/** Telegram Mini App obyekti (brauzerda ochilsa — undefined) */
export function tgApp() {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
}

export function ShopProvider({ children }) {
  const [user, setUser]           = useState(null);
  const [cartCount, setCartCount] = useState(0);
  const [unread, setUnread]       = useState(0);
  const [wishIds, setWishIds]     = useState([]);
  const [ready, setReady]         = useState(false);
  const [toastMsg, setToastMsg]   = useState('');

  const toastTimer = useRef(null);

  /** Qisqa xabar — 2.5 soniyada o'zi yo'qoladi */
  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2500);
  }, []);

  /** Sessiyani serverdan qayta o'qish */
  const refreshSession = useCallback(async () => {
    const d = await api.session();
    if (d?.success) {
      setUser(d.user ?? null);
      setCartCount(d.cart_count ?? 0);
      setUnread(d.unread ?? 0);
    }
    return d;
  }, []);

  const refreshWishlist = useCallback(async () => {
    const d = await api.wishlistIds();
    const ids = d?.success ? d.data.map(String) : [];
    setWishIds(ids);
    return ids;
  }, []);

  // ── Ochilishdagi birinchi ish ─────────────────────────────
  useEffect(() => {
    let alive = true;

    (async () => {
      const tg = tgApp();
      // Telegram ichida bo'lsa — imzolangan `initData` ni yuboramiz
      // va foydalanuvchi o'zi kiradi. Brauzerda oddiy ochilsa
      // do'kon baribir ishlaydi, faqat so'rov tarixi ko'rinmaydi.
      if (tg) {
        try { tg.ready(); tg.expand(); } catch { /* eski mijozlar */ }
        if (tg.initData) await api.authTelegram(tg.initData);
      }

      await Promise.all([refreshSession(), refreshWishlist()]);
      if (alive) setReady(true);
    })();

    return () => { alive = false; };
  }, [refreshSession, refreshWishlist]);

  /** Savatga qo'shish — tugma holatini chaqiruvchi o'zi boshqaradi */
  const addToCart = useCallback(async (id) => {
    const d = await api.addToCart(id);
    if (d?.success) {
      setCartCount(d.cart_count);
      toast("Savatga qo'shildi ✓");
    } else {
      toast(d?.message || 'Xatolik');
    }
    return d;
  }, [toast]);

  /** Sevimlilarga qo'shish/olib tashlash */
  const toggleWish = useCallback(async (id) => {
    const d = await api.toggleWish(id);
    if (!d?.success) { toast(d?.message || 'Xatolik'); return d; }

    const sid = String(id);
    setWishIds((prev) => (d.wishlisted
      ? (prev.includes(sid) ? prev : [...prev, sid])
      : prev.filter((x) => x !== sid)));

    toast(d.wishlisted ? "Sevimlilarga qo'shildi ❤️" : 'Sevimlilardan olib tashlandi');
    return d;
  }, [toast]);

  const value = useMemo(() => ({
    user, cartCount, unread, wishIds, ready, toastMsg,
    setUser, setCartCount, setUnread, setWishIds,
    toast, addToCart, toggleWish, refreshSession, refreshWishlist,
    isWished: (id) => wishIds.includes(String(id)),
  }), [user, cartCount, unread, wishIds, ready, toastMsg,
    toast, addToCart, toggleWish, refreshSession, refreshWishlist]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop faqat <ShopProvider> ichida ishlaydi');
  return ctx;
}
