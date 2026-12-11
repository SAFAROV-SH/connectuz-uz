import { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const Ctx = createContext(null);
export const useToast = () => useContext(Ctx);

const ICONS = {
  success: { Icon: CheckCircle2, cls: 'text-emerald-500' },
  error: { Icon: AlertCircle, cls: 'text-rose-500' },
  info: { Icon: Info, cls: 'text-brand-500' },
};

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const push = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);

  const toast = {
    success: (m) => push(m, 'success'),
    error: (m) => push(m, 'error'),
    info: (m) => push(m, 'info'),
  };

  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 sm:right-4 sm:left-auto sm:items-end">
        {items.map(({ id, message, type }) => {
          const { Icon, cls } = ICONS[type] || ICONS.info;
          return (
            <div key={id}
              className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-2xl border border-ink-200/70 bg-white/95 p-3.5 shadow-lift backdrop-blur dark:border-white/10 dark:bg-ink-900/95">
              <Icon size={19} className={`mt-0.5 shrink-0 ${cls}`} />
              <p className="flex-1 text-sm font-medium leading-snug text-ink-800 dark:text-ink-100">{message}</p>
              <button onClick={() => setItems((x) => x.filter((i) => i.id !== id))}
                className="text-ink-400 transition hover:text-ink-700 dark:hover:text-ink-200"><X size={16} /></button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
