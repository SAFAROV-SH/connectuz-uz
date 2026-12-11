/**
 * CRM taxtasi — sarlavha, ustunlar va ko'chirish mantiqi.
 */
import { useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faBolt, faCalendarDays, faCircleCheck, faPhone,
  faRotate, faSpinner, faTriangleExclamation, faWifi,
} from '@fortawesome/free-solid-svg-icons';
import {
  COLUMNS, COLUMN_BY_KEY, columnOf, defaultRange, kechikkan, kochishNishonlari,
} from '../config/board';
import {
  groupByColumn, useBoard, useCancel, useConfirm, useMoveStage, useNoAnswer,
  useOutOfStock, useReopen, useUnconfirm,
} from '../hooks/useBoard';
import { useNow } from '../hooks/useNow';
import { countdown, dateTime } from '../lib/format';
import Column from './Column';
import OrderModal from './OrderModal';
import MoveSheet from './MoveSheet';
import NoAnswerDialog from './NoAnswerDialog';
import CancelDialog from './CancelDialog';
import DateFilterSheet from './DateFilterSheet';
import ReopenDialog from './ReopenDialog';
import ConfirmDialog from './ConfirmDialog';

export default function Board({ onMenu, ulangan }) {
  // Sukutdagi oraliq `config/board.js` da (`DEFAULT_PRESET`) — bu yerda
  // qo'lda yozilsa, filtr oynasidagi "faol" belgisi bilan mos kelmay
  // qolardi.
  const [filter, setFilter] = useState(() => defaultRange());
  const [filtrOchiq, setFiltrOchiq] = useState(false);

  // Ochiq modal ID bo'yicha saqlanadi, obyekt nusxasi bilan emas — shunda
  // ro'yxat yangilanganda modal ham yangi ma'lumotga bog'lanadi.
  const [ochiqId, setOchiqId] = useState(null);
  const [kochiriladigan, setKochiriladigan] = useState(null);
  const [javobsiz, setJavobsiz] = useState(null);
  const [bekorQilinadigan, setBekorQilinadigan] = useState(null);
  const [tasdiqlanadigan, setTasdiqlanadigan] = useState(null);
  const [sudralayotgan, setSudralayotgan] = useState(null);
  const [tiklanadigan, setTiklanadigan] = useState(null);   // {order, targetKey}
  const [xabar, setXabar] = useState(null);

  // Kartadagi "1 soatdan keyin" yozuvi o'zi yangilanishi uchun.
  const hozir = useNow();

  const { data, isLoading, error, refetch, isFetching } = useBoard(filter);

  const move = useMoveStage(filter);
  const noAnswer = useNoAnswer();
  const confirm = useConfirm();
  const outOfStock = useOutOfStock();
  const cancel = useCancel();
  const unconfirm = useUnconfirm();
  const reopen = useReopen();

  const orders = data?.data || [];
  const guruh = useMemo(() => groupByColumn(orders, columnOf), [orders]);

  /**
   * Butun taxta bo'yicha qo'ng'iroq vaqti kelganlar soni.
   *
   * Sarlavhada turadi, chunki ustunlar gorizontal aylanadi va telefonda
   * bir vaqtda bittasi ko'rinadi — operator o'ngdagi ustunda navbat
   * kelganini boshqa yo'l bilan bilmasdi.
   */
  const navbatKeldi = useMemo(
    () => orders.filter((o) => !COLUMN_BY_KEY[columnOf(o)]?.terminal && kechikkan(o, hozir)).length,
    [orders, hozir],
  );

  // Modal va oynalar uchun buyurtmani HAR RENDERDA ro'yxatdan qayta
  // topamiz — eski nusxa qotib qolmasin.
  const ochiq = orders.find((o) => o._id === ochiqId) || null;

  const xatoKorsat = (e) => {
    setXabar({ tur: 'xato', matn: e.message });
    setTimeout(() => setXabar(null), 5000);
  };
  const okKorsat = (matn) => {
    setXabar({ tur: 'ok', matn });
    setTimeout(() => setXabar(null), 2500);
  };

  /**
   * Kartani ustunga ko'chirish — uchta butunlay boshqa amal.
   *
   * Yakuniy ustunlar uchun CRM bosqichi yozilmaydi: ular buyurtmaning
   * haqiqiy holatini o'zgartiradi (tasdiqlash, bekor qilish) va shuning
   * uchun o'z endpointlariga boradi.
   */
  const kochir = (order, targetKey) => {
    const hozirgi = columnOf(order);
    if (hozirgi === targetKey) return;

    setKochiriladigan(null);

    // Taqiqlangan yo'nalish — sababi aytiladi (server ham baribir rad etardi).
    const taqiq = kochishNishonlari(order)[targetKey];
    if (taqiq) { xatoKorsat(new Error(taqiq)); return; }

    // ── BEKOR QILINGANDAN — TIKLASH ──
    // Qoldiq va promokod qayta band qilinadi, shuning uchun avval
    // tasdiq so'raladi (sudrab tashlash tasodifan ham bo'lishi mumkin).
    if (hozirgi === 'canceled') {
      setTiklanadigan({ order, targetKey });
      return;
    }

    // ── TASDIQLANGANDAN NAVBATGA — TASDIQNI QAYTARISH ──
    // "Bekor qilindi" ga esa pastdagi oddiy bekor qilish yo'li.
    if (hozirgi === 'confirmed' && targetKey !== 'canceled') {
      unconfirm.mutate(
        { id: order._id, stage: COLUMN_BY_KEY[targetKey].stage },
        {
          onSuccess: () => { okKorsat(`Tasdiq qaytarildi · ${COLUMN_BY_KEY[targetKey].title}`); setOchiqId(null); },
          onError: xatoKorsat,
        },
      );
      return;
    }

    // Hamkor tanlanmasdan tasdiqlanmaydi — oynada har mahsulot qaysi
    // hamkordan olinishi yoki "Tugagan" belgilanadi.
    if (targetKey === 'confirmed') {
      setTasdiqlanadigan(order);
      return;
    }

    if (targetKey === 'canceled') {
      // Sabab so'ralmasdan bekor qilinmaydi.
      setBekorQilinadigan(order);
      return;
    }

    move.mutate(
      { id: order._id, stage: COLUMN_BY_KEY[targetKey].stage },
      { onError: xatoKorsat },
    );
  };

  /**
   * Urinishni yozish.
   *
   * Natija xabarida keyingi qo'ng'iroq vaqti SERVER javobidan olinadi —
   * shu bilan operator rejaning ishlaganini darhol ko'radi va kartani
   * qayta ochib tekshirmaydi.
   */
  const javobsizYoz = (note) => {
    const order = javobsiz;
    noAnswer.mutate(
      { id: order._id, note },
      {
        onSuccess: (javob) => {
          setJavobsiz(null);
          const d = javob?.data;
          const col = COLUMNS.find((c) => c.stage === d?.crmStage);
          const q = countdown(d?.crmNextCallAt);
          okKorsat(
            `${d?.crmAttempts || ''}-urinish yozildi${col ? ` · ${col.title}` : ''}`
            + (q ? ` · qo‘ng‘iroq ${q.matn}` : ''),
          );
        },
        onError: xatoKorsat,
      },
    );
  };

  // ── Yuklanish va xato ────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <FontAwesomeIcon icon={faSpinner} spin className="text-2xl" style={{ color: 'var(--text-dim)' }} />
      </div>
    );
  }

  // Xato holati bo'sh holatdan ATAYLAB ajratilgan: so'rov yiqilganda
  // "buyurtma yo'q" deb ko'rsatish operatorni chalg'itardi — u bo'sh
  // navbatni ko'rib, ishi tugadi deb o'ylardi.
  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm text-center">
          <FontAwesomeIcon icon={faTriangleExclamation} className="mb-3 text-3xl" style={{ color: 'oklch(0.55 0.19 25)' }} />
          <p className="mb-1 text-sm font-medium">Taxtani yuklab bo‘lmadi</p>
          <p className="mb-4 text-sm" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
          <button
            onClick={() => refetch()}
            className="rounded-lg px-4 py-2 text-sm font-medium text-white"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            <FontAwesomeIcon icon={faRotate} className="mr-1.5" />
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  const filtrMatni = filter.from
    ? `${dateTime(filter.from).slice(0, 10)} — ${dateTime(filter.to).slice(0, 10)}`
    : 'Hammasi';

  return (
    <div className="flex h-full flex-col">
      {/* ── Sarlavha ── */}
      <header
        className="flex shrink-0 items-center gap-2 border-b px-3 py-2.5"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Menyuni ochish — faqat telefonda. Kompyuterda chap panel
            doim ko'rinib turadi, ya'ni tugma ortiqcha bo'lardi. */}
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
            Qo‘ng‘iroq taxtasi
            {/* Ulanish holati: SSE uzilganda operator buni bilishi kerak —
                taxta 30 soniyalik zaxira so'rov bilan yangilanadi, ya'ni
                sekinroq. */}
            <FontAwesomeIcon
              icon={ulangan ? faBolt : faWifi}
              title={ulangan ? 'Jonli yangilanmoqda' : 'Jonli aloqa yo‘q — har 30 soniyada yangilanadi'}
              className="text-[10px]"
              style={{ color: ulangan ? 'oklch(0.55 0.13 155)' : 'oklch(0.70 0.13 70)' }}
            />
            {isFetching && <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" style={{ color: 'var(--text-dim)' }} />}
          </h1>
          <p className="flex items-center gap-2 truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {/* Operator ismi endi chap menyuda — bu yerda takrorlansa,
                tor ekranda sana filtri uchun joy qolmasdi. */}
            <span>{orders.length} ta buyurtma</span>
            {navbatKeldi > 0 && (
              <span className="flex items-center gap-1 font-semibold" style={{ color: 'oklch(0.55 0.19 25)' }}>
                <FontAwesomeIcon icon={faPhone} className="text-[9px]" />
                {navbatKeldi} ta qo‘ng‘iroq kutmoqda
              </span>
            )}
          </p>
        </div>

        <button
          onClick={() => setFiltrOchiq(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
          style={{ borderColor: 'var(--border)' }}
        >
          <FontAwesomeIcon icon={faCalendarDays} className="text-[10px]" />
          <span className="hidden sm:inline">{filtrMatni}</span>
        </button>

      </header>

      {/* ── Ustunlar ── */}
      {/* Gorizontal aylanadi; telefonda `snap` bilan — barmoq bilan surganda
          ustun o'rtada emas, chetida to'xtasin. */}
      <div className="no-scrollbar flex flex-1 snap-x snap-mandatory gap-3 overflow-x-auto p-3 sm:snap-none">
        {COLUMNS.map((col) => (
          <Column
            key={col.key}
            col={col}
            orders={guruh[col.key] || []}
            onOpen={(o) => setOchiqId(o._id)}
            onMove={(o) => setKochiriladigan(o)}
            onNoAnswer={(o) => setJavobsiz(o)}
            onCancel={(o) => setBekorQilinadigan(o)}
            hozir={hozir}
            onDrop={(targetKey) => {
              if (sudralayotgan) kochir(sudralayotgan, targetKey);
              setSudralayotgan(null);
            }}
            draggingOrder={sudralayotgan}
            onDragStart={setSudralayotgan}
            onDragEnd={() => setSudralayotgan(null)}
            busyId={
              move.isPending ? move.variables?.id
                : noAnswer.isPending ? noAnswer.variables?.id
                  : confirm.isPending ? confirm.variables?.id
                    : unconfirm.isPending ? unconfirm.variables?.id
                      : reopen.isPending ? reopen.variables?.id : null
            }
          />
        ))}
      </div>

      {/* ── Oynalar ── */}
      <OrderModal
        order={ochiq}
        hozir={hozir}
        onClose={() => setOchiqId(null)}
        onMove={(o) => setKochiriladigan(o)}
        onNoAnswer={(o) => setJavobsiz(o)}
        onCancel={(o) => setBekorQilinadigan(o)}
      />

      <MoveSheet
        order={kochiriladigan}
        onClose={() => setKochiriladigan(null)}
        onPick={(key) => kochir(kochiriladigan, key)}
      />

      <NoAnswerDialog
        order={javobsiz}
        yuborilmoqda={noAnswer.isPending}
        xato={noAnswer.error?.message}
        onClose={() => { setJavobsiz(null); noAnswer.reset(); }}
        onConfirm={javobsizYoz}
      />

      <CancelDialog
        // `key` — sabab tanlovi har buyurtma uchun qaytadan boshlansin.
        // Usiz oldingi kartada tanlangan sabab keyingisida ham tanlangan
        // bo'lib turardi va tasodifan noto'g'ri sabab yozilib ketardi.
        key={bekorQilinadigan?._id || 'yoq'}
        order={bekorQilinadigan}
        yuborilmoqda={cancel.isPending}
        xato={cancel.error?.message}
        onClose={() => { setBekorQilinadigan(null); cancel.reset(); }}
        onConfirm={(reason) => {
          cancel.mutate(
            { id: bekorQilinadigan._id, reason },
            {
              onSuccess: () => {
                setBekorQilinadigan(null);
                setOchiqId(null);
                okKorsat('Buyurtma bekor qilindi');
              },
            },
          );
        }}
      />

      <ConfirmDialog
        key={tasdiqlanadigan?._id || 'yoq'}
        order={tasdiqlanadigan}
        yuborilmoqda={confirm.isPending || outOfStock.isPending}
        xato={confirm.error?.message || outOfStock.error?.message}
        onClose={() => { setTasdiqlanadigan(null); confirm.reset(); outOfStock.reset(); }}
        onConfirm={(sources) => {
          confirm.mutate(
            { id: tasdiqlanadigan._id, sources },
            {
              onSuccess: () => {
                setTasdiqlanadigan(null);
                setOchiqId(null);
                okKorsat('Buyurtma tasdiqlandi');
              },
            },
          );
        }}
        onOutOfStock={(rows) => {
          outOfStock.mutate(
            { id: tasdiqlanadigan._id, rows },
            {
              onSuccess: () => {
                setTasdiqlanadigan(null);
                setOchiqId(null);
                okKorsat('Buyurtma bekor qilindi — mahsulot tugagan');
              },
            },
          );
        }}
      />

      <ReopenDialog
        key={tiklanadigan?.order?._id || 'yoq'}
        order={tiklanadigan?.order}
        targetKey={tiklanadigan?.targetKey}
        yuborilmoqda={reopen.isPending}
        xato={reopen.error?.message}
        onClose={() => { setTiklanadigan(null); reopen.reset(); }}
        onConfirm={() => {
          const { order, targetKey } = tiklanadigan;
          reopen.mutate(
            { id: order._id, target: targetKey === 'confirmed' ? 'confirmed' : COLUMN_BY_KEY[targetKey].stage },
            {
              onSuccess: () => {
                setTiklanadigan(null);
                setOchiqId(null);
                okKorsat(`Buyurtma tiklandi · ${COLUMN_BY_KEY[targetKey].title}`);
              },
            },
          );
        }}
      />

      <DateFilterSheet
        open={filtrOchiq}
        filter={filter}
        onClose={() => setFiltrOchiq(false)}
        onApply={setFilter}
      />

      {/* ── Xabar ── */}
      {xabar && (
        <div
          className="fade-in fixed bottom-4 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl px-4 py-2.5 text-sm text-white shadow-lg"
          style={{ background: xabar.tur === 'ok' ? 'oklch(0.45 0.13 155)' : 'oklch(0.45 0.19 25)' }}
        >
          <FontAwesomeIcon icon={xabar.tur === 'ok' ? faCircleCheck : faTriangleExclamation} className="mr-2" />
          {xabar.matn}
        </div>
      )}
    </div>
  );
}
