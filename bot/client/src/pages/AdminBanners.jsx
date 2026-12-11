/* ══════════════════════════════════════════════════════════════
   Banner boshqaruvi.

   Bannerlar do'konning O'Z jadvalida (`bot_banners`) — panelning
   mahsulotlariga aloqasi yo'q. Havolani qo'lda yozish o'rniga
   kategoriya yoki mahsulot tanlanadi, manzilni server yasaydi.

   Kirish `.botenv` dagi ADMIN_TG_IDS ro'yxati bilan beriladi va
   SERVERDA tekshiriladi — bu sahifani yashirish himoya emas.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import Sheet from '../components/Sheet.jsx';
import { onImgError } from '../lib/format.js';

const PLACE_BANNER = 'https://placehold.co/90x50/e2e8f0/94a3b8?text=?';

export default function AdminBanners() {
  const nav = useNavigate();
  const { user, ready, toast } = useShop();

  const [banners, setBanners] = useState(null);
  const [cats, setCats]       = useState([]);
  const [products, setProducts] = useState([]);
  const [editing, setEditing] = useState(null);   // null | 'new' | banner

  useEffect(() => {
    if (ready && (!user || !user.is_admin)) nav('/profil', { replace: true });
  }, [ready, user, nav]);

  async function load() {
    const d = await api.adminBanners();
    setBanners(d?.success ? d.data : []);
  }

  useEffect(() => {
    if (!user?.is_admin) return;
    load();
    api.categories().then((d) => setCats(d?.success ? d.data : []));
    api.products({ limit: 50, sort: 'name' }).then((d) => setProducts(d?.success ? d.data : []));
  }, [user]);

  async function toggle(id) {
    await api.toggleBanner(id);
    load();
  }

  async function remove(b) {
    if (!window.confirm("Bannerni o'chirasizmi?")) return;
    const d = await api.deleteBanner(b.id);
    toast(d?.message || "O'chirildi");
    load();
  }

  if (!user?.is_admin) return null;

  const nextOrder = banners?.length
    ? Math.max(...banners.map((b) => Number(b.sort_order) || 0)) + 1
    : 1;

  return (
    <div className="page" style={{ paddingBottom: 30 }}>
      <TopBar back="/profil" title={(
        <span style={{ display: 'block' }}>
          <span style={{ fontSize: 17, fontWeight: 800, display: 'block' }}>Banner boshqaruvi</span>
          <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
            {banners?.length ?? 0} ta banner
          </span>
        </span>
      )} />

      <div className="section">
        <div className="sec-label"><i className="fa-solid fa-image" /> Bannerlar</div>

        {banners === null && (
          <div style={{ padding: 30, textAlign: 'center', color: 'var(--muted)', fontWeight: 700 }}>
            <i className="fa-solid fa-spinner fa-spin" /> Yuklanmoqda...
          </div>
        )}

        {banners?.length === 0 && (
          <div className="empty-simple">
            <div className="emoji">🖼️</div>
            <p>Hali banner qo'shilmagan</p>
          </div>
        )}

        {banners?.length > 0 && (
          <div className="banner-list">
            {banners.map((b) => (
              <div key={b.id} className={`banner-card${b.is_active ? '' : ' inactive'}`}>
                <img className="banner-thumb" src={b.image_url} alt=""
                  onError={(e) => onImgError(e, PLACE_BANNER)} />
                <div className="banner-info">
                  <p className={`banner-link${b.link ? '' : ' none'}`}>{b.link || "Havola yo'q"}</p>
                  <div className="banner-meta">
                    <span className={`badge-pill ${b.is_active ? 'badge-green' : 'badge-gray'}`}>
                      {b.is_active ? 'Faol' : 'Nofaol'}
                    </span>
                    <span className="badge-pill badge-order"># {b.sort_order}</span>
                  </div>
                </div>
                <div className="banner-actions">
                  <button className="ib ib-edit" onClick={() => setEditing(b)}><i className="fa-solid fa-pen" /></button>
                  <button className="ib ib-toggle" onClick={() => toggle(b.id)}>
                    <i className={`fa-solid fa-${b.is_active ? 'eye-slash' : 'eye'}`} />
                  </button>
                  <button className="ib ib-del" onClick={() => remove(b)}><i className="fa-solid fa-trash" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <button className="fab" onClick={() => setEditing('new')} aria-label="Qo'shish">
        <i className="fa-solid fa-plus" />
      </button>

      {editing && (
        <BannerForm banner={editing === 'new' ? null : editing}
          cats={cats} products={products} nextOrder={nextOrder}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { toast(msg); setEditing(null); load(); }} />
      )}
    </div>
  );
}

/** Havoladan tanlangan turni va qiymatini ajratib olish (tahrirlashda) */
function parseLink(link) {
  if (!link) return { type: 'none', val: '', label: '' };
  const cat = /[?&]cat=([^&]+)/.exec(link);
  if (cat && link.includes('/katalog')) return { type: 'catalog', val: decodeURIComponent(cat[1]), label: decodeURIComponent(cat[1]) };
  const prod = /\/product\/([^/?#]+)/.exec(link);
  if (prod) return { type: 'product', val: decodeURIComponent(prod[1]), label: decodeURIComponent(prod[1]) };
  return { type: 'custom', val: link, label: link };
}

function BannerForm({ banner, cats, products, nextOrder, onClose, onSaved }) {
  const isEdit = Boolean(banner);
  const initial = parseLink(banner?.link);

  const [file, setFile]     = useState(null);
  const [preview, setPreview] = useState(banner?.image_url ?? '');
  const [imageUrl, setImageUrl] = useState(banner?.image_url ?? '');
  const [linkType, setLinkType] = useState(initial.type);
  const [linkVal, setLinkVal]   = useState(initial.val);
  const [linkLabel, setLinkLabel] = useState(initial.label);
  const [order, setOrder]   = useState(banner?.sort_order ?? nextOrder);
  const [active, setActive] = useState(banner ? Boolean(banner.is_active) : true);
  const [q, setQ]           = useState('');
  const [busy, setBusy]     = useState(false);

  function pickFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!file && !imageUrl.trim()) { alert("Rasm yoki URL kerak"); return; }

    const fd = new FormData();
    if (file) fd.append('banner_file', file);
    fd.append('image_url', imageUrl.trim());
    fd.append('link_type', linkType);
    fd.append('link_val', linkType === 'none' ? '' : linkVal);
    fd.append('sort_order', String(order));
    fd.append('is_active', active ? '1' : '0');

    setBusy(true);
    const d = isEdit ? await api.editBanner(banner.id, fd) : await api.addBanner(fd);
    setBusy(false);

    if (!d?.success) { alert(d?.message || 'Xatolik'); return; }
    onSaved(d.message || 'Saqlandi');
  }

  const filtered = products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <Sheet open onClose={onClose}
      title={isEdit ? 'Bannerni tahrirlash' : 'Yangi banner'}
      icon={`fa-solid fa-${isEdit ? 'pen' : 'plus'}`}>
      <div className="sheet-body">
        <div className="form-group">
          <label className="form-label">Rasm yuklash</label>
          <label className="upload-zone">
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={pickFile} />
            <i className="fa-solid fa-cloud-arrow-up" />
            <p><span>Rasm tanlang</span> yoki shu yerga tashlang</p>
            <small>JPG, PNG, WEBP — max 5MB</small>
          </label>
          {preview && <img className="upload-preview" src={preview} alt=""
            onError={(e) => onImgError(e, PLACE_BANNER)} />}
        </div>

        <div className="or-divider">yoki URL kiriting</div>

        <div className="form-group">
          <label className="form-label">Rasm URL</label>
          <input type="url" className="form-input" placeholder="https://..."
            value={imageUrl}
            onChange={(e) => { setImageUrl(e.target.value); setFile(null); setPreview(e.target.value); }} />
        </div>

        <div className="form-group">
          <label className="form-label">Havola</label>
          <div className="link-type-tabs">
            {[
              ['catalog', 'fa-table-cells-large', 'Katalog'],
              ['product', 'fa-box',  'Mahsulot'],
              ['none',    'fa-ban',  "Yo'q"],
            ].map(([t, icon, label]) => (
              <button key={t} type="button" className={`lt-btn${linkType === t ? ' active' : ''}`}
                onClick={() => { setLinkType(t); setLinkVal(''); setLinkLabel(''); }}>
                <i className={`fa-solid ${icon}`} /> {label}
              </button>
            ))}
          </div>

          {linkVal && linkType !== 'none' && (
            <div className="link-chosen">
              <i className="fa-solid fa-link" />
              <span>{linkLabel || linkVal}</span>
              <button type="button" className="clr-btn" onClick={() => { setLinkVal(''); setLinkLabel(''); }}>
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
          )}

          {linkType === 'catalog' && (
            <div className="pick-list">
              {cats.map((c) => (
                <button key={c.slug} type="button"
                  className={`pick-card${linkVal === c.slug ? ' active' : ''}`}
                  onClick={() => { setLinkVal(c.slug); setLinkLabel(c.name); }}>
                  <div className="pick-icon">
                    <i className={`fa-solid ${c.icon || 'fa-tag'}`} style={{ color: c.color || '#2563eb' }} />
                  </div>
                  <div className="pick-info"><p className="pick-name">{c.name}</p></div>
                  <i className="fa-solid fa-chevron-right" style={{ color: 'var(--muted)', fontSize: 12 }} />
                </button>
              ))}
            </div>
          )}

          {linkType === 'product' && (
            <>
              <input type="text" className="form-input" placeholder="Mahsulot qidiring..."
                value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
              <div className="pick-list">
                {filtered.map((p) => (
                  <button key={p.id} type="button"
                    className={`pick-card${linkVal === p.id ? ' active' : ''}`}
                    onClick={() => { setLinkVal(p.id); setLinkLabel(p.name); }}>
                    <img src={p.thumb} alt="" onError={(e) => onImgError(e, PLACE_BANNER)} />
                    <div className="pick-info">
                      <p className="pick-name">{p.name}</p>
                      <p className="pick-price">{p.price_fmt}</p>
                    </div>
                    <i className={`fa-${linkVal === p.id ? 'solid fa-circle-check' : 'regular fa-circle'}`}
                      style={{ color: linkVal === p.id ? 'var(--blue)' : 'var(--border)', fontSize: 16, flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Tartib raqami</label>
          <input type="number" className="form-input" min={1}
            value={order} onChange={(e) => setOrder(e.target.value)} />
        </div>

        {isEdit && (
          <div className="form-group">
            <label className="form-label">Holati</label>
            <div className="link-type-tabs">
              <button type="button" className={`lt-btn${active ? ' active' : ''}`} onClick={() => setActive(true)}>
                <i className="fa-solid fa-eye" /> Faol
              </button>
              <button type="button" className={`lt-btn${active ? '' : ' active'}`} onClick={() => setActive(false)}>
                <i className="fa-solid fa-eye-slash" /> Nofaol
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button className="btn btn-gray" onClick={onClose}>Bekor</button>
          <button className="btn btn-blue btn-full" onClick={submit} disabled={busy}>
            <i className={`fa-solid fa-${busy ? 'spinner fa-spin' : (isEdit ? 'check' : 'plus')}`} />
            {busy ? ' Saqlanmoqda...' : (isEdit ? ' Saqlash' : " Qo'shish")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
