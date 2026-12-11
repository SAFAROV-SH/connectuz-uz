/**
 * Taxtaning ma'lumot qatlami.
 *
 * ── SERVER HOLATI KOMPONENT ICHIDA EMAS ──────────────────────────
 *
 * Buyurtmalar ro'yxati — serverning holati, komponentniki emas. U
 * TanStack Query keshida yashaydi. Shuning uchun:
 *
 *   · bir nechta komponent (taxta va ochiq modal) BITTA nusxani ko'radi,
 *     ya'ni modal ochiq turganda ro'yxat yangilansa, modaldagi ma'lumot
 *     ham yangilanadi — eski nusxa qotib qolmaydi;
 *   · SSE signali kelganda bitta `invalidateQueries` yetadi — qaysi
 *     komponent qayerda turganini bilish shart emas.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addOrderNote, cancelOrder, confirmOrder, fetchBoard, fetchCustomerOrders, markNoAnswer, moveStage,
  outOfStockOrder, reopenOrder, unconfirmOrder,
} from '../lib/api';
import { COLUMN_BY_KEY } from '../config/board';

/** Kesh kaliti: filtr o'zgarsa, bu boshqa so'rov. */
const KEY = (filter) => ['crm', filter.from || null, filter.to || null, filter.deliveryType || null];

export function useBoard(filter) {
  return useQuery({
    queryKey: KEY(filter),
    queryFn: () => fetchBoard(filter),

    // Zaxira: SSE uzilib qolsa ham taxta yangilanib tursin. 30 soniya —
    // operator sezmaydigan, lekin serverni ham qiynamaydigan oraliq.
    refetchInterval: 30000,

    // Boshqa oynaga o'tib qaytganda darhol yangilansin: operator nonushta
    // qilib kelganda eski navbatni ko'rmasin.
    refetchOnWindowFocus: true,

    // Yangi ma'lumot kelguncha eskisi ekranda qoladi. Usiz har
    // yangilanishda taxta bir lahza bo'shab, kartalar sakrab ketardi.
    placeholderData: (oldiningi) => oldiningi,

    // Seans tugagan bo'lsa qayta urinishning ma'nosi yo'q — kirish
    // oynasi baribir chiqadi.
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}

/**
 * Bosqichni ko'chirish — OPTIMISTIK.
 *
 * Karta darhol yangi ustunga o'tadi, server rad etsa orqaga qaytadi.
 * Ansiz sudrab tashlangan karta javob kelguncha eski joyida turardi va
 * sekin internetda "ishlamadi" bo'lib ko'rinardi — operator esa uni
 * qayta-qayta sudrardi.
 */
export function useMoveStage(filter) {
  const qc = useQueryClient();
  const key = KEY(filter);

  return useMutation({
    mutationFn: ({ id, stage, note }) => moveStage(id, stage, note),

    onMutate: async ({ id, stage }) => {
      // Ketayotgan so'rov keshni bizdan KEYIN eski ma'lumot bilan
      // ustiga yozib yuborishi mumkin — shuning uchun avval to'xtatamiz.
      await qc.cancelQueries({ queryKey: key });
      const oldingi = qc.getQueryData(key);

      qc.setQueryData(key, (eski) => eski && {
        ...eski,
        data: eski.data.map((o) => (o._id === id
          ? { ...o, crmStage: stage, crmStageAt: stage ? new Date().toISOString() : null }
          : o)),
      });

      return { oldingi };
    },

    // Server rad etdi — keshni so'rovdan OLDINGI holatiga qaytaramiz.
    onError: (_err, _vars, ctx) => {
      if (ctx?.oldingi) qc.setQueryData(key, ctx.oldingi);
    },

    // Yutgan ham, yutqazgan ham serverdan haqiqiy holatni qayta so'raydi:
    // boshqa operator shu orada nimadir qilgan bo'lishi mumkin.
    onSettled: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

/**
 * "Javob bermadi" — rejadagi keyingi urinish.
 *
 * ── ATAYLAB OPTIMISTIK EMAS ──────────────────────────────────────
 *
 * Kartani oldindan ko'chirib qo'yish uchun brauzer keyingi bosqichni
 * va keyingi qo'ng'iroq vaqtini O'ZI hisoblashi kerak bo'lardi — ya'ni
 * reja serverda ham, bu yerda ham yozilardi. Reja o'zgarganda esa
 * kartada bir vaqt, bazada boshqa vaqt turardi.
 *
 * Shuning uchun javob serverdan kutiladi. Bu paytda FAQAT o'sha kartada
 * spinner turadi (`busyId`), butun taxta bloklanmaydi — kutish bir
 * soniyadan oshmaydi.
 */
export function useNoAnswer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }) => markNoAnswer(id, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

/**
 * Holatni o'zgartirmasdan izoh qo'shish.
 *
 * "Mijoz kechqurun qayta qo'ng'iroq qilishni so'radi" — bu ma'lumot
 * keyingi operatorga kerak, lekin kartani hech qayerga ko'chirmaydi.
 */
export function useNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }) => addOrderNote(id, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

/**
 * Tasdiqlash va bekor qilish — OPTIMISTIK EMAS.
 *
 * Ataylab: bular qaytarib bo'lmaydigan amallar (ombor qoldig'i qaytadi,
 * mijozga bildirishnoma ketadi). Kartani oldindan yakuniy ustunga
 * ko'chirib qo'yish operatorga "bo'ldi" degan yolg'on ishonch berardi —
 * server rad etsa (boshqa operator ulgurgan bo'lsa) karta orqaga
 * sakrardi va operator nima sodir bo'lganini tushunmasdi.
 */
export function useConfirm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, sources }) => confirmOrder(id, sources),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

export function useOutOfStock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rows }) => outOfStockOrder(id, rows),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

export function useCancel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }) => cancelOrder(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

/**
 * Yakuniy ustundan qaytarish — optimistik EMAS (tasdiqlash kabi):
 * tiklash ombor qoldig'ini qayta yechadi va omborda yetmasa rad etiladi.
 */
export function useUnconfirm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage }) => unconfirmOrder(id, stage),
    onSettled: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

export function useReopen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, target }) => reopenOrder(id, target),
    onSettled: () => qc.invalidateQueries({ queryKey: ['crm'] }),
  });
}

/**
 * Buyurtmalarni ustunlarga taqsimlaydi va har birini saralaydi.
 *
 * ── HAR USTUNDA TEPADA TURADIGAN NARSA BOSHQA ────────────────────
 *
 *   `oldest`      "Yangi buyurtma" — eng ESKISI tepada. Qo'ng'iroq
 *                 navbati: eng uzoq kutgan mijoz birinchi.
 *   `nextCall`    "Qayta aloqa (1)" va "(2)" — qo'ng'iroq VAQTI
 *                 kelgani tepada. Bu ustunlarda "oxirgi harakat
 *                 tepada" qoidasi teskari ishlardi: hozirgina
 *                 ko'chirilgan (ya'ni yana bir soat kutadigan) karta
 *                 tepaga chiqib, navbati kelgani pastda qolardi.
 *   `oldestMoved` "Qayta aloqa (3)" — rejasi tugagan, ya'ni keyingi
 *                 qo'ng'iroq vaqti yo'q. Eng uzoq osilib turgani
 *                 tepada: u eng ko'p pulni ushlab turibdi.
 *   `recent`      yakuniy ustunlar — oxirgi harakat tepada, operator
 *                 hozirgina nima qilganini darhol ko'rsin.
 */
export function groupByColumn(orders, columnOf) {
  const guruh = {};
  for (const o of orders || []) {
    const k = columnOf(o);
    (guruh[k] ||= []).push(o);
  }

  const son = (v) => {
    const t = new Date(v).getTime();
    return Number.isFinite(t) ? t : null;
  };

  for (const [k, list] of Object.entries(guruh)) {
    const col = COLUMN_BY_KEY[k];
    const vaqt = (o) => son(col?.movedAtField ? (o[col.movedAtField] || o.updatedAt) : o.createdAt) || 0;

    if (col?.sort === 'nextCall') {
      // Vaqti yo'q karta (reja buzilgan yoki eski hujjat) — ENG OXIRIGA.
      // Uni tepaga chiqarish "hozir qo'ng'iroq qiling" degan yolg'on
      // signal berardi.
      list.sort((a, b) => {
        const av = son(a.crmNextCallAt);
        const bv = son(b.crmNextCallAt);
        if (av == null && bv == null) return vaqt(a) - vaqt(b);
        if (av == null) return 1;
        if (bv == null) return -1;
        return av - bv;
      });
      continue;
    }

    if (col?.sort === 'oldest') {
      list.sort((a, b) => son(a.createdAt) - son(b.createdAt));
      continue;
    }

    if (col?.sort === 'oldestMoved') {
      list.sort((a, b) => vaqt(a) - vaqt(b));
      continue;
    }

    list.sort((a, b) => vaqt(b) - vaqt(a));
  }
  return guruh;
}

/**
 * Mijozning buyurtmalar tarixi — buyurtma oynasi uchun, 4 tadan.
 *
 * Kalit `crm` ostida: tasdiqlash, bekor qilish va SSE signali
 * `['crm']` ni yangilaganda tarixdagi holat ham o'zi yangilanadi.
 * Optimistik yangilanishlar esa faqat taxtaning ANIQ kalitiga yozadi,
 * ya'ni bu bo'laklangan keshga tegmaydi.
 */
export const HISTORY_PAGE = 4;

export function useCustomerOrders(userId) {
  return useInfiniteQuery({
    queryKey: ['crm', 'customer-orders', userId],
    queryFn: ({ pageParam }) => fetchCustomerOrders(userId, { limit: HISTORY_PAGE, offset: pageParam }),
    enabled: Boolean(userId),
    initialPageParam: 0,
    getNextPageParam: (oxirgi) => (oxirgi?.meta?.hasNextPage
      ? (oxirgi.meta.offset ?? 0) + (oxirgi.meta.limit ?? HISTORY_PAGE)
      : undefined),
    staleTime: 60000,
    retry: (count, error) => error?.code !== 'auth' && count < 2,
  });
}
