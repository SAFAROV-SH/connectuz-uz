import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Tag, SlidersHorizontal, Receipt, DollarSign, Coins, ArrowDown, Percent,
  Smartphone, Globe, Truck, Package, Wallet, TrendingUp, CheckCircle2, BarChart3, Pencil,
} from 'lucide-react';
import { Card, CardHead, Field, Input, Badge } from '../components/ui/index.jsx';
import { useSettings } from '../hooks/useSettings.jsx';
import { computePrice, PROFIT_TIERS } from '../lib/pricing.js';
import { sum, usd, pct, num } from '../lib/format.js';

// Foizli xarajatlar tan narxdan olinadi, `so'm` birligidagilar esa har bir
// sotuvga qat'iy qo'shiladi (pricing.js dagi hisob bilan bir xil tartibda).
const FEES = [
  { key: 'soliq',      name: 'Soliq',       icon: Percent,    tone: 'p',    unit: '%',    step: '0.1', max: 100 },
  { key: 'click',      name: 'Click',       icon: Smartphone, tone: 'info', unit: '%',    step: '0.1', max: 100 },
  { key: 'pochtaEcom', name: 'Pochta e-com', icon: Globe,     tone: 'warn', unit: '%',    step: '0.1', max: 100 },
  { key: 'pochta',     name: 'Pochta',      icon: Truck,      tone: 'gold', unit: "so'm", step: '500' },
  { key: 'qadoq',      name: 'Qadoq',       icon: Package,    tone: 'bad',  unit: "so'm", step: '500' },
];

// Sozlamalardan kalkulyatorga ko'chiriladigan maydonlar (usdRate bundan tashqari).
const FEE_KEYS = FEES.map((f) => f.key);
const pickFees = (s) => Object.fromEntries(FEE_KEYS.map((k) => [k, s[k]]));

const TIER_LABEL = ["50 000 so'mgacha", "150 000 so'mgacha", "500 000 so'mgacha", "1 000 000 so'mgacha", 'undan yuqori'];

export default function CalculatorPage() {
  const { settings, offline } = useSettings();
  const rate = Number(settings.usdRate) || 0;

  const [mode, setMode] = useState('usd');
  const [usdInput, setUsdInput] = useState('10');
  const [somInput, setSomInput] = useState('100000');
  const [fees, setFees] = useState(() => pickFees(settings));

  // Sozlamalar serverdan kelgach komissiyalar sukutdagi qiymatlarga tushadi.
  // `updatedAt` o'zgarganda ham qayta qo'llanadi — sozlamalarni saqlagandan
  // keyin kalkulyator yangi qiymatlar bilan boshlansin.
  useEffect(() => {
    setFees(pickFees(settings));
  }, [settings]);

  const tan = mode === 'usd' ? (parseFloat(usdInput) || 0) * rate : parseFloat(somInput) || 0;
  const r = useMemo(() => computePrice({ tan, ...fees }), [tan, fees]);

  const setFee = (key) => (e) => setFees((f) => ({ ...f, [key]: e.target.value }));
  const activeTier = PROFIT_TIERS.findIndex((t) => r.asos > 0 && r.asos <= t.upTo);

  return (
    <div className="workspace-narrow">
      {offline && (
        <div style={{ marginBottom: 'var(--s4)' }}>
          <Badge tone="warn">Kurs serverdan olinmadi — sukutdagi {num(rate)} so'm ishlatilyapti</Badge>
        </div>
      )}

      {/* Kurs qatori */}
      <Card style={{ marginBottom: 'var(--s5)' }}>
        <div className="card-head rate-head" style={{ borderBottom: 'none' }}>
          <span className="tile tile-gold"><DollarSign size={17} strokeWidth={2.4} /></span>
          <div className="card-head-txt">
            <div className="card-sub">Hisobda ishlatilayotgan kurs</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, letterSpacing: '-.02em' }}>
              1 USD = {sum(rate)}
            </div>
          </div>
          <Link to="/sozlamalar" className="btn btn-default btn-sm">
            <Pencil size={13} /> O'zgartirish
          </Link>
        </div>
      </Card>

      <div className="calc-grid">
        {/* ── Tan narx ── */}
        <Card className="calc-cost">
          <CardHead icon={<Tag size={17} />} tone="p" title="Tan narx"
                    sub="Mahsulot sizga necha turadi" />
          <div className="card-body stack gap-4">
            <div className="segment">
              <button className={`${mode === 'usd' ? 'on gold' : ''}`} onClick={() => setMode('usd')}>
                <DollarSign size={14} /> USD dollar
              </button>
              <button className={`${mode === 'som' ? 'on brand' : ''}`} onClick={() => setMode('som')}>
                <Coins size={14} /> UZS so'm
              </button>
            </div>

            {mode === 'usd' ? (
              <>
                <Field label={<><DollarSign size={11} /> Dollar miqdori</>}>
                  <Input size="xl" type="number" min="0" step="0.01" placeholder="0.00"
                         value={usdInput} onChange={(e) => setUsdInput(e.target.value)} unit="USD" />
                </Field>
                <div className="convert-box">
                  <span className="convert-k"><ArrowDown size={13} /> Kurs bo'yicha so'mda</span>
                  <span className="convert-v">{sum(tan)}</span>
                </div>
              </>
            ) : (
              <Field label={<><Coins size={11} /> So'm miqdori</>}>
                <Input size="xl" type="number" min="0" step="1000" placeholder="0"
                       value={somInput} onChange={(e) => setSomInput(e.target.value)} unit="UZS" />
              </Field>
            )}
          </div>
        </Card>

        {/* ── Komissiyalar ── */}
        <Card className="calc-fees-card">
          <CardHead icon={<SlidersHorizontal size={17} />} tone="info" title="Komissiyalar"
                    sub="Har sotuvdan ushlanadigan xarajat" />
          <div className="card-body">
            <div className="calc-fees">
              {FEES.map(({ key, name, icon: Icon, tone, unit, step, max }) => (
                <div className="fee" key={key}>
                  <div className="fee-top">
                    <span className={`tile tile-${tone} sm`}><Icon size={13} /></span>
                    <span className="fee-name">{name}</span>
                  </div>
                  <Input type="number" min="0" max={max} step={step}
                         value={fees[key]} onChange={setFee(key)} unit={unit} />
                </div>
              ))}
            </div>

            <div className="stack gap-2" style={{ marginTop: 'var(--s5)' }}>
              <span className="field-label">Minimal foyda pog'onasi</span>
              <div className="tier-list">
                {PROFIT_TIERS.map((t, i) => (
                  <div key={i} className={`tier ${i === activeTier ? 'on' : ''}`}>
                    <span>{TIER_LABEL[i]}</span>
                    <span className="tier-v">{Math.round(t.rate * 100)}%{t.min ? ' · min 10 000' : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* ── Natija ── */}
        <Card className="calc-receipt">
          <CardHead icon={<Receipt size={17} />} tone="p" title="Natija hisobi"
                    sub="Xarajatlar va minimal sotish narxi" />

          <div className="receipt-rows">
            <Line icon={<Percent size={12} />}    tone="p"    label={`Soliq (${fees.soliq || 0}%)`} value={sum(r.soliq)} />
            <Line icon={<Smartphone size={12} />} tone="info" label={`Click (${fees.click || 0}%)`} value={sum(r.click)} />
            <Line icon={<Globe size={12} />}      tone="warn" label={`Pochta e-com (${fees.pochtaEcom || 0}%)`} value={sum(r.pochtaEcom)} />
            <Line icon={<Truck size={12} />}      tone="gold" label="Pochta harajati" value={sum(r.pochta)} />
            <Line icon={<Package size={12} />}    tone="bad"  label="Qadoqlash" value={sum(r.qadoq)} />

            <div className="receipt-row profit">
              <span className="receipt-k">
                <span className="tile tile-ok sm" style={{ background: 'var(--surface)' }}><Wallet size={12} /></span>
                Sof foyda ({r.foydaFoiz}%)
              </span>
              <span className="receipt-v">{sum(r.foyda)}</span>
            </div>
          </div>

          <div className="total-block">
            <div className="total-row">
              <span className="total-k">
                <span className="tile tile-bad sm"><TrendingUp size={13} /></span>
                Jami xarajatlar
              </span>
              <span className="total-cost">{sum(r.xarajat)}</span>
            </div>

            <div className="total-sep" />

            <div className="total-row" style={{ alignItems: 'flex-start' }}>
              <span className="total-k" style={{ paddingTop: 4 }}>
                <span className="tile tile-ok sm"><CheckCircle2 size={13} /></span>
                Minimal sotish narxi
              </span>
              <div style={{ textAlign: 'right' }}>
                <div className="total-final">{sum(r.umumiy)}</div>
                {rate > 0 && r.umumiy > 0 && <div className="total-usd">≈ {usd(r.umumiy / rate)}</div>}
              </div>
            </div>

            <div className="total-foot">
              <span className="total-hint">(tan narx + xarajat) + minimal foyda</span>
              <Badge tone="p"><BarChart3 size={12} />{pct(r.ustamaPct)} ustama</Badge>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Line({ icon, tone, label, value }) {
  return (
    <div className="receipt-row">
      <span className="receipt-k"><span className={`tile tile-${tone} sm`}>{icon}</span>{label}</span>
      <span className="receipt-v">{value}</span>
    </div>
  );
}
