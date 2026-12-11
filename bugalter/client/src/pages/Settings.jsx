/**
 * SOZLAMALAR (asoschi): tariflar, komissiya stavkalari, Aloqabank 1% qaysi
 * operatsiyaga, soliq bazasi, qadoq, sukut hisoblar va hisob davrlarini yopish.
 * TZ: "Ishga tushirishdan oldin tasdiqlanadi" bandlari shu yerda.
 */
import { useEffect, useState } from 'react';
import { Settings as Cog, Lock, Unlock } from 'lucide-react';
import { useLoad } from '../lib/useLoad.js';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { monthLabel, dtLabel } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Note, Field, AccountSelect, useToast, useMeta } from '../components/UI.jsx';

const pct = (bp) => (Number(bp) / 100).toString();
const toBp = (v) => Math.round(Number(String(v).replace(',', '.')) * 100) || 0;

function Periods() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useLoad('/periods');
  const act = async (p, close) => {
    try {
      if (close) {
        try { await api.post(`/periods/${p.period}/close`, {}); } catch (e) {
          if (e.data?.completeness && confirm(`${e.message}\n\nBaribir yopilsinmi? (natija "Vaqtinchalik" bo‘lib qoladi)`)) await api.post(`/periods/${p.period}/close`, { force: true });
          else throw e;
        }
      } else {
        const note = prompt('Davrni qayta ochish sababi'); if (!note) return;
        await api.post(`/periods/${p.period}/open`, { note });
      }
      toast('Saqlandi'); reload();
    } catch (e) { toast(e.message, 'err'); }
  };
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <Card title="Hisob davrlari" sub="Yopilgan davrga avtomatik o‘zgarish yozilmaydi — kech kelgan ma’lumot “Tekshirish kerak”ga tushadi" pad={false}>
      <table className="tbl">
        <thead><tr><th>Oy</th><th>Holat</th><th>To‘liqlik</th><th>Kim yopgan</th><th /></tr></thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.period}>
              <td className="font-semibold">{monthLabel(p.period)}</td>
              <td>{p.status === 'yopiq' ? <Badge tone="violet"><Lock size={12} />yopiq</Badge> : <Badge tone="emerald">ochiq</Badge>}</td>
              <td>{p.completeness.missing ? <Badge tone="amber">{p.completeness.missing} ta yetishmaydi</Badge> : <Badge tone="emerald">to‘liq</Badge>}</td>
              <td className="text-[12px] text-ink-400">{p.closed_by_name ? `${p.closed_by_name} · ${dtLabel(p.closed_at)}` : '—'}</td>
              <td>{can.founder && (p.status === 'yopiq'
                ? <button type="button" className="btn-ghost py-1" onClick={() => act(p, false)}><Unlock size={14} />Ochish</button>
                : <button type="button" className="btn-outline py-1" onClick={() => act(p, true)}><Lock size={14} />Yopish</button>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export default function Settings() {
  const { can } = useAuth();
  const { reload: reloadMeta } = useMeta() || {};
  const toast = useToast();
  const { data, error } = useLoad('/settings');
  const [s, setS] = useState(null);
  useEffect(() => { if (data) setS(structuredClone(data.settings)); }, [data]);
  if (error) return <ErrorBox error={error} />;
  if (!s) return <Loading />;
  const ro = !can.founder;
  const save = async () => {
    try {
      await api.put('/settings', {
        tariffs: s.tariffs, fees: s.fees, bank_fee_applies: s.bank_fee_applies, tax: s.tax, packaging_cost: Number(s.packaging_cost) || 0,
        tezkor_cost: Number(s.tezkor_cost) || 0, free_threshold_base: s.free_threshold_base, default_accounts: s.default_accounts,
        commission_in_api_cost: s.commission_in_api_cost, rounding: s.rounding,
      });
      toast('Saqlandi — buyurtma natijalari qayta hisoblanmoqda (yopiq davrlar o‘zgarmaydi)'); reloadMeta?.();
    } catch (e) { toast(e.message, 'err'); }
  };
  const num = (v, on) => <input disabled={ro} className="field py-1.5 text-right" inputMode="numeric" value={v ?? ''} onChange={(e) => on(e.target.value.replace(/\D/g, ''))} />;
  return (
    <div className="space-y-5">
      <PageHeader icon={Cog} title="Sozlamalar" sub={ro ? 'Faqat ko‘rish — o‘zgartirishni asoschi qiladi' : 'Stavka va tarif o‘zgarsa ochiq davrlar qayta hisoblanadi'}>
        {!ro && <button type="button" className="btn-primary" onClick={save}>Saqlash</button>}
      </PageHeader>
      <Note tone="warn">TZ bo‘yicha ishga tushirishdan oldin tasdiqlanadi: komissiya bazalari; Aloqabank 1% qaysi operatsiyaga tegishli; soliq bazasi; API narxida komissiya bormi; chegirmadan keyingi bepul dostavka chegarasi.</Note>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Yetkazish tariflari" sub="Bepul chegara qat’iy “>” — aynan chegaraga teng bo‘lsa bepul emas" pad={false}>
          <table className="tbl">
            <thead><tr><th>Xizmat</th><th className="num">Mijoz narxi</th><th className="num">Bepul (mahsulot &gt;)</th></tr></thead>
            <tbody>
              {Object.entries(s.tariffs).map(([k, t]) => (
                <tr key={k}>
                  <td>{t.label}</td>
                  <td className="w-36">{num(t.fee, (v) => setS({ ...s, tariffs: { ...s.tariffs, [k]: { ...t, fee: Number(v) } } }))}</td>
                  <td className="w-40">{num(t.free ?? '', (v) => setS({ ...s, tariffs: { ...s.tariffs, [k]: { ...t, free: v === '' ? null : Number(v) } } }))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="p-4">
            <Field label="Bepul chegara qaysi summadan">
              <select disabled={ro} className="field" value={s.free_threshold_base} onChange={(e) => setS({ ...s, free_threshold_base: e.target.value })}>
                <option value="total">Chegirmagacha mahsulot summasi</option><option value="after_discount">Chegirmadan keyingi summa</option>
              </select>
            </Field>
          </div>
        </Card>
        <Card title="Komissiya va soliq">
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(s.fees).map(([k, f]) => (
              <Field key={k} label={`${f.label}, %`}>
                <input disabled={ro} className="field" value={pct(f.bp)} onChange={(e) => setS({ ...s, fees: { ...s.fees, [k]: { ...f, bp: toBp(e.target.value) } } })} />
              </Field>
            ))}
            <Field label="Aloqabank 1% qaysi operatsiyaga" hint="Aniqlashtirilguncha — hech biriga">
              <select disabled={ro} className="field" value={s.bank_fee_applies} onChange={(e) => setS({ ...s, bank_fee_applies: e.target.value })}>
                <option value="none">Hech biriga</option><option value="click">Click to‘lovlariga</option><option value="ekom">Pochta EKOM to‘lovlariga</option><option value="all">Barcha to‘lovlarga</option>
              </select>
            </Field>
            <Field label="Soliq, %"><input disabled={ro} className="field" value={pct(s.tax.bp)} onChange={(e) => setS({ ...s, tax: { ...s.tax, bp: toBp(e.target.value) } })} /></Field>
            <Field label="Soliq bazasi" hint="Foyda deb avtomatik qabul qilinmaydi">
              <select disabled={ro} className="field" value={s.tax.base} onChange={(e) => setS({ ...s, tax: { ...s.tax, base: e.target.value } })}>
                <option value="none">Aniqlanmagan (hisoblanmaydi)</option><option value="sales">Mahsulot savdosi (P)</option><option value="sales_delivery">Savdo + dostavka (P + D)</option>
              </select>
            </Field>
            <Field label="UzPost komissiyasi API narxi ichida">
              <select disabled={ro} className="field" value={s.commission_in_api_cost.uzpost ? 1 : 0} onChange={(e) => setS({ ...s, commission_in_api_cost: { ...s.commission_in_api_cost, uzpost: e.target.value === '1' } })}><option value={0}>Yo‘q — alohida ayiriladi</option><option value={1}>Ha — ikki marta ayirilmaydi</option></select>
            </Field>
            <Field label="BTS komissiyasi API narxi ichida">
              <select disabled={ro} className="field" value={s.commission_in_api_cost.bts ? 1 : 0} onChange={(e) => setS({ ...s, commission_in_api_cost: { ...s.commission_in_api_cost, bts: e.target.value === '1' } })}><option value={0}>Yo‘q — alohida ayiriladi</option><option value={1}>Ha — ikki marta ayirilmaydi</option></select>
            </Field>
            <Field label="Yaxlitlash">
              <select disabled={ro} className="field" value={s.rounding} onChange={(e) => setS({ ...s, rounding: e.target.value })}><option value="round">Yaqin butunga</option><option value="floor">Pastga</option><option value="ceil">Yuqoriga</option></select>
            </Field>
          </div>
        </Card>
        <Card title="Buyurtma xarajatlari">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Qadoq (Q), so‘m / buyurtma">{num(s.packaging_cost, (v) => setS({ ...s, packaging_cost: v }))}</Field>
            <Field label="Tezkor haqiqiy xarajati (A), so‘m" hint="0 — kuryer xarajati ish haqida, ikki marta ayirilmaydi">{num(s.tezkor_cost, (v) => setS({ ...s, tezkor_cost: v }))}</Field>
          </div>
        </Card>
        <Card title="Sukut hisoblar" sub="Vazifa’da kiritilgan, qaysi hisobdan ekani ko‘rsatilmagan pul harakatlari uchun">
          <div className="grid gap-3">
            {[['courier', 'Kuryerga berilgan / olingan balans'], ['expense', 'Chiqimlar'], ['salary', 'Maosh avans va to‘lovlari']].map(([k, l]) => (
              <Field key={k} label={l}>
                {ro ? <input className="field" disabled value={s.default_accounts[k] || 'Tekshirish kerak'} /> : <AccountSelect allowEmpty emptyLabel="— Tekshirish kerak ro‘yxatiga —" value={s.default_accounts[k]} onChange={(v) => setS({ ...s, default_accounts: { ...s.default_accounts, [k]: v } })} />}
              </Field>
            ))}
          </div>
        </Card>
      </div>
      <Periods />
    </div>
  );
}
