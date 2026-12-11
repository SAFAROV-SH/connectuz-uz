# Marketplace mahsulot rasmlari — art-direksiya qo'llanmasi

Brendga bog'lanish YO'Q: logo qo'yilmaydi, brend ranglari majburiy emas. Har mahsulot o'z dizayni bilan.

## 1. Format (sayt/ilova kartochkasi)
- Rasm nisbati **3:4** (vertikal), `object-fit: cover`, shuning uchun rasmlar **1200×1600**.
- `cover` — chetlar kesilishi mumkin: mahsulot va matn chetdan kamida 6–7% ichkarida bo'lsin.
- Ro'yxatda kartochka kichik (~230×310 px) — 1-rasm kichik ekranda ham "o'qilishi" kerak: mahsulot katta, sarlavha 2–4 so'z.
- `images[0]` — katalogda ko'rinadigan asosiy rasm; qolganlari mahsulot sahifasidagi galereyada.

## 2. To'plam tuzilishi (1–8 rasm)
Soni foydalanuvchidan. Aytilmasa — so'ra. Tavsiya etiladigan aralashma:
| Soni | Tarkib |
|---|---|
| 1 | 1 sahna-reklama |
| 3 | sahna-reklama + 2 asl foto |
| 4 | sahna-reklama + infografika + 2 asl foto |
| 5–6 | sahna-reklama + 1–2 infografika + lifestyle-sahna + 2 asl foto |
| 7–8 | yuqoridagi + detal/yaqin plan sahna + komplekt/boshqa burchak |
- **Sahna-reklama (1-rasm)** — `kind:'ad'`: kuchli konsepsiya, obyektlar, kam matn (sarlavha ≤ 4 so'z, subline ≤ 8 so'z, badges ≤ 3).
- **Infografika** — `kind:'ad'`, `layout:'side'` yoki `center` + `features` (3–5 ta qisqa xususiyat: "40 soat ishlaydi",
  "Bluetooth 5.4", "Shovqinni bostirish"). Bazadagi tavsif va ishlab chiqaruvchi sahifasidagi HAQIQIY xususiyatlar — o'ylab topma.
- **Lifestyle-sahna** — `kind:'ad'`, `background_image` (real muhit: stol, mashina, o'yin xonasi, sport zal) + mahsulot, matnsiz yoki 1 sarlavha.
- **Asl foto** — `kind:'photo'`: mahsulotning haqiqiy fotosi tozalangan holda (`white` / `light` / `tint` / `keep` / `cover`).
  Infografika, ustiga matn yozilgan, boshqa do'kon logotipi/suv belgisi bor rasm — asl foto uchun YAROQSIZ.
- To'plam **bir oila** bo'lsin: umumiy rang g'oyasi va shrift, lekin har rasm boshqa kompozitsiya (bir xil fon takrorlanmasin).
- NARX, chegirma foizi, telefon raqami YOZILMAYDI.

## 3. Sahna va obyektlar — rasm "tirik" bo'lsin
Bo'sh gradient fon + markazda mahsulot = zerikarli. Har sahna-reklamada fon QATLAMLI bo'lsin:
1. **Fon**: palitra gradienti + `bg_style`, yoki `background_image` (real foto, `blur` 8–20, `darken` 0.2–0.5 — mahsulot
   ajralib tursin), yoki o'zing chizgan `background_svg` (gradient, shakllar, chiziqlar).
2. **Orqa obyektlar** (`layer:'back'`) — mahsulot orqasida: katta blob/disk/halqa, xira (blur) sharlar, bokeh, real props.
3. **Mahsulot** — eng katta, eng aniq element (kanvas balandligining 45–70%), soya bilan.
4. **Old obyektlar** (`layer:'front'`) — 1–3 ta kichik element mahsulot oldida/chetida, ko'pincha `blur` 4–12 bilan
   (chuqurlik effekti — kamera fokusi mahsulotda). Mahsulotning asosiy qismini YOPMAYDI.

**Mahsulot → sahna g'oyalari** (ilhom uchun, ko'chirma emas):
| Mahsulot | Sahna |
|---|---|
| Kuller, sovutgich | muz bo'laklari, sovuq tuman, ko'k-oq, sharlar; props: ice cubes |
| Quloqchin, kolonka | to'lqinlar (`wave`), neon halqalar, qorong'i studiya, bokeh; yoki lifestyle foto |
| Powerbank, zaryadlovchi | chaqmoq/energiya, kapsula, kub, yorqin tus; podium |
| G'ilof, aksessuar | marmar/yog'och stol foto, barglar, toshlar, yumshoq kunduzgi yorug'lik |
| Gaming (napalchik, pult) | neon, `grid`, `streak`, diagonal, binafsha-moviy, uchqunlar |
| Kabel, adapter | minimal, geometrik (kub, kapsula, halqa), toza ranglar |
| Smart soat, fitnes | sport muhiti foto, energik rang, `streak` |

**Obyekt qoidalari**: 3–8 ta obyekt odatda yetarli; har biri mahsulot g'oyasini qo'llasin. Ranglari palitradan.
Turli o'lcham (1 katta + 2–3 o'rta + bir nechta kichik) va turli chuqurlik (blur). Simmetriyadan qoching — diagonal muvozanat.
Props (real obyektlar) uchun oddiy/oq fondagi foto yoki PNG tanla, `pd_cutout` bilan tekshir.

## 4. Rang
- `pd_palette` — mahsulotning haqiqiy ranglari va mos palitralar (tonal, complementary, analogous, studio; rangsiz
  mahsulot uchun navy/sand/sage/coral/violet). Boshlang'ich nuqta — o'zgartirish, o'z palitrangni tuzish erkin.
- Referens rasm bo'lsa — uning ranglari ustuvor.
- **Kontrast qonuni**: och/oq mahsulot → to'q fon; qora/to'q mahsulot → och yoki yorqin fon. Kontrast ≥ 2
  (`pd_design` → `images[n].contrast`, `warnings`). Qorong'i fonda kontur ko'rinmasa — `glow: true`.
- Uyg'unlik: 2 asosiy rang + 1 aksent. Mahsulot o'zi rang-barang (RGB) bo'lsa — fon tinchroq.

## 5. Tipografiya
Shriftlar: `onest` (zamonaviy, neytral), `montserrat` (kuchli, universal), `manrope` (yumshoq, texno),
`unbounded` (keng, yosh, gaming/tech), `bebas` (baland, sport/energiya — faqat KATTA HARF), `playfair` (nafis, premium, lifestyle).
Sarlavhaga ifodali shrift, mayda matn (`font_body`) — onest/manrope/montserrat. Bitta to'plamda 1–2 shrift.
Matn fonga qarab avtomatik oq/qora bo'ladi; foto/bezakli fonda matn ostiga yumshoq parda (`scrim`) avtomatik.

## 6. Joylashuv (`layout`)
`center` (sarlavha tepada markazda), `left` (chapga tekislangan), `bottom` (mahsulot tepada, matn pastda — baland
mahsulotlar va lifestyle), `side` (matn chap ustunda, mahsulot o'ngda — infografika), `none` (faqat sahna, matnsiz).
`product_scale`, `product_offset_x/y`, `rotate` (−30..30 — dinamika uchun 5–15°) bilan kompozitsiyani nozik sozla.

## 7. Manba rasm
- Avval bazadagi rasmlar (`pd_products` → images[]) — har birini `pd_view` bilan ko'r.
- Yetmasa — ishlab chiqaruvchi/rasmiy do'kon sahifasi: WebSearch → `pd_page_images` → `pd_view`.
- Rasm boshqa mahsulot/model bo'lmasin: nom, model, rang mos kelishini tekshir.

## 8. Sifat nazorati
- Mahsulot aniq, chetlari toza, soya tabiiy, fondan yaqqol ajraladi; obyektlar uni yopmaydi.
- Matn o'qiladi, 3 qatordan oshmaydi, chetga tegmaydi.
- To'plam bir oila, lekin har rasm boshqacha. `recent` (pd_palette) dagi oxirgi mahsulotlar dizaynini takrorlama.
- Kamchilik bo'lsa — spec'ni tuzatib qayta yarat; to'liq o'lchamda ko'rish: `pd_view` → `draft:<id>/<n>`.
