/**
 * Bitta hamkorning oynasi: tahlil, karta (tahrirlanadi), mahsulotlar, tarix.
 *
 * Karta panel serveridagi faylga saqlanadi (`.state/suppliers.json`).
 * Do'kon bazasidagi `locations` hujjati O'ZGARMAYDI — shuning uchun
 * bazadagi nom va manzil har doim yonida «bazada: …» deb ko'rsatiladi.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  X, Truck, Phone, MapPin, Send, Clock, Save, AlertTriangle, ExternalLink, GitMerge, Unlink,
  Package, BarChart3, History, Search, Star, Check,
} from 'lucide-react';
import { Button, Field, Input, Select, Notice, Spinner, Badge, Stat } from './ui/index.jsx';
import { getSupplier, saveSupplier, unmergeSupplier } from '../lib/api.js';
import { num, sum, tzTime } from '../lib/format.js';
import { STATUS, short } from '../lib/suppliers.js';

const EMPTY = {
  displayName: '', status: 'active', contactName: '', phones: '', telegram: '',
  address: '', landmark: '', lat: '', long: '', workHours: '', terms: '', note: '', mergeInto: '',
};

const toForm = (s) => ({
  ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s.card[k] == null ? '' : String(s.card[k])])),
  phones: s.card.phones.join('\n'),
  status: s.status,
  mergeInto: '',
});

const FIELD_LABEL = {
  displayName: 'Nomi', status: 'Holati', contactName: "Mas'ul", phones: 'Telefon', telegram: 'Telegram',
  address: 'Manzil', landmark: "Mo'ljal", lat: 'Kenglik', long: 'Uzunlik', workHours: 'Ish vaqti',
  terms: 'Shartlar', note: 'Izoh', mergeInto: 'Biriktirish',
};

export default function SupplierModal({ id, onClose, onSaved, onOpen }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('card');
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  const load = () => getSupplier(id)
    .then((x) => {
      // Biriktirilgan nuqta ochilsa — asosiy hamkorga o'tamiz
      if (x.mergedInto) { onOpen(x.mergedInto); return; }
      setD(x); setForm(toForm(x.supplier)); setErr(null);
    })
    .catch((e) => setErr(e.message));

  useEffect(() => { setD(null); setTab('card'); load(); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = d && JSON.stringify(form) !== JSON.stringify(toForm(d.supplier));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) tryClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tryClose = () => {
    if (dirty && !window.confirm("Saqlanmagan o'zgarishlar bor. Yopilsinmi?")) return;
    onClose();
  };

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setSaveErr(null); setSavedAt(null); };

  const save = async () => {
    if (form.mergeInto) {
      const t = d.mergeTargets.find((m) => m.id === form.mergeInto);
      if (!window.confirm(`«${d.supplier.name}» — «${t?.name}» ga biriktiriladi: tahlil bitta qatorda yig'iladi. Davom etilsinmi?`)) return;
    }
    setBusy(true); setSaveErr(null);
    try {
      const r = await saveSupplier(id, { ...form, phones: form.phones.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean) });
      onSaved();
      if (form.mergeInto) { onOpen(form.mergeInto); return; }
      await load();
      setSavedAt(r.changed ? 'saved' : 'same');
    } catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  const unmerge = async (memberId, name) => {
    if (!window.confirm(`«${name}» qaytadan alohida hamkor bo'lsinmi?`)) return;
    setBusy(true);
    try { await unmergeSupplier(memberId); onSaved(); await load(); }
    catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  const s = d?.supplier;

  return (
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) tryClose(); }}>
      <div className="modal sp-modal" role="dialog" aria-modal="true" aria-label="Hamkor">
        <header className="modal-head">
          <span className="tile tile-p"><Truck size={17} /></span>
          <div className="modal-head-txt">
            <div className="modal-title">
              {s ? s.name : err ? 'Xatolik' : 'Yuklanmoqda…'}
              {s && <> <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge></>}
            </div>
            {s && (
              <div className="modal-sub">
                {num(s.products)} ta mahsulot · {s.brandCount} ta brend
                {s.dbName !== s.name && <> · bazada «{s.dbName}»</>}
                {s.card.updatedAt && <> · karta {tzTime(s.card.updatedAt)} da{s.card.updatedBy && <> ({s.card.updatedBy})</>} yangilangan</>}
              </div>
            )}
          </div>
          <button className="btn btn-default btn-icon" onClick={tryClose} disabled={busy} aria-label="Yopish"><X size={16} /></button>
        </header>

        {err ? (
          <div className="modal-body"><Notice tone="bad" icon={<AlertTriangle size={16} />}>{err}</Notice></div>
        ) : !d ? (
          <div className="modal-body"><div className="modal-loading"><Spinner /> Yuklanmoqda…</div></div>
        ) : (
          <>
            <div className="sp-tabs">
              <div className="segment">
                {[['card', 'Karta', Phone], ['stats', 'Tahlil', BarChart3],
                  ['products', `Mahsulotlar (${d.products.length})`, Package], ['history', 'Tarix', History]]
                  .map(([k, label, Icon]) => (
                    <button key={k} className={tab === k ? 'on brand' : ''} onClick={() => setTab(k)}>
                      <Icon size={14} /> {label}
                    </button>
                  ))}
              </div>
            </div>

            <div className="modal-body sp-body">
              {tab === 'card' && <CardForm s={s} d={d} form={form} set={set} busy={busy} onUnmerge={unmerge} />}
              {tab === 'stats' && <StatsTab s={s} />}
              {tab === 'products' && <ProductsTab products={d.products} brands={s.brands} />}
              {tab === 'history' && <HistoryTab history={d.history} />}
            </div>

            {tab === 'card' && (
              <footer className="modal-foot">
                {saveErr ? <Notice tone="bad" icon={<AlertTriangle size={16} />}>{saveErr}</Notice>
                  : savedAt ? <span className="sp-saved"><Check size={14} /> {savedAt === 'saved' ? 'Saqlandi' : "O'zgarish yo'q"}</span>
                  : <span className="mut sp-hint">Karta panel serverida saqlanadi — do'kon bazasi o'zgarmaydi</span>}
                <span className="grow" />
                <Button onClick={tryClose} disabled={busy}>Yopish</Button>
                <Button variant="primary" onClick={save} disabled={busy || !dirty}
                        icon={busy ? <Spinner className="sm" /> : <Save size={14} />}>Saqlash</Button>
              </footer>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ── Karta (tahrirlash) ─────────────────────────────────────────── */
function CardForm({ s, d, form, set, busy, onUnmerge }) {
  const lat = form.lat || s.lat;
  const long = form.long || s.long;
  const mapUrl = lat && long ? `https://yandex.uz/maps/?pt=${long},${lat}&z=17&l=map` : null;
  const phones = form.phones.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean);

  return (
    <div className="sp-form">
      <section>
        <h4>Asosiy</h4>
        <div className="sp-grid">
          <Field label="Nomi (panelda)" hint={`Bazada: «${s.dbName}»`}>
            <Input value={form.displayName} onChange={set('displayName')} placeholder={s.dbName} maxLength={80} />
          </Field>
          <Field label="Holati" hint="Arxivdagisi umumiy hisobga kirmaydi">
            <Select value={form.status} onChange={set('status')}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
        </div>
      </section>

      <section>
        <h4>Aloqa</h4>
        <div className="sp-grid">
          <Field label="Mas'ul shaxs"><Input value={form.contactName} onChange={set('contactName')} placeholder="Ism familiya" maxLength={80} /></Field>
          <Field label="Telegram"><Input lead={<Send size={13} />} value={form.telegram} onChange={set('telegram')} placeholder="@username yoki t.me/…" /></Field>
          <Field label="Telefon raqamlari" hint="Har qatorga bittadan, 5 tagacha. 90 123 45 67 ko'rinishida yozsa ham bo'ladi.">
            <textarea className="sp-ta" rows={3} value={form.phones} onChange={set('phones')} placeholder="+998 90 123 45 67" />
          </Field>
          <div className="sp-quick">
            {phones.map((p) => <a key={p} href={`tel:${p.replace(/[^\d+]/g, '')}`} className="sp-link"><Phone size={13} /> {p}</a>)}
            {form.telegram && <a href={`https://t.me/${form.telegram.replace(/^@|.*t\.me\//g, '')}`} target="_blank" rel="noreferrer" className="sp-link"><Send size={13} /> {form.telegram}</a>}
          </div>
        </div>
      </section>

      <section>
        <h4>Joylashuv</h4>
        <div className="sp-grid">
          <Field label="Manzil" hint={s.dbAddress ? `Bazada: «${s.dbAddress}»` : null}>
            <Input value={form.address} onChange={set('address')} placeholder={s.dbAddress || "Shahar, tuman, ko'cha"} maxLength={200} />
          </Field>
          <Field label="Mo'ljal / rasta"><Input value={form.landmark} onChange={set('landmark')} placeholder="Malika bozori, A blok, 32-rasta" maxLength={160} /></Field>
          <Field label="Kenglik (lat)" hint={s.card.lat == null && s.lat != null ? `Bazada: ${s.lat}` : null}>
            <Input value={form.lat} onChange={set('lat')} placeholder={s.lat != null ? String(s.lat) : '41.311'} inputMode="decimal" />
          </Field>
          <Field label="Uzunlik (long)" hint={s.card.long == null && s.long != null ? `Bazada: ${s.long}` : null}>
            <Input value={form.long} onChange={set('long')} placeholder={s.long != null ? String(s.long) : '69.279'} inputMode="decimal" />
          </Field>
          <Field label="Ish vaqti"><Input lead={<Clock size={13} />} value={form.workHours} onChange={set('workHours')} placeholder="09:00–19:00, dushanba dam" maxLength={80} /></Field>
          <div className="sp-quick">
            {mapUrl
              ? <a href={mapUrl} target="_blank" rel="noreferrer" className="sp-link"><MapPin size={13} /> Xaritada ochish <ExternalLink size={11} /></a>
              : <span className="mut"><MapPin size={13} /> Koordinata yo'q — Yandex xaritada nuqtani bosib, sonlarni shu yerga yozing</span>}
          </div>
        </div>
      </section>

      <section>
        <h4>Hamkorlik</h4>
        <Field label="Shartlar" hint="To'lov muddati, qaytarish, konsignatsiya va h.k.">
          <textarea className="sp-ta" rows={2} value={form.terms} onChange={set('terms')} maxLength={300} />
        </Field>
        <Field label="Izoh"><textarea className="sp-ta" rows={3} value={form.note} onChange={set('note')} maxLength={1000} /></Field>
      </section>

      <section>
        <h4><GitMerge size={14} /> Birlashtirish</h4>
        {s.members.length > 0 ? (
          <div className="sp-members">
            <p className="mut">Bu hamkorga bazadagi quyidagi nuqtalar biriktirilgan — tahlil bitta qatorda yig'iladi:</p>
            {s.members.map((m) => (
              <div key={m.id} className="sp-member">
                <b>{m.name}</b> <span className="mut">{m.address}</span>
                <span className="grow" />
                <Button size="sm" icon={<Unlink size={13} />} disabled={busy} onClick={() => onUnmerge(m.id, m.name)}>Ajratish</Button>
              </div>
            ))}
          </div>
        ) : (
          <Field label="Bu nuqta aslida boshqa hamkormi?"
                 hint="Bazada bitta hamkor ikki marta kiritilgan bo'lsa (masalan boshqa manzil bilan), shu yerda asosiysini tanlang. Bazadagi yozuv o'zgarmaydi, keyin ajratish mumkin.">
            <Select value={form.mergeInto} onChange={set('mergeInto')}>
              <option value="">— alohida hamkor —</option>
              {d.mergeTargets.map((t) => <option key={t.id} value={t.id}>{t.name}{t.address ? ` · ${t.address}` : ''}</option>)}
            </Select>
          </Field>
        )}
      </section>
    </div>
  );
}

/* ── Tahlil ─────────────────────────────────────────────────────── */
function StatsTab({ s }) {
  const maxB = s.brands[0]?.count || 1;
  return (
    <div className="sp-stats">
      <div className="stat-grid">
        <Stat tone="info" icon={<Package size={14} />} label="Mahsulotlar" value={num(s.products)}
              note={`${s.active} faol · ${s.hidden} yashirin · ${s.outOfStock} tasi qoldiqsiz`} />
        <Stat tone="ok" icon={<BarChart3 size={14} />} label="Sotildi" value={`${num(s.sold)} dona`}
              note={`${sum(s.soldSum)} · ${s.transit} yo'lda · ${s.canceled} bekor`} />
        <Stat tone="gold" icon={<Package size={14} />} label="Qoldiq" value={`${short(s.stockValue)} so'm`}
              note={`${num(s.stock)} dona · narx ${short(s.minPrice)}–${short(s.maxPrice)}`} />
        <Stat tone="p" icon={<Star size={14} />} label="Reyting" value={s.rating ?? '—'}
              note={`${s.ratingCount} baho · ${num(s.views)} ko'rish · kuryer ${s.pickups} marta olgan`} />
      </div>

      {s.issues.length > 0 && (
        <Notice tone="warn" icon={<AlertTriangle size={16} />}>
          {s.issues.map((x) => <div key={x.code}>{x.text}</div>)}
        </Notice>
      )}

      <div className="sp-two">
        <div>
          <h4>Brendlar</h4>
          {!s.brands.length && <p className="mut">Brend belgilangan mahsulot yo'q</p>}
          {s.brands.map((b) => (
            <div key={b.title} className="sp-hbar">
              <span className="sp-hbar-k">{b.title}</span>
              <span className="sp-hbar-t"><span style={{ width: `${(b.count / maxB) * 100}%` }} /></span>
              <span className="sp-hbar-v">{b.count}{b.sold > 0 && <i> · {b.sold} sotildi</i>}</span>
            </div>
          ))}
          {s.noBrand > 0 && <p className="mut sp-note">+ {s.noBrand} ta mahsulotda brend yo'q</p>}
        </div>
        <div>
          <h4>Asosiy kategoriyalar</h4>
          {s.categories.map((c) => (
            <div key={c.name} className="sp-hbar">
              <span className="sp-hbar-k">{c.name}</span>
              <span className="sp-hbar-t"><span style={{ width: `${(c.count / (s.categories[0]?.count || 1)) * 100}%` }} /></span>
              <span className="sp-hbar-v">{c.count}</span>
            </div>
          ))}
          <p className="mut sp-note">
            {s.firstAt && <>Birinchi mahsulot: {tzTime(s.firstAt).slice(0, 10)} · oxirgisi: {tzTime(s.lastAt).slice(0, 10)}</>}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── Mahsulotlar ────────────────────────────────────────────────── */
function ProductsTab({ products, brands }) {
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return products.filter((p) => (!brand || (brand === '-' ? !p.brand : p.brand === brand))
      && (!n || p.title.toLowerCase().includes(n)));
  }, [products, q, brand]);

  return (
    <>
      <div className="filter-bar">
        <div className="search-input sm">
          <Search size={15} className="mut" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Mahsulot nomi" />
        </div>
        <select className="sp-select" value={brand} onChange={(e) => setBrand(e.target.value)}>
          <option value="">Barcha brendlar</option>
          {brands.map((b) => <option key={b.title} value={b.title}>{b.title} ({b.count})</option>)}
          <option value="-">Brendsiz</option>
        </select>
        <span className="mut">{list.length} ta</span>
      </div>
      <div className="table-wrap sp-prod-wrap">
        <table className="data sp-table">
          <thead>
            <tr>
              <th className="col-l">Mahsulot</th><th className="col-l">Brend</th>
              <th className="col-num">Narx</th><th className="col-num">Qoldiq</th>
              <th className="col-num">Sotildi</th><th className="col-num">Ko'rish</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className={p.status ? '' : 'sp-off'}>
                <td className="col-l">
                  <div className="sp-prod">
                    {p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="sp-noimg" />}
                    <div>
                      <div className="sp-prod-t" title={p.title}>{p.title}</div>
                      <div className="sp-sub">{p.category}{!p.status && <> · <b>yashirin</b></>}</div>
                    </div>
                  </div>
                </td>
                <td className="col-l">{p.brand || <span className="mut">—</span>}</td>
                <td className="col-num">{num(p.price)}</td>
                <td className={`col-num ${p.stock ? '' : 'bad'}`}>{num(p.stock)}</td>
                <td className="col-num"><b>{num(p.sold)}</b></td>
                <td className="col-num">{num(p.views)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ── Tarix ──────────────────────────────────────────────────────── */
function HistoryTab({ history }) {
  if (!history.length) return <p className="mut">Karta hali tahrirlanmagan.</p>;
  const show = (v) => (Array.isArray(v) ? v.join(', ') : v == null || v === '' ? '—' : String(v));
  return (
    <div className="sp-history">
      {history.map((h, i) => {
        const keys = Object.keys(FIELD_LABEL).filter((k) => show(h.before?.[k]) !== show(h.after?.[k]));
        return (
          <div key={i} className="sp-hist">
            <div className="sp-hist-head"><b>{h.by || "noma'lum"}</b> <span className="mut">{tzTime(h.at)}</span></div>
            {keys.length ? keys.map((k) => (
              <div key={k} className="sp-hist-row">
                <span className="sp-hist-k">{FIELD_LABEL[k]}</span>
                <span className="sp-hist-old">{show(h.before?.[k])}</span>
                <span className="sp-hist-new">{show(h.after?.[k])}</span>
              </div>
            )) : <div className="mut">o'zgarish yo'q</div>}
          </div>
        );
      })}
    </div>
  );
}
