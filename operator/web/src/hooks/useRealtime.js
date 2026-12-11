/**
 * SSE oqimi — taxtani boshqa operatorlar harakatidan xabardor qiladi.
 *
 * ── FAQAT CRM SO'ROVI YANGILANADI ────────────────────────────────
 *
 * `invalidateQueries` ataylab `['crm']` bilan cheklangan. Butun keshni
 * yangilash (`invalidateQueries()` argumentsiz) boshqa ro'yxatlarni ham
 * qayta so'rardi — har kartani surishda bir nechta ortiqcha so'rov.
 *
 * ── BU SIGNAL BILDIRISHNOMA EMAS ─────────────────────────────────
 *
 * `crm_board_changed` ichida sarlavha ham, matn ham yo'q — u "ro'yxatni
 * qayta so'ra" buyrug'i. Shuning uchun u hech qanday bildirishnomalar
 * ro'yxatiga qo'shilmaydi va ekranda ko'rinmaydi.
 */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { streamUrl } from '../lib/api';

export function useRealtime() {
  const qc = useQueryClient();
  const [ulangan, setUlangan] = useState(false);

  useEffect(() => {
    const es = new EventSource(streamUrl(), { withCredentials: true });

    const yangila = () => qc.invalidateQueries({ queryKey: ['crm'] });

    es.addEventListener('ready', () => setUlangan(true));

    // Boshqa operator kartani ko'chirdi / tasdiqladi / bekor qildi.
    es.addEventListener('crm_board_changed', yangila);

    // Support: boshqa operator javob yozdi. Bu yerda ham faqat kerakli
    // so'rovlar yangilanadi — taxtaga tegilmaydi.
    es.addEventListener('support_changed', () => {
      qc.invalidateQueries({ queryKey: ['support'] });
    });

    // Izohlar: boshqa operator tasdiqladi / javob yozdi / o'chirdi.
    es.addEventListener('comments_changed', () => {
      qc.invalidateQueries({ queryKey: ['comments'] });
    });

    // Tayyor javoblar: boshqa operator shablon qo'shdi / o'zgartirdi.
    es.addEventListener('reply_templates_changed', () => {
      qc.invalidateQueries({ queryKey: ['reply-templates'] });
    });

    // Pochtalar: boshqa operator jo'natmani yashirdi yoki qaytardi.
    es.addEventListener('tracking_hidden_changed', () => {
      qc.invalidateQueries({ queryKey: ['tracking', 'hidden'] });
    });

    // Eslatmalar: boshqa operator qo'shdi / bajardi / surdi.
    es.addEventListener('reminders_changed', () => {
      qc.invalidateQueries({ queryKey: ['reminders'] });
    });

    // Hamkorlar: boshqa operator hamkor yoki qoida qo'shdi / o'zgartirdi.
    es.addEventListener('partners_changed', () => {
      qc.invalidateQueries({ queryKey: ['partners', 'list'] });
    });

    // Yangi buyurtma kelganda ham taxta o'zi yangilansin — operator
    // sahifani qo'lda yangilab o'tirmasin.
    es.addEventListener('new_order', yangila);

    es.onerror = () => {
      // `EventSource` uzilganda O'ZI qayta ulanadi, shuning uchun bu
      // yerda qayta ulanish kodi yo'q — faqat holatni belgilaymiz.
      // Taxta bu paytda ham yangilanib turadi: `useBoard` dagi 30
      // soniyalik zaxira so'rov aynan shuning uchun qo'yilgan.
      setUlangan(false);
    };

    return () => es.close();
  }, [qc]);

  return { ulangan };
}
