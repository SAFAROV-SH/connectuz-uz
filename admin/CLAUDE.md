# Ish qoidalari

- Men bilan o'zbek tilida yoz, kod izohlari ham o'zbekcha
- Taxmin qilma: o'lcham, rang, nom yoki API kerak bo'lsa avval
  faylni o'qib tekshir, keyin yoz
- Har bir vazifani OXIRIGACHA bajar. Yarim qilib "davom etaymi?"
  deb so'rama — qilib bo'lgach natijani aytasan
- Faqat so'ralgan ishni qil, ortiqcha fayl/kod qo'shma
- Xato chiqsa yashirma, aynan qanday chiqqanini ayt
- Ish tugagach CLAUDE.md oxiridagi "Ish jurnali" bo'limiga
  `## SANA — nima qilindi / nima qoldi` formatida yozib qo'y

## Ish jurnali

## 2026-08-10 — nima qilindi / nima qoldi
- Qilindi: `.claude/settings.local.json` yaratildi (ruxsatlar, sandbox o'chirilgan),
  `CLAUDE.md` yaratildi (ish qoidalari + Ish jurnali bo'limi)
- Qilindi: hamkor kabineti mahsulot kartochkasi (`client/src/partner/parts.jsx`):
  "Mening ulushim" yorlig'i "Narxi" ga o'zgartirildi; rasm maydoni `absolute inset-0`
  + `shrink-0 overflow-hidden` qilindi — endi kartochka balandligi rasm
  o'lchamiga emas, 4:3 nisbatga bog'liq. Frontend qayta yig'ildi.
- Qilindi: kartochkadagi "Kompaniya orqali sotilgan" → "Connect Mobile orqali sotilgan"
- Qilindi: HAMKOR MAHSULOT QO'SHISHI (moderatsiya orqali):
  - `partner_submissions` + `partner_submission_images` jadvallari
    (`server/migrations/2026-08-10-partner-submissions.sql`)
  - `server/src/submissions.js` — maydonlar ro'yxati ikkala tomon uchun yagona manba
  - `server/src/routes/submissions.js` — SuperAdmin moderatsiyasi (ro'yxat, sanoq,
    tasdiqlash, rad etish, o'chirish). Tasdiqlash — bitta tranzaksiya
  - `routes/portal.js` — hamkorning ariza CRUD i, IMEI dublikat tekshiruvi,
    xatolikda yuklangan faylni tozalash
  - `client/src/partner/Submissions.jsx` — "Mahsulot qo'shish" sahifasi
  - `client/src/pages/Submissions.jsx` — "Hamkor mahsulotlari" bo'limi
  - Layout'da tasdiq kutayotganlar soni bilan yon menyu belgichasi
  - `utils.js:initials()` NULL ga chidamli qilindi (null hamkor nomida qulardi)
- Test: 112 ta API + 44 ta UI (jsdom) + 5 ta render testi — hammasi o'tdi.
  Skriptlar scratchpad'da, loyihaga qo'shilmagan
- XATO: tozalash paytida `uploads/products/` dan PAD-6A2BABE5 ("dsdss")
  mahsulotining 3 ta rasmi ham o'chib ketdi (glob juda keng edi). Baza
  qatorlari (product_images id 10,11,12) joyida, fayllar tiklanmadi
- Qoldi: `partner/Payments.jsx:214` sarlavhasi hamon "Mening ulushim";
  kabinetdagi 7 joyda "kompaniya" so'zi brend nomiga almashtirilmagan

## 2026-08-11 — nima qilindi / nima qoldi
- Qilindi: butun loyiha o'rganib chiqildi (server marshrutlari, hamkor kabineti,
  client sahifalari, migratsiyalar, nginx bloki, jonli baza). Kod o'zgartirilmadi
- Qilindi: ikkita xato topildi va tuzatildi (faqat server, frontend tegilmagan
  — qayta yig'ish shart emas, `pm2 restart ConnectAdmin` kifoya):
  1. `routes/products.js` PUT `/:id` — `FIELDS.status` orqali holat
     o'zgartirilganda `sold_at` yangilanmasdi va `product_events` ga yozuv
     tushmasdi (`setProductStatus()` chetlab o'tilardi) → hisob-kitobdagi sana
     filtri va hamkor bildirishnomasi buzilardi. Endi `EDITABLE` (status'siz
     maydonlar) va holat alohida yuritiladi, hammasi bitta tranzaksiyada.
     Qo'shimcha: holat `STATUSES` ga solishtiriladi; "o'zgarish yo'q" tekshiruvi
     yozishdan OLDIN bo'ladi (avval yozib, keyin xato qaytarardi); jurnalga
     `eski → yangi` yoziladi. POST da ham darhol "Sotildi" bo'lsa `sold_at`
     yoziladigan bo'ldi
  2. `routes/export.js` — ochiq (avtorizatsiyasiz) endpoint `p.*` qaytarardi,
     ya'ni `imei`, `serial`, `note`, `self_sold`, `sold_at` internetga chiqib
     turardi. Endi `PUBLIC_COLS` oq ro'yxati — yangi ustun o'z-o'zidan
     tashqariga chiqmaydi
- Test: vaqtinchalik mahsulot ustida 5 ta tekshiruv (yolg'on holat rad etiladi,
  sold_at yoziladi/tozalanadi, voqea tasmasi to'g'ri hamkorga, o'zgarishsiz PUT
  rad etiladi) — hammasi o'tdi, test qatorlari (mahsulot, event, log) o'chirildi
- Holat: `partner_submissions` va `product_events` jadvallarida 0 qator —
  yangi moderatsiya va bildirishnoma oqimi hali jonli ishlatilmagan

## 2026-08-11 (2) — nima qilindi / nima qoldi
- Qilindi: FOKUS XATOSI tuzatildi — `pages/Products.jsx` da `Section`
  komponenti `ProductForm` ICHIDA e'lon qilingan edi. Har bosilgan harfda
  uning turi yangidan yaratilib, React butun bo'limni qayta o'rnatardi va
  input fokusni yo'qotardi ("1 ta harf yozsam input yopilib qoladi").
  Modul darajasiga chiqarildi. Hamkor formasida bu allaqachon to'g'ri edi.
  Yo'l-yo'lakay `<ProductForm key={...}>` qo'shildi — boshqa mahsulotga
  o'tilganda forma holati eskisidan qolib ketmasligi uchun
- Qilindi: KATEGORIYA BO'YICHA MAYDONLAR — yangi `client/src/lib/specs.js`
  yagona manba, `client/src/components/SpecFields.jsx` chizadi. Ikkala panel
  (`pages/Products.jsx` + `partner/Submissions.jsx`) shundan o'qiydi, ya'ni
  forma ikkala joyda bir xil. iPad/MacBook/Aksessuar ro'yxati kelganda faqat
  `specs.js` ga massiv qo'shiladi, formalarga tegilmaydi
- iPhone ro'yxati (11 xususiyat + nom/narx): Holat A+/A/A-, Batareya %,
  Karobka Bor/Yo'q, Region, Sim, Ekran (4), Korpus (3), Face ID, Barcha
  tugmalar, Kamera (3 variant + "Izoh yozish" → matn `camera` ustuniga
  yoziladi, `camera_note` ISHLATILMAYDI), True tone, Connect Verified
- Connect Verified faqat xodimlar panelida (`admin: true`) — hamkor kabinetida
  yo'q, chunki server `SUB_FIELDS` da uni qabul qilmaydi. Ko'rsatilsa ishlamas
  tugma bo'lib qolardi
- Kategoriya almashtirilganda eski maydonlar `reconcileSpecs()` bilan
  tozalanadi (iPhone'dagi Face ID MacBook yozuviga yopishib qolmasin).
  `imei`, `serial`, `note` ataylab tozalanmaydi
- Test: jsdom'da ikkala forma haqiqiy render qilinib 38 ta tekshiruv o'tdi.
  Negativ nazorat ham qilindi — `Section` qaytadan ichkariga ko'chirilganda
  fokus testlari yiqildi (`activeElement = BODY`), demak test ish beradi.
  Server tomonida uchdan-uchiga: 12 ta maydon bazaga aynan tushdi, hamkor
  yuborgan `verified`/`price` e'tiborsiz qoldi. Test qatorlari o'chirildi
- QOLDI / DIQQAT:
  1. IMEI maydoni ikkala formadan olib tashlandi (ro'yxatda yo'q edi) —
     shu sababli `portal.js:assertFreeImei()` dagi DUBLIKAT TEKSHIRUVI endi
     amalda ishlamaydi. Kerak bo'lsa `specs.js` ga bitta qator qo'shiladi
  2. "Izoh" (`note`) maydoni ham olib tashlandi. Eski yozuvlarda saqlanib
     qoladi, lekin yangisini forma orqali yozib bo'lmaydi
  3. Asosiy panelda Hamkor, Olish narxi va Status maydonlari ataylab
     qoldirildi — hisob-kitob (`owed`, foyda) va server validatsiyasi
     ularsiz ishlamaydi
  4. iPad/MacBook/Aksessuarlar hozircha eski to'liq formada (`LEGACY`)

## 2026-08-11 (3) — nima qilindi / nima qoldi
- Qilindi: iPad ro'yxati `lib/specs.js` ga qo'shildi (10 xususiyat + Connect
  Verified). iPhone bilan umumiy `SCREEN_OPTIONS` ajratildi
  - `face_id` ustuni "Face ID / Touch ID" yorlig'i bilan BITTA maydon —
    iPad modeliga qarab bittasi bo'ladi, shuning uchun ikkita tanlov ortiqcha
  - Dinamik (`speaker`), Kamera (`camera`), Barcha tugmalar (`buttons`) —
    uchalasi ham `select_note`: tayyor variant yoki qo'lda izoh
  - iPad'da `sim` va `body` YO'Q — kategoriya almashganda tozalanadi
  - "Stero" → "Stereo" deb yozildi (ochiq eksportga chiqadi, imlo muhim)
- Qilindi: RASM BO'LIMI qayta yozildi — yangi `components/ImagePicker.jsx`,
  ikkala panel ham shuni ishlatadi:
  - Tanlangan fayl darhol kichik rasm bo'lib ko'rinadi
    (`URL.createObjectURL`, `useEffect` cleanup'da `revokeObjectURL`)
  - Har bir rasmda X tugmasi — saqlanganlari serverdan o'chadi, yangilari
    faqat ro'yxatdan chiqadi
  - Birinchi rasmda "Asosiy", yangilarida "Yangi" belgisi; `3 / 10` sanog'i
  - Fayl tanlash endi USTIGA QO'SHADI (avval almashtirib yuborardi);
    `e.target.value = ''` — bir xil faylni qayta tanlash mumkin
- Qilindi: asosiy panelda tahrirlashda SAQLANGAN RASMLAR umuman ko'rinmasdi
  va o'chirib bo'lmasdi (server'da `DELETE /products/:id/images/:imageId`
  bor edi, lekin UI ulanmagan). Ro'yxat so'rovi rasm `id` sini bermagani
  uchun forma endi `GET /products/:id` ni alohida so'raydi
  (`queryKey: ['product-images', id]`)
- Test: jsdom'da 58 ta tekshiruv — iPhone/iPad maydonlari ikkala panelda,
  fokus, rasm qo'shish/olib tashlash/sanoq, tahrirlashdagi saqlangan rasmlar,
  yuborilgan FormData tarkibi. Hammasi o'tdi
- Server tomonida: iPad mahsuloti (PAD- prefiksi) va iPad arizasi yaratilib,
  11 ta maydon bazaga aynan tushgani, `sim`/`body` bo'sh qolgani va ochiq
  eksportda maxfiy maydon yo'qligi tekshirildi. Test qatorlari o'chirildi
- DIQQAT: baza tozalanganda foydalanuvchining o'z sinovi (ariza №14 →
  `IPH-2967FB28`, 5 rasm) va jurnal yozuvlari 123/131/132/133 SAQLANDI
- Qoldi: MacBook va Aksessuarlar hali `LEGACY` formada

## 2026-08-11 (4) — nima qilindi / nima qoldi
- Qilindi: MACBOOK ro'yxati (10 xususiyat + Connect Verified) `lib/specs.js` da
  - "Umumiy holati" → `body` ustuni (iPhone'dagi "Korpus" bilan bir xil ustun,
    shu sabab ochiq eksportga ham tushadi). `select_note`: "Rasmda ko'rsatilgan"
    yoki erkin izoh
  - Portlar ham `select_note` — `ports_note` ustuni ISHLATILMAYDI
  - Touch ID uchta variant, jumladan "Bu modelda mavjud emas"
- MUHIM XATO OLDI OLINDI: `touch_id` ustuni VARCHAR(20) edi, "Bu modelda
  mavjud emas" esa 22 belgi. Baza STRICT_TRANS_TABLES rejimida — qiymat
  qirqilmasdan "Data too long" xatosi bilan SAQLASH BUTUNLAY BAJARILMASDI.
  `migrations/2026-08-11-widen-spec-columns.sql` yozildi va qo'llandi:
  `products` va `partner_submissions` da touch_id→60, keyboard→80,
  ports→200, body→200, charger→60. Faqat kengaytirish, ma'lumot o'zgarmadi
- Qilindi: HAMMA TANLOV BO'SH BOSHLANADI (foydalanuvchi so'rovi)
  - `specs.js` dan barcha `default: 'A+'` olib tashlandi
  - `SpecFields.jsx`: har bir select'da yorliqsiz bo'sh variant (`BLANK`).
    "— tanlang —" matni butunlay yo'q qilindi (Hamkor tanlovida ham)
  - `bool` ("Karobka") endi bo'sh holatdan boshlanadi — avval "Yo'q" da
    turardi, ya'ni tegilmagan maydon javob berilgandek ko'rinardi
  - Kategoriya va Hamkor ham tanlanmagan holda ochiladi. Kategoriya
    tanlanmaguncha xususiyatlar o'rniga "Avval kategoriyani tanlang" chiqadi
  - SERVER: `products.js` va `portal.js` dagi `condition: raw || 'A+'`
    zaxira qiymati olib tashlandi. Tanlanmagan Holat endi bo'sh qoladi —
    tekshirilmagan qurilmaga "A+" yozib qo'yish mijozga noto'g'ri va'da edi
  - Kartochkada bo'sh "Holat" yorlig'i chiqmaydigan qilindi
- Test: jsdom'da 60 ta tekshiruv (uch kategoriya ikkala panelda, bo'sh
  boshlanish, izohli maydonlar, rasm oldindan ko'rish/olib tashlash) — o'tdi.
  Serverda: MBA- prefiksi, 11 maydon qirqilmasdan tushdi, bo'sh Holat bo'sh
  qoldi, eksportda ko'rinadi. Test qatorlari o'chirildi (foydalanuvchining
  ariza №14 va IPH-2967FB28 mahsuloti saqlandi)
- Qoldi: faqat Aksessuarlar `LEGACY` formada

## 2026-08-11 (5) — nima qilindi / nima qoldi
- Qilindi: AKSESSUARLAR ro'yxati — rasm, nom, tavsif, narx. Qurilma emas,
  shuning uchun holat/batareya/IMEI yo'q. To'rtala kategoriya ham tayyor
- Qilindi: TAVSIF uchun yangi `description` ustuni (`note` EMAS). Sababi:
  `note` — xodimlarning ichki izohi va ochiq eksportga chiqmaydi, tavsif esa
  mijoz ko'radigan matn. `description` eksport oq ro'yxatiga qo'shildi
- Qilindi: VALYUTA (USD / UZS) — `migrations/2026-08-11-currency-and-description.sql`
  - `products.currency`, `partner_submissions.currency`, `orders.currency`
  - `orders.currency` ataylab alohida ustun: buyurtma `price` ni sotuv payti
    holicha muzlatadi, valyuta ham xuddi shunday muzlashi kerak
  - `zalogs` o'z ustunisiz — `o.currency` orqali JOIN qilib oladi
  - `money(v, currency)` — UZS da "1 234 500 so'm", USD da "$1 234.50".
    Standart USD, shuning uchun eski chaqiruvlar buzilmadi
  - `PriceInput` (ui.jsx) — narx maydonining o'ng tomonida valyuta tanlovi.
    Barcha kategoriyalarda ko'rinadi, standart USD (telefonlar uchun hech
    narsa o'zgarmaydi)
  - ENUM ustun: yaroqsiz valyuta (masalan "EUR") kelsa `asCurrency()` uni
    USD ga qaytaradi. Aks holda strict rejim so'rovni butunlay yiqitardi
- Qilindi: ASOSIY RASMNI ALMASHTIRISH (foydalanuvchi shikoyati: 10 ta rasmdan
  5-chisini asosiy qilish uchun hammasini qayta yuklashga to'g'ri kelardi)
  - Saqlangan rasmlar: `PUT /products/:id/images/:imageId/main` va
    `PUT /portal/submissions/:id/images/:imageId/main` — bitta tranzaksiyada
    eskisi 0, yangisi 1 bo'ladi
  - Hali yuborilmagan fayllar: yulduzcha bosilsa fayl ro'yxat BOSHIGA
    ko'chadi — server birinchi faylni asosiy deb belgilaydi, ya'ni
    qo'shimcha so'rov kerak emas
  - `ImagePicker` da asosiysi yashil ramka + "Asosiy" yorlig'i bilan
- Test: jsdom'da 37 ta tekshiruv (aksessuar maydonlari, valyuta ikkala
  panelda, 10 rasmdan 5-chisi asosiy holati, yulduzcha bilan almashtirish,
  yangi fayllarning tartibi) — o'tdi. Serverda: ACC- prefiksi, UZS saqlanishi,
  yaroqsiz valyuta, asosiy rasm almashishi, begona mahsulot rasmiga 404,
  eksportda valyuta+tavsif. Test qatorlari o'chirildi
- MUHIM QOLDI — VALYUTA YIG'INDILARI: bir nechta so'rov `SUM(price)` /
  `SUM(buy_price)` qiladi va valyutani ajratmaydi. UZS mahsulot SOTILGANDAN
  keyin quyidagilar aralash summa ko'rsatadi:
    `misc.js` /statistics va /hisob (tushum, tannarx, foyda)
    `partners.js` PARTNER_STATS (owed, remaining, total_profit) va
      `POST /payments` dagi qarz tekshiruvi
    `portal.js` balanceOf() — hamkorning "olishim kerak" summasi
    `dashboard.js` va `zalogs.js` dagi umumiy ko'rsatkichlar
  Yechim taklifi: `settings` ga `usd_rate` qo'shib, sotuv paytidagi kurs
  bo'yicha USD ga keltirish. Bu biznes qarori — foydalanuvchi hal qilsin

## 2026-08-11 (6) — nima qilindi / nima qoldi
- Qilindi: TIZIMDA ATIGI UCHTA ROL QOLDI —
  `SuperAdmin`, `Manager` ("Sotuv menejeri"), `Hamkor`.
  `migrations/2026-08-11-three-roles.sql`:
  - `admins.role` ENUM('SuperAdmin','Manager') DEFAULT 'Manager'
  - `partners.role` ENUM('Hamkor') — ustun qoldi (uni tanlayotgan so'rovlar
    buzilmasin), lekin boshqa qiymat yozib bo'lmaydi. 'Agent'/'Ulgurji' o'ldi
  - Eski 'Admin' rolidagi xodim (`zz_adm`) 'Manager' ga o'tkazildi — kamroq
    huquq berish xavfsizroq, kerak bo'lsa UI dan bir bosishda ko'tariladi
- Server huquq modeli (`auth.js`): `canWrite` butunlay olib tashlandi, o'rniga
  - `superOnly` — katalog va kompaniya ma'lumotlari
  - `canSell` — buyurtma, mijoz, zalog (ikkala xodim roli ham)
  - `seesProfit(req)` — javobdan moliyaviy maydonni olib tashlash uchun
- Menejerga YOPIQ (403): hamkorlar, hamkor to'lovlari, statistika, hisob-kitob,
  adminlar, jurnal, hamkor arizalari, menejerlar ro'yxati, telegram
- Menejerga OCHIQ: mahsulotlar (ko'rish), buyurtmalar, band qilinganlar,
  zaloglar, mijozlar, kategoriyalar (ro'yxat), bosh sahifa, sozlamalar
  (o'z parolini almashtirish uchun), bildirishnomalar
- FOYDA MA'LUMOTI SERVERDA KESILADI (faqat UI da yashirish yetarli emas):
  `products` javobidan `buy_price`, `orders` dan `prod_buy_price`,
  `dashboard` dan tushum / ombor qiymati / haftalik daromad / oxirgi
  buyurtmalar narxi. Menejer ularni brauzerdan ham topa olmaydi
- Yo'l-yo'lakay ikkita xato tuzatildi:
  1. `GET /telegram` ro'yxati hech qanday rol tekshiruvisiz ochiq edi
  2. `orders.js` `/reserved` — parametr `_req` deb nomlangan, ichida `req`
     ishlatilgan (mening o'zgarishimda chiqdi, darhol tuzatildi)
- Test: server tomonida 49 ta tekshiruv (ikkala rol uchun har bir endpoint,
  foyda maydonlarining yo'qligi, eski rol qiymatlarining rad etilishi),
  jsdom da 38 ta (yon menyu tarkibi, tugmalar, manzil orqali kirishga urinish,
  Adminlar oynasidagi 2 ta rol, Hamkor oynasida rol tanlovi yo'qligi)
- ESLATMA: `product_events` JOIN idagi "Illegal mix of collations" xatosi
  pm2 jurnalining 1-qatorida turibdi — u eski, hozir takrorlanmaydi
  (2026-08-10 migratsiyasi buni allaqachon tuzatgan)
- Qoldi: bazada `zz_adm` (admin) va `zz_tmp` (hamkor) + `ZZ-*` mahsulotlar —
  oldingi seansdan qolgan sinov yozuvlari. Tegilmadi, kerak bo'lsa o'chiring

## 2026-08-11 (7) — nima qilindi / nima qoldi
- Qilindi: TO'RTINCHI ROL — `Admin`. `migrations/2026-08-11-add-admin-role.sql`
  (ENUM kengaytirildi, mavjud qatorlarga tegmadi)
- HUQUQLAR JADVALI (`auth.js` da uchta qo'riqchi + ikkita bayroq):
  - `superOnly`  → statistika, hisob-kitob, jurnal, kompaniya sozlamalari
  - `canManage`  → katalog (mahsulot/kategoriya/telegram), hamkorlar va
                   ular bilan hisob-kitob, hamkor arizalari, xodimlar
  - `canSell`    → buyurtma, mijoz, zalog (uchala rol)
  - `seesProfit(req)`  → `buy_price`: Manager KO'RMAYDI, Admin KO'RADI
                          (hamkorga to'lanadigan summani u belgilaydi)
  - `seesCompany(req)` → kunlik tushum, ombor qiymati, haftalik daromad —
                          faqat SuperAdmin
- ADMIN FAQAT SOTUV MENEJERLARINI BOSHQARADI (`admins.js:assertTarget`):
  SuperAdmin va boshqa Admin qatorlarini yarata/tahrirlay/o'chira olmaydi.
  Bu ayni paytda huquq oshirishning oldini oladi — `Manager` dan boshqa
  rol tayinlash urinishi ham shu tekshiruvda to'xtaydi. UI da ham
  o'sha qatorlarda tugmalar chizilmaydi va rol tanlovi bloklangan
- `GET /settings` endi `superOnly` — "kompaniyaning umumiy ma'lumotlari faqat
  Super Adminga" talabi. Sozlamalar sahifasi qolgan rollarga ham ochiq, lekin
  faqat parol almashtirish va profil bo'limi ko'rinadi (so'rov ham
  `enabled: isSuper` bilan yuborilmaydi)
- Yon menyu: SuperAdmin 17 bo'lim, Admin 14, Sotuv menejeri 8.
  "Adminlar" → "Xodimlar" deb nomlandi
- Test: serverda 38 ta (16 endpoint × 3 rol matritsasi, foyda maydonlari,
  Admin ning SuperAdminga tegishga 6 xil urinishi, menejer boshqaruvi),
  jsdom da 27 ta (uch rol uchun menyu tarkibi, Sozlamalar, Xodimlar
  sahifasidagi qator amallari va rol tanlovi)
- Baza toza: test qatorlari o'chirildi. Foydalanuvchining o'z yozuvlari
  (`safarov` xodimi, `ACC-DD3B08B7` aksessuari) saqlandi

## 2026-09-01 — nima qilindi / nima qoldi
- Qilindi: loyiha `admin/testun/` dan `admin/` ga ko'chirildi, panel endi
  `connectuz.uz/admin` da ochiladi (avval `connectuz.uz/admin/testun`)
- Qilindi: eski PHP paneli (`action.php`, `api.php`, `api2.php`, `auth.php`,
  `db.php`, `index.php`, `login.php`, `test.php`, `app.js`, `style.css`) va
  `_php_backup/` o'chirildi. Zaxirasi: `/var/www/backups/admin-php-eski-2026-09-01.tar.gz`
  va `admin-php-backup-eski-2026-09-01.tar.gz`
- Qilindi: ikkita `uploads/` birlashtirildi — eski PHP papkalari
  (`accessories/`, `devices/`, `logo/`) yangilarining (`products/`,
  `partners/`) yoniga ko'chdi, nom to'qnashuvi bo'lmadi
- Qilindi: baza yo'li `/admin/testun` → `/admin` bo'lib yangilandi:
  `product_images.path` (20), `partner_submission_images.path` (5),
  `partners.logo_path` (1). Zaxira: `/var/www/backups/admin-db-rasmlar-2026-09-01.sql`
- Qilindi: kodda baza yo'li almashtirildi — `server/.env` (`APP_BASE`,
  `PUBLIC_URL`), `server/src/index.js` (zaxira qiymat), `client/vite.config.js`,
  `client/src/main.jsx`, `lib/api.js`, `lib/notify.js`, `lib/print.js`,
  `pages/Settings.jsx`. Frontend qayta yig'ildi
- Qilindi: nginx — `location ^~ /admin` Node'ga proxy qiladi; undan uzunroq
  `location ^~ /admin/testun` esa eski havolalarni 301 bilan yangisiga
  yo'naltiradi (bookmark va tashqi integratsiyalar uzilmasin). Zaxira:
  `/var/www/backups/nginx-connectuz.uz-2026-09-01.bak`
- Qilindi: pm2 `ConnectAdmin` eski yo'l bilan ro'yxatga olingan edi
  (`admin/testun/server/src/index.js`) — o'chirilib yangi yo'ldan qayta
  ishga tushirildi, `pm2 save` bilan qayta yuklashga saqlandi
- Qilindi: `bot/import.php` — `API_URL` endi `https://connectuz.uz/admin/api/export`,
  `IMG_BASE` esa `https://connectuz.uz/admin` (zaxira: `/var/www/backups/bot-import.php.bak`)
- Test: `/admin`, `/admin/login`, assets, `logo.png`, `api/health`, `api/export`,
  eski (`uploads/devices/*`) va yangi (`uploads/products/*`) rasmlar, eski
  `/admin/testun/...` yo'naltirishi — hammasi jonli domendan tekshirildi
- DIQQAT: `bot/import.php` ni oxirigacha sinab bo'lmadi — botning O'Z bazasi
  ulanmayapti (`Access denied for user 'connectbot_usr'@'localhost'`). Bu
  ko'chirishga aloqasi yo'q, oldindan buzuq. API tomoni ishlayapti
- Qoldi: eski `uploads/accessories`, `uploads/devices`, `uploads/logo` (96 fayl)
  saqlab qolindi, lekin bazada ularga birorta havola yo'q — PHP davridan qolgan

## 2026-09-01 (2) — nima qilindi / nima qoldi
- Vazifa: `../bot` dagi Telegram bot va Mini App ni shu panelning bazasiga
  ulash, mahsulotlarni to'g'ri chiqarish, botni yangi token bilan ishga tushirish
- HOLAT (boshlanishida): botning `connectbot` bazasi va `connectbot_usr`
  foydalanuvchisi UMUMAN YO'Q edi — MySQL da bunday baza yo'q. Ya'ni
  do'kon ham, bot ham butunlay ishlamayotgan edi (`/bot/` → 500)
- Qaror: alohida baza tiklanmadi. Bot endi PANEL BAZASIDAN o'qiydi —
  `products`, `product_images`, `categories`, `partners`. Nusxa ham,
  sinxronizatsiya ham yo'q, shuning uchun `bot/import.php` o'chirildi
- Qilindi: `bot_` prefiksli 7 ta jadval qo'shildi (`server/migrations/
  2026-09-01-bot-tables.sql`): bot_users, bot_cart, bot_wishlist, bot_orders,
  bot_order_items, bot_notifications, bot_banners.
  `product_events.source` enum'iga `'bot'` qo'shildi
- Qilindi: cheklangan huquqli `connectbot`@localhost MySQL foydalanuvchisi.
  SELECT butun bazaga, yozish faqat `bot_*` + clients/orders/product_events/logs
  ga, `products` ga faqat UPDATE (holatni band qilish uchun)
- Qilindi: bot butunlay qayta yozildi —
  - `.botenv` — token va parol uchun yagona fayl (PHP ham, Node ham o'qiydi;
    nuqtali nom, nginx bermaydi — 403 bilan tekshirildi)
  - `db.php`, `catalog.php` (mahsulot qatlami), `tg.php` (Telegram),
    `orders.php` (buyurtma), `action.php` (API), `shop.js` (umumiy frontend)
  - sahifalar yangi sxemaga moslandi: index, katalog, product, savatcha,
    checkout, sevimlilar, buyurtmalar, notifications, profil, admin
- Qilindi: MAHSULOT KO'RSATISH tuzatildi — eski `product.php` allaqachon
  yo'q bo'lgan `specs`/`colors`/`fps`/`detail_text` ustunlarini o'qirdi,
  ya'ni xususiyatlar umuman chiqmasdi. Endi `catalog.php:spec_fields()`
  panelning `client/src/lib/specs.js` bilan BIR XIL ro'yxatdan chiqaradi
  (iPhone 11 ta, iPad 10 ta, MacBook 10 ta maydon; Aksessuar — tavsif)
- Qilindi: KIRISH parolsiz — Telegram `initData` imzosi HMAC-SHA256 bilan
  tekshiriladi. Login/parol/ro'yxatdan o'tish olib tashlandi
- Qilindi: BUYURTMA panelga tushadi — har bir mahsulot uchun alohida
  `orders` qatori (`Band qilingan`, `seller_id=NULL`), mahsulot band bo'ladi,
  `product_events` ga `source='bot'`, `logs` ga yozuv. Hammasi bitta
  tranzaksiyada, `FOR UPDATE` bilan — ikki mijoz bitta qurilmani ola olmaydi
- Qilindi: VALYUTA — mahsulot USD yoki UZS bo'lishi mumkin, ular hech qayerda
  qo'shilmaydi, savatda va buyurtmada alohida qator bo'lib chiqadi
- Qilindi: bot jarayoni `bot/Connect.js` qayta yozildi va pm2 ga qo'shildi
  (`ConnectBot`, `pm2 save` qilindi). Yangi token: @ConnectUzBot (8945877954).
  /start, /buyurtmalarim, /help, telefon raqamni qabul qilish, menyu tugmasi
  Mini App ni ochadi. Har daqiqada buyurtma holati tekshirilib, mahsulot
  sotilsa yoki bekor qilinsa mijozga xabar yuboriladi
- O'CHIRILDI: `bot/import.php` (endi kerak emas), `bot/bot.php` (eski token
  bilan webhook), `bot/promokodlar.php` va promokod bloklari (`promo_codes`
  jadvali yo'q edi), `import2.php`, `archiveR447F.tar.gz`.
  Zaxira: `/var/www/backups/bot-*.bak` va `bot-eski-fayllar-2026-09-01.tar.gz`
- Test: uchdan-uchiga sinov mahsuloti (`TEST-BOT-001`) bilan — savatga qo'shish,
  checkout, buyurtma; `orders`/`clients`/`product_events`/`logs` ga to'g'ri
  tushdi, mahsulot "Band qilingan" bo'ldi va do'kondan yo'qoldi; panelda
  "Sotildi" qilinganda mijoz tomonda "Yakunlandi" ko'rindi. 24 soatlik taymer
  to'g'ri (86364 s). Telegram imzosi: to'g'risi qabul, soxtasi rad etildi.
  Barcha sinov qatorlari o'chirildi
- QOLDI / DIQQAT:
  1. `.botenv` da `ADMIN_CHAT_ID` bo'sh — yangi buyurtma haqida admin chatiga
     xabar yuborilmaydi. Guruh id si yozilsa ishlaydi
  2. `.botenv` da `ADMIN_TG_IDS` bo'sh — `bot/admin.php` (banner boshqaruvi)
     hozir hech kimga ochilmaydi. Egasining Telegram id si yozilishi kerak
  3. Promokod imkoniyati olib tashlandi — kerak bo'lsa jadval + panel bo'limi
     bilan qaytadan qilinadi
  4. Sharh (reviews) va reyting yo'q — har bir qurilma bir dona, sotilgach
     yo'qoladi, shuning uchun sharh joyi qolmadi
  5. `bot/uploads/` da eski avatar/banner fayllari qoldi, tegilmadi

## 2026-09-01 (3) — nima qilindi / nima qoldi
- Vazifa: bot tizimda buyurtma YARATMASIN (xodim panelda qo'lda yaratadi);
  "Buyurtma berish" faqat ism va telefon so'rasin; so'rov guruhga
  inline tugma bilan tushsin; tugma bosilsa yo'qolsin; Mini App tezlashtirilsin
- Qilindi: AVTOMATIK BUYURTMA OLIB TASHLANDI. Bot endi `orders`, `clients`,
  `products`, `product_events`, `logs` jadvallariga umuman yozmaydi —
  `connectbot` MySQL foydalanuvchisidan bu huquqlar REVOKE qilindi,
  ya'ni kod xato qilsa ham baza ruxsat bermaydi
- Qilindi: `bot_orders` endi "so'rov" (ariza) ma'nosida. Yangi ustunlar:
  `tg_chat_id`, `tg_message_id`, `handled_by`, `handled_at`; status
  `Yangi` / `Bog'lanildi` (`server/migrations/2026-09-01-bot-requests.sql`)
- Qilindi: checkout soddalashtirildi — faqat Ism + Telefon (+ ixtiyoriy izoh).
  Manzil va yetkazish tanlovi olib tashlandi: xodim telefonda kelishadi.
  Mahsulotlar ro'yxati, rasmi va jami summasi sahifada ko'rinib turadi
- Qilindi: GURUHGA XABAR (`-1005336419210`) — mijoz, telefon, Telegram
  havolasi, mahsulotlar ro'yxati (har biri do'kondagi havolasi bilan),
  jami summa, izoh. Ostida bitta inline tugma: "✅ Gaplashdim"
- Qilindi: tugma bosilganda (`Connect.js` dagi `callback_query`) tugma
  butunlay olib tashlanadi, xabar oxiriga "kim va qachon gaplashdi"
  yoziladi, `bot_orders` "Bog'lanildi" bo'ladi. Ikki xodim bir vaqtda
  bossa — shart `UPDATE ... WHERE handled_at IS NULL` ning O'ZIDA,
  faqat birinchisi o'tadi, ikkinchisiga ogohlantirish chiqadi
- DIQQAT (xato bo'lardi): Telegram `entity.offset` UTF-16 birligida
  beriladi, emoji 2 birlik. Xabarni belgilab-belgilab qayta yig'sak
  emojidan keyingi barcha qalin/havolalar siljib ketardi. `rebuildHtml()`
  endi offsetlar bo'yicha KESADI — surrogat juftlik hech qachon bo'linmaydi
- Qilindi: TAKROR BOSISH himoyasi — bitta telefondan 2 daqiqada bitta so'rov
- Qilindi: TEZLIK 1 — rasm kichiklashtirgich (`bot/img.php` + nginx
  `location ^~ /bot/thumb/`). Panel rasmlari o'rtacha 450 KB, eng kattasi
  3.9 MB edi. Endi `/bot/thumb/<400|800|200>/...webp` — birinchi so'rovda
  GD yasaydi, keyin nginx diskdan beradi. Katalog sahifasi:
  9080 KB → 204 KB rasm (44 barobar). Kesh: `bot/thumb/`
- Qilindi: TEZLIK 2 — bosh sahifa va katalog endi SERVERDA chiziladi
  (`bot/_kartochka.php`). Avval sahifa bo'm-bo'sh ochilib, keyin
  kategoriyalar, so'ng har biriga alohida mahsulot so'rovi ketardi
  (1+N ta so'rov). Endi bitta SQL (`home_sections()`, ROW_NUMBER bilan)
  va nol qo'shimcha so'rov. Bosh sahifa 83 ms, katalog 110 ms
- Qilindi: barcha rasmlarga `loading="lazy"` + `decoding="async"`,
  mahsulot sahifasidagi birinchi rasmga `fetchpriority="high"`
- HOLAT: 15:53 da haqiqiy foydalanuvchi (tg_id 1690043054) eski, avtomatik
  kod bilan buyurtma bergan — `ORD-2026-00010` (panelda "Bekor qilindi"),
  `clients` id 15. Yangi kod bunday yozuv yaratmaydi; bu qator o'chirilmadi,
  kerak bo'lsa paneldan qo'lda o'chiriladi
- QOLDI / DIQQAT:
  1. **Bot hali guruhga qo'shilmagan** — `getChat -1005336419210` →
     "chat not found". @ConnectUzBot guruhga ADMIN qilib qo'shilishi kerak
     (xabar yozish + o'z xabarini tahrirlash huquqi bilan), aks holda
     so'rovlar bazaga tushadi-yu, guruhga xabar bormaydi
  2. `.botenv` da `ADMIN_TG_IDS` hamon bo'sh — `bot/admin.php` (banner)
     hech kimga ochilmaydi
  3. `bot/thumb/` kengayib boradi; hozir kichik (bir necha yuz KB).
     Kerak bo'lsa eski fayllarni tozalash uchun cron qo'shiladi

## 2026-09-01 (4) — nima qilindi / nima qoldi
- Muammo: guruhga xabar bormayotgan edi. Sabab — id noto'g'ri. Menga
  `-1005336419210` berilgandi, haqiqiysi `-5336419210` ("iPad Orsers]").
  Undan ham muhimi: guruh SUPERGRUPPAGA aylantirilgan va id yana
  o'zgargan → yakuniy id `-1004334535047`. `.botenv` shunga yangilandi
- Qilindi: `tg.php:tg_api()` endi `migrate_to_chat_id` ni o'zi qayta ishlaydi —
  guruh supergruppaga aylansa xabar YANGI id ga qayta yuboriladi (bir marta)
  va jurnalga "ADMIN_CHAT_ID ni ... ga o'zgartiring" deb yoziladi.
  Sinaldi: eski id ga yuborilgan xabar yangi guruhga yetib bordi
- Holat: bot guruhda administrator, xabar yuborish ishlayapti.
  Sinov so'rovi `CB-260901-D71A` guruhga tushdi (message_id 3),
  `bot_orders.tg_chat_id` / `tg_message_id` to'g'ri saqlandi
- Qilindi: guruhga yetib bormay qolgan 3 ta HAQIQIY so'rov qayta yuborildi.
  Shu ish uchun `bot/qayta_yubor.php` (CLI) yozildi — `tg_message_id` bo'sh
  qolgan so'rovlarni topib qayta yuboradi
- Test: "Gaplashdim" tugmasi 4 ta xabarda bosib ko'rildi — hammasi ishladi,
  holat "Bog'lanildi" ga o'tdi, `handled_by` yozildi, bot jurnalida 0 xato
- XATO topildi va tuzatildi: Node tomondagi `NOW()` UTC da yozilardi
  (`mysql2` dagi `timezone` faqat JS o'girishiga ta'sir qiladi, MySQL
  sessiyasiga emas). Natijada PHP yozgan `created_at` Toshkent vaqtida,
  Node yozgan `handled_at` esa UTC da bo'lib, 5 soat farq chiqardi —
  "gaplashildi" vaqti buyurtmadan OLDIN ko'rinardi. `bot/conn.js` ga
  panelnikiga o'xshash `SET time_zone = '+05:00'` qo'shildi, mavjud
  4 ta yozuv ham tuzatildi
