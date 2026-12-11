import { useEffect, useState } from 'react';
import {
  DollarSign, SlidersHorizontal, Activity, Database, Save, RotateCcw, RefreshCw,
  Percent, Smartphone, Globe, Truck, Package, Server, MonitorSmartphone, Bot, Coins,
  ShieldCheck, CheckCircle2, AlertTriangle, Trash2, Palette,
} from 'lucide-react';
import { Card, CardHead, Button, Field, Input, Notice, Spinner } from '../components/ui/index.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useSettings } from '../hooks/useSettings.jsx';
import { clearCache } from '../lib/api.js';
import { num, sum, uptime, dateTime } from '../lib/format.js';

const FEE_FIELDS = [
  { key: 'soliq',      label: 'Soliq',        icon: Percent,    unit: '%',    step: '0.1', max: 100 },
  { key: 'click',      label: 'Click',        icon: Smartphone, unit: '%',    step: '0.1', max: 100 },
  { key: 'pochtaEcom', label: 'Pochta e-com', icon: Globe,      unit: '%',    step: '0.1', max: 100 },
  { key: 'pochta',     label: 'Pochta',       icon: Truck,      unit: "so'm", step: '500' },
  { key: 'qadoq',      label: 'Qadoq',        icon: Package,    unit: "so'm", step: '500' },
];

const KEYS = ['usdRate', ...FEE_FIELDS.map((f) => f.key)];

export default function SettingsPage({ health, onRefreshHealth }) {
  const { settings, save, reset } = useSettings();
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(null);           // 'save' | 'reset' | 'cache'
  const [msg, setMsg] = useState(null);             // {tone, text}

  // Serverdan yangi qiymat kelganda forma unga tenglashadi
  useEffect(() => { setForm(settings); }, [settings]);

  const dirty = KEYS.some((k) => String(form[k] ?? '') !== String(settings[k] ?? ''));
  const blank = KEYS.filter((k) => form[k] === '' || form[k] == null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const run = async (kind, fn, okText) => {
    setBusy(kind); setMsg(null);
    try {
      await fn();
      setMsg({ tone: 'ok', text: okText });
    } catch (e) {
      setMsg({ tone: 'bad', text: e.message });
    } finally { setBusy(null); }
  };

  const onSave = () => {
    if (blank.length) return setMsg({ tone: 'bad', text: `Bo'sh maydon: ${blank.join(', ')}` });
    run('save', () => save(Object.fromEntries(KEYS.map((k) => [k, form[k]]))),
        'Saqlandi — kurs va komissiyalar butun tizimda yangilandi');
  };

  const onReset = () => {
    if (!confirm('Sozlamalar sukutdagi qiymatlarga qaytariladi. Davom etamizmi?')) return;
    run('reset', reset, 'Sukutdagi qiymatlar tiklandi');
  };

  const onClearCache = () => run('cache', async () => {
    await clearCache();
    onRefreshHealth();
  }, 'Kesh tozalandi — keyingi qidiruv jonli ketadi');

  return (
    <div className="settings-stack">
      {/* ── Ko'rinish ── */}
      <Card>
        <CardHead icon={<Palette size={17} />} tone="p" title="Ko'rinish"
                  sub="Kun yoki tun rejimi. «Tizim» — qurilma sozlamasiga ergashadi"
                  action={<ThemeToggle />} />
      </Card>

      {/* ── Dollar kursi ── */}
      <Card>
        <CardHead icon={<DollarSign size={17} />} tone="gold" title="Dollar kursi"
                  sub="Kalkulyatorda USD → so'm hisobida ishlatiladi"
                  action={<span style={{ fontFamily: 'var(--font-display)', fontSize: 17,
                                         fontWeight: 700, color: 'var(--gold)' }}>{sum(settings.usdRate)}</span>} />
        <div className="card-body stack gap-3">
          <Field label="1 USD necha so'm"
                 hint={settings.updatedAt
                   ? `Oxirgi o'zgarish: ${dateTime(settings.updatedAt)}`
                   : "Hali o'zgartirilmagan — sukutdagi qiymat"}>
            <Input size="xl" type="number" min="1" max="10000000" step="0.01" placeholder="12140"
                   value={form.usdRate ?? ''} onChange={set('usdRate')} unit="so'm" />
          </Field>
        </div>
      </Card>

      {/* ── Komissiyalar ── */}
      <Card>
        <CardHead icon={<SlidersHorizontal size={17} />} tone="info" title="Sukutdagi xarajatlar"
                  sub="Kalkulyator ochilganda shu qiymatlar bilan boshlanadi — foizlar tan narxdan, so'mlar har sotuvga qo'shiladi" />
        <div className="card-body">
          <div className="fee-quad">
            {FEE_FIELDS.map(({ key, label, icon: Icon, unit, step, max }) => (
              <Field key={key} label={<><Icon size={11} /> {label}</>}>
                <Input type="number" min="0" max={max} step={step}
                       value={form[key] ?? ''} onChange={set(key)} unit={unit} />
              </Field>
            ))}
          </div>
        </div>
      </Card>

      {/* ── Saqlash paneli ── */}
      <div className="save-bar">
        <div className="grow">
          {msg ? (
            <span className="row gap-2" style={{ fontSize: 13.5, fontWeight: 550,
              color: msg.tone === 'ok' ? 'var(--ok)' : 'var(--bad)' }}>
              {msg.tone === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              {msg.text}
            </span>
          ) : (
            <span className="mut" style={{ fontSize: 13 }}>
              {dirty ? "O'zgarishlar saqlanmagan" : 'Barcha o‘zgarishlar saqlangan'}
            </span>
          )}
        </div>
        <div className="row gap-2">
          <Button variant="default" onClick={onReset} disabled={!!busy}
                  icon={busy === 'reset' ? <Spinner className="sm" /> : <RotateCcw size={15} />}>
            Sukutga qaytarish
          </Button>
          <Button variant="primary" onClick={onSave} disabled={!!busy || !dirty}
                  icon={busy === 'save' ? <Spinner className="sm on-dark" /> : <Save size={15} />}>
            Saqlash
          </Button>
        </div>
      </div>

      {/* ── Xizmat holati ── */}
      <Card>
        <CardHead icon={<Activity size={17} />} tone="p" title="Xizmat holati"
                  sub="Brauzer, kesh va AI filtrining joriy holati"
                  action={<Button variant="default" size="sm" onClick={onRefreshHealth}
                                  icon={<RefreshCw size={13} />}>Yangilash</Button>} />
        <div className="card-body">
          <HealthGrid health={health} />
        </div>
      </Card>

      {/* ── Kesh ── */}
      <Card>
        <CardHead icon={<Database size={17} />} tone="bad" title="Kesh"
                  sub="Narxlar 15 daqiqa keshda turadi — tozalasangiz keyingi qidiruv jonli ketadi"
                  action={<Button variant="danger" size="sm" onClick={onClearCache} disabled={!!busy}
                                  icon={busy === 'cache' ? <Spinner className="sm" /> : <Trash2 size={13} />}>
                            Keshni tozalash
                          </Button>} />
      </Card>
    </div>
  );
}

function HealthGrid({ health }) {
  if (!health) return <div className="row gap-2 mut"><Spinner /> yuklanmoqda…</div>;
  if (health.error) {
    return <Notice tone="bad" icon={<AlertTriangle size={16} />}>Holatni olib bo'lmadi: {health.error}</Notice>;
  }

  const ai = health.ai || {};
  // AI uchta holatda bo'ladi: o'chirilgan · ishlayapti · vaqtincha yiqilgan.
  // Oxirgisi eng muhimi — filtr jim ishlamay qolganini shu yerda ko'rsatamiz.
  const aiState = !ai.enabled ? { v: "o'chirilgan", cls: 'warn', n: 'AI_FILTER=false' }
    : ai.ready ? { v: 'ishlayapti', cls: 'ok', n: `model: ${ai.lastModel || ai.active || '—'}` }
    : { v: 'ishlamayapti', cls: 'bad', n: (ai.lastError || '').slice(0, 60) };

  const total = (health.cache?.hits || 0) + (health.cache?.misses || 0);
  const hitRate = total ? Math.round((health.cache.hits / total) * 100) : 0;
  const tokens = (ai.tokens?.prompt || 0) + (ai.tokens?.completion || 0);

  const items = [
    { icon: Server, k: 'Ishlash vaqti', v: uptime(health.uptimeSec), n: `xotira: ${health.memoryMb} MB` },
    { icon: MonitorSmartphone, k: 'Brauzer', v: health.browser?.connected ? 'ochiq' : 'yopiq',
      cls: health.browser?.connected ? 'ok' : '',
      n: health.browser?.connected
        ? `kontekst: ${(health.browser.contexts || []).join(', ') || '—'}`
        : 'birinchi qidiruvda ochiladi' },
    { icon: Bot, k: 'AI filtr', v: aiState.v, cls: aiState.cls, n: aiState.n },
    { icon: Database, k: 'Kesh', v: `${health.cache?.size ?? 0} ta`,
      n: `mos kelish: ${hitRate}% (${health.cache?.hits ?? 0}/${total})` },
    { icon: Coins, k: 'AI tokenlari', v: num(tokens), n: `${ai.calls || 0} chaqiruv · ${ai.errors || 0} xato` },
    { icon: ShieldCheck, k: 'Captcha cookie', v: (health.browser?.savedState || []).join(', ') || "yo'q",
      n: 'saqlangan — captcha qayta o‘tilmaydi' },
  ];

  return (
    <div className="health-grid">
      {items.map(({ icon: Icon, k, v, n, cls }) => (
        <div className="health-item" key={k}>
          <div className="health-k"><Icon size={12} /> {k}</div>
          <div className={`health-v ${cls || ''}`}>{v}</div>
          {n && <div className="health-n" title={n}>{n}</div>}
        </div>
      ))}
    </div>
  );
}
