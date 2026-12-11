/**
 * Bitta sharh kartasi.
 *
 * Bu komponent IKKI joyda ishlatiladi: sharhlar ro'yxatida va yangi sharh
 * yozish formasidagi jonli ko'rinishda. Ataylab bitta — shu tufayli
 * "yozayotganda ko'rgan narsa" bilan "keyin ro'yxatda chiqadigan narsa"
 * bir-biridan farq qila olmaydi.
 *
 * Rasmlar TASHQI serverdan keladi (gateway.connectmobile.uz), ya'ni ular
 * ochilmasligi mumkin — o'chirilgan, manzili o'zgargan yoki tarmoq yo'q.
 * Shuning uchun har bir rasmda `onError` bor va u sindirilgan rasm
 * belgisini emas, tartibli zaxira ko'rinishni beradi.
 */
import { useState } from 'react';
import { User, Package, ImageOff, CornerDownRight, ShieldCheck, Clock, Wand2 } from 'lucide-react';
import { Badge } from './ui/index.jsx';
import { Stars } from './Stars.jsx';
import { dateTime } from '../lib/format.js';

/** Ism bosh harflari — rasm bo'lmaganda yoki ochilmaganda. */
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

function Avatar({ name, photo, size = 40 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };

  if (!photo || broken) {
    return <span className="rv-avatar rv-avatar-ph" style={style}>{initials(name)}</span>;
  }
  return (
    <img
      className="rv-avatar" style={style} src={photo} alt=""
      loading="lazy" onError={() => setBroken(true)}
    />
  );
}

function Thumb({ src, alt }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <span className="rv-thumb rv-thumb-ph"><Package size={14} /></span>;
  return <img className="rv-thumb" src={src} alt={alt || ''} loading="lazy" onError={() => setBroken(true)} />;
}

export default function ReviewCard({ review: r, onPhoto, onProduct, preview = false, children }) {
  const [photoBroken, setPhotoBroken] = useState(false);

  return (
    <article className={`rv ${preview ? 'rv-preview' : ''}`}>
      <header className="rv-head">
        <Avatar name={r.user.name} photo={r.user.photo} />

        <div className="rv-who">
          <div className="rv-name">
            {r.user.name}
            {r.user.missing && <Badge tone="warn">hisob topilmadi</Badge>}
          </div>
          <div className="rv-sub">
            {r.user.phone && <span>{r.user.phone}</span>}
            {r.createdAt && <span>{dateTime(r.createdAt)}</span>}
          </div>
        </div>

        <div className="rv-head-end">
          <Stars value={r.rating} size={15} />
          <div className="rv-flags">
            {/* Tasdiqlanmagan sharh do'kon saytida KO'RINMAYDI — buni
                aytib qo'yish kerak, aks holda "nega chiqmadi?" savoli tug'iladi. */}
            {r.verified
              ? <Badge tone="ok"><ShieldCheck size={11} />tasdiqlangan</Badge>
              : <Badge tone="warn"><Clock size={11} />kutmoqda</Badge>}
            {r.viaPanel && <Badge tone="p"><Wand2 size={11} />panel orqali</Badge>}
          </div>
        </div>
      </header>

      <p className="rv-text">{r.content}</p>

      {r.photo && !photoBroken && (
        <button
          type="button" className="rv-photo"
          onClick={() => onPhoto?.(r.photo)}
          title="Kattalashtirish"
        >
          <img src={r.photo} alt="Sharh rasmi" loading="lazy" onError={() => setPhotoBroken(true)} />
        </button>
      )}
      {r.photo && photoBroken && (
        <div className="rv-photo-bad"><ImageOff size={13} /> rasm ochilmadi</div>
      )}

      {r.reply && (
        <div className="rv-reply">
          <CornerDownRight size={14} className="rv-reply-ico" />
          <div>
            <div className="rv-reply-who">
              Do'kon javobi{r.repliedBy ? ` · ${r.repliedBy}` : ''}
              {r.repliedAt && <span className="mut"> · {dateTime(r.repliedAt)}</span>}
            </div>
            <div className="rv-reply-txt">{r.reply}</div>
          </div>
        </div>
      )}

      {/* Izohlar sahifasidagi amallar (tasdiqlash, javob, rad etish) */}
      {children}

      <footer className="rv-foot">
        <button
          type="button" className="rv-prod"
          onClick={() => !preview && !r.product.missing && onProduct?.(r.product.id)}
          disabled={preview || r.product.missing}
          title={preview ? '' : 'Mahsulot ma\'lumoti'}
        >
          <Thumb src={r.product.image} alt={r.product.title} />
          <span className="rv-prod-txt">
            <span className="rv-prod-title">{r.product.title}</span>
            {/* Do'kon backend'i hisoblab qo'ygan reyting. Bizning sharhimiz
                unga TEGMAYDI (products qulfda), shuning uchun raqam darhol
                o'zgarmasligi normal — buni ochiq ko'rsatib turamiz.
                Sharhi yo'q mahsulotda "0.0 · 0 sharh" ma'nosiz, shuning
                uchun u yerda boshqa matn turadi. */}
            <span className="rv-prod-sub">
              {r.product.storeCount > 0
                ? `do'kon reytingi ${Number(r.product.storeRating || 0).toFixed(1)} · ${r.product.storeCount} sharh`
                : 'do\'konda hali sharhsiz'}
            </span>
          </span>
        </button>
      </footer>
    </article>
  );
}

export { Avatar, Thumb, initials };
