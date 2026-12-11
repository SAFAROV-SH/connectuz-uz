/**
 * Global davr tanlovi — barcha sahifalar bitta oraliqni ko'radi.
 * Oy (YYYY-MM) yoki ixtiyoriy oraliq (from/to). Brauzer xotirasida saqlanadi.
 */
import { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { thisPeriod, monthLabel, dateLabel } from './fmt.js';

const Ctx = createContext(null);
export const usePeriod = () => useContext(Ctx);

export function PeriodProvider({ children }) {
  const [state, setState] = useState(() => {
    try { const s = JSON.parse(sessionStorage.getItem('bg-period') || 'null'); if (s?.period || (s?.from && s?.to)) return s; } catch {}
    return { period: thisPeriod() };
  });
  useEffect(() => { sessionStorage.setItem('bg-period', JSON.stringify(state)); }, [state]);
  const value = useMemo(() => ({
    ...state,
    query: state.from && state.to ? { from: state.from, to: state.to } : { period: state.period },
    label: state.from && state.to ? `${dateLabel(state.from)} — ${dateLabel(state.to)}` : monthLabel(state.period),
    setPeriod: (p) => setState({ period: p }),
    setRange: (from, to) => setState({ from, to }),
  }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
