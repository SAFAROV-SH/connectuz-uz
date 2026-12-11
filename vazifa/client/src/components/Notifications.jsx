/**
 * Bildirishnomalar — foydalanuvchiga ko'rinadigan tomoni.
 *
 *   NotificationBell — sarlavhadagi qo'ng'iroqcha va ro'yxat oynasi;
 *   PushPrompt       — «bildirishnomalarga ruxsat bering» tasmasi;
 *   InstallPrompt    — «ilova qilib o'rnating» tasmasi;
 *   PushSettings     — Profil ichidagi yoqish/o'chirish boshqaruvi.
 *
 * Ro'yxat har doim ishlaydi — push'ga ruxsat berilmagan bo'lsa ham xabar
 * qo'ng'iroqcha ostida turadi va yo'qolmaydi.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  Bell, BellRing, BellOff, Check, CheckCheck, X, Loader2, Download, Share,
  ClipboardList, MessageSquare, Sparkles, Smartphone, Trash2, PlusSquare,
  MessagesSquare, AtSign, AlarmClock,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useLive, useLiveRefresh } from '../lib/live.jsx';
import { usePush } from '../lib/push.jsx';
import { useToast } from './Toast.jsx';
import { Avatar } from './UI.jsx';
import { relative } from '../lib/utils.js';

/** Turi bo'yicha belgi — vazifami yoki izohmi, bir qarashda bilinsin */
const ICONS = {
  task: { Icon: ClipboardList, cls: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300' },
  comment: { Icon: MessageSquare, cls: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
  test: { Icon: Sparkles, cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
  // Chat: oddiy xabarlar xona bo'yicha YIG'ILADI (bitta yozuv yangilanadi),
  // @belgilash esa alohida turadi — u shaxsan shu odamga qaratilgan
  chat: { Icon: MessagesSquare, cls: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300' },
  mention: { Icon: AtSign, cls: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  deadline: { Icon: AlarmClock, cls: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300' },
};

/* ————————————————— Qo'ng'iroqcha va ro'yxat ————————————————— */

export function NotificationBell() {
  const { badges } = useLive();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const nav = useNavigate();
  const toast = useToast();
  const boxRef = useRef(null);

  const unread = badges?.notifications || 0;

  const load = useCallback(() => api.get('/notifications').then(setData).catch(() => {}), []);

  // Oyna ochilganda yuklaymiz; yopiq bo'lsa bekorga so'rov yubormaymiz
  useEffect(() => { if (open) load(); }, [open, load]);
  useLiveRefresh(['notifications'], () => { if (open) load(); }, open);

  // Tashqariga bosilsa yopiladi
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  /**
   * Bildirishnoma bosilganda service worker'dan kelgan manzil ham shu yerga tushadi:
   * ilova ochiq bo'lsa yangi sahifa ochilmaydi, shunchaki router bilan o'tamiz.
   */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e) => {
      if (e.data?.type !== 'navigate' || !e.data.url) return;
      const path = String(e.data.url).replace(/^.*?\/vazifa/, '') || '/';
      nav(path);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [nav]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read_at) api.post('/notifications/read', { ids: [n.id] }).catch(() => {});
    nav(n.url || '/');
  };

  const readAll = async () => {
    try { await api.post('/notifications/read'); load(); }
    catch (e) { toast.error(e.message); }
  };

  const clearRead = async () => {
    try { await api.del('/notifications'); load(); toast.success('O‘qilganlar tozalandi'); }
    catch (e) { toast.error(e.message); }
  };

  const items = data?.items || [];

  return (
    <div className="relative" ref={boxRef}>
      <button onClick={() => setOpen((o) => !o)} title="Bildirishnomalar"
        className={`relative rounded-xl p-2 transition ${open
          ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300'
          : 'text-ink-500 hover:bg-ink-100 dark:hover:bg-white/5'}`}>
        {unread > 0 ? <BellRing size={19} /> : <Bell size={19} />}
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-ink-950">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,380px)] animate-pop overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-lift dark:border-white/10 dark:bg-ink-900">
          <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3 dark:border-white/10">
            <h3 className="flex-1 text-[14px] font-bold tracking-tight">Bildirishnomalar</h3>
            {unread > 0 && (
              <button onClick={readAll} title="Hammasini o‘qilgan deb belgilash"
                className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
                <CheckCheck size={16} />
              </button>
            )}
            {items.some((n) => n.read_at) && (
              <button onClick={clearRead} title="O‘qilganlarni tozalash"
                className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                <Trash2 size={15} />
              </button>
            )}
            <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 dark:hover:bg-white/10">
              <X size={16} />
            </button>
          </div>

          <div className="max-h-[min(70vh,440px)] overflow-y-auto">
            {!data ? (
              <div className="space-y-2 p-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-16" />)}</div>
            ) : items.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-ink-100 text-ink-400 dark:bg-white/5">
                  <Bell size={22} />
                </div>
                <p className="text-[13.5px] font-semibold text-ink-600 dark:text-ink-300">Bildirishnoma yo‘q</p>
                <p className="mt-1 text-[12px] text-ink-400">Yangi vazifa yoki izoh kelsa shu yerda chiqadi.</p>
              </div>
            ) : (
              <ul className="divide-y divide-ink-100 dark:divide-white/10">
                {items.map((n) => {
                  const { Icon, cls } = ICONS[n.type] || ICONS.task;
                  return (
                    <li key={n.id}>
                      <button onClick={() => openItem(n)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-ink-50 dark:hover:bg-white/[.03]
                          ${n.read_at ? '' : 'bg-brand-50/40 dark:bg-brand-500/[.07]'}`}>
                        {n.actor_avatar || n.actor_name
                          ? <Avatar name={n.actor_name || '—'} src={n.actor_avatar} size="sm" />
                          : <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${cls}`}><Icon size={16} /></div>}
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[13px] font-bold leading-snug">
                            <span className="min-w-0 flex-1 truncate">{n.title}</span>
                            {!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                          </p>
                          {n.body && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-ink-500 dark:text-ink-400">{n.body}</p>}
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-400">
                            <Icon size={11} className="shrink-0" />{relative(n.created_at)}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <PushInlineSetting />
        </div>
      )}
    </div>
  );
}

/** Ro'yxat ostidagi kichik boshqaruv — ruxsat holati shu yerdan ko'rinadi */
function PushInlineSetting() {
  const push = usePush();
  const toast = useToast();
  if (!push?.supported) return null;

  const on = push.permission === 'granted' && push.subscribed;

  const toggle = async () => {
    const res = on ? await push.disable() : await push.enable();
    if (res.ok) toast.success(on ? 'Bu qurilmada o‘chirildi' : 'Bildirishnomalar yoqildi');
    else if (res.error) toast.error(res.error);
  };

  return (
    <button onClick={toggle} disabled={push.busy || push.permission === 'denied'}
      className="flex w-full items-center gap-2.5 border-t border-ink-100 px-4 py-3 text-left transition hover:bg-ink-50 disabled:opacity-60 dark:border-white/10 dark:hover:bg-white/[.03]">
      {push.busy ? <Loader2 size={15} className="animate-spin text-ink-400" />
        : on ? <BellRing size={15} className="text-emerald-500" /> : <BellOff size={15} className="text-ink-400" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-semibold">
          {push.permission === 'denied' ? 'Bildirishnoma brauzerda bloklangan'
            : on ? 'Bu qurilmada yoqilgan' : 'Bu qurilmada o‘chiq'}
        </span>
        <span className="block truncate text-[11px] text-ink-400">
          {push.permission === 'denied'
            ? 'Brauzer sozlamalaridan saytga ruxsat bering'
            : on ? 'Yangi vazifa va izohlar telefoningizga keladi' : 'Yoqish uchun bosing'}
        </span>
      </span>
    </button>
  );
}

/* ————————————————— Ruxsat taklifi ————————————————— */

/**
 * Bildirishnomalarga ruxsat so'rovi. Brauzer oynasi TO'G'RIDAN-TO'G'RI ochilmaydi —
 * avval nima uchun kerakligi tushuntiriladi. Sabab: bir marta «Bloklash» bosilsa,
 * brauzer boshqa hech qachon so'ramaydi va foydalanuvchi sozlamalarga kirishi kerak
 * bo'ladi. Shuning uchun so'rov faqat ongli bosishdan keyin chiqadi.
 */
export function PushPrompt() {
  const push = usePush();
  const toast = useToast();
  if (!push?.askVisible) return null;

  // iOS'da avval ilovani o'rnatish kerak — Safari o'rnatilmagan saytga push bermaydi
  if (push.ios && !push.installed) return null;

  const allow = async () => {
    const res = await push.enable();
    if (res.ok) {
      toast.success('Bildirishnomalar yoqildi');
      api.post('/notifications/test').catch(() => {});
    } else if (res.error) toast.error(res.error);
  };

  return (
    <div className="flex items-center gap-3 border-t border-brand-500/30 bg-gradient-to-r from-brand-600 to-indigo-700 px-4 py-2.5 text-white sm:px-6">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20">
        <BellRing size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-extrabold leading-tight">Bildirishnomalarni yoqing</span>
        <span className="block truncate text-[11.5px] font-medium text-white/85">
          Yangi vazifa va izohlardan darhol xabardor bo‘lasiz
        </span>
      </span>
      <button onClick={allow} disabled={push.busy}
        className="btn shrink-0 bg-white !px-3.5 !py-2 !text-[12.5px] font-bold text-brand-700 hover:bg-white/90">
        {push.busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Ruxsat berish
      </button>
      <button onClick={push.snoozeAsk} title="Keyinroq"
        className="shrink-0 rounded-lg p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white">
        <X size={16} />
      </button>
    </div>
  );
}

/* ————————————————— Ilovani o'rnatish taklifi ————————————————— */

/**
 * «Ilova qilib o'rnating» tasmasi.
 *
 * Android/desktopda brauzerning o'z o'rnatish oynasi ochiladi. iPhone'da bunday
 * oyna yo'q, shuning uchun qadamlar qo'lda ko'rsatiladi — va aynan iOS'da bu
 * SHART: o'rnatilmagan saytga Safari push yubormaydi.
 *
 * «Keyinroq» bosilsa taklif bir hafta ko'rinmaydi, keyin yana chiqadi.
 */
export function InstallPrompt() {
  const push = usePush();
  const [steps, setSteps] = useState(false);
  if (!push?.installVisible) return null;

  const iosFlow = push.ios && !push.installable;

  return (
    <>
      <div className="flex items-center gap-3 border-t border-ink-200/70 bg-ink-900 px-4 py-2.5 text-white dark:border-white/10 sm:px-6">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15">
          <Smartphone size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-extrabold leading-tight">
            Ilova qilib o‘rnating
          </span>
          <span className="block truncate text-[11.5px] font-medium text-white/70">
            {iosFlow
              ? 'Bosh ekrandan ochiladi va bildirishnoma keladi — 2 qadam'
              : 'Bosh ekrandan bir bosishda ochiladi, tezroq ishlaydi'}
          </span>
        </span>
        <button onClick={() => (iosFlow ? setSteps(true) : push.install())}
          className="btn shrink-0 bg-white !px-3.5 !py-2 !text-[12.5px] font-bold text-ink-900 hover:bg-white/90">
          <Download size={14} /> O‘rnatish
        </button>
        <button onClick={push.snoozeInstall} title="Keyinroq"
          className="shrink-0 rounded-lg p-1.5 text-white/60 transition hover:bg-white/15 hover:text-white">
          <X size={16} />
        </button>
      </div>

      {steps && createPortal(
        <div className="fixed inset-0 z-[110] flex items-end justify-center bg-ink-950/70 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSteps(false)}>
          <div onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md animate-slide-up rounded-t-3xl border border-ink-200/70 bg-white p-5 shadow-lift dark:border-white/10 dark:bg-ink-900 sm:animate-pop sm:rounded-3xl">
            <div className="mb-4 flex items-start gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white">
                <Smartphone size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] font-bold tracking-tight">iPhone’ga o‘rnatish</h3>
                <p className="text-[12.5px] text-ink-500 dark:text-ink-400">Safari brauzerida bajaring</p>
              </div>
              <button onClick={() => setSteps(false)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 dark:hover:bg-white/10">
                <X size={17} />
              </button>
            </div>

            <ol className="space-y-2.5">
              {[
                [Share, 'Pastdagi «Ulashish» tugmasini bosing', 'Kvadrat ichidan yuqoriga chiqqan strelka'],
                [PlusSquare, '«Bosh ekranga qo‘shish» ni tanlang', 'Ro‘yxatni pastga aylantirsangiz chiqadi'],
                [BellRing, 'Ilovani bosh ekrandan oching', 'Shundan keyin bildirishnomaga ruxsat so‘raladi'],
              ].map(([Icon, title, hint], i) => (
                <li key={title} className="flex items-start gap-3 rounded-xl border border-ink-100 p-3 dark:border-white/10">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-600 text-[11.5px] font-bold text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-bold leading-snug">
                      <Icon size={14} className="shrink-0 text-brand-600 dark:text-brand-400" />{title}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-ink-500 dark:text-ink-400">{hint}</span>
                  </span>
                </li>
              ))}
            </ol>

            <p className="mt-3.5 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              iPhone’da bildirishnoma <b>faqat</b> ilova bosh ekranga qo‘shilgandan keyin ishlaydi —
              bu Apple’ning cheklovi, tizimga bog‘liq emas.
            </p>

            <button onClick={() => setSteps(false)} className="btn-primary mt-4 w-full">Tushunarli</button>
          </div>
        </div>,
        document.body)}
    </>
  );
}

/* ————————————————— Profil ichidagi boshqaruv ————————————————— */

/** Profil sahifasida: yoqish/o'chirish, holat va sinov xabari */
export function PushSettings() {
  const push = usePush();
  const toast = useToast();
  const [testing, setTesting] = useState(false);

  if (!push?.supported) {
    return (
      <p className="rounded-xl bg-ink-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-ink-500 dark:bg-white/[.03] dark:text-ink-400">
        Bu brauzer bildirishnomalarni qo‘llab-quvvatlamaydi. Chrome, Edge yoki Safari’ning
        yangi versiyasidan foydalaning.
      </p>
    );
  }

  const on = push.permission === 'granted' && push.subscribed;

  const toggle = async () => {
    const res = on ? await push.disable() : await push.enable();
    if (res.ok) toast.success(on ? 'Bu qurilmada o‘chirildi' : 'Bildirishnomalar yoqildi');
    else if (res.error) toast.error(res.error);
  };

  const test = async () => {
    setTesting(true);
    try { await api.post('/notifications/test'); toast.success('Sinov xabari yuborildi'); }
    catch (e) { toast.error(e.message); } finally { setTesting(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-2xl border border-ink-100 p-3.5 dark:border-white/10">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${on
          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'
          : 'bg-ink-100 text-ink-400 dark:bg-white/5'}`}>
          {on ? <BellRing size={18} /> : <BellOff size={18} />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold">{on ? 'Yoqilgan' : 'O‘chiq'}</p>
          <p className="text-[12px] leading-snug text-ink-500 dark:text-ink-400">
            {push.permission === 'denied'
              ? 'Brauzerda bloklangan — sayt sozlamalaridan ruxsat bering'
              : on ? 'Yangi vazifa va izohlar shu qurilmaga keladi'
                : 'Yangi vazifa va izohlardan xabardor bo‘lish uchun yoqing'}
          </p>
        </div>
        <button onClick={toggle} disabled={push.busy || push.permission === 'denied'}
          className={`btn shrink-0 !py-2 !text-[12.5px] ${on ? 'btn-outline' : 'btn-primary'}`}>
          {push.busy ? <Loader2 size={14} className="animate-spin" /> : on ? <BellOff size={14} /> : <Bell size={14} />}
          {on ? 'O‘chirish' : 'Yoqish'}
        </button>
      </div>

      {on && (
        <button onClick={test} disabled={testing} className="btn-ghost w-full !py-2 !text-[12.5px]">
          {testing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Sinov xabarini yuborish
        </button>
      )}

      {!push.installed && (
        <div className="rounded-xl bg-brand-50 px-3.5 py-3 dark:bg-brand-500/10">
          <p className="text-[12.5px] font-semibold text-brand-800 dark:text-brand-300">
            <Smartphone size={13} className="mr-1 inline" /> Ilova qilib o‘rnatishni tavsiya qilamiz
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-brand-700/80 dark:text-brand-300/70">
            {push.ios
              ? 'iPhone’da: Ulashish → «Bosh ekranga qo‘shish». Bildirishnoma faqat shundan keyin ishlaydi.'
              : 'Bosh ekrandan bir bosishda ochiladi va bildirishnomalar ishonchli keladi.'}
          </p>
          {push.installable && (
            <button onClick={push.install} className="btn-primary mt-2.5 w-full !py-2 !text-[12.5px]">
              <Download size={14} /> Hozir o‘rnatish
            </button>
          )}
        </div>
      )}
    </div>
  );
}
