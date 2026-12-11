/**
 * Chat — ko'rinadigan qismi.
 *
 *   RoomIcon      — xona belgisi (umumiy / bo'lim);
 *   PinnedBar     — yuqorida qadalgan oxirgi muhim xabar;
 *   MessageBubble — bitta xabar: turi, javobi, fayllari va amallari bilan;
 *   ApprovalCard  — tasdiqlash so'roviga javob berish va natijasi;
 *   Composer      — yozish maydoni: tur tanlash, @belgilash va fayl biriktirish.
 *
 * Xabar turi ranglari `client/src/lib/chat.js` da — u yerdagi ro'yxat server
 * bilan bir xil bo'lishi shart.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send, Paperclip, X, Reply, Trash2, Pencil, MoreHorizontal, Check, Loader2,
  Users, Hash, Globe, AtSign, Download, FileText, CornerUpLeft, Ban,
} from 'lucide-react';
import { api, media } from '../lib/api.js';
import { useToast } from './Toast.jsx';
import { Avatar } from './UI.jsx';
import { fmtDate, fileSize, isImage, isSameDay } from '../lib/utils.js';
import { MSG_TYPES, PICKABLE, ALL_TAG, msgType, splitMentions, approvalTally } from '../lib/chat.js';

/* ————————————————— Kichik bo'laklar ————————————————— */

export const RoomIcon = ({ kind, className = '' }) => (kind === 'umumiy'
  ? <Globe size={16} className={className} />
  : <Hash size={16} className={className} />);

/** Xabar vaqti — faqat soat:daqiqa (sana kun ajratkichida turadi) */
const hhmm = (v) => String(v || '').slice(11, 16);

/**
 * Kun ajratkichi — «Bugun», «Kecha» yoki to'liq sana.
 * Solishtirish `isSameDay` orqali: u sanani Toshkent kalendarida o'qiydi
 * (`client/src/lib/utils.js`), shuning uchun xodim qayerda bo'lishidan qat'i nazar
 * kun chegarasi bir xil joyda turadi.
 */
export function DayDivider({ date }) {
  const label = isSameDay(date, new Date()) ? 'Bugun'
    : isSameDay(date, new Date(Date.now() - 86400000)) ? 'Kecha'
      : fmtDate(date);
  // Scroll paytida tepada yopishib turadi — qaysi kun o'qilayotgani doim ko'rinadi
  return (
    <div className="pointer-events-none sticky top-2 z-[5] my-3 flex justify-center">
      <span className="rounded-full bg-white/90 px-3 py-1 text-[11.5px] font-bold text-ink-500 shadow-sm backdrop-blur dark:bg-ink-800/90 dark:text-ink-300">
        {label}
      </span>
    </div>
  );
}

/** «Yangi xabarlar» chizig'i — qayerdan o'qimaganini ko'rsatadi */
export const UnreadDivider = () => (
  <div className="-mx-2.5 my-3 bg-white/70 py-1 text-center text-[11.5px] font-bold text-brand-600 backdrop-blur dark:bg-white/5 dark:text-brand-300 sm:-mx-6">
    Yangi xabarlar
  </div>
);

/** @belgilangan ismlar ajratib chiziladi */
function MentionText({ body, mentions, all, light }) {
  const parts = useMemo(() => splitMentions(body, mentions, all), [body, mentions, all]);
  return (
    <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[1.45]">
      {parts.map((p, i) => (p.mention
        ? <span key={i} className={`rounded px-1 font-bold ${light
          ? 'bg-white/25 text-white'
          : 'bg-brand-100 text-brand-700 dark:bg-brand-500/25 dark:text-brand-200'}`}>{p.text}</span>
        : <span key={i}>{p.text}</span>))}
    </p>
  );
}

/** Biriktirilgan fayllar — rasmlar to'r bo'lib, qolganlari qator bo'lib chiqadi */
function FileList({ files, light }) {
  const images = files.filter((f) => isImage(f.mime));
  const rest = files.filter((f) => !isImage(f.mime));
  return (
    <div className="mt-2 space-y-2">
      {images.length > 0 && (
        <div className={`grid gap-1.5 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {images.map((f) => (
            <a key={f.id} href={media(f.url)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl">
              <img src={media(f.url)} alt={f.name} loading="lazy"
                className="max-h-72 w-full object-cover transition hover:opacity-90" />
            </a>
          ))}
        </div>
      )}
      {rest.map((f) => (
        <a key={f.id} href={media(f.url)} target="_blank" rel="noreferrer" download
          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 transition ${light
            ? 'bg-white/15 hover:bg-white/25'
            : 'bg-ink-100 hover:bg-ink-200 dark:bg-white/5 dark:hover:bg-white/10'}`}>
          <FileText size={18} className="shrink-0 opacity-70" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{f.name}</p>
            <p className="text-[11px] opacity-60">{fileSize(f.size)}</p>
          </div>
          <Download size={15} className="shrink-0 opacity-60" />
        </a>
      ))}
    </div>
  );
}

/** Javob berilayotgan xabarning qisqa iqtibosi */
function ReplyQuote({ reply, light, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className={`mb-2 flex w-full items-start gap-2 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left transition ${light
        ? 'border-white/60 bg-white/15 hover:bg-white/25'
        : 'border-brand-400 bg-ink-100 hover:bg-ink-200 dark:bg-white/5 dark:hover:bg-white/10'}`}>
      <div className="min-w-0">
        <p className="truncate text-[11.5px] font-bold opacity-90">{reply.author || 'Xodim'}</p>
        <p className="truncate text-[12px] opacity-70">
          {reply.deleted ? 'Xabar o‘chirildi' : (reply.body || msgType(reply.type).label)}
        </p>
      </div>
    </button>
  );
}

/* ————————————————— Tasdiqlash so'rovi ————————————————— */

/**
 * Tasdiqlash so'rovi — tugmalar va natija.
 *
 * Javob bergan odam fikrini o'zgartira oladi (tugma qaytadan bosiladi), shuning
 * uchun bu yerda «yuborildi, tamom» degan holat yo'q — joriy tanlov ajratib turadi.
 */
function ApprovalCard({ msg, meId, onApprove }) {
  const [busy, setBusy] = useState('');
  const tally = approvalTally(msg.approvals);
  const mine = msg.approvals.find((a) => Number(a.user_id) === Number(meId));

  const answer = async (decision) => {
    setBusy(decision);
    try { await onApprove(msg.id, decision); } finally { setBusy(''); }
  };

  const btn = (decision, label, Icon, active) => (
    <button type="button" onClick={() => answer(decision)} disabled={Boolean(busy)}
      className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-[12.5px] font-bold transition disabled:opacity-60 sm:text-[13px]
        ${active
          ? (decision === 'ha' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')
          : 'bg-white text-ink-600 hover:bg-ink-100 dark:bg-white/10 dark:text-ink-200 dark:hover:bg-white/20'}`}>
      {busy === decision ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />} {label}
    </button>
  );

  return (
    <div className="mt-2.5 space-y-2.5">
      <div className="flex gap-2">
        {btn('ha', 'Tasdiqlayman', Check, mine?.decision === 'ha')}
        {btn('yoq', 'Rad etaman', Ban, mine?.decision === 'yoq')}
      </div>

      {tally.total > 0 && (
        <div className="rounded-xl bg-white/70 px-3 py-2 dark:bg-white/5">
          <p className="mb-1.5 text-[11.5px] font-bold text-ink-500 dark:text-ink-400">
            {tally.yes} ta tasdiq · {tally.no} ta rad
          </p>
          <div className="space-y-1">
            {msg.approvals.map((a) => (
              <div key={a.user_id} className="flex items-center gap-2">
                <Avatar name={a.name} src={a.avatar} size="xs" />
                <span className="truncate text-[12px] font-semibold text-ink-700 dark:text-ink-200">{a.name}</span>
                <span className={`chip ${a.decision === 'ha'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'}`}>
                  {a.decision === 'ha' ? 'Tasdiqladi' : 'Rad etdi'}
                </span>
                {a.note && <span className="truncate text-[11.5px] text-ink-400">— {a.note}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ————————————————— Xabar ————————————————— */

/**
 * Xabar ustidagi amallar. Kompyuterda «⋯» tugmasi sichqoncha olib borilganda
 * chiqadi; telefonda tugma yo'q — menyu xabarning o'ziga bosilganda ochiladi
 * (`open`/`setOpen` pufakchadan boshqariladi), aks holda har xabar yonidagi
 * tugma tor ekranda joy yeb qo'yardi.
 */
function Actions({ items, open, setOpen, mine }) {
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    // Xabar qatorining o'zidagi bosish hisobga olinmaydi — uni pufakcha
    // (`tap`) boshqaradi, aks holda menyu yopilib, darhol qayta ochilardi
    const away = (e) => { if (!box.current?.parentElement?.contains(e.target)) setOpen(false); };
    document.addEventListener('touchstart', away);
    document.addEventListener('mousedown', away);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('touchstart', away);
    };
  }, [open]);
  if (!items.length) return null;

  return (
    <div className="relative w-0 shrink-0 self-center sm:w-auto" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="hidden rounded-full bg-white/80 p-1.5 text-ink-400 opacity-0 shadow-sm backdrop-blur transition hover:text-ink-700 group-hover:opacity-100 dark:bg-ink-800/80 dark:hover:text-ink-100 sm:block">
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div className={`absolute top-full z-20 mt-1 w-44 ${mine ? 'left-0 sm:left-auto sm:right-0' : 'right-0'}`}>
        <div className="w-44 animate-pop overflow-hidden rounded-xl border border-ink-200/70 bg-white shadow-lift dark:border-white/10 dark:bg-ink-900">
          {items.map(({ label, icon: Icon, run, danger }) => (
            <button key={label} type="button"
              onClick={() => { setOpen(false); run(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] font-semibold transition
                ${danger
                  ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10'
                  : 'text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-white/5'}`}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
        </div>
      )}
    </div>
  );
}

export function MessageBubble({
  msg, mine, showAuthor, lastInGroup = true, meId, canModerate, onReply, onEdit, onDelete, onApprove, onJumpTo,
}) {
  const t = msgType(msg.type);
  // «Muhim», «Qaror», «Savol» va «Tasdiq» — pufakcha emas, ajratilgan kartochka:
  // ular oddiy suhbat oqimida ko'zdan qochmasligi kerak.
  const card = Boolean(t.edge);
  const light = mine && !card;   // to'q ko'k fonda matn oq bo'ladi

  // Rasm guruhning OXIRGI xabari yonida turadi, qolganlarida bo'sh joy —
  // pufakchalar bir ustunda tekis turadi
  const avatarSlot = !mine && (lastInGroup
    ? <Avatar name={msg.author_name} src={msg.author_avatar} size="sm" />
    : <div className="w-9 shrink-0" />);

  if (msg.deleted) {
    return (
      <div className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
        {!mine && <div className="w-9 shrink-0" />}
        <span className="inline-flex items-center gap-1.5 rounded-2xl bg-white/70 px-3 py-1.5 text-[12.5px] italic text-ink-400 backdrop-blur dark:bg-white/5">
          <Trash2 size={13} /> Xabar o‘chirildi
        </span>
      </div>
    );
  }

  const actions = [
    { label: 'Javob berish', icon: CornerUpLeft, run: () => onReply(msg) },
    ...(Number(msg.user_id) === Number(meId) && msg.body
      ? [{ label: 'Tahrirlash', icon: Pencil, run: () => onEdit(msg) }] : []),
    ...(Number(msg.user_id) === Number(meId) || canModerate
      ? [{ label: 'O‘chirish', icon: Trash2, danger: true, run: () => onDelete(msg) }] : []),
  ];

  const [menu, setMenu] = useState(false);
  // Telefonda — xabarga bosish menyuni ochadi (havola, tugma yoki rasm bosilganda emas)
  const tap = (e) => {
    if (window.innerWidth >= 640 || e.target.closest('a,button')) return;
    setMenu((o) => !o);
  };

  // Guruh ichida burchaklar: oxirgi xabarda «dum» tomoni o'tkir bo'ladi
  const corner = lastInGroup ? (mine ? 'rounded-br-md' : 'rounded-bl-md') : '';

  return (
    <div className={`group flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}
      onDoubleClick={() => onReply(msg)} onClick={tap}>
      {avatarSlot}

      {/* Kartochka foni yarim shaffof — ostiga oq qatlam: naqsh orasidan ko'rinmasin */}
      <div className={`min-w-0 max-w-[82%] sm:max-w-[min(75%,560px)] ${card ? `w-full rounded-[20px] ${corner} bg-white dark:bg-ink-900 sm:w-auto sm:min-w-[320px]` : ''}`}>
        <div className={`rounded-[20px] ${corner} px-3.5 pb-1.5 pt-2 shadow-[0_1px_1.5px_rgba(16,24,40,.10)] ${card
          ? `border ${t.edge}`
          : mine
            ? 'bg-brand-600 text-white'
            : 'bg-white dark:bg-ink-800'}`}>

          {showAuthor && !mine && (
            <p className="mb-0.5 truncate text-[12.5px] font-bold text-brand-600 dark:text-brand-300">
              {msg.author_name || 'Xodim'}
              {msg.author_position && <span className="ml-1.5 font-medium text-ink-400">· {msg.author_position}</span>}
            </p>
          )}

          {/* Tur yorlig'i — faqat ajratilgan turlarda */}
          {card && (
            <div className="mb-1.5 mt-0.5 flex items-center gap-1.5">
              <span className={`chip ${t.chip}`}><t.icon size={12} /> {t.label}</span>
            </div>
          )}

          {msg.reply && <ReplyQuote reply={msg.reply} light={light} onClick={() => onJumpTo?.(msg.reply.id)} />}

          {msg.body && <MentionText body={msg.body} mentions={msg.mentions} all={msg.mention_all} light={light} />}
          {msg.files?.length > 0 && <FileList files={msg.files} light={light} />}
          {msg.type === 'tasdiq' && <ApprovalCard msg={msg} meId={meId} onApprove={onApprove} />}

          <div className={`-mb-0.5 mt-0.5 flex items-center justify-end gap-1.5 text-[11px] ${light ? 'text-white/70' : 'text-ink-400'}`}>
            {msg.edited && <span>tahrirlandi</span>}
            <span>{hhmm(msg.created_at)}</span>
          </div>
        </div>
      </div>

      <Actions items={actions} open={menu} setOpen={setMenu} mine={mine} />
    </div>
  );
}

/* ————————————————— Qadalgan muhim xabar ————————————————— */

export function PinnedBar({ msg, onOpen }) {
  if (!msg) return null;
  return (
    <button type="button" onClick={() => onOpen?.(msg.id)}
      className="flex w-full shrink-0 items-center gap-3 border-b border-ink-200/70 bg-white px-4 py-2 text-left transition hover:bg-ink-50 dark:border-white/10 dark:bg-ink-900 dark:hover:bg-white/5">
      <span className="h-8 w-[3px] shrink-0 rounded-full bg-rose-500" />
      <MSG_TYPES.muhim.icon size={16} className="shrink-0 text-rose-600 dark:text-rose-300" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-300">Muhim xabar</p>
        <p className="truncate text-[12.5px] text-ink-700 dark:text-ink-200">{msg.body}</p>
      </div>
    </button>
  );
}

/* ————————————————— Yozish maydoni ————————————————— */

/**
 * `@` yozilgan joyni topadi — kursordan orqaga qarab.
 * Bo'sh joydan keyin kelgan `@` gina belgilash hisoblanadi, aks holda
 * elektron pochta manzili yozilganda ham ro'yxat ochilib ketardi.
 */
const tagAt = (value, caret) => {
  const m = /(?:^|\s)@([^\s@]{0,32})$/.exec(value.slice(0, caret));
  return m ? { query: m[1], start: caret - m[1].length - 1 } : null;
};

export function Composer({ room, members, meId, replyTo, onCancelReply, onSent, editing, onCancelEdit }) {
  const toast = useToast();
  const [type, setType] = useState('oddiy');
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [picked, setPicked] = useState([]);     // belgilangan odamlar: {id, name}
  const [all, setAll] = useState(false);        // «@hamma» ishlatildimi
  const [tag, setTag] = useState(null);         // hozir @ yozilyaptimi
  const [busy, setBusy] = useState(false);
  const area = useRef(null);
  const fileRef = useRef(null);

  // Tahrirlashga o'tilganda maydon shu xabar bilan to'ldiriladi
  useEffect(() => {
    if (!editing) return;
    setText(editing.body || '');
    setType(editing.type);
    area.current?.focus();
  }, [editing]);

  // Maydon yozilgan matnga qarab cho'ziladi (lekin cheksiz emas)
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const allowed = (room?.allowed_types || ['oddiy']).filter((x) => PICKABLE.includes(x));
  const canAll = Boolean(room?.is_lead);

  /** Ro'yxatda ko'rsatiladigan nomzodlar — o'zi chiqmaydi */
  const options = useMemo(() => {
    if (!tag) return [];
    const qq = tag.query.toLowerCase();
    const people = (members || [])
      .filter((m) => Number(m.id) !== Number(meId))
      .filter((m) => !qq || m.full_name.toLowerCase().includes(qq))
      .slice(0, 6);
    const everyone = canAll && (!qq || ALL_TAG.startsWith(qq))
      ? [{ id: 0, full_name: ALL_TAG, everyone: true }] : [];
    return [...everyone, ...people];
  }, [tag, members, meId, canAll]);

  const onType = (e) => {
    setText(e.target.value);
    setTag(tagAt(e.target.value, e.target.selectionStart));
  };

  const choose = (opt) => {
    const el = area.current;
    const caret = el?.selectionStart ?? text.length;
    const name = opt.everyone ? ALL_TAG : opt.full_name;
    const next = `${text.slice(0, tag.start)}@${name} ${text.slice(caret)}`;
    setText(next);
    setTag(null);
    if (opt.everyone) setAll(true);
    else setPicked((p) => (p.some((x) => x.id === opt.id) ? p : [...p, { id: opt.id, name: opt.full_name }]));
    requestAnimationFrame(() => {
      el?.focus();
      const pos = tag.start + name.length + 2;
      el?.setSelectionRange(pos, pos);
    });
  };

  const reset = () => {
    setText(''); setFiles([]); setPicked([]); setAll(false); setTag(null); setType('oddiy');
    onCancelReply?.(); onCancelEdit?.();
  };

  const send = async () => {
    const body = text.trim();
    if (!body && !files.length) return;
    setBusy(true);
    try {
      if (editing) {
        await api.put(`/chat/messages/${editing.id}`, { body });
      } else {
        // Matndan o'chirilgan belgilashlar yuborilmaydi
        const mentions = picked.filter((p) => body.includes(`@${p.name}`)).map((p) => p.id);
        const mentionAll = all && body.includes(`@${ALL_TAG}`);

        if (files.length) {
          const fd = new FormData();
          files.forEach((f) => fd.append('files', f));
          fd.append('body', body);
          fd.append('mentions', JSON.stringify(mentions));
          fd.append('mention_all', String(mentionAll));
          if (replyTo) fd.append('reply_to_id', String(replyTo.id));
          await api.post(`/chat/rooms/${room.id}/files`, fd);
        } else {
          await api.post(`/chat/rooms/${room.id}/messages`, {
            type, body, mentions, mention_all: mentionAll,
            reply_to_id: replyTo?.id || null,
          });
        }
      }
      reset();
      onSent?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onKey = (e) => {
    if (tag && options.length && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault(); choose(options[0]); return;
    }
    if (e.key === 'Escape') { setTag(null); return; }
    // Kompyuterda Enter — yuborish, Shift+Enter — yangi qator.
    // Telefonda Enter har doim yangi qator: u yerda yuborish tugmasi bor.
    if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 640) {
      e.preventDefault(); send();
    }
  };

  return (
    <div className="relative shrink-0 border-t border-ink-200/70 bg-white px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2 dark:border-white/10 dark:bg-ink-900 sm:px-4">
      <div className="mx-auto w-full max-w-[860px]">
      {/* @belgilash ro'yxati */}
      {tag && options.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-60 animate-pop overflow-y-auto rounded-2xl border border-ink-200/70 bg-white shadow-lift dark:border-white/10 dark:bg-ink-900">
          {options.map((o) => (
            <button key={o.everyone ? 'all' : o.id} type="button" onClick={() => choose(o)}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-ink-100 dark:hover:bg-white/5">
              {o.everyone
                ? <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"><Users size={16} /></span>
                : <Avatar name={o.full_name} src={o.avatar} size="sm" />}
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-bold">
                  {o.everyone ? '@hamma' : o.full_name}
                </p>
                <p className="truncate text-[11.5px] text-ink-400">
                  {o.everyone ? 'Xonadagi hammani chaqirish' : (o.position || 'Xodim')}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Javob / tahrirlash tasmasi */}
      {(replyTo || editing) && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border-l-[3px] border-brand-500 bg-ink-100 px-3 py-2 dark:bg-white/5">
          {editing ? <Pencil size={14} className="shrink-0 text-brand-600" /> : <Reply size={14} className="shrink-0 text-brand-600" />}
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-bold text-brand-600 dark:text-brand-400">
              {editing ? 'Tahrirlanmoqda' : `Javob: ${replyTo.author_name || 'Xodim'}`}
            </p>
            <p className="truncate text-[12px] text-ink-500 dark:text-ink-400">
              {(editing || replyTo).body || msgType((editing || replyTo).type).label}
            </p>
          </div>
          <button type="button" onClick={() => { onCancelReply?.(); onCancelEdit?.(); setText(''); }}
            className="rounded-lg p-1 text-ink-400 hover:bg-ink-200 dark:hover:bg-white/10"><X size={15} /></button>
        </div>
      )}

      {/* Tanlangan fayllar */}
      {files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 py-1.5 text-[12px] font-semibold dark:bg-white/5">
              <FileText size={13} className="text-ink-400" />
              <span className="max-w-[160px] truncate">{f.name}</span>
              <span className="text-ink-400">{fileSize(f.size)}</span>
              <button type="button" onClick={() => setFiles(files.filter((_, x) => x !== i))}
                className="text-ink-400 hover:text-rose-500"><X size={13} /></button>
            </span>
          ))}
        </div>
      )}

      {/* Xabar turi — faqat ruxsat etilganlari (haqiqiy chegara serverda) */}
      {!editing && allowed.length > 1 && (
        <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
          {allowed.map((k) => {
            const m = MSG_TYPES[k];
            const on = type === k;
            return (
              <button key={k} type="button" onClick={() => setType(k)}
                className={`chip shrink-0 rounded-full !px-2.5 transition ${on ? m.chip + ' ring-1 ring-current' : 'bg-ink-100 text-ink-500 hover:bg-ink-200 dark:bg-white/5 dark:text-ink-400 dark:hover:bg-white/10'}`}>
                <m.icon size={12} /> {m.short}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-end gap-2">
        {/* Yozish maydoni — fayl tugmasi bilan bitta yumaloq «pill» ichida */}
        <div className="flex min-w-0 flex-1 items-end rounded-[22px] border border-ink-200/80 bg-ink-50 transition focus-within:border-brand-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10 dark:border-white/10 dark:bg-white/5 dark:focus-within:border-brand-500 dark:focus-within:bg-white/[.07]">
          {!editing && (
            <>
              <input ref={fileRef} type="file" multiple hidden
                onChange={(e) => { setFiles([...files, ...Array.from(e.target.files || [])].slice(0, 10)); e.target.value = ''; }} />
              <button type="button" onClick={() => fileRef.current?.click()} title="Fayl biriktirish"
                className="m-1 shrink-0 rounded-full p-2 text-ink-400 transition hover:bg-ink-200/70 hover:text-ink-700 dark:hover:bg-white/10 dark:hover:text-ink-100">
                <Paperclip size={20} />
              </button>
            </>
          )}

          {/* 16px — telefonda (iOS) maydon bosilganda sahifa kattalashib ketmasin */}
          <textarea ref={area} rows={1} value={text} onChange={onType} onKeyDown={onKey}
            onClick={(e) => setTag(tagAt(e.target.value, e.target.selectionStart))}
            placeholder={editing ? 'Xabarni tahrirlang…' : 'Xabar yozing…'}
            className={`max-h-40 min-w-0 flex-1 resize-none bg-transparent py-[11px] pr-4 text-[16px] leading-[1.4] text-ink-900 placeholder-ink-400 dark:text-ink-100 sm:text-[14.5px] ${editing ? 'pl-4' : ''}`} />
        </div>

        <button type="button" onClick={send} disabled={busy || (!text.trim() && !files.length)} title="Yuborish"
          className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-95 disabled:bg-ink-300 disabled:shadow-none dark:disabled:bg-white/10">
          {busy ? <Loader2 size={19} className="animate-spin" /> : editing ? <Check size={20} /> : <Send size={19} className="-ml-0.5" />}
        </button>
      </div>

      {canAll && !editing && (
        <p className="mt-1.5 hidden items-center gap-1 px-1 text-[11px] text-ink-400 sm:flex">
          <AtSign size={11} /> <b>@hamma</b> — xonadagi barchani chaqiradi
        </p>
      )}
      </div>
    </div>
  );
}
