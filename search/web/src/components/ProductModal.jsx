/**
 * Mahsulotning to'liq ma'lumoti — analitika jadvalidagi qatorga bosilganda.
 *
 * Jadvalda 10 ta ustun sig'adi, savollar esa undan ko'p: bu mahsulot nima,
 * qancha turadi, tan narxi qancha, qaysi kunlarda sotilgan, kim nima degan.
 * Modal shu savollarga bir joyda javob beradi.
 *
 * Ma'lumot MODAL OCHILGANDA so'raladi (jadval bilan birga emas) — 851 ta
 * mahsulotning tavsifi va buyurtma tarixini oldindan yuklash bekorchilik
 * bo'lardi. Ko'rsatkichlar esa serverda kesh'dan olinadi, ya'ni modaldagi
 * raqam jadvaldagi qator bilan har doim bir xil.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Package, Eye, ShoppingCart, Heart, Wallet, Trophy, Percent,
  Star, Layers, Tag, MapPin, Calendar, Truck, CheckCircle2, XCircle, Clock,
  Coins, AlertTriangle, MessageSquare,
} from 'lucide-react';
import { Badge, Spinner, EmptyState, Stat } from './ui/index.jsx';
import { getProduct } from '../lib/api.js';
import { sum, num, dateTime } from '../lib/format.js';

/* Buyurtma holati — rangi va nomi bir joyda */
const ORDER_STATUS = {
  delivered:  { label: 'Yetkazilgan', tone: 'ok',   Icon: CheckCircle2 },
  in_transit: { label: "Yo'lda",      tone: 'warn', Icon: Truck },
  canceled:   { label: 'Bekor',       tone: 'bad',  Icon: XCircle },
};

/* Mahsulotning tayyorlik bosqichi (products.workflowStage) */
const STAGE = {
  base: 'asos', info: "ma'lumot", design: 'dizayn', approval: 'tasdiqda', ready: 'tayyor',
};

export default function ProductModal({ id, onClose }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  const closeRef = useRef(null);

  // Esc bilan yopish + orqa fon aylanmasin (modal ochiqligida sahifa
  // scroll bo'lsa, foydalanuvchi qayerdaligini yo'qotadi)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    setP(null); setErr(null);
    getProduct(id)
      .then((d) => { if (alive) setP(d); })
      .catch((e) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [id]);

  // PORTAL orqali `document.body` ga chiqariladi.
  //
  // Sababi: `.workspace` da `animation: fade-up ... both` turibdi va
  // `fill-mode: both` tufayli transform doimiy qolib qoladi. Transform esa
  // `position: fixed` uchun yangi tayanch (containing block) yaratadi —
  // natijada modal viewport'ni emas, faqat ish maydonini qoplardi: yon panel
  // va yuqori panel qorong'ilashmay, modal ustidan bosib turardi.
  // Portal bilan modal qanday ota-element ichida chizilganiga bog'liq emas.
  return createPortal((
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Mahsulot ma'lumoti">
        <header className="modal-head">
          <span className="tile tile-p"><Package size={17} /></span>
          <div className="modal-head-txt">
            <div className="modal-title">{p ? p.title : err ? 'Xatolik' : 'Yuklanmoqda…'}</div>
            {p && (
              <div className="modal-sub">
                {p.category} · {p.brand}
                {p.location?.name && <> · <MapPin size={11} /> {p.location.name}</>}
              </div>
            )}
          </div>
          <button ref={closeRef} className="btn btn-default btn-icon" onClick={onClose} aria-label="Yopish">
            <X size={16} />
          </button>
        </header>

        <div className="modal-body">
          {err ? (
            <EmptyState icon={<AlertTriangle size={26} />} title="Ma'lumotni olib bo'lmadi">{err}</EmptyState>
          ) : !p ? (
            <div className="modal-loading"><Spinner /> Mahsulot ma'lumoti yuklanmoqda…</div>
          ) : (
            <Detail p={p} />
          )}
        </div>
      </div>
    </div>
  ), document.body);
}

/* ══ Modal ichidagi barcha bo'limlar ══════════════════════════════ */
function Detail({ p }) {
  const m = p.metrics;
  return (
    <>
      <div className="pm-top">
        <Gallery images={p.images} title={p.title} />

        <div className="pm-top-info">
          <div className="pm-badges">
            <Badge tone={p.status ? 'ok' : 'bad'}>{p.status ? 'Faol' : 'Nofaol'}</Badge>
            {p.workflowStage && <Badge tone="mut"><Layers size={11} />{STAGE[p.workflowStage] || p.workflowStage}</Badge>}
            {p.discount > 0 && <Badge tone="bad"><Percent size={11} />−{p.discount}%</Badge>}
            {p.reviews > 0 && <Badge tone="gold"><Star size={11} fill="currentColor" />{p.rating} · {p.reviews} sharh</Badge>}
            {p.stock <= 0 && <Badge tone="warn">Omborda yo'q</Badge>}
          </div>

          <div className="pm-price">
            <span className="pm-price-v">
              {sum(p.price)}
              {p.maxPrice > p.price && <span className="pm-price-max"> — {sum(p.maxPrice)}</span>}
            </span>
            <span className="pm-price-k">
              {p.variants.length > 1 ? `${p.variants.length} ta variant` : 'yagona variant'}
              {' · '}qoldiq {num(p.stock)} dona
            </span>
          </div>

          {/* Tan narx ~94% mahsulotda bor — marja shu yerda o'z-o'zidan chiqadi */}
          {p.avgMargin != null && (
            <div className="pm-margin">
              <span className="tile tile-ok sm"><Coins size={13} /></span>
              <div className="grow">
                <div className="pm-margin-k">O'rtacha marja</div>
                <div className="pm-margin-n">tan narx ustidan sof ustama</div>
              </div>
              <span className="pm-margin-v">{p.avgMargin}%</span>
            </div>
          )}

          <dl className="pm-meta">
            <Meta icon={<Calendar size={11} />} k="Qo'shilgan" v={dateTime(p.createdAt)} />
            <Meta icon={<Clock size={11} />} k="Yangilangan" v={dateTime(p.updatedAt)} />
            <Meta icon={<ShoppingCart size={11} />} k="Oxirgi buyurtma" v={dateTime(m?.lastOrderAt)} />
            <Meta icon={<Eye size={11} />} k="Oxirgi tashrif" v={dateTime(m?.lastViewedAt)} />
          </dl>
        </div>
      </div>

      {/* ── Ko'rsatkichlar ── */}
      {m && (
        <Section title="Ko'rsatkichlar" note="Jadvaldagi qator bilan bir xil manbadan — bekor qilingan buyurtmalar hisobga olinmagan">
          <div className="pm-kpi">
            <Stat accent tone="p" icon={<Trophy size={14} />} label="Sotilgan" value={`${num(m.sold)} dona`}
                  note={`${num(m.delivered)} yetkazilgan · ${num(m.orders)} buyurtma`} />
            <Stat tone="gold" icon={<Wallet size={14} />} label="Tushum" value={sum(m.revenue)}
                  note="taxminiy: dona × joriy narx" />
            <Stat tone="info" icon={<Eye size={14} />} label="Ko'rilgan" value={num(m.views)}
                  note={`${num(m.viewers)} tashrifchi · o'rtacha ${m.avgSec}s`} />
            <Stat tone="p" icon={<ShoppingCart size={14} />} label="Savatda" value={`${num(m.cart)} dona`}
                  note={`${num(m.cartUsers)} foydalanuvchida`} />
            <Stat tone="bad" icon={<Heart size={14} />} label="Sevimlilarda" value={num(m.fav)}
                  note="marta qo'shilgan" />
            <Stat tone="warn" icon={<Percent size={14} />} label="Konversiya"
                  value={m.cr != null ? `${m.cr}%` : '—'}
                  valueTone={m.cr == null ? '' : m.cr >= 5 ? 'ok' : m.cr >= 1 ? '' : 'bad'}
                  note="tashrifdan sotuvga" />
          </div>
        </Section>
      )}

      {/* ── Kunlik sotuv ── */}
      <DailyChart daily={p.daily} />

      {/* ── Variantlar ── */}
      <Section title="Variantlar" note={p.avgMargin != null
        ? 'Tan narx bazadagi `variants[].costPrice` maydonidan olingan'
        : 'Bu mahsulotda tan narx (costPrice) kiritilmagan'}>
        <div className="table-wrap">
          <table className="data compact pm-table">
            <thead>
              <tr>
                <th>Rang / model</th>
                <th className="col-num">Narx</th>
                <th className="col-num">Tan narx</th>
                <th className="col-num">Foyda</th>
                <th className="col-num">Marja</th>
                <th className="col-num">Qoldiq</th>
              </tr>
            </thead>
            <tbody>
              {p.variants.map((v, i) => (
                <tr key={i}>
                  <td>{[v.colorLabel, v.modelLabel].filter(Boolean).join(' · ') || <span className="mut">yagona variant</span>}</td>
                  <td className="col-num">{sum(v.price)}</td>
                  <td className="col-num">{v.costPrice != null ? sum(v.costPrice) : <span className="mut">—</span>}</td>
                  <td className="col-num">{v.profit != null ? sum(v.profit) : <span className="mut">—</span>}</td>
                  <td className="col-num">
                    {v.margin != null
                      ? <span className={`cr ${v.margin >= 30 ? 'ok' : v.margin >= 10 ? '' : 'bad'}`}>{v.margin}%</span>
                      : <span className="mut">—</span>}
                  </td>
                  <td className="col-num">{v.stock > 0 ? num(v.stock) : <span className="zero">0</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── Buyurtmalar tarixi ── */}
      {p.orders.length > 0 && (
        <Section title="Buyurtmalar tarixi"
                 note={`Oxirgi ${p.orders.length} ta buyurtma — bekor qilinganlari ham ko'rsatilgan. `
                       + "Summa butun buyurtmaniki, faqat shu mahsulotniki emas"}>
          <div className="table-wrap">
            <table className="data compact pm-table">
              <thead>
                <tr>
                  <th>Buyurtma</th><th>Holat</th><th className="col-num">Dona</th>
                  <th className="col-num" title="Butun buyurtma summasi — boshqa mahsulotlar va yetkazish haqi bilan birga">
                    Buyurtma summasi
                  </th>
                  <th>Yetkazish</th><th className="col-num">Sana</th>
                </tr>
              </thead>
              <tbody>
                {p.orders.map((o) => {
                  const st = ORDER_STATUS[o.status] || { label: o.status || '—', tone: 'mut', Icon: Package };
                  return (
                    <tr key={o._id} className={o.status === 'canceled' ? 'is-canceled' : ''}>
                      <td><code>{o.orderNumber || '—'}</code></td>
                      <td><Badge tone={st.tone}><st.Icon size={11} />{st.label}</Badge></td>
                      <td className="col-num">{num(o.count)}</td>
                      <td className="col-num">{o.finalAmount != null ? sum(o.finalAmount) : <span className="mut">—</span>}</td>
                      <td className="mut">{o.deliveryType || '—'}</td>
                      <td className="col-num mut">{dateTime(o.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* ── Sharhlar ── */}
      {p.comments.length > 0 && (
        <Section title={`Sharhlar (${p.comments.length})`}>
          <div className="pm-comments">
            {p.comments.map((c) => (
              <div className="pm-comment" key={c._id}>
                <div className="pm-comment-top">
                  <span className="product-rate"><Star size={11} fill="currentColor" />{c.rating ?? '—'}</span>
                  {c.verified && <Badge tone="ok"><CheckCircle2 size={11} />tasdiqlangan</Badge>}
                  <span className="grow" />
                  <span className="mut">{dateTime(c.createdAt)}</span>
                </div>
                <p className="pm-comment-txt">{c.content || <span className="mut">(matnsiz)</span>}</p>
                {c.reply && <p className="pm-comment-reply"><MessageSquare size={11} /> {c.reply}</p>}
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* ── Tavsif ── */}
      {(p.description || p.about) && (
        <Section title="Tavsif">
          {p.description && <p className="pm-text">{p.description}</p>}
          {p.about && p.about !== p.description && (
            <p className="pm-text pm-text-2">{p.about}</p>
          )}
        </Section>
      )}

      {/* ── Qidiruv kalit so'zlari ── */}
      {p.searchKeywords.length > 0 && (
        <Section title="Qidiruv kalit so'zlari" note="Do'kon qidiruvida shu so'zlar bo'yicha topiladi">
          <div className="pm-keywords">
            {p.searchKeywords.map((k, i) => <span className="pm-kw" key={i}><Tag size={10} />{k}</span>)}
          </div>
        </Section>
      )}
    </>
  );
}

/* ══ Rasm galereyasi ══════════════════════════════════════════════ */
function Gallery({ images, title }) {
  const [i, setI] = useState(0);
  const [broken, setBroken] = useState(() => new Set());

  const live = images.filter((src) => !broken.has(src));
  const current = live[Math.min(i, live.length - 1)];
  const fail = (src) => setBroken((b) => new Set(b).add(src));

  if (!current) {
    return <div className="pm-gallery"><div className="pm-photo empty"><Package size={34} /></div></div>;
  }

  return (
    <div className="pm-gallery">
      <div className="pm-photo">
        <img src={current} alt={title} onError={() => fail(current)} />
      </div>
      {live.length > 1 && (
        <div className="pm-thumbs">
          {live.map((src, n) => (
            <button key={src} type="button" className={`pm-thumb ${n === Math.min(i, live.length - 1) ? 'on' : ''}`}
                    onClick={() => setI(n)} aria-label={`${n + 1}-rasm`}>
              <img src={src} alt="" onError={() => fail(src)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ══ Kunlik sotuv diagrammasi ═════════════════════════════════════
 *
 * Bitta seriya (kunlik sotilgan dona), shuning uchun bitta rang va legend
 * kerak emas — sarlavhaning o'zi nimani ko'rsatayotganini aytadi.
 *
 * SOTUVSIZ KUNLAR NOLGA to'ldiriladi: baza faqat sotuv bo'lgan kunni
 * qaytaradi, to'ldirilmasa 14-avgust va 19-avgust yonma-yon turib, oradagi
 * to'rt kunlik tanaffus ko'rinmay qolardi — ya'ni vaqt o'qi yolg'on bo'lardi.
 *
 * Bitta ustunli diagramma diagramma emas — bunday holda raqamning o'zi
 * yetarli, shuning uchun 2 kundan kam bo'lsa bo'lim umuman chizilmaydi.
 */
const CHART_MAX_DAYS = 45;

function DailyChart({ daily }) {
  if (!daily || daily.length < 2) return null;

  // Sotuv bo'lmagan kunlarni 0 bilan to'ldiramiz
  const byDate = new Map(daily.map((d) => [d.date, d.count]));
  const cursor = new Date(`${daily[0].date}T00:00:00Z`);
  const end = new Date(`${daily[daily.length - 1].date}T00:00:00Z`);
  const days = [];
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 10);
    days.push({ date: key, count: byDate.get(key) || 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // Juda uzun oraliqda faqat oxirgi kunlar ko'rsatiladi (ustunlar ezilmasin)
  const shown = days.slice(-CHART_MAX_DAYS);
  const max = Math.max(...shown.map((d) => d.count));
  const total = shown.reduce((a, d) => a + d.count, 0);
  const peak = shown.findIndex((d) => d.count === max);
  const fmt = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

  return (
    <Section title="Kunlik sotuv"
             note={`${shown.length} kun · jami ${num(total)} dona · eng ko'p ${num(max)} dona`}>
      <div className="pm-chart">
        <div className="pm-bars" style={{ '--rows': max }}>
          {shown.map((d, n) => (
            <div className="pm-bar-slot" key={d.date} title={`${fmt(d.date)} — ${d.count} dona`}>
              {/* Faqat eng baland ustun belgilanadi: har ustunga raqam yozilsa o'qilmaydi */}
              {n === peak && d.count > 0 && <span className="pm-bar-label">{d.count}</span>}
              <div className={`pm-bar ${d.count ? '' : 'empty'}`}
                   style={{ height: max ? `${(d.count / max) * 100}%` : 0 }} />
            </div>
          ))}
        </div>
        <div className="pm-axis">
          <span>{fmt(shown[0].date)}</span>
          {shown.length > 2 && <span>{fmt(shown[Math.floor(shown.length / 2)].date)}</span>}
          <span>{fmt(shown[shown.length - 1].date)}</span>
        </div>
      </div>
    </Section>
  );
}

/* ══ Kichik yordamchilar ══════════════════════════════════════════ */
function Section({ title, note, children }) {
  return (
    <section className="pm-section">
      <div className="pm-section-head">
        <h3>{title}</h3>
        {note && <span className="pm-section-note">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Meta({ icon, k, v }) {
  return (
    <div className="pm-meta-row">
      <dt>{icon} {k}</dt>
      <dd>{v || <span className="mut">—</span>}</dd>
    </div>
  );
}
