import { useEffect, useState } from 'react';
import { ImagePlus, X, Star } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * RASM TANLASH VA KO'RISH
 *
 * Ikkala panel ham shu komponentni ishlatadi — rasm bilan ishlash hamkorda
 * ham, xodimlar panelida ham bir xil bo'lishi uchun.
 *
 * Ikki xil rasm ko'rsatiladi:
 *   `existing` — allaqachon saqlangan (serverda). O'chirilsa darhol serverdan
 *                o'chadi, shuning uchun `onRemoveExisting` so'rov yuboradi
 *   `files`    — hozir tanlangan, hali yuborilmagan. O'chirilsa faqat ro'yxatdan
 *                chiqadi, serverga umuman bormaydi
 *
 * Birinchi rasm — asosiy: kartochkalarda va vitrinada aynan shu ko'rinadi,
 * shuning uchun ustiga yulduzcha qo'yamiz.
 */

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

export default function ImagePicker({
  existing = [],
  onRemoveExisting,
  onMakeMain,
  removing = false,
  files = [],
  onChange,
  max = 10,
}) {
  // Tanlangan fayllarni ko'rsatish uchun vaqtinchalik manzil yasaymiz va
  // ro'yxat o'zgarganda eskilarini ozod qilamiz — aks holda xotira sizadi
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return undefined;
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const total = existing.length + files.length;
  const room = Math.max(0, max - total);

  const add = (e) => {
    const picked = [...(e.target.files ?? [])];
    // Bir xil faylni ketma-ket tanlash mumkin bo'lsin
    e.target.value = '';
    if (!picked.length || !room) return;
    // Tanlanganlar ustiga qo'shiladi, almashtirmaydi
    onChange([...files, ...picked.slice(0, room)]);
  };

  const dropFile = (index) => onChange(files.filter((_, i) => i !== index));

  /**
   * Hali yuborilmagan faylni asosiy qilish — uni ro'yxat boshiga ko'chiramiz.
   * Server birinchi faylni asosiy deb belgilaydi, shuning uchun qo'shimcha
   * so'rov kerak emas.
   */
  const makeFileMain = (index) => {
    const next = [...files];
    const [picked] = next.splice(index, 1);
    onChange([picked, ...next]);
  };

  // Saqlangan rasmlar orasida asosiysi `is_main` bilan belgilangan; hech
  // biri belgilanmagan bo'lsa (eski yozuvlar) birinchisi asosiy hisoblanadi
  const mainIdx = Math.max(0, existing.findIndex((i) => Number(i.is_main) === 1));

  const tile = 'group relative aspect-square overflow-hidden rounded-xl border surface-2';
  const cornerBtn = 'grid h-6 w-6 place-items-center rounded-full bg-slate-900/80 '
    + 'text-white shadow-md transition disabled:opacity-50';

  const mainBadge = (
    <span className="badge absolute bottom-1 left-1 gap-1 bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
      <Star className="h-2.5 w-2.5 fill-current" /> Asosiy
    </span>
  );

  /** Asosiy qilish tugmasi — asosiy bo'lmagan rasmlarda chiqadi */
  const makeMainBtn = (onClick) => (
    <button
      type="button"
      className={cn(cornerBtn, 'absolute bottom-1 left-1 hover:bg-emerald-600')}
      disabled={removing}
      onClick={onClick}
      aria-label="Asosiy rasm qilish"
      title="Asosiy rasm qilish"
    >
      <Star className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {existing.map((img, i) => (
          <div key={`e-${img.id}`} className={cn(tile, i === mainIdx && 'border-emerald-500')}>
            <img src={img.path} alt="" className="h-full w-full object-cover" />
            {i === mainIdx
              ? mainBadge
              : onMakeMain && makeMainBtn(() => onMakeMain(img.id))}
            {onRemoveExisting && (
              <button
                type="button"
                className={cn(cornerBtn, 'absolute right-1 top-1 hover:bg-rose-500')}
                disabled={removing}
                onClick={() => onRemoveExisting(img.id)}
                aria-label="Rasmni o'chirish"
                title="Rasmni o'chirish"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}

        {files.map((f, i) => {
          // Yangi fayl faqat saqlangan rasm bo'lmaganda asosiy bo'la oladi —
          // aks holda asosiylik saqlangan rasmlarda qoladi
          const canBeMain = existing.length === 0;
          const isMain = canBeMain && i === 0;
          return (
            <div
              key={`n-${i}-${f.name}-${f.lastModified}`}
              className={cn(tile, isMain ? 'border-emerald-500' : 'border-brand-500/60')}
            >
              {previews[i]
                ? <img src={previews[i]} alt="" className="h-full w-full object-cover" />
                : <span className="grid h-full place-items-center text-xl">🖼️</span>}
              {isMain && mainBadge}
              {canBeMain && !isMain && makeMainBtn(() => makeFileMain(i))}
              <span className="badge absolute left-1 top-1 bg-brand-500 px-1.5 py-0.5 text-[10px] text-white">
                Yangi
              </span>
              <button
                type="button"
                className={cn(cornerBtn, 'absolute right-1 top-1 hover:bg-rose-500')}
                onClick={() => dropFile(i)}
                aria-label="Rasmni olib tashlash"
                title="Olib tashlash"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}

        {room > 0 && (
          <label
            className={cn(
              tile,
              'flex cursor-pointer flex-col items-center justify-center gap-1 border-dashed',
              'text-xs muted transition hover:border-brand-500 hover:text-brand-500',
            )}
          >
            <ImagePlus className="h-5 w-5" />
            Rasm qo‘shish
            <input type="file" accept={ACCEPT} multiple hidden onChange={add} />
          </label>
        )}
      </div>

      <p className="mt-2 text-xs muted">
        {total} / {max} ta rasm · JPG, PNG, WEBP yoki GIF — har biri 5MB gacha
        {room === 0 && ' · chegaraga yetdi'}
      </p>
      {total > 1 && (
        <p className="mt-1 flex items-center gap-1 text-xs muted">
          <Star className="h-3 w-3" />
          Yulduzchani bosib istalgan rasmni asosiy qilish mumkin — kartochkada
          va vitrinada aynan shu ko‘rinadi
        </p>
      )}
    </div>
  );
}
