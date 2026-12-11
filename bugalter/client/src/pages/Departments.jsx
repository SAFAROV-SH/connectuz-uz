/**
 * BO'LIMLAR KESIMI: budjet, xarajat, to'langan pul, qarz va reja farqi.
 * Bo'limlar jami + taqsimlanmagan = umumiy (operatsion) xarajat.
 */
import { useState } from 'react';
import { Building2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, som } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Money, Note, Stat, Metrics, useToast, useMeta, DrillModal } from '../components/UI.jsx';

const ACC = { 'exp:salary': 'Ish haqi', 'exp:courier_other': 'Kuryer boshqa', 'exp:other': 'Boshqa' };

export default function Departments() {
  const P = usePeriod();
  const { can, user } = useAuth();
  const { meta } = useMeta() || {};
  const toast = useToast();
  const { data: d, error, loading, reload } = useLoad(`/departments${qs(P.query)}`);
  const [drill, setDrill] = useState(null);
  const setBudget = async (r) => {
    const v = prompt(`${r.name} — ${P.period} oyi budjeti (so‘m)`, String(r.budget || ''));
    if (v === null) return;
    try { await api.put(`/departments/${r.id}/budget`, { period: P.period, amount: Number(v.replace(/\D/g, '')) }); toast('Budjet saqlandi'); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const setMap = async (m, cc) => { try { await api.put(`/departments/map/${m.id}`, { cc_id: cc || null }); toast('Saqlandi'); reload(); } catch (e) { toast(e.message, 'err'); } };
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const rows = [...d.rows, ...(d.unallocated ? [d.unallocated] : [])];
  const catName = (a) => ACC[a] || (a.startsWith('exp:cat:') ? (meta?.cats?.find((c) => `exp:cat:${c.id}` === a)?.name || 'Kategoriyasiz') : a);
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Building2} title="Bo‘limlar kesimi" sub={user.role === 'rahbar' ? 'Sizning bo‘limingiz' : 'Budjet, xarajat, to‘langan, qarz va reja farqi'} />
      {d.check && (() => {
        const budget = d.rows.reduce((x, r) => x + (r.budget || 0), 0);
        return (
          <Metrics>
            <Stat label="Umumiy budjet" value={P.period ? budget : '—'} sub={P.period ? 'Tasdiqlangan oy rejasi' : 'Budjet oy bo‘yicha belgilanadi'} />
            <Stat label="Hisoblangan xarajat" value={d.total} sub="Umumiy xarajatlar" drill={{ accounts: 'exp:salary,exp:cat:,exp:courier_other,exp:other' }} />
            <Stat label="Budjetdan qolgan" value={P.period && budget ? budget - d.total : '—'} tone={P.period && budget && budget < d.total ? 'neg' : undefined} sub="Reja − hisoblangan" />
          </Metrics>
        );
      })()}
      {d.check && !d.check.ok && <div className="mb-4"><Note tone="warn">Tekshiruv mos emas: Σ bo‘limlar + taqsimlanmagan = {fmt(d.check.sum)}, umumiy xarajat {fmt(d.total)}.</Note></div>}
      {!P.period && <div className="mb-4"><Note>Budjet oy bo‘yicha belgilanadi — oraliq tanlanganda reja farqi ko‘rsatilmaydi.</Note></div>}
      <div className="section-label">Umumiy xarajatlar kesimi · buyurtmalarning bevosita xarajatlari ({fmt(d.direct)} so‘m) alohida</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <section key={r.id ?? 'none'} className="card p-[18px]">
            <div className="mb-2 text-[14px] font-bold">{r.name}</div>
            {r.id !== null && (
              <div className="money-row"><span>Budjet</span>
                <span>{can.edit && P.period ? <button type="button" className="link" onClick={() => setBudget(r)}>{r.budget ? som(r.budget) : 'belgilash'}</button> : (r.budget ? som(r.budget) : '—')}</span>
              </div>
            )}
            {r.accounts.map((a) => (
              <div key={a.account} className="money-row clickable" onClick={() => setDrill({ accounts: a.account, exact: true, dept: r.id ?? 'none', title: `${r.name} — ${catName(a.account)}` })}>
                <span>{catName(a.account)}</span><span>{som(a.amount)}</span>
              </div>
            ))}
            <div className="money-row"><span>To‘langan</span><span>{som(r.paid)}</span></div>
            {!!r.debt && <div className="money-row"><span>To‘lanmagan qarz</span><span className="text-bad">{som(r.debt)}</span></div>}
            {r.diff !== null && r.diff !== undefined && <div className="money-row"><span>Reja farqi</span><span><Money v={r.diff} sign /></span></div>}
            <div className="money-row total"><span>Jami xarajat</span><span>{som(r.expense)}</span></div>
            <button type="button" className="btn-link" onClick={() => setDrill({ accounts: 'exp:salary,exp:cat:,exp:courier_other,exp:other', dept: r.id ?? 'none', title: r.name })}>Bo‘lim hisobini ochish →</button>
          </section>
        ))}
      </div>
      {!!d.vazifaMap?.length && (
        <Card title="Vazifa bo‘limlari → jamoa bo‘limi" sub="Xodim oyligi shu xarita bo‘yicha bo‘limga yoziladi; bo‘lim boshlig‘i o‘z kesimini ko‘radi" className="mt-4">
          <table className="tbl"><tbody>
            {d.vazifaMap.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td className="w-72">
                  {can.edit ? (
                    <select className="field py-1" value={m.cc_id || ''} onChange={(e) => setMap(m, Number(e.target.value))}>
                      <option value="">— bog‘lanmagan —</option>{(meta?.ccs || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  ) : (meta?.ccs?.find((c) => c.id === m.cc_id)?.name || '—')}
                </td>
              </tr>
            ))}
          </tbody></table>
        </Card>
      )}
      {drill && <DrillModal {...drill} onClose={() => setDrill(null)} />}
    </div>
  );
}
