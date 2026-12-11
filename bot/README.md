# Connect Mobile — Telegram bot va Mini App

Telegram bot [@ConnectUzBot](https://t.me/ConnectUzBot) va uning ichidagi
do'kon (Telegram Mini App). PHP loyihaning Node.js (Express) + React (Vite)
ga to'liq ko'chirilgan versiyasi.

## Eng muhim qoida

Do'konning alohida mahsulot bazasi **YO'Q**. U panelning `admin` bazasidagi
`products`, `product_images`, `categories`, `partners` jadvallaridan
to'g'ridan-to'g'ri o'qiydi va faqat **`status = 'Sotuvda'`** bo'lganlarini
ko'rsatadi. Shuning uchun:

- panelda narx o'zgarsa — do'konda ham o'sha zahoti o'zgaradi;
- mahsulot sotilsa yoki band qilinsa — do'kondan darhol yo'qoladi;
- sinxronizatsiya kerak emas.

## Tuzilma

```
server/          Express API + dist/ ni tarqatish → 127.0.0.1:3310 (pm2: ConnectShop)
  src/index.js     Kirish nuqtasi
  src/env.js       Sozlamalar: .botenv + server/.env
  src/db.js        mysql2 pool (panel bazasi)
  src/catalog.js   Mahsulot qatlami: so'rovlar, xususiyatlar, narx formati
  src/telegram.js  initData imzosini tekshirish, Bot API chaqiruvi
  src/requests.js  Buyurtma so'rovi + guruhga/mijozga xabar
  src/session.js   sid cookie (savat) + JWT cookie (kirgan foydalanuvchi)
  src/thumb.js     Rasm kichiklashtirgich (sharp, WebP)
  src/routes/      catalog, cart, orders, account, banners
  src/bot/index.js Telegram bot jarayoni (pm2: ConnectBot)
  src/qayta-yubor.js  Guruhga yetib bormagan so'rovlarni qayta yuborish (CLI)
  assets/          Botning xush kelibsiz rasmi

client/          React manbasi (Vite, base = /bot/)
  src/lib/         api.js (barcha so'rovlar), format.js (narx/rasm), shop.jsx (holat)
  src/components/  ProductCard, TopBar, BottomNav, Sheet, Banner, SearchBox, Toast, Skeleton
  src/pages/       Home, Catalog, Product, Cart, Checkout, Wishlist,
                   Orders, Notifications, Profile, Support, AdminBanners
  src/index.css    Do'konning butun uslubi (PHP davrida har sahifada takrorlanardi)

dist/            Yig'ilgan frontend (Express shu papkani beradi)
uploads/         Banner rasmlari
thumb/           Kichiklashtirilgan rasmlar keshi
.botenv          Token, baza paroli, guruh id si — Express ham, bot ham shundan o'qiydi
```

Ikonkalar **Font Awesome 6.5.0** (cdnjs), shrift **Nunito** (Google Fonts) —
ikkalasi ham `client/index.html` da ulanadi, PHP davridagi o'sha manbalar.

**Kartochkada yorliq yo'q.** "Connect Verified" va holat ("A+") rasm ustida
ko'rsatilmaydi — ular rasmni to'sib, ro'yxatni shovqinli qilardi. Ikkalasi
ham mahsulot sahifasida ko'rinadi (xususiyatlar jadvalida va yashil
qutichada).

**Markazlash.** `html` da `scrollbar-gutter: stable` turadi. Usiz sahifa
balandligi o'zgarganda (uzun katalogdan bo'sh savatga o'tilganda)
aylantirish yo'lakchasi paydo bo'lib-yo'qolar, ko'rinish kengligi bir necha
piksel o'zgarar va markazlangan tana bilan birga pastki menyu ham,
qo'ng'iroqcha ham yon tomonga sakrardi.

## Ishga tushirish

```bash
# Backend
cd server && npm install && pm2 restart ConnectShop

# Telegram bot (alohida jarayon — API restart qilinsa polling uzilmaydi)
pm2 restart ConnectBot

# Frontend (o'zgartirishdan keyin ALBATTA qayta yig'ish kerak)
cd client && npm install && npm run build
```

Foydali buyruqlar:

```bash
pm2 logs ConnectShop       # do'kon loglari
pm2 logs ConnectBot        # bot loglari
curl localhost:3310/bot/api/health
```

Ishlab chiqishda: `cd client && npm run dev` — API so'rovlari ishlab turgan
`ConnectShop` ga yo'naltiriladi (`vite.config.js` dagi `proxy`).

## Kirish (avtorizatsiya)

Parol yo'q. Do'kon Telegram ichida ochilganda `Telegram.WebApp.initData`
serverga yuboriladi, u bot tokeni bilan HMAC-SHA256 orqali tekshiriladi
(`server/src/telegram.js:verifyInitData`). Imzo to'g'ri bo'lsa foydalanuvchi
`bot_users` ga yozilib, imzolangan HttpOnly cookie beriladi. Soxta `user.id`
yuborib bo'lmaydi.

Savat va sevimlilar alohida `sid` cookie ga bog'lanadi — shuning uchun
brauzerda oddiy ochilsa ham do'kon ishlaydi, faqat so'rov tarixi ko'rinmaydi.
So'rov tafsilotini (`/api/orders/:id`) faqat egasi ko'ra oladi.

## Buyurtma qanday ishlaydi

**Do'kon tizimda buyurtma YARATMAYDI.** Buyurtmani xodim panelda o'zi qo'lda
kiritadi — do'kon faqat mijozni topib beradi.

1. Mijoz savatni to'ldirib "Buyurtma berish" ni bosadi;
2. undan faqat **ism va telefon** so'raladi — boshqa hech narsa
   so'ralmaydi, qolgani telefonda gaplashib hal qilinadi;
3. so'rov `bot_orders` + `bot_order_items` ga yoziladi — mahsulot nomi va
   narxi nusxalanadi, mahsulotning O'ZIGA tegilmaydi (u sotuvda qolaveradi);
4. `ADMIN_CHAT_ID` guruhiga xabar tushadi: mijoz, telefon, mahsulotlar
   ro'yxati (har biri havola bilan), jami summa;
5. xabar ostida bitta tugma — **"✅ Gaplashdim"**.

Xodim mijoz bilan gaplashgach tugmani bosadi:

- tugma butunlay yo'qoladi, boshqa hech kim bosa olmaydi;
- xabar oxiriga *kim va qachon* gaplashgani yoziladi;
- `bot_orders.status` "Bog'lanildi" bo'ladi, mijoz buni "So'rovlarim"
  bo'limida ko'radi.

Ikki xodim bir vaqtda bossa — shart `UPDATE` ning o'zida
(`WHERE handled_at IS NULL`), shuning uchun faqat birinchisi hisobga olinadi,
ikkinchisiga "allaqachon gaplashilgan" deb aytiladi.

Bir telefon raqamidan 2 daqiqa ichida takroriy so'rov qabul qilinmaydi
(tugmani ikki marta bosishdan himoya).

## Valyuta

Narx mahsulotning o'zida USD yoki UZS bo'lishi mumkin. Ular **qo'shilmaydi** —
savatda va so'rovda har biri alohida qator bo'lib chiqadi
(`server/src/catalog.js:sumByCurrency`).

## Xususiyatlar ro'yxati

Qaysi kategoriyada qaysi maydon ko'rinishi `server/src/catalog.js:specFields()`
da, panelning `client/src/lib/specs.js` fayli bilan **bir xil** yozilgan.
Panelga yangi maydon qo'shilsa, shu ikkala joyga ham qo'shiladi.

## Jadvallar

Do'konning o'z jadvallari `admin` bazasida, `bot_` prefiksi bilan:
`bot_users`, `bot_cart`, `bot_wishlist`, `bot_orders` (so'rovlar),
`bot_order_items`, `bot_notifications`, `bot_banners`.

Migratsiyalar:
`admin/server/migrations/2026-09-01-bot-tables.sql`,
`admin/server/migrations/2026-09-01-bot-requests.sql`

Baza foydalanuvchisi `connectbot` panel jadvallariga **faqat o'qish**
huquqiga ega — do'kon `orders`/`clients`/`products` ga yoza olmaydi.

## Sozlamalar

`.botenv` — PHP davridan qolgan, o'zgarmagan. Express ham, bot ham shundan
o'qiydi.

| Kalit | Ma'nosi |
|---|---|
| `BOT_TOKEN` | Bot tokeni |
| `WEBAPP_URL` | Mini App manzili |
| `ADMIN_CHAT_ID` | So'rov xabari tushadigan guruh (bo'sh — yuborilmaydi) |
| `ADMIN_TG_IDS` | Banner boshqaruviga kira oladigan Telegram id lari, vergul bilan |
| `DB_*` | Baza (panel bazasi, cheklangan huquqli `connectbot` foydalanuvchisi) |
| `PANEL_URL` | Panel manzili (guruh xabaridagi havola uchun) |

`server/.env` — faqat Node ga tegishlisi: `PORT` (3310) va `JWT_SECRET`.
`JWT_SECRET` o'zgartirilsa hamma qaytadan kiradi (Telegram ichida bu
sezilmaydi — kirish avtomatik).

**Guruh id si haqida.** Oddiy guruh supergruppaga aylantirilsa uning id si
o'zgaradi va eski id ga yuborish xato beradi. `tgApi()` bunday holatda
Telegram aytgan YANGI id ga bir marta qayta yuboradi — xabar yo'qolmaydi —
va jurnalga ogohlantirish yozadi. O'shanda `.botenv` dagi `ADMIN_CHAT_ID` ni
yangilash kerak.

Agar biror sabab bilan xabar guruhga bormay qolsa, so'rov baribir bazada
saqlanadi (`tg_message_id` bo'sh turadi). Sozlama tuzatilgach:

```bash
node /var/www/connectuz.uz/bot/server/src/qayta-yubor.js
```

Bot guruhda **admin** bo'lishi shart: a'zolarga xabar yozish taqiqlangan
bo'lishi mumkin, bundan tashqari tugmani olib tashlash uchun o'z xabarini
tahrirlash huquqi kerak.

## Nginx

`/etc/nginx/sites-available/connectuz.uz` da ikkita blok:

```nginx
location ^~ /bot/thumb/ { try_files $uri @thumbgen; }   # kesh diskdan
location ^~ /bot        { proxy_pass http://127.0.0.1:3310; ... }
```

`^~` majburiy — usiz `\.php$` va statik kengaytma regex'lari SPA fayllarini
ushlab qolib 404 qaytaradi. `/bot/thumb/` uzunroq prefiks bo'lgani uchun
nginx uni oldin tanlaydi: rasm diskda bo'lsa Node umuman ishga tushmaydi.

Eski PHP manzillari (`katalog.php`, `product.php?id=...`) React router
ichida yangi yo'llarga yo'naltiriladi — Telegram xabarlaridagi va
bannerlardagi havolalar buzilmaydi.

## Tezlik

**Rasmlar.** Panelga yuklangan rasmlar o'rtacha ~450 KB, eng kattasi 3.9 MB.
`server/src/thumb.js` kerakli kenglikdagi WebP nusxasini yasab diskka
yozadi, keyingi so'rovlarni nginx to'g'ridan beradi (Node ishga tushmaydi):

```
/bot/thumb/400/products/xxx.webp     ← ro'yxat va savat
/bot/thumb/800/products/xxx.webp     ← mahsulot galereyasi
/bot/thumb/200/products/xxx.webp     ← kichik lentalar
```

Kesh `thumb/` da; asl rasm o'zgarsa nusxa o'zi yangilanadi.

**Bitta so'rov.** Bosh sahifa barcha kategoriya va mahsulotlarni BITTA SQL
so'rovda oladi (`homeSections()`), so'rovlar ro'yxati ham mahsulotlarini
bitta so'rovda oladi — har bir yozuvga alohida so'rov yuborilmaydi.

## Zaxira

PHP versiyasi: `/var/www/backups/bot-php-2026-09-01.tar.gz`
