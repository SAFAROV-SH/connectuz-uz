/**
 * Izohlar bo'limining ma'lumot qatlami.
 *
 * Support bilan bir xil yondashuv: holat serverniki. Boshqa operator
 * izohni tasdiqlasa yoki javob yozsa, SSE `comments_changed` signali
 * `['comments']` keshini yangilaydi va ekran o'zi yangilanadi.
 *
 * Amallar optimistik EMAS: ular mijozga bildirishnoma yuboradi va
 * jonli vitrinani o'zgartiradi — natija faqat server tasdiqlagach
 * ko'rinadi.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addReplyTemplate, aiReplyDraft, approveComment, deleteReplyTemplate, fetchComments,
  fetchCommentsWaiting, fetchReplyTemplates, rejectComment, removeCommentReply, replyComment,
  restoreComment, updateReplyTemplate,
} from '../lib/api';

/** Yon menyudagi belgi — tasdiq kutayotgan izohlar soni. */
export function useWaitingComments() {
  const { data } = useQuery({
    queryKey: ['comments', 'waiting-count'],
    queryFn: fetchCommentsWaiting,
    refetchInterval: 60000,
    retry: false,
  });
  return data?.data || 0;
}

export function useComments({ filter, q, rating, limit }) {
  return useQuery({
    queryKey: ['comments', 'list', filter, q, rating, limit],
    queryFn: () => fetchComments({ filter, q, rating, limit }),
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
    placeholderData: (oldingi) => oldingi,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}

/** Barcha amallar uchun bitta ilgak — muvaffaqiyatdan keyin hamma ro'yxat va belgi yangilanadi. */
export function useCommentAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, text }) => ({
      approve: () => approveComment(id),
      reply: () => replyComment(id, text),
      unreply: () => removeCommentReply(id),
      reject: () => rejectComment(id, text),
      restore: () => restoreComment(id),
    }[kind])(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['comments'] }),
  });
}

/** Tayyor javoblar — umumiy, SSE `reply_templates_changed` bilan yangilanadi. */
export function useReplyTemplates() {
  return useQuery({
    queryKey: ['reply-templates'],
    queryFn: fetchReplyTemplates,
    staleTime: 60000,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}

export function useTemplateAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, data }) => ({
      add: () => addReplyTemplate(data),
      update: () => updateReplyTemplate(id, data),
      remove: () => deleteReplyTemplate(id),
    }[kind])(),
    onSettled: () => qc.invalidateQueries({ queryKey: ['reply-templates'] }),
  });
}

/** AI qoralama — kesh yo'q: har bosishda yangi variant. */
export function useAiDraft() {
  return useMutation({ mutationFn: (id) => aiReplyDraft(id) });
}
