/**
 * Ilovaning ildizi — kirish tekshiruvi va bo'limlar.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { getMe } from './lib/api';
import { DEFAULT_MENU } from './config/menu';
import { useRealtime } from './hooks/useRealtime';
import { useUnansweredCount } from './hooks/useSupport';
import { useWaitingComments } from './hooks/useComments';
import { useFeedbackToday } from './hooks/useFeedback';
import { useRemindersBadge } from './hooks/useReminders';
import Login from './components/Login';
import Board from './components/Board';
import Support from './components/Support';
import Comments from './components/Comments';
import Tracking from './components/Tracking';
import Feedback from './components/Feedback';
import NewOrder from './components/NewOrder';
import Reminders from './components/Reminders';
import Partners from './components/Partners';
import Sidebar from './components/Sidebar';

/**
 * Kirgandan KEYINGI qism.
 *
 * Ataylab alohida komponent: SSE oqimi va "javob kutmoqda" sanog'i shu
 * yerda boshlanadi. Ular `App` ichida bo'lsa, hali kirmagan odam uchun
 * ham ishga tushardi — `EventSource` 401 olib, to'xtovsiz qayta ulanishga
 * urinardi va jurnal shu bilan to'lib ketardi.
 */
function Panel({ user }) {
  const [menu, setMenu] = useState(DEFAULT_MENU);
  const [menuOpen, setMenuOpen] = useState(false);

  const { ulangan } = useRealtime();
  const javobsiz = useUnansweredCount();
  const kutayotganIzoh = useWaitingComments();
  const bugungiFikr = useFeedbackToday();
  const eslatmalar = useRemindersBadge();

  return (
    <div className="flex h-full">
      <Sidebar
        active={menu}
        onPick={setMenu}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        badges={{ support: javobsiz, comments: kutayotganIzoh, feedback: bugungiFikr, reminders: eslatmalar }}
      />
      {/* `min-w-0` MAJBURIY: usiz taxtaning gorizontal aylanishi
          ishlamaydi — flex bandi ichidagi keng tarkib uni cho'zib
          yuboradi va ustunlar ekrandan chiqib ketadi. */}
      {/* `relative` — Pochtalar bo'limidagi "tanlanganlar" paneli shu
          maydonning pastiga yopishadi, sahifaning emas. */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {/* Bo'limlar jadvali: ichma-ich uchlik shart to'rtinchi bo'lim
            qo'shilganda o'qilmas holga kelardi. Sukut — CRM. */}
        {{
          support: <Support onMenu={() => setMenuOpen(true)} />,
          comments: <Comments onMenu={() => setMenuOpen(true)} />,
          feedback: <Feedback onMenu={() => setMenuOpen(true)} />,
          tracking: <Tracking onMenu={() => setMenuOpen(true)} />,
          reminders: <Reminders onMenu={() => setMenuOpen(true)} user={user} />,
          partners: <Partners onMenu={() => setMenuOpen(true)} />,
          'new-order': <NewOrder onMenu={() => setMenuOpen(true)} />,
        }[menu] || <Board onMenu={() => setMenuOpen(true)} ulangan={ulangan} />}
      </main>
    </div>
  );
}

export default function App() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['me'],
    queryFn: getMe,
    retry: 0,
  });

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <FontAwesomeIcon icon={faSpinner} spin className="text-2xl" style={{ color: 'var(--text-dim)' }} />
      </div>
    );
  }

  // Xato holati bo'sh holatdan ajratilgan: server yiqilganda "kiring"
  // deb ko'rsatish operatorni chalg'itardi — u parolini qayta-qayta
  // terib, aslida server o'chganini bilmasdi.
  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <FontAwesomeIcon icon={faTriangleExclamation} className="mb-3 text-3xl" style={{ color: 'oklch(0.55 0.19 25)' }} />
          <p className="mb-4 text-sm" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
          <button
            onClick={() => refetch()}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  // `required: false` — kirish sozlamada o'chirilgan (faqat ishlab
  // chiqish uchun). Bunda login oynasi ko'rsatilmaydi.
  if (data?.required && !data?.user) return <Login onDone={() => refetch()} />;

  return <Panel user={data?.user} />;
}
