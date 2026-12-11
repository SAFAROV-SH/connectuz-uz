/**
 * ASOSIY DASHBOARD (TZ 2): savdo, tannarx, sof foyda, mavjud pul, qarzlar,
 * dostavka farqi va ma'lumot to'liqligi. Har bir raqam bosilganda tarkibi ochiladi.
 * Ma'lumot to'liq bo'lmasa natija "Vaqtinchalik" — yakuniy sof foyda deb ko'rsatilmaydi.
 */
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { qs } from '../lib/api.js';
import { fmt, monthLabel, som } from '../lib/fmt.js';
import { PageHeader, Stat, Metrics, Bars, Card, Loading, ErrorBox, Badge, Money, DrillModal } from '../components/UI.jsx';
import { useEffect, useState } from 'react';

/** Foyda hisobidagi qator: bosilsa tarkibi ochiladi */
function Row({ label, v, drill, total, sub }) {
  const [open, setOpen] = useState(false);
  const cls = total ? `total ${v < 0 ? 'bad' : ''}` : sub ? 'sub' : '';
  return (
    <>
      <div className={`money-row ${cls} ${drill ? 'clickable' : ''}`} onClick={drill ? () => setOpen(true) : undefined}>
        <span>{label}</span>
        <span>{v > 0 && !total ? '+ ' : v < 0 ? '− ' : ''}{som(Math.abs(v))}</span>
      </div>
      {open && <DrillModal {...drill} title={label} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function Dashboard() {
  const P = usePeriod();
  const nav = useNavigate();
  const { data: d, error, loading, reload } = useLoad(`/dashboard${qs(P.query)}`);
  const { data: dep } = useLoad(`/departments${qs(P.query)}`);
  const [drill, setDrill] = useState(null);
  useEffect(() => { const f = () => reload(); window.addEventListener('bg-synced', f); return () => window.removeEventListener('bg-synced', f); }, [reload]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const { pnl, completeness: c } = d;
  const final = d.status === 'yakunlangan';
  const netLabel = final ? 'Sof foyda' : 'Sof foyda · vaqtinchalik';
  const cash = [
    ...(d.money.list || []).map((a) => ({ label: a.label, value: a.balance, onClick: () => setDrill({ accounts: a.account, mode: 'balance', exact: true, title: a.label }) })),
    { label: 'Kuryerlar', value: d.money.couriers, onClick: () => setDrill({ accounts: 'courier:', mode: 'balance', title: 'Kuryerlar qo‘lidagi pul' }) },
  ];
  const depts = (dep?.rows || []).filter((r) => r.expense);
  if (dep?.unallocated?.expense) depts.push({ id: 'none', name: 'Taqsimlanmagan', expense: dep.unallocated.expense });

  return (
    <div className={loading ? 'opacity-70 transition' : ''}>
      <PageHeader>
        {final ? <Badge tone="emerald"><CheckCircle2 size={12} />Yakunlangan</Badge> : <Badge tone="amber"><AlertTriangle size={12} />Vaqtinchalik</Badge>}
      </PageHeader>

      {!final && (
        <section className="panel">
          <div className="panel-title mb-1.5">Sof foyda · hisob yakunlanmagan</div>
          <div className="subtitle">
            {c.missing} ta yozuv yetishmaydi: tannarx yo‘q {c.tannarx_yoq || 0}, taxminiy {c.tannarx_taxminiy || 0}, hamkor API xarajati kutilmoqda {c.dostavka_kutilmoqda || 0}, hisobi ko‘rsatilmagan pul {c.hisob_korsatilmagan || 0}.
            {' '}{d.periodStatus === 'yopiq' ? 'Davr yopilgan.' : 'Davr ochiq.'}
          </div>
        </section>
      )}

      <Metrics>
        <Stat label={netLabel} value={pnl.net} tone={pnl.net < 0 ? 'neg' : undefined} sub={final ? 'Umumiy xarajatlardan keyin · yakunlangan' : `Umumiy xarajatlardan keyin · ${c.missing} ta yozuv yetishmaydi`} drill={{ accounts: 'rev:,exp:' }} />
        <Stat label="Mahsulot savdosi" value={pnl.rev.sales} sub={`${d.orders.delivered} ta topshirilgan buyurtma`} drill={{ accounts: 'rev:sales' }} />
        <Stat label="Buyurtmalardan qolgan" value={pnl.orderResult} tone={pnl.orderResult < 0 ? 'neg' : undefined} sub="Umumiy xarajatlardan oldin" drill={{ accounts: 'rev:sales,rev:delivery,exp:cogs,exp:delivery,exp:commission,exp:packaging,exp:tax' }} />
        <Stat label="Mavjud pul" value={d.money.total} sub="Bank, kassa, karta, kuryer" drill={{ accounts: 'cash:,courier:', mode: 'balance' }} />
        <Stat label="Olinadigan pul" value={d.receivable.total} sub={`Pochta va to‘lov xizmatlari · kuryer yozmagan ${fmt(d.receivable.courierUnrecorded)}`} drill={{ accounts: 'ar:,clearing:', mode: 'balance' }} />
        <Stat label="To‘lanadigan qarz" value={d.payable.total} sub={`Hamkor ${fmt(d.payable.partners)} · xodim ${fmt(d.payable.salary)} · pochta ${fmt(d.payable.carriers)}`} drill={{ accounts: 'ap:,tax:,loan', mode: 'balance' }} />
        <Stat label="Sotilgan tannarx" value={pnl.cogs} sub={`Yalpi foyda: ${fmt(pnl.gross)}`} drill={{ accounts: 'exp:cogs', exact: true }} />
        <Stat label="Umumiy xarajatlar" value={pnl.opTotal} sub="Ish haqi, chiqimlar, kuryer" drill={{ accounts: 'exp:salary,exp:cat,exp:courier_other,exp:other' }} />
        <Stat label="Tovar qoldig‘i" value={d.inventory} sub={d.inventory < 0 ? 'Manfiy — xarid yozilmagan' : 'Ombor + kuryerda · tannarxda'} drill={{ accounts: 'inventory', mode: 'balance' }}
          warn={d.suspense ? `Manbasi aniqlanmagan: ${fmt(d.suspense)}` : null} />
      </Metrics>

      <div className="two-col">
        <section className="panel">
          <div className="panel-title mb-[15px]">Foyda qanday shakllandi?</div>
          <Row label="Mahsulot savdosi" v={pnl.rev.sales} drill={{ accounts: 'rev:sales' }} />
          <Row label="Sotilgan mahsulot tannarxi" v={-pnl.cogs} drill={{ accounts: 'exp:cogs', exact: true }} />
          <Row label="Yetkazish daromadi" v={pnl.rev.delivery} drill={{ accounts: 'rev:delivery' }} />
          <Row label="Haqiqiy yetkazish xarajatlari" v={-pnl.direct.delivery} drill={{ accounts: 'exp:delivery:' }} />
          <Row label="To‘lov komissiyalari" v={-pnl.direct.commission} drill={{ accounts: 'exp:commission:' }} />
          <Row label="Qadoqlash" v={-pnl.direct.packaging} drill={{ accounts: 'exp:packaging', exact: true }} />
          {!!pnl.direct.tax && <Row label="Soliq · buyurtma kesimida" v={-pnl.direct.tax} drill={{ accounts: 'exp:tax', exact: true }} />}
          <Row label="Buyurtmalardan qolgan summa" v={pnl.orderResult} drill={{ accounts: 'rev:sales,rev:delivery,exp:cogs,exp:delivery,exp:commission,exp:packaging,exp:tax' }} />
          <Row label="Ish haqi" v={-pnl.operating.salary} drill={{ accounts: 'exp:salary', exact: true }} sub />
          <Row label="Chiqimlar · kategoriyalar" v={-pnl.operating.categories} drill={{ accounts: 'exp:cat:' }} sub />
          <Row label="Kuryer · boshqa xarajatlar" v={-pnl.operating.courier} drill={{ accounts: 'exp:courier_other', exact: true }} sub />
          {!!pnl.operating.other && <Row label="Boshqa xarajat" v={-pnl.operating.other} drill={{ accounts: 'exp:other', exact: true }} sub />}
          {!!pnl.rev.other && <Row label="Boshqa daromad" v={pnl.rev.other} drill={{ accounts: 'rev:other' }} />}
          <Row label={final ? 'Sof foyda' : 'Sof foyda / zarar · vaqtinchalik'} v={pnl.net} total drill={{ accounts: 'rev:,exp:' }} />
        </section>

        <div>
          <section className="panel">
            <div className="panel-title mb-[15px]">Pul qayerda turibdi?</div>
            <Bars rows={cash} max={Math.max(1, ...cash.map((r) => Math.abs(r.value)), cash.reduce((s, r) => s + Math.max(0, r.value), 0))} />
            <div className="money-row total"><span>Jami mavjud pul</span><span>{som(d.money.total)}</span></div>
          </section>

          <section className="panel">
            <div className="panel-title mb-[15px]">Hisob nazorati</div>
            <div className="money-row"><span>Mijoz to‘lagan dostavka · baza</span><span>{som(d.delivery.D)}</span></div>
            <div className="money-row"><span>Asl dostavka xarajati · API</span><span>{som(d.delivery.A)}</span></div>
            <div className="money-row"><span>Kompaniya qoplagan</span><span>{som(d.delivery.covered)}</span></div>
            <div className="money-row"><span>Hamkor API xarajati kutilmoqda</span><span>{d.delivery.pending} ta</span></div>
            <div className="money-row"><span>Tannarxi kiritilmagan buyurtmalar</span><span>{(c.tannarx_yoq || 0) + (c.tannarx_taxminiy || 0)} ta</span></div>
            <div className="mt-4 flex flex-wrap gap-[10px]">
              <button type="button" className="btn" onClick={() => nav('/pochta')}>Dostavka hisobini ko‘rish →</button>
              <button type="button" className="btn" onClick={() => nav('/tekshirish')}>Hisobni tekshirish →</button>
            </div>
          </section>
        </div>
      </div>

      {depts.length > 0 && (
        <section className="panel">
          <div className="panel-title mb-[15px]">Umumiy xarajatlar · bo‘limlar kesimi</div>
          <Bars rows={depts.map((r) => ({ label: r.name, value: r.expense, onClick: () => setDrill({ accounts: 'exp:salary,exp:cat:,exp:courier_other,exp:other', dept: r.id ?? 'none', title: r.name }) }))} />
          <div className="footnote">Buyurtmaning bevosita xarajatlari yuqoridagi foyda hisobida alohida. <Link to="/bolimlar" className="link">Bo‘limlar kesimi →</Link></div>
        </section>
      )}

      <Card title="So‘nggi 6 oy">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Oy</th><th className="num">Daromad</th><th className="num">Buyurtmalardan qolgan</th><th className="num">Umumiy xarajatlar</th><th className="num">Sof foyda</th></tr></thead>
            <tbody>
              {d.trend.map((t) => (
                <tr key={t.period}>
                  <td className="whitespace-nowrap capitalize">{monthLabel(t.period)}</td>
                  <td className="num">{fmt(t.revenue)}</td>
                  <td className="num">{fmt(t.orderResult)}</td>
                  <td className="num">{fmt(t.opTotal)}</td>
                  <td className="num"><Money v={t.net} sign /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {drill && <DrillModal {...drill} onClose={() => setDrill(null)} />}
    </div>
  );
}
