/**
 * Qidiruv oqimi (SSE).
 *
 * Server har bir marketplace natijasini tayyor bo'lishi bilan alohida
 * yuboradi, shuning uchun natijalar hammasi kelishini kutmasdan ekranga
 * chiqadi. Hodisalar tartibi:
 *
 *   start → source (har manba) → filter (har manba) → update (Uzum sotuv
 *   soni, keyinroq) → done (analitika)
 *
 * `filter` — AI mos kelish tekshiruvi natijasi. U mahsulotlardan KEYIN
 * keladi: avval hammasi ko'rsatiladi, keyin mos kelmaganlari so'nadi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl } from '../lib/api.js';

const emptyState = {
  query: '',
  status: 'idle',        // idle | running | done | error
  products: [],
  sources: {},           // id -> {name, ok, count, ms, cached, pending, error}
  dropped: new Map(),    // uid -> sabab ("aksessuar" | "boshqa" | "model" | …)
  filter: null,          // {ok, total, removed, kept, reasons{}, profile, error}
  analytics: null,
  error: null,
};

export function useSearchStream() {
  const [state, setState] = useState(emptyState);
  const esRef = useRef(null);

  const stop = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback((query, { sources, limit, fresh, ai }) => {
    stop();
    const q = query.trim();
    if (!q || !sources.length) return;

    setState({
      ...emptyState,
      query: q,
      status: 'running',
      dropped: new Map(),
      // Har bir manba darhol "qidirilmoqda" holatida ko'rinadi — foydalanuvchi
      // qaysi biri qolib ketayotganini kutish davomida ko'rib turadi.
      sources: Object.fromEntries(sources.map((s) => [s, { pending: 'search' }])),
    });

    const es = new EventSource(apiUrl('stream', {
      q, sources: sources.join(','), limit,
      fresh: fresh ? 1 : undefined,
      ai: ai ? undefined : 0,
    }));
    esRef.current = es;

    es.addEventListener('source', (ev) => {
      const r = JSON.parse(ev.data);
      setState((st) => ({
        ...st,
        products: [...st.products, ...(r.products || [])],
        sources: { ...st.sources, [r.source]: {
          name: r.name, ok: r.ok, count: r.count, ms: r.ms,
          cached: r.cached, pending: r.pending || null, error: r.error,
        } },
      }));
    });

    // Uzum sotuv soni qidiruvdan ~2 s keyin keladi — kartalarni joyida yangilaymiz
    es.addEventListener('update', (ev) => {
      const u = JSON.parse(ev.data);
      const byUid = new Map(u.sold.map((s) => [s.uid, s]));
      setState((st) => ({
        ...st,
        products: st.products.map((p) => {
          const s = byUid.get(p.uid);
          return s ? { ...p, sold: s.sold, soldPeriod: s.soldPeriod } : p;
        }),
        sources: { ...st.sources, [u.source]: { ...st.sources[u.source], pending: null } },
      }));
    });

    // Har bir manba uchun alohida keladi — xulosani to'plab boramiz.
    // Har bir olib tashlangan mahsulot bilan birga SABAB ham keladi, shuning
    // uchun interfeys "nima uchun yo'qoldi" degan savolga javob bera oladi.
    es.addEventListener('filter', (ev) => {
      const f = JSON.parse(ev.data);
      setState((st) => {
        const dropped = new Map(st.dropped);
        const prev = st.filter
          || { ok: false, total: 0, removed: 0, reasons: {}, examples: [], profile: null, error: null };
        const reasons = { ...prev.reasons };

        for (const d of f.dropped || []) {
          const reason = d.reason || 'boshqa';
          dropped.set(d.uid, reason);
          reasons[reason] = (reasons[reason] || 0) + 1;
        }

        return {
          ...st,
          dropped,
          filter: {
            ok: prev.ok || f.ok,
            error: prev.error || f.error,
            total: prev.total + f.total,
            removed: prev.removed + f.removed,
            kept: prev.total + f.total - (prev.removed + f.removed),
            reasons,
            examples: [...prev.examples, ...(f.dropped || []).map((d) => d.title)].slice(0, 4),
            profile: prev.profile || f.profile,
          },
        };
      });
    });

    es.addEventListener('done', (ev) => {
      const d = JSON.parse(ev.data);
      setState((st) => ({ ...st, status: 'done', analytics: d.analytics }));
      stop();
    });

    es.onerror = () => {
      // EventSource `done` dan keyin ham `error` beradi (ulanish yopilgani
      // uchun) — tugagan qidiruvni xatoga aylantirmaymiz.
      setState((st) => (st.status === 'running'
        ? { ...st, status: 'error', error: 'Ulanish uzildi' }
        : st));
      stop();
    };
  }, [stop]);

  const clear = useCallback(() => { stop(); setState(emptyState); }, [stop]);

  return { ...state, start, stop, clear };
}
