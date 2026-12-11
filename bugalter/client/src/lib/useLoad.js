import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** GET so'rov holati: { data, error, loading, reload } — url o'zgarsa qayta yuklaydi */
export function useLoad(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!url) return;
    const n = ++seq.current;
    setLoading(true); setError(null);
    try { const d = await api.get(url); if (n === seq.current) setData(d); } catch (e) { if (n === seq.current) setError(e.message); } finally { if (n === seq.current) setLoading(false); }
  }, [url]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}
