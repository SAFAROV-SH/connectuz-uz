/**
 * Mijozlar fikri — ma'lumot qatlami.
 *
 * Bo'lim faqat o'qiydi, shuning uchun SSE signali yo'q: yangi fikr
 * so'rovnomadan (PHP) keladi va panel undan bexabar. O'rniga davriy
 * so'rov — fikrlar kuniga bir necha marta keladi, bir daqiqa yetarli.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchFeedback, fetchFeedbackToday } from '../lib/api';

/** Yon menyudagi belgi — bugun kelgan fikrlar soni. */
export function useFeedbackToday() {
  const { data } = useQuery({
    queryKey: ['feedback', 'today'],
    queryFn: fetchFeedbackToday,
    refetchInterval: 120000,
    retry: false,
  });
  return data?.data || 0;
}

export function useFeedback(filter) {
  return useQuery({
    queryKey: ['feedback', 'list', filter],
    queryFn: () => fetchFeedback(filter),
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
    placeholderData: (oldingi) => oldingi,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}
