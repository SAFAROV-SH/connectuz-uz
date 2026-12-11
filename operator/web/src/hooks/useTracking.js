/**
 * Pochtalar bo'limining ma'lumot qatlami.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  checkShipments, fetchDictionary, fetchHiddenShipments, fetchOrderItems, fetchShipment, fetchShipments,
  fetchTrackingStats, hideShipments, refreshLive, restoreShipments,
} from '../lib/api';
import { PAGE_SIZE } from '../config/tracking';

/**
 * Status ma'lumotnomasi.
 *
 * Deyarli o'zgarmaydi (tashuvchi yangi status qo'shgandagina), shuning
 * uchun uzoq muddat keshda turadi — har sahifa ochilganda qayta
 * so'ralishining ma'nosi yo'q.
 */
export function useDictionary() {
  return useQuery({
    queryKey: ['tracking', 'dictionary'],
    queryFn: fetchDictionary,
    staleTime: 60 * 60 * 1000,   // 1 soat
    retry: 1,
  });
}

/** Sanoq kartalari. */
export function useTrackingStats(days = 30) {
  return useQuery({
    queryKey: ['tracking', 'stats', days],
    queryFn: () => fetchTrackingStats(days),
    refetchInterval: 60000,
    placeholderData: (oldingi) => oldingi,
  });
}

/**
 * Jo'natmalar ro'yxati - `offset` bo'yicha sahifalab.
 *
 * -- NEGA SAHIFALASH KERAK --------------------------------------
 *
 * Kuzatuv API'si `limit` ni 200 da cheklaydi, jo'natmalar esa undan
 * ko'p. Ilgari ro'yxat bitta `limit=100` so'rovi bilan olinardi va
 * qolgani operatorga UMUMAN ko'rinmasdi: sarlavhada "jami 261 ta" deb
 * yozilardi, lekin 101-chisiga yetish yo'li yo'q edi.
 *
 * Shuning uchun `useInfiniteQuery`: har "Yana yuklash" keyingi bo'lakni
 * qo'shadi, `hasNextPage` esa API'ning o'z javobidan (`meta.hasNextPage`)
 * olinadi - sonni bu yerda qayta hisoblash kerak emas.
 *
 * 45 soniyada avtomatik yangilanadi va bu YUKLANGAN HAMMA bo'lakni
 * qamraydi, aks holda operator ochib qo'ygan ikkinchi sahifa muzlab
 * qolardi. Ro'yxat saqlangan ma'lumotdan o'qiydi, tashuvchining
 * API'siga chiqmaydi (`?live=true` faqat tafsilot oynasida) - shuning
 * uchun bir necha bo'lakni qayta so'rash arzon.
 */
export function useShipments(filter) {
  return useInfiniteQuery({
    queryKey: ['tracking', 'shipments', filter],
    queryFn: ({ pageParam }) => fetchShipments({ ...filter, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    // Keyingi bo'lakning boshlanish nuqtasi API bergan `meta` dan
    // hisoblanadi. `hasNextPage` false bo'lsa `undefined` qaytadi va
    // react-query "oxiri" deb biladi - tugma o'zi yo'qoladi.
    getNextPageParam: (oxirgi) => (oxirgi?.meta?.hasNextPage
      ? (oxirgi.meta.offset ?? 0) + (oxirgi.meta.limit ?? PAGE_SIZE)
      : undefined),
    refetchInterval: 45000,
    refetchOnWindowFocus: true,
    placeholderData: (oldingi) => oldingi,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}

/**
 * Bitta jo'natma.
 *
 * `live` kalitning bir qismi: jonli tekshiruv natijasi saqlangan
 * ma'lumotning ustiga yozilib ketmasin — ikkalasi alohida keshda tursin.
 */
export function useShipment(key, live = false) {
  return useQuery({
    queryKey: ['tracking', 'shipment', key, live],
    queryFn: () => fetchShipment(key, live),
    enabled: Boolean(key),
    retry: 0,
  });
}

/**
 * Jo'natmaning BUYURTMA TARKIBI.
 *
 * Alohida so'rov: kuzatuv API'si mahsulotlarni bermaydi, ular bizning
 * bazamizdan o'qiladi. Shuning uchun u jo'natma so'roviga qo'shib
 * yuborilmaydi — aks holda ro'yxatdagi har qator uchun ham baza
 * so'rovi ketardi, holbuki tarkib faqat oyna ochilganda kerak.
 *
 * Tarkib o'zgarmaydi (buyurtma allaqachon yig'ilib jo'natilgan), shuning
 * uchun kesh uzoq turadi va qayta so'ralmaydi.
 */
export function useOrderItems(orderId) {
  return useQuery({
    queryKey: ['tracking', 'items', orderId],
    queryFn: () => fetchOrderItems(orderId),
    enabled: Boolean(orderId),
    staleTime: 10 * 60 * 1000,
    retry: 0,
  });
}

/** Belgilanganlarni bitta so'rovda tekshirish. */
export function useBatchCheck() {
  return useMutation({ mutationFn: (ids) => checkShipments(ids) });
}

/**
 * Jo'natmalarni tashuvchidan JONLI tekshiradi.
 *
 * ── NEGA KERAK ───────────────────────────────────────────────────
 *
 * Ro'yxat gateway SAQLAGAN holatni beradi, uni esa poller to'ldiradi.
 * Poller orqada qolsa — yoki bekor qilingan buyurtmani kuzatishdan
 * to'xtasa — panel eskirgan holatni ko'rsatadi va buni bilmaydi ham.
 * Aniqlangan misol: `MM215388278UZ` bazada `unassigned`, UzPost esa
 * `returned_to_origin` deydi; shu sababli qaytgan jo'natma
 * "Qaytarildi" sanog'iga kirmasdi.
 *
 * Shuning uchun panel ochilganda holatlar qayta so'raladi. Backend
 * so'rovlarni cheklangan qamrov bilan yuboradi va natijani qisqa
 * muddat keshda saqlaydi.
 *
 * `refetchOnMount: 'always'` — sahifa har yangilanganda jonli javob
 * olinishi SHART, kesh ko'rsatilib qo'yilmasin.
 */
export function useLiveStatuses(ids) {
  const kalit = ids.join(',');
  return useQuery({
    queryKey: ['tracking', 'live', kalit],
    queryFn: () => refreshLive(ids),
    enabled: ids.length > 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    // Tashuvchiga har 45 soniyada 100 ta so'rov tashlamaslik uchun
    // ro'yxatdan ko'ra kamroq: 2 daqiqa.
    refetchInterval: 120000,
    staleTime: 0,
    retry: 0,
  });
}

/**
 * Yashirilgan jo'natmalar — panelning o'z ro'yxati.
 *
 * Boshqa operator yashirsa SSE (`tracking_hidden_changed`) keshni
 * yangilaydi; zaxira sifatida 60 soniyada bir marta so'raladi.
 */
export function useHiddenShipments() {
  return useQuery({
    queryKey: ['tracking', 'hidden'],
    queryFn: fetchHiddenShipments,
    refetchInterval: 60000,
    placeholderData: (oldingi) => oldingi,
    retry: 1,
  });
}

/** Yashirish va qaytarish — muvaffaqiyatdan keyin ro'yxat yangilanadi. */
export function useHideShipments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ restore, items, ids }) => (restore ? restoreShipments(ids) : hideShipments(items)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['tracking', 'hidden'] }),
  });
}
