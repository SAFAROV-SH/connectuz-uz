/**
 * Buyurtma yaratish bo'limining ma'lumot qatlami.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createOrder, fetchPickupOffices, quoteOrder, searchCustomers, searchProducts,
} from '../lib/api';
import { shaklniYubor } from '../config/new-order';

/**
 * Yozishni kechiktiradi.
 *
 * Har bosilgan harf uchun so'rov yuborilsa, operator "quloqchin" deb
 * yozguncha sakkizta so'rov ketardi va ular bir-birini quvib yetib,
 * ro'yxat miltillab turardi.
 */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Mahsulot qidiruvi. */
export function useProductSearch(q, enabled = true) {
  const kech = useDebounced(q, 300);
  return useQuery({
    queryKey: ['catalog', 'products', kech],
    queryFn: () => searchProducts(kech),
    enabled,
    // Katalog tez-tez o'zgarmaydi, lekin QOLDIQ o'zgaradi — shuning
    // uchun kesh qisqa: operator ro'yxatda "3 dona qoldi" deb
    // ko'rgan narsasi yaratish paytida yo'q bo'lib chiqmasin.
    staleTime: 30 * 1000,
    placeholderData: (oldingi) => oldingi,
  });
}

/** Mijoz qidiruvi — 3 belgidan boshlab. */
export function useCustomerSearch(q) {
  const kech = useDebounced(q, 300);
  return useQuery({
    queryKey: ['customers', kech],
    queryFn: () => searchCustomers(kech),
    enabled: kech.trim().length >= 3,
    staleTime: 60 * 1000,
  });
}

/** Pochta bo'limlari — tashuvchi bo'yicha. */
export function usePickupOffices(carrier, q) {
  const kech = useDebounced(q, 300);
  return useQuery({
    queryKey: ['pickup-offices', carrier, kech],
    queryFn: () => fetchPickupOffices(carrier, kech),
    enabled: Boolean(carrier),
    // Bo'limlar ro'yxati deyarli o'zgarmaydi — bir xil so'rovni
    // qayta-qayta yuborishning ma'nosi yo'q.
    staleTime: 10 * 60 * 1000,
    placeholderData: (oldingi) => oldingi,
  });
}

/**
 * HISOB — serverdan.
 *
 * ── NEGA HAR O'ZGARISHDA SO'RALADI ───────────────────────────────
 *
 * Summa brauzerda hisoblanmaydi: narx mahsulot hujjatida, yetkazish
 * qoidasi esa serverda. Ikkalasini bu yerda takrorlash — ekrandagi
 * son bilan bazaga yoziladigan sonni bir-biridan uzib qo'yish demak.
 *
 * So'rov hech narsa yozmaydi, shuning uchun uni tez-tez chaqirish
 * xavfsiz. Kechikish (400 ms) faqat tarmoqni ayash uchun.
 */
export function useQuote(form) {
  const yuk = shaklniYubor(form);
  // Hisobga TA'SIR QILADIGAN qism — kesh kaliti shundan. Izoh yoki
  // qabul qiluvchining ismi o'zgarganda qayta hisoblashning hojati yo'q.
  const kalit = JSON.stringify({
    products: yuk.products,
    deliveryType: yuk.deliveryType,
    pickupType: yuk.pickupType,
    promoCode: yuk.promoCode,
    deliveryFee: yuk.deliveryFee,
    userId: yuk.userId,
  });
  const kech = useDebounced(kalit, 400);

  return useQuery({
    queryKey: ['order-quote', kech],
    queryFn: () => quoteOrder(JSON.parse(kech)),
    // `enabled` KECHIKTIRILGAN kalitdan o'qiydi, shakldan emas.
    //
    // Aks holda birinchi mahsulot qo'shilganda shart darhol rost
    // bo'lardi, kalit esa hali eski (bo'sh) holatda turardi — va
    // serverga `products: []` ketib, "Mahsulot tanlanmagan" xatosi
    // qaytardi. Operator uchun bu bir lahzalik qizil xabar bo'lib
    // ko'rinardi: mahsulot qo'shilgan, ekranda esa "tanlanmagan".
    enabled: JSON.parse(kech).products.length > 0,
    // Xato ham natija: "promokod ishlamaydi", "variant yo'q" — bularni
    // operator ko'rishi kerak, shuning uchun qayta urinilmaydi.
    retry: 0,
    placeholderData: (oldingi) => oldingi,
  });
}

/**
 * BUYURTMA YARATISH.
 *
 * ── OPTIMISTIK EMAS ──────────────────────────────────────────────
 *
 * Bu amalni orqaga qaytarib bo'lmaydi: ombor qoldig'i kamayadi,
 * promokod yonadi va mijozga bildirishnoma ketadi. Kartani oldindan
 * ko'rsatib qo'yish yolg'on ishonch berardi — operator "yaratildi" deb
 * o'ylab, aslida server rad etgan bo'lardi.
 */
export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form) => createOrder(shaklniYubor(form)),
    onSuccess: () => {
      // Buyurtma tasdiqlangan holda tug'iladi, ya'ni taxtaning
      // "Tasdiqlandi" ustunida darhol ko'rinishi kerak.
      qc.invalidateQueries({ queryKey: ['crm'] });
      // Qoldiq kamaydi — katalogdagi sonlar eskirdi.
      qc.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
}
