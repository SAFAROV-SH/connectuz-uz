/**
 * Support bo'limi — ilovadagi «Jonli chat» (AI + operator): suhbatlar
 * ro'yxati va ochiq yozishma. Ma'lumot `ai_conversations` / `ai_messages`
 * dan (backend: `src/support.js`).
 *
 * ── IKKI PANEL, TELEFONDA BITTASI ────────────────────────────────
 *
 * Kompyuterda ro'yxat va yozishma yonma-yon turadi: operator navbatni
 * ko'rib turib javob yozadi. Telefonda joy yetmaydi, shuning uchun
 * bir vaqtda bittasi ko'rinadi — suhbat tanlangunicha ro'yxat,
 * tanlangach yozishma.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faCircleCheck, faComments, faHandPaper, faHeadset, faMagnifyingGlass, faRobot, faRotate,
  faSpinner, faTriangleExclamation, faUserSlash, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useThreads } from '../hooks/useSupport';
import { relative } from '../lib/format';
import SupportThread, { AI_RANG } from './SupportThread';

/** Ro'yxat filtri — matnlar bitta joyda. */
const FILTERS = [
  { key: 'unanswered', label: 'Operator kutmoqda' },
  { key: 'all', label: 'Hammasi' },
];

function ThreadRow({ t, active, onClick }) {
  const ism = t.user
    ? [t.user.firstName, t.user.lastName].filter(Boolean).join(' ').trim() || 'Ism ko‘rsatilmagan'
    : 'Hisob o‘chirilgan';

  // Oxirgi xabarning qisqa ko'rinishi: kim yozgani oldida turadi —
  // AI javobi va operator javobi ro'yxatning o'zida ajralib tursin.
  // Markdown yulduzchalari qisqa qatorda shovqin, olib tashlanadi.
  const oxirgi = (t.last.text || '').replace(/\*\*/g, '');

  return (
    <button
      onClick={onClick}
      className="w-full border-b px-3 py-2.5 text-left transition-colors"
      style={{
        borderColor: 'var(--border)',
        background: active ? 'color-mix(in oklch, oklch(0.52 0.13 256) 10%, transparent)' : 'transparent',
      }}
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">
          {t.deletedUser && (
            <FontAwesomeIcon icon={faUserSlash} className="mr-1.5 text-[10px]" style={{ color: 'var(--text-dim)' }} />
          )}
          {ism}
        </p>
        <span className="shrink-0 text-[10px]" style={{ color: 'var(--text-dim)' }}>
          {relative(t.last.createdAt)}
        </span>
      </div>

      <div className="mt-0.5 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
          {t.last.role === 'assistant' && (
            <FontAwesomeIcon icon={faRobot} className="mr-1 text-[9px]" style={{ color: AI_RANG }} />
          )}
          {t.last.role === 'operator' && (
            <span className="font-medium">{t.last.authorName || 'Operator'}: </span>
          )}
          {oxirgi}
        </p>
        {/* Javob kutayotgan suhbatda yangi xabarlar soni. O'chirilgan
            hisoblarda bu belgi umuman chiqmaydi — ularga javob
            yozib bo'lmaydi, ya'ni ular navbat emas. */}
        {/* Operator suhbatni o'z qo'liga olgan — AI javob bermaydi. */}
        {t.aiPaused && (
          <FontAwesomeIcon
            icon={faHandPaper}
            title="AI to‘xtatilgan — suhbatni operator olib bormoqda"
            className="shrink-0 text-[11px]"
            style={{ color: AI_RANG }}
          />
        )}
        {/* AI o'zi operatorni chaqirgan — eng shoshilinch holat. */}
        {t.handoff && (
          <FontAwesomeIcon
            icon={faHeadset}
            title="AI operatorni chaqirdi"
            className="shrink-0 text-[11px]"
            style={{ color: 'oklch(0.55 0.19 25)' }}
          />
        )}
        {t.unanswered && t.newCount > 0 && (
          <span
            className="shrink-0 rounded-full px-1.5 text-[10px] font-bold text-white"
            style={{ background: 'oklch(0.55 0.19 25)' }}
          >
            {t.newCount}
          </span>
        )}
        {/* Yakunlangan suhbat: oxirgi xabar mijozdan bo'lsa ham navbatda
            yo'q. Belgisiz qolsa, operator uni "javobsiz qolibdi" deb
            o'ylab qayta ochib ko'rardi. */}
        {t.closed && (
          <FontAwesomeIcon
            icon={faCircleCheck}
            title={`Yakunlangan${t.closedByName ? ` · ${t.closedByName}` : ''}`}
            className="shrink-0 text-[11px]"
            style={{ color: 'oklch(0.55 0.13 155)' }}
          />
        )}
      </div>
    </button>
  );
}

export default function Support({ onMenu }) {
  const [filter, setFilter] = useState('unanswered');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [ochiq, setOchiq] = useState(null);

  const { data, isLoading, error, refetch, isFetching } = useThreads({ filter, q });
  const threads = data?.data || [];

  // Ochiq suhbatni ro'yxatdan HAR RENDERDA qayta topamiz: boshqa
  // operator javob yozsa, bu yerdagi bayroqlar ham yangilanadi.
  const ochiqThread = threads.find((t) => t.userId === ochiq) || null;

  return (
    <div className="flex h-full min-w-0">
      {/* ── Ro'yxat ── */}
      <div
        className={`flex w-full shrink-0 flex-col border-r lg:w-80 ${ochiq ? 'hidden lg:flex' : 'flex'}`}
        style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
      >
        <header className="shrink-0 border-b px-3 py-2.5" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <button
              onClick={onMenu}
              aria-label="Menyu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
              style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
            >
              <FontAwesomeIcon icon={faBars} className="text-xs" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 text-sm font-semibold">
                Support
                {isFetching && <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" style={{ color: 'var(--text-dim)' }} />}
              </h1>
              <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                Jonli chat · {data?.meta?.unanswered || 0} ta operator kutmoqda
              </p>
            </div>
          </div>

          {/* Qidiruv. Yozilishi bilan emas, Enter yoki tugma bilan
              qo'llanadi: har harfda so'rov ketsa, ro'yxat miltillardi. */}
          <div className="relative mt-2">
            <FontAwesomeIcon
              icon={faMagnifyingGlass}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px]"
              style={{ color: 'var(--text-dim)' }}
            />
            <input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') setQ(qInput.trim()); }}
              placeholder="Ism, telefon yoki matn…"
              className="w-full rounded-lg border py-1.5 pl-8 pr-8 text-xs outline-none"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
            {(qInput || q) && (
              <button
                onClick={() => { setQInput(''); setQ(''); }}
                aria-label="Tozalash"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px]"
                style={{ color: 'var(--text-dim)' }}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}
          </div>

          <div className="mt-2 flex gap-1.5">
            {FILTERS.map((f) => {
              const faol = f.key === filter;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className="flex-1 rounded-lg border py-1 text-[11.5px] font-medium"
                  style={{
                    borderColor: faol ? 'oklch(0.52 0.13 256)' : 'var(--border)',
                    background: faol ? 'color-mix(in oklch, oklch(0.52 0.13 256) 10%, transparent)' : 'transparent',
                    color: faol ? 'oklch(0.52 0.13 256)' : 'var(--text)',
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </header>

        <div className="no-scrollbar flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
            </div>
          ) : error ? (
            // Xato holati bo'sh holatdan ajratilgan: so'rov yiqilganda
            // "suhbat yo'q" deyish operatorni chalg'itardi.
            <div className="p-6 text-center">
              <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: 'oklch(0.55 0.19 25)' }} />
              <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
              <button
                onClick={() => refetch()}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                style={{ background: 'oklch(0.52 0.13 256)' }}
              >
                <FontAwesomeIcon icon={faRotate} className="mr-1.5" />
                Qayta urinish
              </button>
            </div>
          ) : threads.length === 0 ? (
            <div className="p-8 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faComments} className="mb-2 text-2xl" />
              <p>
                {q ? 'Qidiruv bo‘yicha hech nima topilmadi'
                  : filter === 'unanswered' ? 'Operator kutayotgan suhbat yo‘q' : 'Suhbat yo‘q'}
              </p>
            </div>
          ) : (
            threads.map((t) => (
              <ThreadRow
                key={t.userId}
                t={t}
                active={t.userId === ochiq}
                onClick={() => setOchiq(t.userId)}
              />
            ))
          )}
        </div>
      </div>

      {/* ── Yozishma ── */}
      {ochiq ? (
        <SupportThread
          key={ochiq}
          userId={ochiq}
          thread={ochiqThread}
          onBack={() => setOchiq(null)}
        />
      ) : (
        <div className="hidden flex-1 items-center justify-center lg:flex">
          <p className="text-sm" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faComments} className="mr-2" />
            Yozishmani ochish uchun suhbatni tanlang
          </p>
        </div>
      )}
    </div>
  );
}
