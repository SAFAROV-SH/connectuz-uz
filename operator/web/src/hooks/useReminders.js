/**
 * Eslatmalar bo'limining ma'lumot qatlami.
 *
 * Holat serverniki va UMUMIY: boshqa operator eslatma qo'shsa yoki
 * bajarsa, SSE `reminders_changed` signali `['reminders']` keshini
 * yangilaydi. Har daqiqada zaxira so'rov — muddat kelganini belgi
 * SSE'siz ham ko'rsatsin (vaqt o'tishi signal yubormaydi).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createReminder, deleteReminder, fetchReminderOperators, fetchReminderOrder, fetchReminders,
  fetchRemindersBadge, lookupReminderOrder, setReminderDone, snoozeReminder, updateReminder,
} from '../lib/api';

const retry = (count, error) => error?.code !== 'auth' && count < 2;

/** Yon menyudagi belgi — menga tegishli, muddati bugun yoki o'tgan. */
export function useRemindersBadge() {
  const { data } = useQuery({
    queryKey: ['reminders', 'badge'],
    queryFn: fetchRemindersBadge,
    refetchInterval: 60000,
    retry: false,
  });
  return data?.data || 0;
}

export function useReminders({ status, q, assignee }) {
  return useQuery({
    queryKey: ['reminders', 'list', status, q, assignee],
    queryFn: () => fetchReminders({ status, q, assignee }),
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
    placeholderData: (oldingi) => oldingi,
    retry,
  });
}

export function useReminderOperators() {
  return useQuery({
    queryKey: ['reminders', 'operators'],
    queryFn: fetchReminderOperators,
    staleTime: 5 * 60000,
    retry,
  });
}

export function useReminderOrder(key) {
  return useQuery({
    queryKey: ['reminders', 'order', key],
    queryFn: () => fetchReminderOrder(key),
    enabled: Boolean(key),
    staleTime: 30000,
    retry: false,
  });
}

/** Forma: buyurtma raqami to'liq yozilganda bazadan tekshiradi. */
export function useOrderLookup(q) {
  const k = String(q || '').trim();
  return useQuery({
    queryKey: ['reminders', 'order-lookup', k.toUpperCase()],
    queryFn: () => lookupReminderOrder(k),
    enabled: /^(ORD-)?[0-9A-Z]{8}$/i.test(k),
    staleTime: 60000,
    retry: false,
  });
}

/** Barcha amallar — muvaffaqiyatdan keyin ro'yxat va belgi yangilanadi. */
export function useReminderAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, data }) => ({
      create: () => createReminder(data),
      update: () => updateReminder(id, data),
      snooze: () => snoozeReminder(id, data.dueAt),
      done: () => setReminderDone(id, true, data?.comment),
      reopen: () => setReminderDone(id, false),
      remove: () => deleteReminder(id),
    }[kind])(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['reminders'] }),
  });
}
