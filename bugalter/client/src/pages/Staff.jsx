/**
 * XODIMLAR: hisoblangan oylik, bonus, avans, to'langan pul va qolgan majburiyat.
 * Maosh yozuvlari vazifa bilan umumiy — xodim o'z "Maoshim" sahifasida ko'radi.
 */
import { useState } from 'react';
import { Users, Plus, History } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dateLabel, todayStr, thisPeriod, monthLabel, payday } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Modal, Empty, Note, Field, Stat, Metrics, AccountSelect, useToast, useMeta } from '../components/UI.jsx';

const KIND = { avans: 'Avans', tolov: 'Oylik to‘lovi', bonus: 'Bonus', jarima: 'Jarima' };

function EntryModal({ u, period, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ kind: 'avans', amount: '', period, date: todayStr(), account_id: null, note: '' });
  const pay = f.kind === 'avans' || f.kind === 'tolov';
  const submit = async () => {
    try { await api.post(`/staff/${u.id}/entries`, f); toast('Saqlandi — xodimning “Maoshim” sahifasida ham ko‘rinadi'); onDone(); onClose(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title={`${u.full_name} — maosh yozuvi`} sub={`Oylik: ${fmt(u.salary)} · oylik kuni: ${payday(period, u.payday).label} · qarz: ${fmt(u.debt)}`} onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={!(Number(f.amount) > 0) || (pay && !f.account_id)} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Turi"><select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Summa"><input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Qaysi oy uchun"><input type="month" className="field" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} /></Field>
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        {pay && <Field label="Qaysi hisobdan berildi" className="sm:col-span-2"><AccountSelect value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} /></Field>}
        <Field label="Izoh" className="sm:col-span-2"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>{pay ? 'Avans/to‘lov oylik qarzini kamaytiradi — xarajat oylik hisoblanganda bir marta yoziladi, ikki marta sanalmaydi.' : 'Bonus/jarima shu oyning hisoblangan oyligini o‘zgartiradi.'}</Note></div>
    </Modal>
  );
}

function HistModal({ u, onClose }) {
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, reload } = useLoad(`/staff/${u.id}`);
  const setAcc = async (e, v) => { try { await api.put(`/staff/entries/${e.id}/meta`, { account_id: v }); toast('Saqlandi'); reload(); } catch (x) { toast(x.message, 'err'); } };
  return (
    <Modal wide title={`${u.full_name} — maosh tarixi`} onClose={onClose}>
      {error && <ErrorBox error={error} />}
      {!d ? <Loading /> : !d.rows.length ? <Empty /> : (
        <table className="tbl">
          <thead><tr><th>Oy</th><th>Sana</th><th>Turi</th><th className="num">Summa</th><th>Hisob</th><th>Izoh</th></tr></thead>
          <tbody>
            {d.rows.map((e) => (
              <tr key={e.id}>
                <td>{monthLabel(e.period)}</td><td>{dateLabel(e.entry_date)}</td><td><Badge tone={e.kind === 'jarima' ? 'rose' : e.kind === 'bonus' ? 'emerald' : 'brand'}>{KIND[e.kind]}</Badge></td>
                <td className="num">{fmt(e.amount)}</td>
                <td>{(e.kind === 'avans' || e.kind === 'tolov') ? (can.edit ? <AccountSelect className="py-1" value={e.account_id} allowEmpty emptyLabel="⚠ ko‘rsatilmagan" onChange={(v) => setAcc(e, v)} /> : (e.account_name || '—')) : '—'}</td>
                <td className="text-ink-500">{e.note}<div className="text-[11px] text-ink-400">{e.author}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

export default function Staff() {
  const P = usePeriod();
  const { can } = useAuth();
  const { meta } = useMeta() || {};
  const toast = useToast();
  const period = P.period || thisPeriod();
  const { data: d, error, loading, reload } = useLoad(`/staff${qs({ period })}`);
  const [modal, setModal] = useState(null);
  const setPayday = async (u, day) => { try { await api.put(`/staff/${u.id}/payday`, { payday: day }); toast('Oylik kuni saqlandi'); reload(); } catch (e) { toast(e.message, 'err'); } };
  const setCc = async (u, cc) => { try { await api.put(`/staff/${u.id}/cc`, { cc_id: cc || null }); toast('Bo‘lim saqlandi'); reload(); } catch (e) { toast(e.message, 'err'); } };
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const t = d.totals;
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Users} title="Xodimlar" sub={`${monthLabel(period)} · oylik hisoblangan oyida xarajat, to‘lov alohida`} />
      {P.from && <div className="mb-3"><Note>Xodimlar sahifasi oy bo‘yicha ishlaydi — {monthLabel(period)} ko‘rsatilmoqda.</Note></div>}
      <Metrics>
        <Stat label="Hisoblangan" value={t.accrued} drill={{ accounts: 'exp:salary', exact: true }} />
        <Stat label="Bonus" value={t.bonus} />
        <Stat label="Avans" value={t.avans} />
        <Stat label="To‘langan (jami)" value={t.paid} />
        <Stat label="Qolgan majburiyat" value={t.debt} tone={t.debt > 0 ? 'neg' : undefined} sub="Oy oxiriga, o‘tgan oylar bilan" drill={{ accounts: 'ap:salary:', mode: 'balance' }} />
      </Metrics>
      <Card pad={false}>
        {!d.rows.length ? <Empty /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Xodim</th><th>Jamoa bo‘limi</th><th className="num">Oylik</th><th>Oylik kuni</th><th className="num">Bonus</th><th className="num">Jarima</th><th className="num">Hisoblangan</th><th className="num">Avans</th><th className="num">To‘lov</th><th className="num">Qolgan</th><th /></tr></thead>
              <tbody>
                {d.rows.map((u) => (
                  <tr key={u.id} className={u.status === 'nofaol' ? 'opacity-50' : ''}>
                    <td className="font-semibold">{u.full_name}<div className="text-[11px] font-normal text-ink-400">{u.position}{u.status === 'nofaol' ? ' · nofaol' : ''}</div></td>
                    <td>
                      {can.edit ? (
                        <select className="field py-1" value={u.cc_id || ''} onChange={(e) => setCc(u, Number(e.target.value))}>
                          <option value="">Taqsimlanmagan</option>{(meta?.ccs || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      ) : (u.cc || '—')}
                    </td>
                    <td className="num">{fmt(u.salary)}</td>
                    <td className="whitespace-nowrap">{(() => {
                      const pd = payday(period, u.payday);
                      const late = u.debt > 0 && pd.date <= todayStr();
                      const label = <span className={late ? 'font-semibold text-bad' : ''} title={late ? 'Oylik kuni keldi, qarz to‘lanmagan' : `Har oy ${u.payday || 5}-kuni`}>{pd.label}</span>;
                      if (!can.edit) return label;
                      return (
                        <div className="flex items-center gap-2">
                          <select className="field w-auto py-1" title="Har oyning qaysi kuni" value={u.payday || 5} onChange={(e) => setPayday(u, Number(e.target.value))}>
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}-kun</option>)}
                          </select>
                          <span className="text-[12px]">{label}</span>
                        </div>
                      );
                    })()}</td>
                    <td className="num">{fmt(u.bonus)}</td><td className="num">{fmt(u.jarima)}</td>
                    <td className="num font-semibold">{fmt(u.accrued)}</td><td className="num">{fmt(u.avans)}</td><td className="num">{fmt(u.tolov)}</td>
                    <td className="num font-semibold">{u.debt > 0 ? <span className="text-bad">{fmt(u.debt)}</span> : u.debt < 0 ? <span className="text-warn" title="Ortiqcha berilgan">{fmt(u.debt)}</span> : '—'}</td>
                    <td>
                      <div className="flex gap-1">
                        {can.edit && <button type="button" className="btn-ghost px-2 py-1.5" title="Yozuv" onClick={() => setModal({ t: 'add', u })}><Plus size={15} /></button>}
                        <button type="button" className="btn-ghost px-2 py-1.5" title="Tarix" onClick={() => setModal({ t: 'hist', u })}><History size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="footnote">{d.note}</p>
      </Card>
      {modal?.t === 'add' && <EntryModal u={modal.u} period={period} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.t === 'hist' && <HistModal u={modal.u} onClose={() => setModal(null)} />}
    </div>
  );
}
