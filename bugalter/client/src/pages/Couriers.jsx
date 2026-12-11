/**
 * KURYERLAR — balans berish, pul olish, naqd va karta qoldig'i, tezkor tushumlar
 * va ichki o'tkazmalar tarixi (TZ 6). Xarid kiritish paneli bu yerda YO'Q —
 * kuryer uni vazifa'dagi "Balansim" sahifasida yuritadi.
 */
import { useEffect, useState } from 'react';
import { Truck, ArrowDownLeft, ArrowUpRight, History, Link2, CheckCheck, Pencil } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, som, dateLabel, dtLabel, todayStr, nowTimeStr } from '../lib/fmt.js';
import {
  PageHeader, Card, Loading, ErrorBox, Badge, Money, Modal, Empty, Note, Field, Tabs, Stat, Metrics, AccountSelect, useToast, useMeta,
} from '../components/UI.jsx';

function TransferModal({ courier, kind, onClose, onDone }) {
  const toast = useToast();
  const { data: acc } = useLoad('/accounts');
  const [f, setF] = useState({ account_id: null, method: 'naqd', amount: '', date: todayStr(), time: nowTimeStr(), note: '' });
  const [busy, setBusy] = useState(false);
  const give = kind === 'give';
  const bal = acc?.company?.find((a) => a.id === f.account_id)?.balance;
  const pocket = courier.balance[f.method];
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/couriers/${courier.id}/${kind}`, { ...f, amount: Number(f.amount) });
      toast(give ? `${courier.full_name}ga ${som(f.amount)} berildi` : `${courier.full_name}dan ${som(f.amount)} olindi`);
      onDone(); onClose();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={give ? 'Kuryerga balans berish' : 'Kuryerdan pul olish'} sub={`${courier.full_name} · hozir: naqd ${fmt(courier.balance.naqd)}, karta ${fmt(courier.balance.karta)}`} onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={busy || !f.account_id || !(Number(f.amount) > 0)} onClick={submit}>{give ? 'Berish' : 'Qabul qilish'}</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={give ? 'Kompaniya hisobi (qayerdan)' : 'Kompaniya hisobi (qayerga)'} className="sm:col-span-2"
          hint={bal !== undefined ? `Qoldiq: ${som(bal)}` : 'Manba hisobda pul yetarli bo‘lishi tekshiriladi'}>
          <AccountSelect value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} />
        </Field>
        <Field label="Kuryer cho‘ntagi" hint={!give ? `Mavjud: ${som(pocket)}` : null}>
          <select className="field" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
            <option value="naqd">Naqd</option><option value="karta">Karta</option>
          </select>
        </Field>
        <Field label="Summa (so‘m)">
          <input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Soat"><input type="time" className="field" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        <Field label="Izoh" className="sm:col-span-2"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>Ikki hisob bitta amalda yangilanadi: {give ? 'kompaniya hisobi kamayadi, kuryer hamyoni oshadi' : 'kuryer hamyoni kamayadi, kompaniya hisobi oshadi'}. Kompaniya jami puli va foydasi o‘zgarmaydi. Kuryer telefonida (vazifa) darhol ko‘rinadi.</Note></div>
    </Modal>
  );
}

/**
 * Berilgan balans / olingan pul yozuvini tahrirlash: summa, sana va soat (izoh ham).
 * Jurnalda eski yozuv teskari yozuv bilan yopiladi va yangi versiya yoziladi.
 */
function EditEntryModal({ courier, entry, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ amount: String(entry.amount), date: String(entry.entry_date).slice(0, 10), time: entry.entry_time || '', note: entry.note || '' });
  const [busy, setBusy] = useState(false);
  const give = entry.kind === 'berildi';
  const diff = (Number(f.amount) || 0) - Number(entry.amount);
  const submit = async () => {
    setBusy(true);
    try {
      await api.put(`/couriers/entries/${entry.id}`, { ...f, amount: Number(f.amount) });
      toast('Yozuv tahrirlandi');
      onDone(); onClose();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={give ? 'Berilgan balansni tahrirlash' : 'Olingan pulni tahrirlash'}
      sub={`${courier.full_name} · ${entry.method} · ${entry.account_name || 'hisob ko‘rsatilmagan'} · hozir ${som(entry.amount)}, ${dateLabel(entry.entry_date)}${entry.entry_time ? ` ${entry.entry_time}` : ''}`}
      onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={busy || !(Number(f.amount) > 0) || !f.date} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Summa (so‘m)" className="sm:col-span-2"
          hint={diff ? `${diff > 0 ? '+' : '−'}${som(Math.abs(diff))} — ${(diff > 0) === give ? 'kompaniya hisobidan qo‘shimcha olinadi (qoldiq tekshiriladi)' : 'kuryer hamyonidan qaytariladi (kuryer qoldig‘i tekshiriladi)'}` : null}>
          <input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Soat" hint={!f.time ? 'Bo‘sh — kiritilgan vaqt olinadi' : null}><input type="time" className="field" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
        <Field label="Izoh" className="sm:col-span-2"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>Yozuv o‘chirilmaydi: jurnalda eski summa teskari yozuv bilan yopiladi va yangisi yoziladi. Yopilgan hisob davridagi yozuvni tahrirlab bo‘lmaydi. Kuryer telefonida (vazifa) darhol yangilanadi.</Note></div>
    </Modal>
  );
}

const KIND = { berildi: ['Balans berildi', 'emerald'], qaytardi: ['Pul olindi', 'violet'], tushum: ['Tezkor tushum', 'brand'], xarajat: ['Xarajat', 'rose'] };

function HistoryModal({ courier, onClose, onChanged }) {
  const P = usePeriod();
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, reload } = useLoad(`/couriers/${courier.id}/history${qs(P.query)}`);
  const [edit, setEdit] = useState(null);
  const setMeta = async (e, patch) => {
    try { await api.put(`/couriers/entries/${e.id}/meta`, { account_id: e.account_id, classify: e.classify, ...patch }); toast('Saqlandi'); reload(); onChanged?.(); } catch (x) { toast(x.message, 'err'); }
  };
  return (
    <Modal wide title={`${courier.full_name} — hamyon tarixi`} sub={P.label} onClose={onClose}>
      {error && <ErrorBox error={error} />}
      {!d ? <Loading /> : !d.rows.length ? <Empty /> : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Sana</th><th>Tur</th><th>Cho‘ntak</th><th>Izoh / hamkor</th><th>Kompaniya hisobi / turi</th><th className="num">Summa</th>{can.edit && <th />}</tr></thead>
            <tbody>
              {d.rows.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{dateLabel(e.entry_date)}<div className="text-[11px] text-ink-400">{e.entry_time || dtLabel(e.created_at).slice(11)} · {e.author}</div></td>
                  <td><Badge tone={KIND[e.kind]?.[1]}>{KIND[e.kind]?.[0]}</Badge></td>
                  <td>{e.method}</td>
                  <td className="max-w-[260px]">
                    {e.partner && <b>{e.partner} </b>}{e.note}
                    {e.order_number && <span className="text-[11px] text-ink-400"> · {e.order_number}</span>}
                    {!!e.items?.length && <div className="text-[11px] text-ink-400">{e.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}</div>}
                  </td>
                  <td>
                    {(e.kind === 'berildi' || e.kind === 'qaytardi') && (can.edit
                      ? <AccountSelect className="py-1" value={e.account_id} allowEmpty emptyLabel="⚠ ko‘rsatilmagan" onChange={(v) => setMeta(e, { account_id: v })} />
                      : (e.account_name || <Badge tone="amber">ko‘rsatilmagan</Badge>))}
                    {e.kind === 'xarajat' && e.partner_id && (can.edit
                      ? (
                        <select className="field py-1" value={e.classify || 'tovar'} onChange={(x) => setMeta(e, { classify: x.target.value })}>
                          <option value="tovar">Tovar xaridi (ombor)</option><option value="xarajat">Xarajat</option>
                        </select>
                      ) : (e.classify === 'xarajat' ? 'Xarajat' : 'Tovar xaridi'))}
                  </td>
                  <td className="num"><Money v={['berildi', 'tushum'].includes(e.kind) ? e.amount : -e.amount} sign /></td>
                  {can.edit && (
                    <td>
                      {(e.kind === 'berildi' || e.kind === 'qaytardi') && (
                        <button type="button" className="btn-ghost px-2 py-1" title="Summa, sana va soatni tahrirlash" onClick={() => setEdit(e)}><Pencil size={14} /></button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <EditEntryModal courier={courier} entry={edit} onClose={() => setEdit(null)} onDone={() => { reload(); onChanged?.(); }} />}
    </Modal>
  );
}

function Tezkor({ onChanged }) {
  const P = usePeriod();
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, reload } = useLoad(`/couriers/tezkor${qs(P.query)}`);
  const [sel, setSel] = useState(new Set());
  useEffect(() => setSel(new Set()), [d]);
  const open = (d?.rows || []).filter((x) => x.to_courier && !x.recorded_entry && x.vazifa_user_id);
  const record = async () => {
    try {
      const r = await api.post('/couriers/tezkor/record', { payment_ids: [...sel] });
      toast(`${r.done.length} ta tushum kuryer hamyoniga yozildi${r.skipped.length ? `, ${r.skipped.length} tasi o‘tkazib yuborildi` : ''}`);
      reload(); onChanged();
    } catch (e) { toast(e.message, 'err'); }
  };
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  return (
    <Card pad={false} title="Tezkor buyurtmalardan yig‘ilgan pul" sub="Click orqali kompaniya hisobiga tushgan pul kuryer yig‘gan pulga kirmaydi"
      right={(
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <Badge tone="brand">Kuryerda: {fmt(d.totals.courier)}</Badge>
          <Badge tone="emerald">Hamyonga yozilgan: {fmt(d.totals.recorded)}</Badge>
          <Badge tone="amber">Yozilmagan: {fmt(d.totals.unrecorded)}</Badge>
          <Badge>Click: {fmt(d.totals.click)}</Badge>
        </div>
      )}>
      {can.edit && open.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-2 dark:border-white/5">
          <button type="button" className="btn-ghost py-1.5" onClick={() => setSel(sel.size ? new Set() : new Set(open.map((x) => x.payment_id)))}>{sel.size ? 'Tanlovni bekor qilish' : `Yozilmagan ${open.length} tasini tanlash`}</button>
          {sel.size > 0 && <button type="button" className="btn-primary py-1.5" onClick={record}><CheckCheck size={15} />{sel.size} tasini kuryer hamyoniga yozish</button>}
          <span className="text-[12px] text-ink-400">Har bir buyurtma faqat bir marta yoziladi.</span>
        </div>
      )}
      {!d.rows.length ? <Empty /> : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>{can.edit && <th />}<th>Buyurtma</th><th>Kuryer</th><th>To‘lov sanasi</th><th className="num">Mahsulot</th><th className="num">Dostavka</th><th className="num">Jami</th><th>Usul</th><th>payment_id</th><th>Hamyonda</th></tr></thead>
            <tbody>
              {d.rows.map((x) => (
                <tr key={x.payment_id}>
                  {can.edit && <td>{open.includes(x) && <input type="checkbox" checked={sel.has(x.payment_id)} onChange={() => { const n = new Set(sel); n.has(x.payment_id) ? n.delete(x.payment_id) : n.add(x.payment_id); setSel(n); }} />}</td>}
                  <td className="font-semibold">{x.order_number}</td>
                  <td>{x.courier_name || '—'}{!x.vazifa_user_id && x.to_courier && <Badge tone="amber">bog‘lanmagan</Badge>}</td>
                  <td className="whitespace-nowrap">{dtLabel(x.paid_at)}</td>
                  <td className="num">{fmt(x.product)}</td>
                  <td className="num">{fmt(x.delivery)}</td>
                  <td className="num font-semibold">{fmt(x.amount)}</td>
                  <td><Badge tone={x.method === 'click' ? 'violet' : 'brand'}>{x.method === 'click' ? 'Click (kompaniyaga)' : 'naqd'}</Badge></td>
                  <td className="text-[11px] text-ink-400">{x.payment_id}</td>
                  <td>{!x.to_courier ? '—' : x.recorded_entry ? <Badge tone="emerald">yozilgan</Badge> : <Badge tone="amber">yo‘q</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function Links({ links, onDone }) {
  const { meta } = useMeta() || {};
  const toast = useToast();
  const save = async (l, v) => {
    try { await api.put(`/couriers/links/${l.mongo_user_id}`, { vazifa_user_id: v || null }); toast('Bog‘landi — keyingi sinxronda to‘lovlar yangilanadi'); onDone(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Card title="Do‘kon kuryeri ↔ vazifa xodimi" sub="Tezkor tushum qaysi kuryer hamyoniga tegishli ekani shu bog‘lanish orqali aniqlanadi">
      <table className="tbl">
        <thead><tr><th>Do‘kondagi kuryer</th><th>Telefon</th><th>Vazifa xodimi</th></tr></thead>
        <tbody>
          {links.map((l) => (
            <tr key={l.mongo_user_id}>
              <td>{l.name}</td><td className="text-ink-400">{l.phone}</td>
              <td>
                <select className="field py-1" value={l.vazifa_user_id || ''} onChange={(e) => save(l, Number(e.target.value))}>
                  <option value="">— bog‘lanmagan —</option>
                  {(meta?.staff || []).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export default function Couriers() {
  const P = usePeriod();
  const { can } = useAuth();
  const [tab, setTab] = useState('kuryerlar');
  const { data: d, error, loading, reload } = useLoad(`/couriers${qs(P.query)}`);
  const [modal, setModal] = useState(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const t = d.totals || {};
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Truck} title="Kuryerlar" sub="Balans berish, pul olish, qoldiq va tezkor tushum · hamyon vazifa bilan umumiy">
        <Tabs value={tab} onChange={setTab} items={[{ key: 'kuryerlar', label: 'Kuryerlar' }, { key: 'tezkor', label: 'Tezkor tushumlar' }, { key: 'boglash', label: 'Bog‘lash', count: d.unlinked?.length || undefined }]} />
      </PageHeader>
      <Metrics>
        <Stat label="Hozirgi balans (jami)" value={t.balance} sub={`Naqd ${fmt(t.naqd)} · karta ${fmt(t.karta)}`} drill={{ accounts: 'courier:', mode: 'balance' }} />
        <Stat label="Berilgan balans" value={t.given} sub={P.label} drill={{ accounts: 'courier:' }} />
        <Stat label="Pul olindi" value={t.taken} sub={P.label} />
        <Stat label="Tezkor tushum (do‘kon)" value={t.tezkor} sub={`${t.tezkor_n || 0} ta buyurtma`} />
        <Stat label="Sarflangan pul" value={t.spent} sub="Kuryer tizimidan kelgan to‘lovlar" />
        <Stat label="Hamyonga yozilmagan tushum" value={t.unrecorded} tone={t.unrecorded ? 'neg' : undefined} sub="Butun tarix" drill={{ accounts: 'clearing:', mode: 'balance' }} />
      </Metrics>
      {!!d.unlinked?.length && tab !== 'boglash' && <div className="mb-4"><Note tone="warn">{d.unlinked.length} ta do‘kon kuryeri vazifa xodimiga bog‘lanmagan — “Bog‘lash” bo‘limida tanlang.</Note></div>}

      {tab === 'kuryerlar' && (
        <Card pad={false}>
          {!d.rows.length ? <Empty text="Kuryerlar bo‘limida xodim yo‘q" /> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Kuryer</th><th className="num">Naqd</th><th className="num">Karta</th><th className="num">Balans</th>
                    <th className="num">Davr boshi</th><th className="num">+ Berildi</th><th className="num">+ Tushum (yozilgan)</th><th className="num">− Sarflandi</th><th className="num">− Olindi</th><th className="num">= Davr oxiri</th>
                    <th className="num">Tezkor (do‘kon)</th><th className="num">Yozilmagan</th><th />
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold">{c.full_name}{!c.in_dept && <div><Badge tone="amber">Bo‘limda emas</Badge></div>}</td>
                      <td className="num">{fmt(c.balance.naqd)}</td>
                      <td className="num">{fmt(c.balance.karta)}</td>
                      <td className="num font-bold">{fmt(c.balance.total)}</td>
                      <td className="num text-ink-500">{fmt(c.opening)}</td>
                      <td className="num">{fmt(c.given)}<div className="text-[11px] text-ink-400">{c.given_n} ta</div></td>
                      <td className="num">{fmt(c.recorded)}<div className="text-[11px] text-ink-400">{c.recorded_n} ta</div></td>
                      <td className="num">{fmt(c.spent)}<div className="text-[11px] text-ink-400">hamkor {fmt(c.spent_partner)}</div></td>
                      <td className="num">{fmt(c.taken)}</td>
                      <td className="num font-semibold">{fmt(c.closing)}</td>
                      <td className="num">{fmt(c.tezkor.total)}<div className="text-[11px] text-ink-400">{c.tezkor.n} ta · mahs. {fmt(c.tezkor.product)} · dost. {fmt(c.tezkor.delivery)}</div></td>
                      <td className="num">{c.unrecorded ? <span className="font-semibold text-warn">{fmt(c.unrecorded)}</span> : '—'}</td>
                      <td>
                        <div className="flex gap-1">
                          {can.edit && <button type="button" className="btn-primary px-2.5 py-1.5" title="Balans berish" onClick={() => setModal({ type: 'give', c })}><ArrowUpRight size={15} /></button>}
                          {can.edit && <button type="button" className="btn-outline px-2.5 py-1.5" title="Pul olish" onClick={() => setModal({ type: 'take', c })}><ArrowDownLeft size={15} /></button>}
                          <button type="button" className="btn-ghost px-2.5 py-1.5" title="Tarix" onClick={() => setModal({ type: 'history', c })}><History size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="footnote">
            Tekshiruv: davr boshi + berildi + tushum − sarflandi − olindi = davr oxiri. Sanalgan naqd bilan farq bo‘lsa, uni yashirish uchun avtomatik daromad/xarajat yaratilmaydi.
          </p>
        </Card>
      )}
      {tab === 'tezkor' && <Tezkor onChanged={reload} />}
      {tab === 'boglash' && <Links links={d.links} onDone={reload} />}

      {modal?.type === 'give' && <TransferModal kind="give" courier={modal.c} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.type === 'take' && <TransferModal kind="take" courier={modal.c} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.type === 'history' && <HistoryModal courier={modal.c} onClose={() => setModal(null)} onChanged={reload} />}
      <div className="mt-4 flex items-center gap-2 text-[12px] text-ink-400"><Link2 size={14} />Kuryer xaridlari va hamkorga to‘lovlarni kuryer vazifa’dagi “Balansim” sahifasida kiritadi.</div>
    </div>
  );
}
