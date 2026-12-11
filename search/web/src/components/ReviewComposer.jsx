/**
 * Yangi sharh yozish.
 *
 * Bu paneldagi YAGONA joy, u do'kon bazasiga YOZADI. Shu sabab forma
 * boshqacha qurilgan:
 *
 *  • Mahsulot va mijoz QO'LDA yozilmaydi — ro'yxatdan tanlanadi. Sharh
 *    hujjatida muallif ismi yo'q, faqat `user_id` havolasi bor: ism va
 *    rasm har safar `users` dan olinadi. Ya'ni "muallifni belgilash" =
 *    mavjud mijoz hisobini tanlash.
 *
 *  • O'ngda JONLI KO'RINISH turadi va u ro'yxatdagi karta bilan AYNAN
 *    bitta komponent (`ReviewCard`). Yuborishdan oldin nima chiqishini
 *    ko'rish mumkin — taxmin qilish shart emas.
 *
 *  • Sharh QAYTARIB OLINMAYDI. Yozuv eshigi faqat `insertOne` ga ochiq
 *    (o'chirish ham, tahrirlash ham qulfda), shuning uchun tugma ostida
 *    shu ochiq aytilgan.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, Image as ImageIcon, Trash2, Send, Eye, UserPlus, Phone,
  AlertTriangle, Loader2, Check, Info,
} from 'lucide-react';
import { Button, Field, Badge, Notice, Spinner } from './ui/index.jsx';
import { StarPicker } from './Stars.jsx';
import ReviewCard, { Avatar, Thumb } from './ReviewCard.jsx';
import { findProducts, findUsers, createReview, createCustomer } from '../lib/api.js';

const MAX_CHARS = 2000;
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/* ══ Qidiruvli tanlagich ═══════════════════════════════════════════
   851 ta mahsulot va 626 ta mijozni brauzerga tashib yurish o'rniga
   yozilgan matn serverga yuboriladi va 20 tagacha natija qaytadi. */
function Picker({ label, hint, placeholder, value, onPick, onClear, search, renderRow, renderChosen, footer }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const boxRef = useRef(null);

  // Har harfda so'rov ketmasin
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setBusy(true);
    const t = setTimeout(() => {
      search(q)
        .then((list) => { if (alive) { setItems(list); setErr(null); } })
        .catch((e) => { if (alive) setErr(e.message); })
        .finally(() => { if (alive) setBusy(false); });
    }, q ? 280 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open, search]);

  // Tashqariga bosilganda yopiladi
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (value) {
    return (
      <Field label={label}>
        <div className="pick-chosen">
          {renderChosen(value)}
          <button type="button" className="pick-clear" onClick={onClear} aria-label="Bekor qilish">
            <X size={15} />
          </button>
        </div>
      </Field>
    );
  }

  return (
    <Field label={label} hint={hint}>
      <div className="pick" ref={boxRef}>
        <div className="input-shell">
          <span className="lead"><Search size={15} /></span>
          <input
            value={q} placeholder={placeholder}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); e.stopPropagation(); } }}
          />
          {busy && <Spinner className="sm" />}
        </div>

        {open && (
          <div className="pick-drop">
            {err ? (
              <div className="pick-msg bad"><AlertTriangle size={14} /> {err}</div>
            ) : busy && !items.length ? (
              <div className="pick-msg"><Spinner className="sm" /> qidirilmoqda…</div>
            ) : !items.length ? (
              <div className="pick-msg">Hech narsa topilmadi</div>
            ) : (
              items.map((it) => (
                <button
                  key={it.id} type="button" className="pick-row"
                  onClick={() => { onPick(it); setOpen(false); setQ(''); }}
                >
                  {renderRow(it)}
                </button>
              ))
            )}
            {/* Ro'yxat oxiridagi amal: "topilmadi" holatida ham ko'rinishi
                kerak, chunki aynan o'shanda yangi mijoz qo'shiladi. */}
            {footer && <div className="pick-foot">{footer(q)}</div>}
          </div>
        )}
      </div>
    </Field>
  );
}

/* ══ Yangi mijoz ══════════════════════════════════════════════════
   Sharh muallifi bazada bo'lishi SHART — sharhda faqat `user_id` havolasi
   bor. Telefon yoki Telegram orqali xarid qilgan mijozning ilovada hisobi
   bo'lmasligi mumkin, shuning uchun uni shu yerda qo'shish mumkin.

   Raqam band bo'lsa yangi yozuv YARATILMAYDI — server mavjud mijozni
   qaytaradi va uni tanlash taklif qilinadi. Bazada `phoneNumber` unique,
   ya'ni bu qoida kodda ham, bazada ham turadi. */
function NewCustomer({ initialName = '', onDone, onCancel }) {
  // Qidiruvga yozilgan matn ko'pincha ismning o'zi — uni tashlab yubormaymiz
  const [firstName, setFirstName] = useState(/^\+?\d/.test(initialName) ? '' : initialName);
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState(/^\+?\d/.test(initialName) ? initialName : '');
  const [photo, setPhoto] = useState(null);
  const [err, setErr] = useState(null);
  const [exists, setExists] = useState(null);      // band raqamdagi mavjud mijoz
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const pick = (file) => {
    setErr(null);
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return setErr("Faqat JPG, PNG, WEBP yoki GIF");
    if (file.size > MAX_IMAGE) return setErr(`Rasm juda katta: ${(file.size / 1048576).toFixed(1)} MB`);
    const reader = new FileReader();
    reader.onload = () => setPhoto({ dataUrl: String(reader.result), name: file.name, size: file.size });
    reader.onerror = () => setErr("Rasmni o'qib bo'lmadi");
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setBusy(true); setErr(null); setExists(null);
    try {
      onDone(await createCustomer({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        photo: photo?.dataUrl || null,
      }));
    } catch (e) {
      if (e.code === 'exists' && e.user) setExists(e.user);
      else setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const ready = firstName.trim() && phone.trim() && !busy;

  return (
    <Field label="Yangi mijoz">
      <div className="newuser">
        <div className="newuser-top">
          {/* Rasm — chapda, katta doira: mijoz kartasida u shunday ko'rinadi */}
          <button type="button" className="newuser-photo" onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
                  title="Rasm tanlash">
            {photo
              ? <img src={photo.dataUrl} alt="" />
              : <span className="newuser-photo-ph"><ImageIcon size={17} /><span>rasm</span></span>}
          </button>
          <input ref={fileRef} type="file" className="sr-only" accept={IMAGE_TYPES.join(',')}
                 onChange={(e) => pick(e.target.files?.[0])} />

          <div className="newuser-fields">
            <div className="newuser-row">
              <div className="input-shell">
                <input value={firstName} placeholder="Ism *" autoFocus
                       onChange={(e) => setFirstName(e.target.value)} maxLength={60} />
              </div>
              <div className="input-shell">
                <input value={lastName} placeholder="Familiya"
                       onChange={(e) => setLastName(e.target.value)} maxLength={60} />
              </div>
            </div>
            <div className="input-shell">
              <span className="lead"><Phone size={14} /></span>
              <input value={phone} placeholder="+998 90 123 45 67" inputMode="tel"
                     onChange={(e) => setPhone(e.target.value)} maxLength={20} />
            </div>
          </div>
        </div>

        {photo && (
          <button type="button" className="newuser-drop-photo" onClick={() => {
            setPhoto(null); if (fileRef.current) fileRef.current.value = '';
          }}>
            <Trash2 size={12} /> rasmni olib tashlash
          </button>
        )}

        {exists ? (
          <Notice tone="warn" icon={<AlertTriangle size={15} />} action={
            <Button size="sm" variant="primary" onClick={() => onDone(exists)}>Shuni tanlash</Button>
          }>
            Bu raqam <b>{exists.name}</b> ga tegishli. Yangi yozuv yaratilmadi.
          </Notice>
        ) : err ? (
          <Notice tone="bad" icon={<AlertTriangle size={15} />}>{err}</Notice>
        ) : (
          <span className="field-hint">
            Yozuv <b>parolsiz</b> va seanssiz qo'shiladi — bu hisobga kirib bo'lmaydi.
            Raqam band bo'lsa mavjud mijoz taklif qilinadi.
          </span>
        )}

        <div className="row gap-2 newuser-actions">
          <Button size="sm" onClick={onCancel} disabled={busy}>Bekor</Button>
          <Button size="sm" variant="primary" onClick={save} disabled={!ready}
                  icon={busy ? <Loader2 size={14} className="spin" /> : <UserPlus size={14} />}>
            {busy ? 'Qo\'shilmoqda…' : "Qo'shish"}
          </Button>
        </div>
      </div>
    </Field>
  );
}

/* ══ Forma ════════════════════════════════════════════════════════ */
export default function ReviewComposer({ onClose, onCreated }) {
  const [product, setProduct] = useState(null);
  const [user, setUser] = useState(null);
  const [rating, setRating] = useState(0);
  const [content, setContent] = useState('');
  const [photo, setPhoto] = useState(null);      // {dataUrl, name, size}
  const [err, setErr] = useState(null);
  const [dup, setDup] = useState(null);          // takroriy sharh ogohlantirishi
  const [busy, setBusy] = useState(false);
  // Muallif topilmasa — shu yerda yangi mijoz qo'shiladi. `userQuery`
  // qidiruvga yozilgan matn: uni formaga o'tkazamiz, qayta yozilmasin.
  const [newUser, setNewUser] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const fileRef = useRef(null);
  const closeRef = useRef(null);

  // Esc bilan yopish + orqa fon aylanmasin
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);

  // Mahsulot yoki mijoz o'zgarsa, eski takroriylik ogohlantirishi
  // ma'nosini yo'qotadi — u boshqa juftlik haqida edi.
  useEffect(() => { setDup(null); }, [product, user]);

  const pickFile = useCallback((file) => {
    setErr(null);
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      return setErr('Faqat JPG, PNG, WEBP yoki GIF rasm qo\'shish mumkin');
    }
    if (file.size > MAX_IMAGE) {
      return setErr(`Rasm juda katta: ${(file.size / 1048576).toFixed(1)} MB — ruxsat 5 MB`);
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto({ dataUrl: String(reader.result), name: file.name, size: file.size });
    reader.onerror = () => setErr('Rasmni o\'qib bo\'lmadi');
    reader.readAsDataURL(file);
  }, []);

  const ready = product && user && rating > 0 && content.trim().length > 0 && !busy;

  const submit = async (force = false) => {
    if (!ready && !force) return;
    setBusy(true); setErr(null);
    try {
      const review = await createReview({
        productId: product.id,
        userId: user.id,
        rating,
        content: content.trim(),
        photo: photo?.dataUrl || null,
        force,
      });
      onCreated(review);
    } catch (e) {
      // 409 — to'siq emas, tasdiqlash so'rovi
      if (e.code === 'duplicate') setDup(e.message);
      else setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  // Jonli ko'rinish uchun ro'yxatdagi qator bilan BIR XIL tuzilish
  const previewRow = {
    _id: 'preview',
    rating,
    content: content.trim() || 'Sharh matni shu yerda ko\'rinadi…',
    photo: photo?.dataUrl || null,
    verified: true,
    viaPanel: true,
    createdAt: new Date().toISOString(),
    reply: null, repliedAt: null, repliedBy: null,
    user: {
      id: user?.id || '', name: user?.name || 'Mijoz tanlanmagan',
      photo: user?.photo || null, phone: user?.phone || null, missing: false,
    },
    product: {
      id: product?.id || '', title: product?.title || 'Mahsulot tanlanmagan',
      image: product?.image || null,
      storeRating: product?.rating ?? null, storeCount: product?.reviews ?? null,
      missing: false,
    },
  };

  return createPortal((
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal rv-composer" role="dialog" aria-modal="true" aria-label="Yangi sharh">
        <header className="modal-head">
          <span className="tile tile-p"><Send size={17} /></span>
          <div className="modal-head-txt">
            <div className="modal-title">Yangi sharh</div>
            <div className="modal-sub">Do'kon bazasiga yoziladi va saytda darhol ko'rinadi</div>
          </div>
          <button ref={closeRef} className="btn btn-default btn-icon" onClick={onClose}
                  disabled={busy} aria-label="Yopish">
            <X size={16} />
          </button>
        </header>

        <div className="modal-body rv-composer-body">
          {/* ── Chap ustun: forma ── */}
          <div className="rv-form">
            <Picker
              label="Mahsulot"
              placeholder="Mahsulot nomini yozing…"
              hint="Sharh shu mahsulot sahifasida chiqadi"
              value={product}
              onPick={setProduct}
              onClear={() => setProduct(null)}
              search={findProducts}
              renderRow={(p) => (
                <>
                  <Thumb src={p.image} alt={p.title} />
                  <span className="pick-txt">
                    <span className="pick-title">{p.title}</span>
                    <span className="pick-sub">
                      {p.rating != null ? `${Number(p.rating).toFixed(1)}★ · ${p.reviews ?? 0} sharh` : 'sharhsiz'}
                      {!p.active && ' · nofaol'}
                    </span>
                  </span>
                </>
              )}
              renderChosen={(p) => (
                <>
                  <Thumb src={p.image} alt={p.title} />
                  <span className="pick-txt">
                    <span className="pick-title">{p.title}</span>
                    <span className="pick-sub">Mahsulot tanlandi</span>
                  </span>
                </>
              )}
            />

            {newUser ? (
              <NewCustomer
                initialName={userQuery}
                onCancel={() => setNewUser(false)}
                onDone={(u) => { setUser(u); setNewUser(false); }}
              />
            ) : (
            <Picker
              label="Muallif"
              placeholder="Ism yoki telefon raqami…"
              hint="Ism va rasm shu yozuvdan olinadi — sharhda alohida saqlanmaydi"
              value={user}
              onPick={setUser}
              onClear={() => setUser(null)}
              search={findUsers}
              footer={(q) => (
                <button type="button" className="pick-add" onMouseDown={(e) => {
                  // `mousedown`, `click` emas: tashqariga bosish hodisasi
                  // ro'yxatni yopib, `click` ga yetib bormasdi.
                  e.preventDefault(); setUserQuery(q); setNewUser(true);
                }}>
                  <UserPlus size={15} />
                  <span>Yangi mijoz qo'shish{q ? ` — «${q.slice(0, 22)}»` : ''}</span>
                </button>
              )}
              renderRow={(u) => (
                <>
                  <Avatar name={u.name} photo={u.photo} size={32} />
                  <span className="pick-txt">
                    <span className="pick-title">{u.name}</span>
                    <span className="pick-sub">{u.phone || '—'}{u.role === 'admin' ? ' · admin' : ''}</span>
                  </span>
                  {u.photo && <Badge tone="mut">rasmli</Badge>}
                </>
              )}
              renderChosen={(u) => (
                <>
                  <Avatar name={u.name} photo={u.photo} size={32} />
                  <span className="pick-txt">
                    <span className="pick-title">{u.name}</span>
                    <span className="pick-sub">{u.phone || 'Muallif tanlandi'}</span>
                  </span>
                  {u.created && <Badge tone="ok">yangi qo'shildi</Badge>}
                </>
              )}
            />
            )}

            <Field label="Baho">
              <StarPicker value={rating} onChange={setRating} />
            </Field>

            <Field
              label="Sharh matni"
              hint={`${content.length} / ${MAX_CHARS} belgi`}
            >
              <textarea
                className="rv-textarea"
                rows={5}
                maxLength={MAX_CHARS}
                value={content}
                placeholder="Mijoz nima degan?"
                onChange={(e) => setContent(e.target.value)}
              />
            </Field>

            <Field label="Rasm" hint="Ixtiyoriy · JPG, PNG, WEBP yoki GIF · 5 MB gacha">
              {photo ? (
                <div className="rv-file">
                  <img className="rv-file-img" src={photo.dataUrl} alt="" />
                  <span className="rv-file-txt">
                    <span className="rv-file-name">{photo.name}</span>
                    <span className="rv-file-size">{(photo.size / 1024).toFixed(0)} KB</span>
                  </span>
                  <Button variant="danger" size="sm" icon={<Trash2 size={14} />}
                          onClick={() => { setPhoto(null); if (fileRef.current) fileRef.current.value = ''; }}>
                    O'chirish
                  </Button>
                </div>
              ) : (
                <>
                  <button type="button" className="rv-drop" onClick={() => fileRef.current?.click()}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files?.[0]); }}>
                    <ImageIcon size={18} />
                    <span>Rasm tanlash yoki shu yerga tashlash</span>
                  </button>
                  <input
                    ref={fileRef} type="file" className="sr-only"
                    accept={IMAGE_TYPES.join(',')}
                    onChange={(e) => pickFile(e.target.files?.[0])}
                  />
                </>
              )}
            </Field>
          </div>

          {/* ── O'ng ustun: jonli ko'rinish ── */}
          <div className="rv-side">
            <div className="rv-side-head"><Eye size={14} /> Qanday ko'rinadi</div>
            <ReviewCard review={previewRow} preview />

            <Notice tone="mut" icon={<Info size={15} />}>
              Rasm shu serverda saqlanadi, bazaga esa uning to'liq manzili
              yoziladi. Mahsulotning umumiy reytingi darhol o'zgarmaydi —
              uni do'kon o'z tomonida qayta hisoblaydi.
            </Notice>
          </div>
        </div>

        <footer className="modal-foot rv-composer-foot">
          {dup ? (
            <Notice tone="warn" icon={<AlertTriangle size={16} />} action={
              <div className="row gap-2">
                <Button size="sm" onClick={() => setDup(null)}>Bekor</Button>
                <Button size="sm" variant="primary" onClick={() => submit(true)} disabled={busy}>
                  Baribir qo'shish
                </Button>
              </div>
            }>
              {dup}
            </Notice>
          ) : err ? (
            <Notice tone="bad" icon={<AlertTriangle size={16} />}>{err}</Notice>
          ) : (
            <span className="rv-foot-hint">
              <AlertTriangle size={14} />
              Sharh jonli do'kon bazasiga yoziladi va bu paneldan o'chirilmaydi
            </span>
          )}

          <div className="row gap-2">
            <Button onClick={onClose} disabled={busy}>Bekor qilish</Button>
            <Button
              variant="primary"
              icon={busy ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
              onClick={() => submit(false)}
              disabled={!ready || !!dup}
            >
              {busy ? 'Yozilmoqda…' : 'Sharhni qo\'shish'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  ), document.body);
}
