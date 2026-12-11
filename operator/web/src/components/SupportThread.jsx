/**
 * Bitta mijoz bilan yozishma — ilovadagi «Jonli chat».
 *
 * Telegramdagidek IKKI TOMON (foydalanuvchi talabi, 2026-11-01):
 *   · mijoz    — CHAPDA, oq/kulrang pufakcha;
 *   · AI       — O'NGDA, binafsha; tavsiya qilgan mahsulot kartalari
 *                ham ko'rinadi (mijoz aynan shularni ko'rgan);
 *   · operator — O'NGDA, ko'k, kim yozgani bilan.
 * Ya'ni o'ng tomon — do'kon (AI yoki odam), chap — mijoz.
 *
 * Mijozning barcha AI suhbatlari bitta lentada, har birining boshida
 * ajratgich turadi (ilovada «yangi suhbat» bosilgan joy).
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faCircleCheck, faCircleInfo, faHandPaper, faHeadset, faPaperPlane, faPhone,
  faPlay, faRobot, faRotateLeft, faSpinner, faTriangleExclamation, faUserSlash,
} from '@fortawesome/free-solid-svg-icons';
import { useAiPause, useCloseThread, useReply, useThread } from '../hooks/useSupport';
import { orderStatus } from '../config/board';
import { dateTime, money, phone as fmtPhone, telHref } from '../lib/format';

/** AI xabarlarining rangi — ro'yxatda ham, yozishmada ham bir xil. */
export const AI_RANG = 'oklch(0.55 0.15 295)';
const QIZIL = 'oklch(0.55 0.19 25)';
const KOK = 'oklch(0.52 0.13 256)';

/**
 * AI matni markdown bilan keladi (`**ORD-…**`). To'liq markdown
 * kutubxonasi shart emas — faqat qalin qism ajratiladi, ro'yxatlar
 * `whitespace-pre-wrap` bilan o'z holicha o'qiladi.
 */
function Matn({ text }) {
  const bolaklar = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="whitespace-pre-wrap break-words text-[13.5px] leading-snug">
      {bolaklar.map((b, i) => (b.startsWith('**') && b.endsWith('**') && b.length > 4
        ? <b key={i}>{b.slice(2, -2)}</b>
        : <Fragment key={i}>{b}</Fragment>))}
    </p>
  );
}

/** AI tavsiya qilgan mahsulotlar — ilovadagi kartalarning qisqa nusxasi. */
function Mahsulotlar({ items }) {
  if (!items?.length) return null;
  return (
    <div className="no-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto">
      {items.map((p, i) => (
        <div
          key={p._id || i}
          className="flex w-44 shrink-0 gap-2 rounded-lg border p-1.5"
          style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
        >
          {p.image
            ? <img src={p.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-md object-cover" />
            : <div className="h-10 w-10 shrink-0 rounded-md" style={{ background: 'var(--surface-2)' }} />}
          <div className="min-w-0">
            <p className="line-clamp-2 text-[11px] leading-tight">{p.title}</p>
            <p className="mt-0.5 text-[10.5px] font-semibold">
              {p.price != null ? money(p.price) : ''}
              {!p.inStock && <span className="ml-1 font-normal" style={{ color: QIZIL }}>tugagan</span>}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Suhbat boshidagi ajratgich — mijoz ilovada «yangi suhbat» bosgan joy. */
function Ajratgich({ conv }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
      <p className="max-w-[75%] truncate text-center text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
        Suhbat · {dateTime(conv.createdAt)}
        {conv.closedAt ? ' · yopilgan' : ' · ochiq'}
      </p>
      <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
    </div>
  );
}

function Belgi({ icon, children }) {
  return (
    <p
      className="mt-1 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
      style={{ background: `color-mix(in oklch, ${QIZIL} 12%, transparent)`, color: QIZIL }}
    >
      <FontAwesomeIcon icon={icon} className="text-[9px]" />
      {children}
    </p>
  );
}

const vaqt = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const kunKaliti = (v) => new Date(v).toDateString();

/** Kun ajratgichi — Telegramdagidek o'rtada kichik yorliq. */
function Kun({ value }) {
  const d = new Date(value);
  const bugun = new Date();
  const kecha = new Date(); kecha.setDate(kecha.getDate() - 1);
  const matn = d.toDateString() === bugun.toDateString()
    ? 'Bugun'
    : d.toDateString() === kecha.toDateString()
      ? 'Kecha'
      : dateTime(value).slice(0, 10);
  return (
    <div className="flex justify-center py-1">
      <span
        className="rounded-full px-2.5 py-0.5 text-[10.5px] font-medium"
        style={{ background: 'color-mix(in oklch, var(--text) 8%, transparent)', color: 'var(--text-dim)' }}
      >
        {matn}
      </span>
    </div>
  );
}

/**
 * Bitta xabar. `ketma` — oldingi xabar ham shu muallifdan: pufakchalar
 * zichroq turadi va muallif nomi takrorlanmaydi (Telegramdagidek).
 */
function Xabar({ m, ketma }) {
  const operator = m.role === 'operator';
  const ai = m.role === 'assistant';
  const ong = operator || ai;

  const quyruq = ong
    ? (ketma ? 'rounded-2xl rounded-tr-md' : 'rounded-2xl rounded-br-md')
    : (ketma ? 'rounded-2xl rounded-tl-md' : 'rounded-2xl rounded-bl-md');

  const uslub = operator
    ? { background: KOK, color: 'white' }
    : ai
      ? {
        background: `color-mix(in oklch, ${AI_RANG} 12%, var(--surface))`,
        border: `1px solid color-mix(in oklch, ${AI_RANG} 28%, var(--border))`,
      }
      : { background: 'var(--surface)', border: '1px solid var(--border)' };

  return (
    <div className={`flex ${ong ? 'justify-end' : 'justify-start'} ${ketma ? 'mt-0.5' : 'mt-2.5'}`}>
      <div className={`flex max-w-[78%] flex-col ${ong ? 'items-end' : 'items-start'}`}>
        <div className={`${quyruq} px-3 pb-1.5 pt-2 shadow-sm`} style={uslub}>
          {/* Muallif — faqat do'kon tomonida (AI yoki qaysi operator). */}
          {ong && !ketma && (
            <p
              className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: operator ? 'color-mix(in oklch, white 85%, transparent)' : AI_RANG }}
            >
              <FontAwesomeIcon icon={operator ? faHeadset : faRobot} className="text-[9px]" />
              {operator ? (m.authorName || 'Operator') : 'AI yordamchi'}
            </p>
          )}

          {ai ? <Matn text={m.text} /> : (
            <p className="whitespace-pre-wrap break-words text-[13.5px] leading-snug">{m.text}</p>
          )}
          {ai && <Mahsulotlar items={m.products} />}

          <p
            className="mt-0.5 text-right text-[10px] leading-none"
            style={{ color: operator ? 'color-mix(in oklch, white 70%, transparent)' : 'var(--text-dim)' }}
            title={dateTime(m.createdAt)}
          >
            {vaqt(m.createdAt)}
          </p>
        </div>

        {/* AI «buni operator hal qiladi» degan joy — operator aynan shu
            xabardan keyin aralashishi kerak. */}
        {m.handoff && <Belgi icon={faHeadset}>AI operatorni chaqirdi</Belgi>}
        {m.failed && <Belgi icon={faTriangleExclamation}>AI javob bera olmadi</Belgi>}
      </div>
    </div>
  );
}

export default function SupportThread({ userId, thread, onBack }) {
  const { data, isLoading, error } = useThread(userId);
  const reply = useReply();
  const yakunla = useCloseThread();
  const aiPauza = useAiPause();
  const [matn, setMatn] = useState('');
  const oxiri = useRef(null);

  const t = data?.data;
  const xabarlar = t?.messages || [];
  const suhbatlar = new Map((t?.conversations || []).map((c) => [c._id, c]));
  const ochirilgan = thread?.deletedUser || (t && !t.user);
  const yopilgan = Boolean(thread?.closed ?? t?.closed);
  const navbatda = Boolean(thread?.unanswered);
  // Operator suhbatni o'z qo'liga olgan — AI javob bermaydi, «Yakunlash»gacha.
  const aiToxtagan = Boolean(t?.aiPaused ?? thread?.aiPaused);
  // Javob faqat ochiq suhbatga yoziladi — yopilganini mijoz endi ko'rmaydi.
  const ochiqSuhbat = t?.openConversationId || null;

  useEffect(() => {
    oxiri.current?.scrollIntoView({ block: 'end' });
  }, [xabarlar.length, userId]);

  const yubor = () => {
    const v = matn.trim();
    if (!v || reply.isPending) return;
    reply.mutate({ userId, text: v }, { onSuccess: () => setMatn('') });
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center">
        <div>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: QIZIL }} />
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
        </div>
      </div>
    );
  }

  const ism = t?.user
    ? [t.user.firstName, t.user.lastName].filter(Boolean).join(' ').trim() || 'Ism ko‘rsatilmagan'
    : 'Hisob o‘chirilgan';

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* Sarlavha */}
      <header
        className="flex shrink-0 items-center gap-2.5 border-b px-3 py-2.5"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <button
          onClick={onBack}
          aria-label="Orqaga"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
          style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
        >
          <FontAwesomeIcon icon={faArrowLeft} className="text-xs" />
        </button>

        {t?.user?.photo && (
          <img src={t.user.photo} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{ism}</p>
          <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {t?.user?.phoneNumber ? fmtPhone(t.user.phoneNumber) : 'Telefon yo‘q'}
            {' · '}{suhbatlar.size} suhbat · {xabarlar.length} xabar
          </p>
        </div>

        {t?.user?.phoneNumber && (
          <a
            href={telHref(t.user.phoneNumber)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white"
            style={{ background: 'oklch(0.55 0.13 155)' }}
          >
            <FontAwesomeIcon icon={faPhone} className="text-[10px]" />
            <span className="hidden sm:inline">Qo‘ng‘iroq</span>
          </a>
        )}

        {/* ── AI'NI TO'XTATISH ──
            Operator suhbatga kirganda bosadi: mijozning keyingi xabarlariga
            AI javob bermaydi, faqat operator. «Yakunlash» AI'ni qayta yoqadi. */}
        {!ochirilgan && !aiToxtagan && (
          <button
            onClick={() => aiPauza.mutate({ userId, paused: true })}
            disabled={aiPauza.isPending}
            title="AI javob berishni to‘xtatadi — suhbatni operator olib boradi. «Yakunlash» bosilganda AI qayta yoqiladi."
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-white disabled:opacity-50"
            style={{ background: AI_RANG }}
          >
            <FontAwesomeIcon icon={aiPauza.isPending ? faSpinner : faHandPaper} spin={aiPauza.isPending} className="text-[11px]" />
            <span className="hidden sm:inline">AI’ni to‘xtatish</span>
          </button>
        )}

        {/* Navbatdan chiqarish — mijozga hech narsa ketmaydi. Yangi signal
            (AI yana chaqirsa yoki mijoz operatorga yozsa) kelsa, suhbat
            o'zi qaytadi. AI to'xtatilgan bo'lsa — uni qayta yoqadi. */}
        {!ochirilgan && (navbatda || yopilgan || aiToxtagan) && (
          <button
            onClick={() => yakunla.mutate({ userId, closed: !yopilgan })}
            disabled={yakunla.isPending}
            title={yopilgan
              ? 'Suhbatni navbatga qaytarish'
              : aiToxtagan
                ? 'Suhbatni yakunlash — AI qayta yoqiladi, mijoz yana yozsa AI javob beradi'
                : 'Operator kutayotganlar ro‘yxatidan chiqarish — yangi signal kelsa o‘zi qaytadi'}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium disabled:opacity-50"
            style={yopilgan
              ? { borderColor: 'var(--border)', color: 'var(--text-dim)' }
              : { borderColor: 'oklch(0.55 0.13 155)', color: 'oklch(0.55 0.13 155)' }}
          >
            <FontAwesomeIcon
              icon={yakunla.isPending ? faSpinner : (yopilgan ? faRotateLeft : faCircleCheck)}
              spin={yakunla.isPending}
              className="text-[11px]"
            />
            <span className="hidden sm:inline">{yopilgan ? 'Qayta ochish' : 'Yakunlash'}</span>
          </button>
        )}
      </header>

      {yopilgan && (
        <p
          className="flex shrink-0 items-center justify-center gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            borderColor: 'var(--border)',
            background: 'color-mix(in oklch, oklch(0.55 0.13 155) 10%, transparent)',
            color: 'oklch(0.45 0.13 155)',
          }}
        >
          <FontAwesomeIcon icon={faCircleCheck} className="text-[10px]" />
          Yakunlangan
          {t?.closedByName ? ` · ${t.closedByName}` : ''}
          {t?.closedAt ? ` · ${dateTime(t.closedAt)}` : ''}
          {' · yangi signal kelsa navbatga qaytadi'}
        </p>
      )}

      {aiToxtagan && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b px-3 py-1.5 text-[11px]"
          style={{
            borderColor: 'var(--border)',
            background: `color-mix(in oklch, ${AI_RANG} 10%, transparent)`,
            color: AI_RANG,
          }}
        >
          <span className="flex items-center gap-1.5 font-semibold">
            <FontAwesomeIcon icon={faHandPaper} className="text-[10px]" />
            AI to‘xtatilgan — suhbatni operator olib bormoqda
          </span>
          <span style={{ color: 'var(--text-dim)' }}>
            {t?.aiPausedByName ? `${t.aiPausedByName} · ` : ''}
            {t?.aiPausedAt ? dateTime(t.aiPausedAt) : ''}
            {' · «Yakunlash» bosilganda AI qayta yoqiladi'}
          </span>
          <button
            onClick={() => aiPauza.mutate({ userId, paused: false })}
            disabled={aiPauza.isPending}
            className="flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium disabled:opacity-50"
            style={{ borderColor: `color-mix(in oklch, ${AI_RANG} 40%, var(--border))`, color: AI_RANG }}
          >
            <FontAwesomeIcon icon={faPlay} className="text-[8px]" />
            AI’ni yoqish
          </button>
        </div>
      )}

      {/* Do'kon backendi to'xtatishni hali bilmaydi — AI baribir javob
          bergan. Operator buni ko'rmasdan qolmasin. */}
      {aiToxtagan && t?.aiIgnored && (
        <p
          className="flex shrink-0 items-center justify-center gap-2 border-b px-3 py-1.5 text-[11px] font-medium"
          style={{ borderColor: 'var(--border)', background: `color-mix(in oklch, ${QIZIL} 10%, transparent)`, color: QIZIL }}
        >
          <FontAwesomeIcon icon={faTriangleExclamation} className="text-[10px]" />
          To‘xtatilgandan keyin ham AI javob berdi — do‘kon backendi hali yangilanmagan
        </p>
      )}

      {(aiPauza.error || yakunla.error) && (
        <p className="shrink-0 px-3 py-1 text-center text-[11px]" style={{ color: QIZIL }}>
          {(aiPauza.error || yakunla.error).message}
        </p>
      )}

      {/* Mijozning so'nggi buyurtmalari — savollarning katta qismi shular haqida. */}
      {t?.orders?.length > 0 && (
        <div
          className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto border-b px-3 py-2"
          style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
        >
          {t.orders.map((o) => {
            const s = orderStatus(o.status);
            return (
              <div
                key={o._id}
                className="shrink-0 rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
              >
                <p className="font-mono text-[11px] font-bold">{o.orderNumber}</p>
                <p className="text-[10px]" style={{ color: 'var(--text-dim)' }}>
                  <span style={{ color: s.color }}>{s.label}</span>
                  {' · '}{money(o.finalAmount)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Yozishma */}
      <div className="no-scrollbar flex-1 overflow-y-auto px-3 pb-3 pt-1" style={{ background: 'var(--surface-2)' }}>
        {xabarlar.length === 0 ? (
          <p className="pt-8 text-center text-sm" style={{ color: 'var(--text-dim)' }}>
            Bu suhbatda hali xabar yo‘q
          </p>
        ) : (
          xabarlar.map((m, i) => {
            const old = xabarlar[i - 1];
            const yangiSuhbat = !old || old.conversationId !== m.conversationId;
            const yangiKun = !old || kunKaliti(old.createdAt) !== kunKaliti(m.createdAt);
            const conv = suhbatlar.get(m.conversationId);
            // Bir muallifning ketma-ket xabarlari (5 daqiqa ichida) — zich.
            const ketma = Boolean(old) && !yangiSuhbat && !yangiKun
              && old.role === m.role
              && (m.role !== 'operator' || old.authorName === m.authorName)
              && new Date(m.createdAt) - new Date(old.createdAt) < 5 * 60 * 1000;
            return (
              <Fragment key={m._id}>
                {yangiKun && <Kun value={m.createdAt} />}
                {yangiSuhbat && conv && <Ajratgich conv={conv} />}
                <Xabar m={m} ketma={ketma} />
              </Fragment>
            );
          })
        )}
        <div ref={oxiri} />
      </div>

      {/* Javob */}
      <div className="shrink-0 border-t p-2.5" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        {ochirilgan ? (
          <p
            className="flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs"
            style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
          >
            <FontAwesomeIcon icon={faUserSlash} />
            Bu mijozning hisobi o‘chirilgan — javob yozib bo‘lmaydi
          </p>
        ) : !ochiqSuhbat ? (
          <p
            className="flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs"
            style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
          >
            <FontAwesomeIcon icon={faCircleInfo} />
            Mijozda ochiq suhbat yo‘q — u ilovada yangi suhbat boshlagach yozish mumkin
          </p>
        ) : (
          <>
            <div className="flex items-end gap-2">
              <textarea
                value={matn}
                onChange={(e) => setMatn(e.target.value)}
                onKeyDown={(e) => {
                  // Enter — yuborish, Shift+Enter — yangi qator.
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); yubor(); }
                }}
                rows={1}
                placeholder="Operator sifatida javob yozing…"
                className="no-scrollbar max-h-28 flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              <button
                onClick={yubor}
                disabled={!matn.trim() || reply.isPending}
                aria-label="Yuborish"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40"
                style={{ background: KOK }}
              >
                <FontAwesomeIcon icon={reply.isPending ? faSpinner : faPaperPlane} spin={reply.isPending} className="text-xs" />
              </button>
            </div>

            {reply.error && (
              <p className="mt-1.5 px-1 text-[11px]" style={{ color: QIZIL }}>
                {reply.error.message}
              </p>
            )}

            <p className="mt-1.5 flex items-center gap-1.5 px-1 text-[10px]" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faCircleInfo} />
              {aiToxtagan
                ? 'Javob mijozning ilovadagi chatida ko‘rinadi. AI to‘xtatilgan — mijozga faqat siz javob berasiz.'
                : 'Javob mijozning ilovadagi chatida ko‘rinadi. AI ham javob berishda davom etadi — to‘xtatish uchun «AI’ni to‘xtatish».'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
