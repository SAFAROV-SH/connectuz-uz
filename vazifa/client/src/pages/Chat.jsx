/**
 * Chat sahifasi.
 *
 * Kompyuterda ikki ustun (chapda xonalar, o'ngda suhbat), telefonda esa
 * ro'yxat → xona ko'rinishi (`/chat` va `/chat/:roomId`).
 *
 * Sahifa TO'LIQ EKRANDA turadi: `Layout` chat uchun konteyner kengligi va
 * chekkalarni olib tashlaydi, telefonda xona ochilganda esa ilova sarlavhasi
 * va pastki menyuni ham yashiradi. Shu sababli bu yerda balandlik `h-full` —
 * qo'lda hisoblangan `calc(100dvh - …)` yo'q va hech narsa siqilib qolmaydi.
 *
 * JONLI YANGILANISH ikki qatlamli:
 *   • butun ilova — `/api/dashboard/sync` (10 s) menyudagi belgini va xonalar
 *     ro'yxatini yangilaydi (`useLiveRefresh`);
 *   • OCHIQ xona — `/api/chat/rooms/:id/updates` har 3 soniyada, faqat sahifa
 *     ko'rinib turganda. So'rov faqat yangi va o'zgargan xabarlarni qaytaradi.
 *
 * WebSocket ATAYLAB ishlatilmagan: loyihaning qolgan qismi ham polling'ga qurilgan
 * va nginx sozlamasi o'zgarishsiz qolishi kerak.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MessagesSquare, ChevronLeft, Users, ArrowDown, Loader2, Lock, Search, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { Avatar, Empty, Loading, Confirm } from '../components/UI.jsx';
import {
  MessageBubble, Composer, PinnedBar, DayDivider, UnreadDivider, RoomIcon,
} from '../components/Chat.jsx';
import { lastLine } from '../lib/chat.js';
import { relative } from '../lib/utils.js';

/** Ochiq xona qancha vaqtda bir so'raladi */
const POLL_MS = 3000;

/** Kelgan xabarlarni mavjudlari bilan qo'shadi — o'zgarganini almashtiradi */
const merge = (prev, incoming) => {
  if (!incoming?.length) return prev;
  const map = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) map.set(m.id, m);
  return [...map.values()].sort((a, b) => a.id - b.id);
};

const dayOf = (v) => String(v || '').slice(0, 10);

/* ————————————————— Xonalar ro'yxati ————————————————— */

/** Xona belgisi — umumiy xona ko'k, bo'lim xonasi kulrang */
function RoomBadge({ kind, active, size = 'h-11 w-11' }) {
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-full
      ${active ? 'bg-white/20 text-white'
        : kind === 'umumiy'
          ? 'bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25'
          : 'bg-ink-100 text-ink-500 dark:bg-white/10 dark:text-ink-300'}`}>
      <RoomIcon kind={kind} />
    </span>
  );
}

function RoomList({ rooms, activeId, onPick }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const qq = query.trim().toLowerCase();
    return qq ? rooms.filter((r) => r.name.toLowerCase().includes(qq)) : rooms;
  }, [rooms, query]);

  return (
    <div className="flex h-full flex-col bg-white dark:bg-ink-900">
      {/* Sarlavha yo'q — «Chat» ilova sarlavhasida turibdi, takrorlanmasin */}
      <div className="shrink-0 px-3 pt-3 empty:hidden">
        {rooms.length > 5 && (
          <label className="flex items-center gap-2 rounded-xl bg-ink-100 px-3 py-2 dark:bg-white/5">
            <Search size={15} className="shrink-0 text-ink-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Xonani qidirish"
              className="w-full bg-transparent text-[16px] placeholder-ink-400 sm:text-[13.5px]" />
            {query && <button onClick={() => setQuery('')} className="text-ink-400"><X size={14} /></button>}
          </label>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {shown.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-ink-400">Hech narsa topilmadi</p>}
        {shown.map((r) => {
          const on = Number(r.id) === Number(activeId);
          return (
            <button key={r.id} onClick={() => onPick(r.id)}
              className={`mb-0.5 flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition
                ${on ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/20'
                     : 'hover:bg-ink-50 active:bg-ink-100 dark:hover:bg-white/5'}`}>
              <RoomBadge kind={r.kind} active={on} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="min-w-0 flex-1 truncate text-[14.5px] font-bold">
                    {r.name}
                    {r.kind === 'bolim' && <Lock size={11} className={`ml-1 inline -translate-y-px ${on ? 'text-white/70' : 'text-ink-300'}`} />}
                  </p>
                  {r.last && (
                    <span className={`shrink-0 text-[11px] ${on ? 'text-white/70' : r.unread > 0 ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-ink-400'}`}>
                      {relative(r.last.created_at).replace(' oldin', '')}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <p className={`min-w-0 flex-1 truncate text-[13px] ${on ? 'text-white/80' : 'text-ink-500 dark:text-ink-400'}`}>
                    {r.last?.author && <span className={on ? 'text-white' : 'font-semibold text-ink-700 dark:text-ink-200'}>{r.last.author}: </span>}
                    {lastLine(r.last)}
                  </p>
                  {r.unread_mentions > 0 && (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rose-500 text-[10.5px] font-bold text-white">@</span>
                  )}
                  {r.unread > 0 && (
                    <span className={`grid h-5 min-w-[20px] shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold
                      ${on ? 'bg-white text-brand-700' : 'bg-brand-600 text-white'}`}>
                      {r.unread > 99 ? '99+' : r.unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Xona a'zolari — o'ng panel (kompyuter) yoki to'liq ekran (telefon) */
function MembersPanel({ room, members, onClose }) {
  return (
    <aside className="absolute inset-0 z-30 flex animate-fade-up flex-col bg-white dark:bg-ink-900
      xl:static xl:z-auto xl:w-[300px] xl:shrink-0 xl:animate-none xl:border-l xl:border-ink-200/70 xl:dark:border-white/10">
      <div className="flex shrink-0 items-center gap-2 border-b border-ink-200/70 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] dark:border-white/10 xl:pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold">A’zolar</p>
          <p className="truncate text-[11.5px] text-ink-400">{room.name} · {members.length} kishi</p>
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 dark:hover:bg-white/10"><X size={18} /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {members.map((m) => (
          <div key={m.id} className="flex items-center gap-3 rounded-xl px-2.5 py-2">
            <Avatar name={m.full_name} src={m.avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold">{m.full_name}</p>
              <p className="truncate text-[11.5px] text-ink-400">{m.role === 'admin' ? 'Administrator' : (m.position || 'Xodim')}</p>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ————————————————— Suhbat ————————————————— */

function Thread({ roomId, onBack, onRoomsChanged }) {
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);          // { room, members, pinned }
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [older, setOlder] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [firstUnread, setFirstUnread] = useState(0);
  const [pending, setPending] = useState(0);       // pastga tushmagan yangi xabarlar
  const [away, setAway] = useState(false);         // pastdan uzoqlashganmi («pastga» tugmasi)
  const [showMembers, setShowMembers] = useState(() => window.innerWidth >= 1536);

  const scroller = useRef(null);
  const since = useRef(null);
  const atBottom = useRef(true);
  const busy = useRef(false);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;

  const toBottom = (smooth = false) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    atBottom.current = true;
    setPending(0);
    setAway(false);
  };

  /** Xonani ochish — kartasi va oxirgi sahifasi */
  useEffect(() => {
    let alive = true;
    setLoading(true); setMessages([]); setReplyTo(null); setEditing(null); setPending(0);
    since.current = null;

    (async () => {
      try {
        const [info, page] = await Promise.all([
          api.get(`/chat/rooms/${roomId}`),
          api.get(`/chat/rooms/${roomId}/messages`),
        ]);
        if (!alive) return;
        setData(info);
        setMessages(page.messages);
        setHasMore(page.has_more);
        since.current = page.now;

        // «Yangi xabarlar» chizig'i — xonaga kirgandagi o'qilmaganlar soniga qarab
        const unread = Number(info.room?.unread || 0);
        setFirstUnread(unread > 0 && unread <= page.messages.length
          ? page.messages[page.messages.length - unread].id : 0);
      } catch (e) {
        if (alive) toast.error(e.message);
      } finally {
        if (alive) { setLoading(false); requestAnimationFrame(() => toBottom()); }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  /** O'qilgan deb belgilash — ekranda turgan eng oxirgi xabargacha */
  const markRead = (id) => {
    if (!id) return;
    api.post(`/chat/rooms/${roomId}/read`, { last_id: id })
      .then(() => onRoomsChanged?.())
      .catch(() => {});
  };

  useEffect(() => {
    if (!loading && lastId && atBottom.current && !document.hidden) markRead(lastId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, loading]);

  /** Ochiq xona uchun qisqa oraliqli so'rov */
  useEffect(() => {
    if (loading) return undefined;

    const tick = async () => {
      if (busy.current || document.hidden) return;
      busy.current = true;
      try {
        const q = new URLSearchParams({ after: String(lastId) });
        if (since.current) q.set('since', since.current);
        const res = await api.get(`/chat/rooms/${roomId}/updates?${q}`);
        since.current = res.now;
        if (res.messages.length) {
          const fresh = res.messages.filter((m) => m.id > lastId && Number(m.user_id) !== Number(user.id));
          setMessages((prev) => merge(prev, res.messages));
          if (atBottom.current) requestAnimationFrame(() => toBottom(true));
          else if (fresh.length) setPending((p) => p + fresh.length);
        }
      } catch { /* tarmoq uzilsa keyingi urinishda tiklanadi */ }
      finally { busy.current = false; }
    };

    const timer = setInterval(tick, POLL_MS);
    const wake = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, lastId, loading]);

  /** Yuqoriga scroll qilinganda eskilarini yuklash */
  const onScroll = (e) => {
    const el = e.currentTarget;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setPending(0);
    setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 400);

    if (el.scrollTop < 60 && hasMore && !older && messages.length) {
      setOlder(true);
      const keep = el.scrollHeight;
      api.get(`/chat/rooms/${roomId}/messages?before=${messages[0].id}`)
        .then((page) => {
          setMessages((prev) => merge(prev, page.messages));
          setHasMore(page.has_more);
          // Scroll o'z joyida qolsin — aks holda ro'yxat sakrab ketadi
          requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - keep; });
        })
        .catch(() => {})
        .finally(() => setOlder(false));
    }
  };

  const refreshOne = (msg) => setMessages((prev) => merge(prev, [msg]));

  const remove = async () => {
    const msg = confirm;
    setConfirm(null);
    try {
      await api.del(`/chat/messages/${msg.id}`);
      setMessages((prev) => prev.map((m) => (m.id === msg.id
        ? { ...m, deleted: true, body: null, files: [], mentions: [] } : m)));
      onRoomsChanged?.();
    } catch (e) { toast.error(e.message); }
  };

  const approve = async (id, decision) => {
    try { refreshOne(await api.post(`/chat/messages/${id}/approve`, { decision })); }
    catch (e) { toast.error(e.message); }
  };

  const jumpTo = (id) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-2', 'ring-brand-400', 'rounded-2xl');
    setTimeout(() => el.classList.remove('ring-2', 'ring-brand-400', 'rounded-2xl'), 1400);
  };

  if (loading) return <div className="chat-bg flex-1"><Loading label="Suhbat yuklanmoqda…" /></div>;
  if (!data) return <div className="flex-1"><Empty title="Chat ochilmadi" text="Sahifani yangilab ko‘ring." /></div>;

  const { room, members, pinned } = data;

  return (
    <div className="relative flex h-full min-w-0 flex-1">
      <div className="flex h-full min-w-0 flex-1 flex-col">
        {/* Sarlavha — telefonda ilova sarlavhasi o'rnida turadi (status bar ostidan) */}
        <div className="z-10 flex shrink-0 items-center gap-2.5 border-b border-ink-200/70 bg-white/90 px-2 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-xl dark:border-white/10 dark:bg-ink-900/90 sm:px-4 lg:pt-2.5">
          <button onClick={onBack} className="rounded-full p-2 text-ink-500 hover:bg-ink-100 dark:hover:bg-white/5 lg:hidden" title="Orqaga">
            <ChevronLeft size={22} />
          </button>
          <RoomBadge kind={room.kind} size="h-10 w-10" />
          <button onClick={() => setShowMembers((v) => !v)} className="min-w-0 flex-1 text-left">
            <p className="truncate text-[15.5px] font-bold tracking-tight">{room.name}</p>
            <p className="flex items-center gap-1 truncate text-[12px] text-ink-400">
              {room.members_count} a’zo{room.kind === 'bolim' ? ' · yopiq bo‘lim chati' : ' · butun kompaniya'}
            </p>
          </button>
          {/* A'zolar — rasmlar to'plami, bosilsa ro'yxat ochiladi */}
          <button onClick={() => setShowMembers((v) => !v)} title="A’zolar"
            className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 transition
              ${showMembers ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' : 'hover:bg-ink-100 dark:hover:bg-white/5'}`}>
            <span className="hidden -space-x-2 sm:flex">
              {members.slice(0, 4).map((m) => <Avatar key={m.id} name={m.full_name} src={m.avatar} size="xs" ring />)}
            </span>
            <Users size={17} className="sm:hidden" />
            <span className="text-[12.5px] font-bold">{members.length}</span>
          </button>
        </div>

        <PinnedBar msg={pinned} onOpen={jumpTo} />

        {/* Xabarlar */}
        <div className="chat-bg relative min-h-0 flex-1">
          <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-[860px] px-2.5 pb-3 pt-4 sm:px-6">
              {older && <div className="mb-2 flex justify-center"><Loader2 size={18} className="animate-spin text-brand-500" /></div>}
              {!hasMore && messages.length > 0 && (
                <div className="mb-3 flex justify-center">
                  <span className="rounded-full bg-white/80 px-3 py-1 text-[11.5px] font-medium text-ink-400 shadow-sm backdrop-blur dark:bg-white/5">
                    Suhbat boshlandi
                  </span>
                </div>
              )}

              {messages.length === 0 && (
                <div className="mx-auto mt-[12vh] max-w-sm rounded-3xl bg-white/85 p-2 shadow-soft backdrop-blur dark:bg-ink-900/85">
                  <Empty icon={MessagesSquare} title="Hali xabar yo‘q"
                    text={room.kind === 'umumiy'
                      ? 'Birinchi xabarni yozing — uni barcha xodimlar ko‘radi.'
                      : 'Birinchi xabarni yozing — uni bo‘lim a’zolari ko‘radi.'} />
                </div>
              )}

              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const next = messages[i + 1];
                const newDay = !prev || dayOf(prev.created_at) !== dayOf(m.created_at);
                // Ketma-ket kelgan xabarlarda ism va rasm takrorlanmaydi
                const showAuthor = newDay || !prev || prev.user_id !== m.user_id || prev.deleted;
                // Guruhning oxirgisi — rasm shu yerda turadi (Telegram'dagiday pastda)
                const lastInGroup = !next || next.user_id !== m.user_id || next.deleted
                  || dayOf(next.created_at) !== dayOf(m.created_at);
                return (
                  <div key={m.id} id={`msg-${m.id}`} className={`transition ${showAuthor ? 'mt-3' : 'mt-0.5'}`}>
                    {newDay && <DayDivider date={m.created_at} />}
                    {firstUnread === m.id && <UnreadDivider />}
                    <MessageBubble
                      msg={m}
                      mine={Number(m.user_id) === Number(user.id)}
                      showAuthor={showAuthor}
                      lastInGroup={lastInGroup}
                      meId={user.id}
                      canModerate={room.is_lead}
                      onReply={setReplyTo}
                      onEdit={setEditing}
                      onDelete={setConfirm}
                      onApprove={approve}
                      onJumpTo={jumpTo}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pastga — yangi xabarlar soni bilan */}
          {(pending > 0 || away) && (
            <button onClick={() => toBottom(true)} title="Pastga"
              className="absolute bottom-4 right-4 z-10 grid h-11 w-11 animate-pop place-items-center rounded-full bg-white text-ink-600 shadow-lift transition hover:bg-ink-50 dark:bg-ink-800 dark:text-ink-200 sm:right-6">
              <ArrowDown size={19} />
              {pending > 0 && (
                <span className="absolute -top-1.5 left-1/2 grid h-5 min-w-[20px] -translate-x-1/2 place-items-center rounded-full bg-brand-600 px-1.5 text-[10.5px] font-bold text-white">
                  {pending > 99 ? '99+' : pending}
                </span>
              )}
            </button>
          )}
        </div>

        <Composer
          room={room} members={members} meId={user.id}
          replyTo={replyTo} onCancelReply={() => setReplyTo(null)}
          editing={editing} onCancelEdit={() => setEditing(null)}
          onSent={() => { onRoomsChanged?.(); requestAnimationFrame(() => toBottom(true)); }}
        />
      </div>

      {showMembers && <MembersPanel room={room} members={members} onClose={() => setShowMembers(false)} />}

      <Confirm open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove}
        title="Xabarni o‘chirish"
        text="Xabar o‘chiriladi va o‘rnida «Xabar o‘chirildi» yozuvi qoladi. Biriktirilgan fayllar butunlay olib tashlanadi." />
    </div>
  );
}

/* ————————————————— Sahifa ————————————————— */

export default function Chat() {
  const { roomId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [rooms, setRooms] = useState(null);

  const load = () => api.get('/chat/rooms').then(setRooms).catch((e) => toast.error(e.message));

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  // Yangi xabar, yangi xona yoki bo'lim a'zoligi o'zgarsa ro'yxat o'zi yangilanadi
  useLiveRefresh(['chat', 'departments'], load);

  // Kompyuterda hech nima tanlanmagan bo'lsa — birinchi xona ochiladi
  const active = useMemo(() => {
    if (!rooms?.length) return null;
    return rooms.find((r) => String(r.id) === String(roomId)) || null;
  }, [rooms, roomId]);

  useEffect(() => {
    if (rooms?.length && !active && window.innerWidth >= 1024) {
      nav(`/chat/${rooms[0].id}`, { replace: true });
    }
  }, [rooms, active, nav]);

  if (!rooms) return <Loading />;
  if (!rooms.length) {
    return <Empty icon={MessagesSquare} title="Chat mavjud emas"
      text="Hech qanday xona topilmadi. Administratorga murojaat qiling." />;
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-white dark:bg-ink-900">
      {/* Xonalar — telefonda faqat xona tanlanmagan bo'lsa */}
      <div className={`h-full w-full shrink-0 border-ink-200/70 dark:border-white/10 lg:w-[320px] lg:border-r xl:w-[360px]
        ${active ? 'hidden lg:block' : 'block'}`}>
        <RoomList rooms={rooms} activeId={active?.id} onPick={(id) => nav(`/chat/${id}`)} />
      </div>

      {/* Suhbat */}
      {active
        ? <Thread key={active.id} roomId={active.id} onBack={() => nav('/chat')} onRoomsChanged={load} />
        : (
          <div className="chat-bg hidden flex-1 place-items-center lg:grid">
            <span className="rounded-full bg-white/85 px-4 py-1.5 text-[13px] font-medium text-ink-500 shadow-sm backdrop-blur dark:bg-ink-900/80 dark:text-ink-400">
              Suhbatni tanlang
            </span>
          </div>
        )}
    </div>
  );
}
