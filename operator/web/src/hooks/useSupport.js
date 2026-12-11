/**
 * Support bo'limining ma'lumot qatlami.
 *
 * Taxta bilan bir xil yondashuv: yozishmalar — serverning holati,
 * komponentniki emas. Shu tufayli suhbat ochiq turganda boshqa operator
 * javob yozsa, SSE signali keshni yangilaydi va ekrandagi yozishma ham
 * o'zi yangilanadi.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchThread, fetchThreads, sendReply, setAiPaused, setThreadClosed,
} from '../lib/api';

/**
 * Yon menyudagi belgi uchun javob kutayotganlar soni.
 *
 * Alohida, O'ZINING kaliti bilan: ro'yxat so'rovi bilan bir kalitni
 * bo'lishsa, bu yerdagi `limit: 1` javobi to'liq ro'yxatni keshda
 * siqib chiqarardi va Support bo'limi bitta suhbat ko'rsatib qolardi.
 *
 * Server `meta.unanswered` ni qidiruv va sahifadan qat'i nazar butun
 * baza bo'yicha hisoblaydi, ya'ni bitta yozuv so'rash yetarli.
 */
export function useUnansweredCount() {
  const { data } = useQuery({
    queryKey: ['support', 'unanswered-count'],
    queryFn: () => fetchThreads({ filter: 'unanswered', limit: 1 }),
    refetchInterval: 30000,
    retry: false,
  });
  return data?.meta?.unanswered || 0;
}

/** Suhbatlar ro'yxati. */
export function useThreads({ filter, q }) {
  return useQuery({
    queryKey: ['support', 'threads', filter, q],
    queryFn: () => fetchThreads({ filter, q }),
    // Ro'yxat tez eskiradi: mijoz istalgan lahzada yozishi mumkin.
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    placeholderData: (oldingi) => oldingi,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}

/**
 * Ochiq suhbat.
 *
 * `enabled` — suhbat tanlanmaganda so'rov umuman yuborilmaydi. Usiz
 * ro'yxat ochilishi bilan `undefined` bilan so'rov ketardi.
 */
export function useThread(userId) {
  return useQuery({
    queryKey: ['support', 'thread', userId],
    queryFn: () => fetchThread(userId),
    enabled: Boolean(userId),
    refetchInterval: 20000,
    placeholderData: (oldingi) => oldingi,
  });
}

/**
 * Javob yuborish.
 *
 * Optimistik EMAS. Ataylab: javob mijozning ilovasiga ketadi va uni
 * qaytarib olib bo'lmaydi. Xabarni oldindan ekranga chizib qo'yish,
 * keyin server rad etganda o'chirish — operatorni "yubordim" deb
 * adashtirardi. Shuning uchun xabar faqat server tasdiqlagach paydo
 * bo'ladi, shu vaqtgacha tugmada spinner turadi.
 */
export function useReply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, text }) => sendReply(userId, text),
    onSuccess: (_data, { userId }) => {
      // Ochiq yozishma ham, ro'yxat ham (navbat sanog'i o'zgargani uchun)
      // yangilanadi.
      qc.invalidateQueries({ queryKey: ['support', 'thread', userId] });
      qc.invalidateQueries({ queryKey: ['support', 'threads'] });
      qc.invalidateQueries({ queryKey: ['support', 'unanswered-count'] });
    },
  });
}

/**
 * Suhbatni yakunlash / qaytadan ochish.
 *
 * Yon menyudagi belgi ham yangilanadi (`unanswered-count`): yakunlangan
 * suhbat navbatdan chiqadi, ya'ni son darhol kamayishi kerak. Faqat
 * ro'yxat yangilansa, belgi eski sonda qolib, operator navbatda hamon
 * ish bordek ko'rardi.
 */
export function useCloseThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, closed }) => setThreadClosed(userId, closed),
    onSuccess: (_data, { userId }) => {
      qc.invalidateQueries({ queryKey: ['support', 'thread', userId] });
      qc.invalidateQueries({ queryKey: ['support', 'threads'] });
      qc.invalidateQueries({ queryKey: ['support', 'unanswered-count'] });
    },
  });
}

/**
 * AI'ni to'xtatish / qayta yoqish — operator suhbatni o'z qo'liga oladi.
 * «Yakunlash» ham AI'ni qayta yoqadi (server tomonida).
 */
export function useAiPause() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, paused }) => setAiPaused(userId, paused),
    onSuccess: (_data, { userId }) => {
      qc.invalidateQueries({ queryKey: ['support', 'thread', userId] });
      qc.invalidateQueries({ queryKey: ['support', 'threads'] });
      qc.invalidateQueries({ queryKey: ['support', 'unanswered-count'] });
    },
  });
}
