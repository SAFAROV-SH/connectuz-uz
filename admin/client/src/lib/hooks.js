import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api, qs } from './api';
import { enableNotifications, isEnabled, setEnabled, permission } from './notify';

/**
 * GET so'rovi uchun qisqartma: useList('products', '/products', { page })
 * `options` — react-query sozlamalari (masalan `placeholderData`).
 */
export function useList(key, path, params, options) {
  return useQuery({
    queryKey: params ? [key, params] : [key],
    queryFn: () => api.get(`${path}${params ? qs(params) : ''}`),
    ...options,
  });
}

/**
 * Yozish amallari uchun umumiy mutatsiya:
 * muvaffaqiyatda toast ko'rsatadi va bog'liq so'rovlarni yangilaydi.
 */
export function useAction(fn, { invalidate = [], onSuccess, success } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      toast.success(success ?? data?.message ?? 'Bajarildi');
      invalidate.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onSuccess?.(data, vars);
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Qidiruv maydonini kechiktirib yuborish — har harfda so'rov ketmasligi uchun */
export function useDebounced(value, ms = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** Qorong'i/yorug' rejim — xodimlar paneli va hamkor kabineti uchun umumiy */
export function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('connect_theme') !== 'light');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('connect_theme', dark ? 'dark' : 'light');
  }, [dark]);
  return [dark, setDark];
}

/** Bildirishnoma yoqilgan-yoqilmaganini boshqaradi (qo'ng'iroq tugmasi uchun) */
export function useNotifications() {
  const [on, setOn] = useState(() => isEnabled() && permission() === 'granted');

  const toggle = async () => {
    if (on) {
      setEnabled(false);
      setOn(false);
      toast('Bildirishnomalar o‘chirildi');
      return;
    }
    const perm = await enableNotifications();
    if (perm === 'granted' || perm === 'unsupported') {
      setOn(true);
      toast.success('Bildirishnomalar yoqildi');
    } else if (perm === 'denied') {
      toast.error('Brauzer bildirishnomani bloklagan. Manzil satridagi qulf belgisidan ruxsat bering');
    }
  };

  return { on, toggle };
}

/**
 * Voqealar tasmasini davriy so'rab turadi va yangilarini `onEvent` ga uzatadi.
 * Birinchi so'rovda faqat kursor olinadi — kabinet ochilganda eski voqealar
 * to'satdan bildirishnoma bo'lib yog'ilmasligi uchun.
 */
export function useLiveEvents(path, { enabled = true, onEvent } = {}) {
  const cursor = useRef(null);
  const handler = useRef(onEvent);
  handler.current = onEvent;

  return useQuery({
    queryKey: ['live-events', path],
    enabled,
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    gcTime: 0,
    queryFn: async () => {
      const first = cursor.current === null;
      const res = await api.get(`${path}${first ? '' : `?after=${cursor.current}`}`);
      cursor.current = res.lastId ?? 0;
      if (!first) (res.events ?? []).forEach((e) => handler.current?.(e));
      return res;
    },
  });
}

/** Modal oynalar holatini boshqarish: open/close/payload */
export function useModal() {
  const [state, setState] = useState({ open: false, data: null });
  return {
    ...state,
    show: (data = null) => setState({ open: true, data }),
    hide: () => setState({ open: false, data: null }),
  };
}
