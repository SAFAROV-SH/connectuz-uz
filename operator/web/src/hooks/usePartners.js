/**
 * Hamkorlar bo'limining ma'lumot qatlami. Ro'yxat umumiy — SSE
 * `partners_changed` boshqa operator tahririni darhol ko'rsatadi.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addPartner, addPartnerNote, deletePartner, deletePartnerNote, fetchPartners, fetchProductPartners,
  updatePartner, updatePartnerNote,
} from '../lib/api';

const retry = (count, error) => error?.code !== 'auth' && count < 2;

export function usePartners() {
  return useQuery({ queryKey: ['partners', 'list'], queryFn: fetchPartners, staleTime: 30000, retry });
}

/** Mahsulot hamkorlari — product manager sahifasidan, server 5 daqiqa keshlaydi. */
export function useProductPartners() {
  return useQuery({ queryKey: ['partners', 'products'], queryFn: () => fetchProductPartners(false), staleTime: 5 * 60000, retry });
}

export function usePartnerAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, data }) => ({
      add: () => addPartner(data),
      update: () => updatePartner(id, data),
      remove: () => deletePartner(id),
      addNote: () => addPartnerNote(data),
      updateNote: () => updatePartnerNote(id, data),
      removeNote: () => deletePartnerNote(id),
    }[kind])(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['partners', 'list'] }),
  });
}
