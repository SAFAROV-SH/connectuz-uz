# Operator CRM — qo'ng'iroq taxtasi

Yangi buyurtmalarni telefon orqali tasdiqlash jarayonini boshqaradigan
kanban taxta. Operator mijozga qo'ng'iroq qiladi; javob bo'lmasa
**"Javob bermadi"** tugmasini bosadi va tizim kartani keyingi "qayta
aloqa" ustuniga o'tkazib, keyingi qo'ng'iroq vaqtini belgilaydi
(1 soat → 24 soat → bekor qilish). Oxirida buyurtma tasdiqlanadi yoki
bekor qilinadi, har bir harakat esa tarixga yoziladi.

**Texnologiya:** Node.js (Express) + MongoDB + React + Tailwind + Font Awesome.
**Interfeys tili:** o'zbekcha.

Panel uch bo'limdan iborat (chap menyu):

| Bo'lim | Nima qiladi | Manba |
|---|---|---|
| **CRM** | qo'ng'iroq taxtasi (kanban) | Mongo `orders` — **yozadi** |
| **Support** | ilovadagi «Jonli chat» (AI + operator) | Mongo `ai_conversations`, `ai_messages` — **yozadi** (faqat operator javobi) |
| **Izohlar** | mahsulot izohlari: tasdiqlash, javob, rad etish | Mongo `comments`, `products` (reyting), `notifications` — **yozadi** |
| **Pochtalar** | BTS / UzPost jo'natmalari | tashqi kuzatuv API — **faqat o'qiydi** |
| **Buyurtma yaratish** | telefon orqali qabul qilingan buyurtma | Mongo `orders`, `users`, `products`, `promocodes`, `notifications` — **yozadi** |

> Loyihaning hozirgi holati, ochiq savollar va ertaga davom etish uchun
> kerakli ma'lumot — **[HOLAT.md](HOLAT.md)** da.
>
> BTS va UzPost statuslarining to'liq ma'lumotnomasi — qaysi status nimani
> anglatadi va qaysi biri harakat talab qiladi — **[STATUSLAR.md](STATUSLAR.md)** da.
>
> Tashuvchilarning O'Z API'lari (BTS `docs.bts.uz`, UzPost
> `prodapi.pochta.uz`) va to'g'ridan-to'g'ri ulanish rejasi —
> **[TASHUVCHI-API.md](TASHUVCHI-API.md)** da.

---

## Mundarija

1. [Eng muhim shart: taxta UMUMIY](#1-eng-muhim-shart-taxta-umumiy)
2. [Ishga tushirish](#2-ishga-tushirish)
3. [Baza: SINOV va JONLI](#3-baza-sinov-va-jonli)
4. [Ma'lumot modeli](#4-malumot-modeli)
5. [API](#5-api)
6. [Atomiklik](#6-atomiklik)
7. [Real-time](#7-real-time)
8. [Ustunlar](#8-ustunlar)
9. [Ko'chirish — ikki yo'l](#9-kochirish--ikki-yol)
10. [Vaqt mintaqasi tuzog'i](#10-vaqt-mintaqasi-tuzogi)
11. [Support — mijozlar bilan yozishma](#11-support--mijozlar-bilan-yozishma)
12. [Pochtalar — BTS va UzPost jo'natmalari](#12-pochtalar--bts-va-uzpost-jonatmalari)
13. [Tekshirilgan qabul mezonlari](#13-tekshirilgan-qabul-mezonlari)
14. [Buyurtma yaratish](#14-buyurtma-yaratish)
15. [Fayl tuzilishi](#15-fayl-tuzilishi)
16. [Izohlar — mahsulot izohlari moderatsiyasi](#16-izohlar--mahsulot-izohlari-moderatsiyasi)

---

## 1. Eng muhim shart: taxta UMUMIY

Bir nechta operator bitta navbat ustida ishlaydi, shuning uchun **ustun
holati serverda saqlanadi** (`orders.crmStage`), brauzerda emas.

Agar u `localStorage` da saqlansa, bir operator surgan karta boshqasida
hamon eski ustunda turardi va ikki kishi bitta mijozga qayta-qayta
qo'ng'iroq qilardi.

---

## 2. Ishga tushirish

```bash
npm install                 # server paketlari
npm run web:install         # interfeys paketlari
npm run build               # interfeysni yig'ish
npm run seed:reset          # sinov bazasini to'ldirish (pastga qarang)

pm2 start ecosystem.config.cjs && pm2 save
```

Nginx bloklari `nginx.operator.conf` da — ular **avtomatik ulanmagan**,
faylning boshidagi izohga qarang.

Ishlab chiqish rejimi (ikki oyna):

```bash
AUTH_ENABLED=false node server.js   # API, 3500-port
npm run web:dev                     # interfeys, 5173-port
```

---

## 3. Baza: SINOV va JONLI

Panel hozir **jonli bazada** ishlaydi (`MONGO_DB: 'connect-store'`) — ya'ni
buyurtmalar haqiqiy va u bazaga **yozadi**: bosqichni ko'chiradi,
tasdiqlaydi, bekor qiladi. Bekor qilish ombor qoldig'ini qaytaradi,
promokodni tiklaydi va mijozga bildirishnoma qo'yadi.

Xizmat ishga tushganda qaysi bazada ekanini jurnalga yozadi:
`⚠️ JONLI` yoki `🧪 SINOV`.

Sinov nusxasiga qaytish — `ecosystem.config.cjs` dagi bitta qator:

```js
MONGO_DB: 'connect-store-crm-test',
```

so'ng `pm2 delete OperatorCRM && pm2 start ecosystem.config.cjs`.

> ⚠️ `pm2 restart ... --update-env` **yetarli emas**: u saqlangan eski
> muhitni ishlatadi va `ecosystem.config.cjs` ni qayta o'qimaydi. Baza
> almashtirilganda `delete` + `start` kerak.

### Sinov nusxasi nima uchun

Jonli bazada `confirmationStatus:'pending'` **va** `status:'collecting'`
shartiga mos keladigan buyurtma odatda **bo'lmaydi**: tasdiqlanganlari
darhol yig'ishga ketadi, tasdiqlanmaganlari esa bekor qilinadi. Ya'ni
qo'ng'iroq navbati — chapdagi to'rtta ustun — ko'pincha bo'sh turadi va
ko'chirishni jonli ma'lumotda sinab ko'rib bo'lmaydi.

`npm run seed:reset` jonli bazadan **faqat o'qib** (mahsulot, mijoz,
promokod) alohida bazaga realistik navbat yasaydi.

---

## 4. Ma'lumot modeli

`orders` kolleksiyasiga maydonlar qo'shildi — migratsiya kerak emas,
maydoni yo'q eski hujjat `null` / `0` deb o'qiladi va avtomatik "Yangi
buyurtma" ustunida paydo bo'ladi:

| Maydon | Tip | Ma'nosi |
|---|---|---|
| `crmStage` | `'callback1' \| 'callback2' \| 'callback3' \| null` | qaysi "qayta aloqa" ustunida |
| `crmStageAt` | `Date \| null` | shu bosqichga ko'chirilgan vaqt |
| `crmStageByName` | `string \| null` | oxirgi marta kim ko'chirgan |
| `crmAttempts` | `number` (0–3) | nechta qo'ng'iroq natijasiz tugagan |
| `crmNextCallAt` | `Date \| null` | keyingi qo'ng'iroq qachon qilinishi kerak |
| `crmOwnerName` | `string \| null` | **mas'ul** operator — birinchi tegingani |
| `crmOwnerLogin` | `string \| null` | o'shaning logini |
| `crmHistory` | `Array` | harakatlar tarixi, oxirgi 50 ta |

`crmHistory` yozuvi:

```js
{ at, action, byName, byLogin, note, from, to, attempt }
//   action: 'no_answer' | 'stage' | 'note' | 'confirm' | 'cancel'
```

Tarix ATAYLAB buyurtma hujjatining ichida. Alohida kolleksiya ikkita
narsani buzardi: holat o'zgarishi va tarix yozuvi ikkita amal bo'lib
qolardi (ikkinchisi yiqilsa kim o'zgartirgani yo'qolardi), va taxta
so'rovi har karta uchun qo'shimcha bog'lanish talab qilardi.

`null` — "Yangi buyurtma" ustuni, ya'ni hali qo'ng'iroq qilinmagan.
Yakuniy ustunlar ("Tasdiqlandi" / "Bekor qilindi") bu maydonda
**saqlanmaydi** — ular `confirmationStatus` va `status` dan hisoblanadi.

> **`crmStageBy` nega `null`?** Sxemada u `users._id` ga ishora qiladi,
> lekin panelga kirish `vazifa` tizimi orqali bo'ladi va u yerdagi hisob
> Mongo foydalanuvchisi emas. Yolg'on `ObjectId` yozgandan ko'ra `null`
> qoldirib, operator nomini `crmStageByName` da saqlaymiz.

**Indekslar** (ishga tushganda avtomatik yaratiladi):
`{confirmationStatus:1, confirmedAt:-1}` va `{status:1, updatedAt:-1}` —
ikkalasi ham taxta so'rovidagi `$or` shoxlari uchun.

---

## 5. API

Hammasi `/operator/api` ostida, seans cookie'si talab qilinadi.

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `GET` | `/orders/crm` | taxtaning **oltala** ustuni — bitta javobdan |
| `PATCH` | `/orders/:id/no-answer` | `{note?}` — **javob bo'lmadi**, rejadagi keyingi urinish |
| `PATCH` | `/orders/:id/crm-stage` | `{stage, note?}` — qo'lda ko'chirish |
| `POST` | `/orders/:id/note` | `{note}` — holatni o'zgartirmasdan izoh |
| `PATCH` | `/orders/:id/confirm` | tasdiqlash |
| `PATCH` | `/orders/:id/status` | `{status:'canceled', cancelReason}` |
| `GET` | `/customers/:userId/orders` | mijozning buyurtmalar tarixi, `limit` (sukut 4) / `offset`; `meta.success` — yetkazilganlar soni |
| `GET` | `/stream` | SSE signal oqimi |
| `POST` | `/orders` | **buyurtma yaratish** — §14 ga qarang |
| `POST` | `/orders/quote` | hisob-kitob (hech narsa yozmaydi) |
| `POST` | `/orders/promo-check` | promokodni baholash (yoqmaydi) |
| `GET` | `/catalog/products` | mahsulot qidiruvi |
| `GET` | `/customers` | mijoz qidiruvi |
| `GET` | `/pickup-offices` | pochta bo'limlari |

> **`/no-answer` ga bosqich YUBORILMAYDI.** Qaysi ustunga o'tishi va
> keyingi qo'ng'iroq qachon bo'lishi serverda, `CALLBACK_PLAN` dan
> hisoblanadi. Brauzer buni o'zi hisoblasa, reja ikki joyda yozilgan
> bo'lardi va bittasi o'zgartirilganda kartadagi vaqt bazadagi bilan
> mos kelmay qolardi.

### `GET /orders/crm`

Query: `deliveryType`, `from`, `to` (ISO), `limit` (sukut 50, max 100), `offset`.

**Doimo:** to'lov kutilayotgan buyurtma chiqarib tashlanadi —
`$nor: [{paymentMethod:'click', paymentStatus:'unpaid'}]`. Bunday
buyurtma — hali buyurtma emas, tashlab ketilgan savat; operator unga
qo'ng'iroq qilsa mijozni aksincha voz kechishga undardi.

**Oraliq berilmagan** — yakuniy ustunlar so'nggi 24 soatni ko'rsatadi.
**Oraliq berilgan** — 24 soatlik oyna o'rniga o'sha oraliq ishlaydi va u
**yaratilgan vaqtga** qo'llanadi: operator "Kecha" deganda kechagi
zakazlarni ko'rishni kutadi, kecha qo'l tegizilganini emas.

### ⭐ Sana filtri QO'NG'IROQ NAVBATIGA qo'llanmaydi

Oraliq faqat **yakuniy** ustunlarga (Tasdiqlandi / Bekor qilindi)
tegishli. Chapdagi to'rtta ustun — Yangi buyurtma va uchala qayta
aloqa — undan **ozod**: tasdiqlanmagan buyurtma qancha eski bo'lsa ham
navbatda turadi.

Ilgari oraliq oltala ustunga ham qo'llanardi va bu qo'ng'iroq rejasini
buzardi: "Qayta aloqa (2)" dagi karta keyingi qo'ng'iroqni **24 soat**
kutadi, sukutdagi filtr esa 3 kunlik — ya'ni uzoq javob bermagan mijoz
taxtadan jimgina tushib qolardi va unga hech kim qo'ng'iroq qilmasdi.

**Navbat saralashda ham birinchi.** So'rovda `_navbatda` maydoni
hisoblanadi va saralash o'shandan boshlanadi. Usiz limit (100 ta)
yakuniy kartalarga ketib qolishi mumkin edi: tasdiqlanganlar
navbatdagilardan ko'p bo'lsa, qo'ng'iroq kutayotgan buyurtma javobga
umuman tushmasdi.

Sana yaroqsiz bo'lsa yoki `from > to` bo'lsa — jim yutilmaydi, aniq xato
qaytadi.

> **Nega yakuniy ustunlar ham shu endpointda?** Tasdiqlangan buyurtma
> `pending` ro'yxatidan chiqib ketadi. "Tasdiqlandi" ustuni faqat lokal
> nusxadan qurilsa, tasdiqlagan operator kartani ko'rardi, qolganlarida
> u shunchaki g'oyib bo'lardi.

---

## 6. Atomiklik

Holat o'zgartiradigan **har bir** amal — bitta shartli
`findOneAndUpdate`. "Avval o'qib, tekshirib, keyin yozish" yo'q: ikki
operator bir vaqtda bosganda ikkalasi ham tekshiruvdan o'tib, ikkalasi
ham yozib yuborardi.

Shart filtrning ichida turadi, masalan bosqich ko'chirishda:

```js
{ _id, status: 'collecting', confirmationStatus: 'pending',
  $nor: [{ paymentMethod: 'click', paymentStatus: 'unpaid' }] }
```

Hujjat topilmasa — demak boshqa operator allaqachon tasdiqlagan yoki
bekor qilgan, va aniq xato qaytadi.

**Bekor qilishda tartib muhim:** avval holat o'zgaradi (atomik), keyin
qoldiq qaytariladi. Teskari tartibda ikki operator bir vaqtda bekor
qilganda qoldiq **ikki marta** qaytarilardi.

---

## 7. Real-time

Bir operator kartani surganda qolganlarining ekrani darhol yangilanishi
kerak. Buning uchun SSE oqimiga **sof signal** ketadi:

```js
{ event: 'crm_board_changed', orderId, reason }
```

Bu signal ataylab:

- **Mongo'ga yozilmaydi** — bu holat emas, "ro'yxatni qayta so'ra" buyrug'i;
- **FCM push yubormaydi** — aks holda har kartani surishda operatorlarning
  telefoni "ding" qilardi va ular bildirishnomani o'chirib qo'yardi;
- **replay buferiga tushmaydi** — cheklangan bufer signallar bilan to'lib,
  haqiqiy xabarnomalarni siqib chiqarardi;
- **sarlavha va matn olib yurmaydi** — bildirishnomalar ro'yxatiga
  qo'shilmasligi uchun.

Signal uch joydan yuboriladi: bosqich ko'chirilganda, tasdiqlanganda va
bekor qilinganda. **Fire-and-forget** — signal yetib bormasa asosiy oqim
to'xtamaydi.

Zaxira sifatida **30 soniyalik davriy so'rov** qolgan: SSE uzilsa taxta
baribir yangilanadi.

---

## 8. Ustunlar

Chapdan o'ngga qat'iy shu tartibda. Hammasi **bitta konfiguratsiya
massividan** — `web/src/config/board.js`:

| Ustun | Shart | Rang |
|---|---|---|
| Yangi buyurtma | `crmStage = null` | `oklch(0.52 0.13 256)` ko'k-kulrang |
| Qayta aloqa (1) | `callback1` | `oklch(0.56 0.12 240)` ko'k |
| Qayta aloqa (2) | `callback2` | `oklch(0.70 0.13 70)` sariq |
| Qayta aloqa (3) | `callback3` | `oklch(0.55 0.19 25)` qizil |
| Bekor qilindi | `status = canceled` | `oklch(0.54 0.018 260)` kulrang |
| Tasdiqlandi | `confirmationStatus = confirmed` | `oklch(0.55 0.13 155)` yashil |

Rang bosqichning shoshilinchligini bildiradi: ko'kdan qizilga qarab
kuchayadi, yakunlanganlari neytral.

### Karta qaysi ustunda — hisoblanadi, saqlanmaydi

```js
if (order.status === 'canceled')                return 'canceled'
if (order.confirmationStatus === 'confirmed')   return 'confirmed'
if (order.status !== 'collecting')              return 'confirmed'   // yuborishga ketgan
if (order.crmStage)                             return order.crmStage
return 'new'
```

Uchinchi qator muhim: buyurtma yig'ilib yo'lga chiqqan yoki yetkazilgan
bo'lsa, tasdiq belgisisiz qolgan taqdirda ham u qo'ng'iroq kutmayapti.
Ansiz shunday buyurtma "Yangi buyurtma" ustunida paydo bo'lardi va
operator yo'ldagi mijozga "tasdiqlaysizmi?" deb qo'ng'iroq qilardi.

**Tartib muhim:** tasdiqlangandan keyin bekor qilingan buyurtmada
`confirmationStatus` hamon `confirmed` bo'lib qoladi. Bekor birinchi
tekshirilmasa, bunday karta "Tasdiqlandi" ustunida qolib ketardi.

### Vaqtlar

```
Yangi buyurtma   ->  FAQAT "Yaratildi: ..."
Qolgan ustunlar  ->  "Ko'chirildi: ..." VA "Yaratildi: ..."
```

Ko'chirish vaqti ustunga qarab boshqa maydondan olinadi: `callback1-3` →
`crmStageAt`, `confirmed` → `confirmedAt ?? updatedAt`, `canceled` →
`updatedAt`. Karta "Yangi buyurtma"ga qaytarilsa ko'chirish vaqti ham
o'chadi.

### Saralash

Har ustunda tepada turadigan narsa boshqa — chunki har birida operator
boshqa savolga javob qidiradi:

| Ustun | Tepada | Nega |
|---|---|---|
| Yangi buyurtma | eng **eskisi** | qo'ng'iroq navbati: eng uzoq kutgan birinchi |
| Qayta aloqa (1), (2) | qo'ng'iroq **vaqti kelgani** | hozirgina ko'chirilgan karta yana bir soat kutadi — u tepada turmasligi kerak |
| Qayta aloqa (3) | eng **uzoq osilib turgani** | rejasi tugagan, ya'ni eng ko'p pulni ushlab turgani |
| Tasdiqlandi, Bekor qilindi | oxirgi harakat | operator hozirgina nima qilganini ko'rsin |

### ⭐ Qo'ng'iroq rejasi — 1 soat, 24 soat, bekor

Mijoz telefonni ko'tarmasa, operator kartadagi **"Javob bermadi"**
tugmasini bosadi. Qolganini tizim o'zi qiladi:

| Urinish | Karta qayerga | Keyingi qo'ng'iroq |
|---|---|---|
| 1-marta javob yo'q | Qayta aloqa (1) | **1 soat**dan keyin |
| 2-marta javob yo'q | Qayta aloqa (2) | **24 soat**dan keyin |
| 3-marta javob yo'q | Qayta aloqa (3) | yo'q — bekor qilishni kutadi |

Reja **serverda** (`src/orders.js`, `CALLBACK_PLAN`) va u yerdan
o'zgartiriladi. Frontendda soatlar qayta yozilmagan: keyingi qo'ng'iroq
vaqtini server hisoblab `crmNextCallAt` da beradi, ya'ni ikki
operatorning soati farq qilsa ham kartadagi vaqt bir xil ko'rinadi.

**Kartada ko'rinadi:** nechanchi urinish ketayotgani, keyingi qo'ng'iroqqa
qancha qolgani (`1 soat 12 daqiqadan keyin`), vaqti kelgan bo'lsa qizil
`Qo'ng'iroq vaqti keldi · 12 daqiqa kechikdi`, va **mas'ul operator**.
Ustun sarlavhasida va sahifa sarlavhasida vaqti kelganlar soni turadi.

**Uchinchi urinishdan keyin avtomatik bekor qilish YO'Q.** Karta
"Qayta aloqa (3)" da qoladi va tugma "Bekor qilish" ga aylanadi, sabab
esa oldindan to'ldirilgan bo'ladi. Sabab: bekor qilish ombor qoldig'ini
qaytaradi, promokodni tiklaydi va mijozga bildirishnoma yuboradi — ya'ni
orqaga qaytarib bo'lmaydigan amal, tasodifan ikki marta bosilgan tugma
tufayli mijozga xabar ketib qolmasin.

### Harakatlar tarixi

Holatni o'zgartiradigan **har bir** amal `crmHistory` ga yoziladi: kim,
qachon, qaysi ustunga va qanday izoh bilan. Tarix buyurtma oynasida,
eng yangisi tepada.

"Javob bermadi" oynasida tayyor izohlar bor (`Ko'tarmadi`,
`Telefon o'chiq`, `Band qildi`, …) va **bittasiga bosilishi bilan**
urinish yoziladi — alohida "Tasdiqlash" tugmasi yo'q. Izohni qo'lda
yozish har qo'ng'iroqdan keyingi ish bo'lsa, operator uni oddiygina
yozmay qo'yadi va tarix bo'sh qoladi.

**Mas'ul operator** (`crmOwnerName`) — buyurtmaga **birinchi** tegingan
kishi, keyin o'zgarmaydi. Ikki operator ishlaganda bu eng kerakli
ma'lumot: usiz ikkalasi ham bitta mijozga qo'ng'iroq qilardi.

---

## 9. Ko'chirish — ikki yo'l

> **Kundalik yo'l — ko'chirish emas, "Javob bermadi" tugmasi.** Operator
> kartani qo'lda surmaydi: tugmani bosadi va tizim uni rejadagi keyingi
> ustunga o'zi o'tkazadi (§8 ga qarang). Quyidagi ikki yo'l — rejadan
> chetga chiqish uchun: operator mijoz bilan gaplashgan bo'lsa va
> kartani o'zi kerakli ustunga qo'ymoqchi bo'lsa.
>
> Qo'lda ko'chirishda urinishlar soni **ustunga tenglashadi** (oshmaydi):
> aks holda "Qayta aloqa (2)" da turgan kartada "1-urinish" deb yozilib,
> ikkalasi bir-biriga zid ko'rinardi.

**Kompyuterda:** HTML5 drag & drop. Ustun ustiga kelganda ramkasi yonadi.
`dragleave` da `relatedTarget` tekshiriladi — ichki elementga o'tganda ham
otilgani uchun shartsiz tozalansa ramka miltillardi.

**Telefonda:** kartadagi tugma pastdan ustunlar ro'yxatini ochadi. Bu
**majburiy**: HTML5 drag sensorli ekranda umuman ishlamaydi —
`dragstart` hodisasi tug'ilmaydi.

### ⭐ Yakuniy ustunlardan qaytarish (2026-09-28)

"Tasdiqlandi" va "Bekor qilindi" endi qulf emas:

| Qayerdan → qayerga | Nima bo'ladi | Endpoint |
|---|---|---|
| Tasdiqlandi → navbat ustuni | tasdiq qaytariladi (`pending` + bosqich). Qoldiqqa tegmaydi | `PATCH /orders/:id/unconfirm {stage}` |
| Tasdiqlandi → Bekor qilindi | haqiqiy bekor qilish: qoldiq, promokod qaytadi, mijozga xabar | `PATCH /orders/:id/status` |
| Bekor qilindi → istalgan ustun | **tiklash**: qoldiq SHARTLI qayta yechiladi (yetmasa rad), promokod qayta band, tasdiq oynasi bilan | `PATCH /orders/:id/reopen {target}` |

**Chegara** (`HARAKATSIZ`, serverda): jo'natmasi ochilgan, kuryer
biriktirilgan yoki yig'ish boshlangan buyurtmani navbatga qaytarib ham,
tiklab ham bo'lmaydi — u jismonan harakatda. Tasdiqlangan bunday
buyurtmani faqat bekor qilish mumkin (oynada ogohlantirish chiqadi:
posilkani alohida qaytarib olish kerak). Yetkazilgani umuman
ko'chirilmaydi. Interfeys ham shu qoidani biladi (`kochishNishonlari`,
`config/board.js`): taqiqlangan ustunda ramka yonmaydi, ko'chirish
oynasida esa sababi yoziladi.

Tiklashda mijozga avtomatik xabar yo'q (do'konda bunday turi yo'q) —
karta navbatga tushadi va operator qo'ng'iroq qiladi. Jonli bazada
o'lchandi: 155 bekor qilingandan 120 tasi tiklanadi (navbatdan bekor
qilingan 104 tasining hammasi), 35 tasining jo'natmasi ochilgan edi.

Sinov bazasida tekshirilgan: tasdiqni qaytarish, bekor → tiklash
(qoldiq 1:1 qaytib yechiladi), tasdiqlangan holda tiklash, omborda
yetmasa rad (buyurtma va qoldiq o'zgarmaydi), jo'natmali buyurtma rad,
takror bosish 409.

Bosqich ko'chirish **optimistik**: karta darhol o'tadi, server rad etsa
orqaga qaytadi. Shu paytda faqat o'sha kartada spinner turadi, butun taxta
bloklanmaydi.

Tasdiqlash va bekor qilish esa **optimistik emas** — ular qaytarib
bo'lmaydigan amallar, kartani oldindan ko'chirib qo'yish yolg'on ishonch
berardi.

---

## 10. Vaqt mintaqasi tuzog'i

Sana filtrining chegaralari **mahalliy yarim tundan** hisoblanadi:

```js
new Date(y, m - 1, d, 0, 0, 0)     // to'g'ri
new Date('2026-09-18')             // XATO — brauzer buni UTC deb o'qiydi
```

O'zbekistonda (UTC+5) ikkinchi yo'l bilan "Bugun" besh soatga siljib,
tungi zakazlar kechagi kunga tushib qolardi.

---

## 11. Support — mijozlar bilan yozishma

> **2026-10-13 dan Support «Jonli chat» ustida ishlaydi** (`ai_conversations`,
> `ai_messages`). Hozirgi xatti-harakat, navbat qoidasi va hujjat shakli —
> `src/support.js` boshidagi izohda. Qisqasi:
>
> - qator = mijoz, yozishmada uning barcha AI suhbatlari (ajratgich bilan);
> - «Operator kutmoqda»: ochiq suhbatda AI operatorni chaqirgan (`handoff`),
>   AI xato bergan (`failed`) yoki operator aralashgach mijoz yana yozgan —
>   oxirgi operator javobi / panelda yakunlashdan KEYIN;
> - javob mijozning OCHIQ suhbatiga `role:'operator'` bilan yoziladi, shakli
>   admin panelniki bilan bir xil; `ai_conversations` da `messageCount`,
>   `lastMessageAt`, `lastOperatorAt` yangilanadi. Ochiq suhbat yo'q bo'lsa — 409;
> - rasm yuborilmaydi (`ai_messages` da rasm maydoni yo'q);
> - AI operatordan keyin ham javob berishda davom etadi — bu backend xatti-harakati.
>
> Quyidagi matn ESKI `supportmessages` chati haqida (2026-10-07 dan mijoz
> yozmaydi). `uploads/support/` dagi eski rasmlar ilova uchun berilishda davom etadi.

`supportmessages` kolleksiyasi ustida ishlaydi. Bazani o'rganib chiqqanda
uchta nozik joy aniqlandi va ular butun bo'lim mantiqini belgilab berdi.

### 1. "Operator o'qidi" belgisi umuman yo'q

`readByUser` nomi chalg'itadi — u operator emas, **mijoz** o'qiganini
bildiradi. Buni bazadagi taqsimot tasdiqlaydi: mijozning **barcha 312 ta**
xabarida u `false`, ya'ni mijoz xabarlari uchun bu maydonning ma'nosi yo'q.

Shuning uchun "javob kutyapti" **saqlanmaydi, hisoblanadi**: suhbatdagi
oxirgi xabar mijozdan bo'lsa — javob berilmagan. "Nechta yangi xabar" ham
shunday: oxirgi operator javobidan keyin kelgan mijoz xabarlari soni.

### 2. Javob kutayotganlarning 37 foizi — o'lik navbat

Jonli bazada 65 ta suhbatdan 38 tasi "javobsiz" ko'rinardi. Ulardan
**14 tasi o'chirilgan hisobga** tegishli — javob yozadigan odam yo'q.

Ular navbatda qolsa, belgi hech qachon nolga tushmasdi va operator bir
haftada unga umuman qaramay qo'yardi. Shuning uchun bunday suhbatlar
ro'yxatda **ko'rinadi** (tarix kerak bo'lishi mumkin), lekin navbatga va
sanoqqa **kirmaydi**, javob maydoni esa umuman ko'rsatilmaydi.

Natijada haqiqiy navbat: **24 ta**.

### 3. Javoblar ikki kanaldan keladi

Mijozning har bir xabari Telegramga uzatiladi (`telegramMessageId` —
312/312, ya'ni istisnosiz), operatorlar odatda **o'sha yerda** javob
berishadi, bot esa javobni bazaga `operatorName` bilan qaytaradi
(`Connect Mobile | Admin` — 127 ta, `What!` — 56, `Shohijaxon Safarov` — 28).

Bu panel javobni Telegramga **yubormaydi** — faqat bazaga yozadi. Mijozning
ilovasi shu kolleksiyani o'qiydi, ya'ni javob darhol ko'rinadi. Lekin
Telegram guruhidagi hamkasb uni ko'rmaydi, shuning uchun:

- javob maydoni ostida bu cheklov **ochiq yozib qo'yilgan**;
- har bir xabarda **kim javob bergani** ko'rsatiladi;
- javob yozilishi bilan SSE orqali `support_changed` signali ketadi —
  boshqa operatorning ekrani darhol yangilanadi.

Yozilayotgan hujjat bot yozadiganiga **maydonma-maydon bir xil**:
`userId, sender, text, operatorName, readByUser, createdAt, updatedAt`.
`telegramMessageId` ataylab qo'yilmaydi — bu javobga mos Telegram xabari
yo'q, soxta ID botning javob zanjirini buzardi.

### ⭐ Suhbatni yakunlash

Har savol javob talab qilmaydi: "rahmat" deb yozilgan xabar ham
"oxirgi xabar mijozdan" holatida qoladi va suhbat navbatda abadiy
osilib turardi — belgi hech qachon nolga tushmasdi.

Shuning uchun yozishma sarlavhasida **"Yakunlash"** tugmasi bor. Bosilsa
suhbat "Javob kutmoqda" ro'yxatidan va yon menyudagi belgidan chiqadi;
ro'yxatda esa yashil ✓ bilan turadi. **Mijoz yana yozsa — o'zi
qaytadi**, buning uchun hech narsa qilish shart emas.

Yakunlash **mijozga xabar yubormaydi** — bu panelning ichki belgisi,
xolos. Aks holda "suhbatingiz yopildi" degan xabar mijozni yana yozishga
majburlardi.

**Qanday saqlanadi.** Alohida kolleksiyada — `supportthreadstates`,
`_id` sifatida `users._id`:

```js
{ _id: <userId>, closedAt, closedByName, closedByLogin, createdAt, updatedAt }
```

Uni `supportmessages` ga yozib bo'lmaydi va buning ikkita sababi bor:
kolleksiyani **mijozning ilovasi o'qiydi** (xizmat xabari uning chatida
oddiy xabar bo'lib chiqib qolardi), va hujjat shakli Telegram boti
yozadigani bilan aynan bir xil bo'lishi kerak.

Saqlanadigan narsa — yakunlangan **vaqt**, `closed: true` bayrog'i emas.
Shu sababli "mijoz yana yozsa qaytsin" shartini alohida tozalash kerak
emas: yangi xabar yakunlash vaqtidan keyin kelgani uchun suhbat
o'z-o'zidan navbatga qaytadi. Bayroq bo'lganda uni **har** yangi xabarda
o'chirib qo'yish kerak bo'lardi, holbuki xabarni bot yozadi va u bu
kolleksiya haqida umuman bilmaydi.

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `PATCH` | `/support/threads/:userId/closed` | `{closed: true\|false}` |

### Saralash — oxirgi harakat tepada

Telegramdagidek: suhbatda kim yozgani muhim emas, eng oxirgi xabar qaysi
suhbatda bo'lsa, o'sha birinchi qatorga chiqadi. Operator kimgadir javob
yozsa, o'sha suhbat darhol tepaga ko'chadi; keyin boshqa mijoz yozsa, endi
u tepaga chiqadi.

Avval "javobsizlar tepada" edi — undan voz kechildi: javob yozilgan zahoti
suhbat ro'yxatning o'rtasiga tushib ketardi va operator hozirgina yozgan
xabarini qayta topolmasdi. Navbatni alohida ko'rish uchun
**"Javob kutmoqda"** filtri bor.

### Rasm yuborish

Uch yo'l bilan tanlanadi va uchalasi bitta joyga keladi:

- maydon yonidagi **tugma**;
- matn maydoniga **Ctrl+V** (skrinshotni avval faylga saqlash shart emas);
- rasm tanlangach, pastdagi maydon **caption** ga aylanadi (matn ixtiyoriy).

Tanlangan rasm yuborishdan oldin ko'rinadi — operator nima
yuborayotganini bilmasa, noto'g'ri skrinshot ketib qolardi.

**Saqlanishi.** `sharp` bilan WebP ga o'giriladi (eni/bo'yi 1600 px gacha,
sifat 82). Bazadagi mavjud support rasmlari ham `.webp`, ya'ni format bir
xil qoladi; telefondan kelgan 3–5 MB li rasm esa chatda bir necha marta
kichrayadi. `rotate()` EXIF burchagini hisobga oladi — rasm yonboshlab
turmaydi.

**Havola MUTLAQ bo'lishi shart.** U `supportmessages.imageUrl` ga yoziladi
va uni **mijozning ilovasi** yuklaydi — ilova bizning saytda emas, ya'ni
`/operator/uploads/...` ko'rinishidagi nisbiy havola u yerda ochilmasdi.
Manzil `PUBLIC_URL` bilan mutlaq qilib yoziladi
(sukut: `https://connectuz.uz`).

**Fayllar seanssiz beriladi** (`/operator/uploads/support/`, nginx diskdan
to'g'ridan uzatadi) — aks holda mijozning ilovasi rasmni yuklay olmasdi,
unda bizning cookie yo'q. Himoya boshqacha: fayl nomida 16 baytlik
tasodifiy qism bor.

Chegaralar: 12 MB, bitta fayl, faqat JPG/PNG/WebP/GIF/HEIC (tekshiruv MIME
bo'yicha — kengaytmaga ishonib bo'lmaydi).

### Interfeys

Chapda suhbatlar ro'yxati, o'ngda yozishma. Telefonda bir vaqtda bittasi
ko'rinadi.

- qidiruv: ism, telefon yoki xabar matni bo'yicha (Enter bilan qo'llanadi);
- yozishma ustida mijozning **so'nggi 5 buyurtmasi** — savollarning katta
  qismi aynan buyurtma haqida, operator boshqa bo'limga o'tib qidirmasin;
- rasm yuborilgan xabarlar ko'rinadi va bosilsa to'liq ochiladi;
- Enter — yuborish, Shift+Enter — yangi qator;
- yon menyuda javob kutayotganlar soni belgisi.

### Endpointlar

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `GET` | `/support/threads` | suhbatlar (`filter=unanswered`, `q`, `limit`) |
| `GET` | `/support/threads/:userId` | yozishma + mijoz + so'nggi buyurtmalar |
| `POST` | `/support/threads/:userId/reply` | `{text}` yoki `multipart` (`text` + `image`) |

Indeks: `{ createdAt: -1 }` — ro'yxat butun kolleksiyani shu maydon
bo'yicha saralaydi, usiz har ochilganda hamma xabar xotirada saralanardi.

---

## 12. Pochtalar — BTS va UzPost jo'natmalari

Tashqi **kuzatuv API'si** ustida ishlaydi:
`https://gateway.connectmobile.uz/api/tracking`.

### Nega backend orqali o'tadi

API JWT talab qilmaydi — uning o'rniga **IP oq ro'yxati** ostida turadi va
faqat shu serverning manzilidan (`46.62.164.207`) javob beradi. Operatorning
brauzeri boshqa IP'dan chiqadi, ya'ni u API'ni to'g'ridan chaqirsa `403`
olardi.

Shuning uchun panel so'rovni o'z backendiga yuboradi, backend esa uni
`src/tracking.js` orqali uzatadi. Yon ta'siri foydali: kuzatuv API'sining
manzili va kaliti brauzerga umuman chiqmaydi.

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `GET` | `/tracking/dictionary` | holatlar, ranglar, BTS kodlari, UzPost statuslari |
| `GET` | `/tracking/stats?days=30` | sanoq kartalari |
| `GET` | `/tracking/shipments` | `carrier`, `state`, `q`, `from`, `to`, `sort`, `limit`, `offset` |
| `GET` | `/tracking/shipments/:key?live=true` | bitta jo'natma (+ jonli tekshiruv) |
| `POST` | `/tracking/shipments/batch` | 100 tagacha identifikator |
| `GET` | `/orders/:id/items` | buyurtma **tarkibi** — kuzatuv API'sidan emas, o'z bazamizdan |

Sozlama: `TRACKING_URL`, `TRACKING_API_KEY` (ixtiyoriy), `TRACKING_TIMEOUT_MS`.

### Bu bo'lim hech narsa o'zgartirmaydi

> Istisno — **yashirish** (pastda): u faqat panelning o'z ro'yxatini
> o'zgartiradi, tashuvchiga va bazaga tegmaydi.

Kuzatuv API'sining o'zi ham faqat o'qiydi: buyurtma statusini yozmaydi,
push yubormaydi, stok va promokodga tegmaydi, jo'natma yaratmaydi.
Statuslarni yangilash boshqa oqimning ishi (BTS webhook va poller) — bu
sahifa o'sha natijani ko'rsatadi, xolos. Shuning uchun bu yerda birorta
ham "saqlash" tugmasi yo'q.

### ⭐ Yashirish — yagona "yozuv", lekin tashuvchiga tegmaydi

Operator keraksiz jo'natmani (ish bitgan, eski, sinov) ro'yxatdan
chiqarishi mumkin: qatordagi 👁‍🗨 tugmasi yoki belgilanganlar panelidagi
**"Yashirish"**. Tashuvchidan ham, do'kon bazasidan ham hech narsa
o'chmaydi — ro'yxat panelning o'zida, `data/tracking-hidden.json` da
(`src/tracking-hidden.js`).

- Yashirilgan jo'natma ro'yxatda, sanoq kartalarida, qidiruvda va
  jonli tekshiruvda **qatnashmaydi** (tashuvchiga ortiqcha so'rov ham
  ketmaydi). To'liqlik tekshiruvi ("Ro'yxat chala") esa API bergan
  barcha qatorlar bo'yicha qoladi — yashirish uni buzmaydi.
- **Umumiy**: bir operator yashirgani hammada yashirinadi
  (`tracking_hidden_changed` SSE signali). Kim va qachon yashirgani
  saqlanadi.
- **Qaytariladi**: yashirgandan keyin chiqadigan xabardagi "Qaytarish",
  yoki sarlavhadagi "N ta yashirilgan" → har biri yoki hammasi.
  Bu ko'rinish serverdagi ro'yxatdan chiziladi, ya'ni sana oralig'idan
  chiqib ketgan jo'natma ham qaytariladi.
- Fayl atomar yoziladi (vaqtinchalik fayl + `rename`), amallar navbat
  bilan bajariladi — ikki operator bir vaqtda bossa yozuv yo'qolmaydi.

Endpointlar: `GET /tracking/hidden`, `POST /tracking/hidden {items}`,
`POST /tracking/hidden/restore {ids}`.

### ⭐ Holat guruhi — PANELDA hisoblanadi

API har jo'natma uchun holatni **ikki darajada** qaytaradi:

| Maydon | Nimani beradi | Misol |
|---|---|---|
| `statusLabel` | tashuvchining **aniq** holati | `Olishga tayyor` |
| `state` | 8 ta **qo'pol** guruhdan biri | `in_transit` |

Jadvalda **aniqi** ko'rsatiladi (`holatMatni`), guruh esa sanoq
kartalari, rang va filtr uchun ishlatiladi.

**Guruhni endi panel hisoblaydi** (`holatGuruhi`, `config/tracking.js`),
API'niki emas. Sabab — API lug'atidagi xato: `ready_for_issue` ning
guruhi `in_transit`. Ya'ni pochta bo'limida **mijozni kutayotgan**
jo'natma "Yo'lda" kartasi ichida sanalardi. Operator "hali yo'lda" deb
aytardi, holbuki mijoz borib olsa bo'lardi; jo'natma esa bo'limda yotib,
muddati tugab, orqaga qaytardi.

> **Ilgari bunga e'tiroz bor edi va u endi kuchda emas.** "Guruh serverda
> hisoblansa, kartaga bosilganda serverdan boshqa to'plam kelardi" —
> to'g'ri edi, lekin `state` serverga **umuman yuborilmaydi**: ro'yxat
> to'liq yuklanadi va kartalar ham, filtr ham bitta funksiyadan chiqadi.

**Panelning guruhlari** — "jo'natma qayerda" emas, **"men nima qilishim
kerak"** bo'yicha. Tashuvchining ichki bosqichlari ("Qopga joylandi",
"Saralash markazida") operator uchun bitta narsani anglatadi: kutasan.

| Guruh | Nimani o'z ichiga oladi | Harakat kerakmi |
|---|---|---|
| **Olishga tayyor** | `ready_for_issue`, `ready_for_pickup`; olib ketish buyurtmasida BTS 800 va `ready_for_delivery` | ✅ mijozga "borib oling" deyish |
| **Muammo** | `failed` guruhi + `first_delivery_attempt`, `recipient_not_available`, `bad_recipient_address`, `recipient_mobile_*`, `cod_not_ready`, `on_hold`, `postponed`, `partially_delivered` | ✅ mijoz bilan bog'lanish |
| **Qaytmoqda** | `return` o'zagi bor har qanday status | ✅ omborga qabul qilish |
| **Bizda turibdi** | `created` — `unassigned`, BTS 100, `at_sender` … | — |
| Yo'lda | qolgan `in_transit` | — |
| **Mijoz oldi** | `delivered` (`partially_delivered` dan tashqari) | — |
| Bekor qilindi | `canceled` | — |
| Noma'lum | lug'atda yo'q status | ✅ lug'atga qo'shish kerak |
| ~~Jo'natma ochilmagan~~ | `not_created` | **ro'yxatga kirmaydi** — pastga qarang |

### ⭐ Jo'natmasi ochilmagan buyurtma ro'yxatga KIRMAYDI

`not_created` — tashuvchida (BTS/UzPost) bunday jo'natma **umuman
yo'q**. Tekshirildi: bu guruhdagi **48 qatorning birortasida ham
shtrix-kod yo'q**. Ya'ni bu pochta jo'natmasi emas, shunchaki
buyurtma — Pochtalar bo'limining vazifasi esa jo'natmalarni kuzatish.

Shuning uchun bunday qatorlar sanoq kartalariga ham, jadvalga ham,
qidiruvga ham tushmaydi: 264 ta yozuvdan **216 tasi** ko'rsatiladi.

> **Bitta istisno — sarlavhadagi ogohlantirish.** 48 tadan **46 tasida**
> buyurtma holati `in_transit` yoki `delivered`, ya'ni do'kon uni
> "yo'lda" deb biladi, tashuvchida esa jo'natma yo'q. Bu tizimdagi
> nosozlik (HOLAT.md §3.2, ~8,7 mln so'm) va uni jimgina yashirish eng
> yomon variant, shuning uchun soni sarlavhada qizil bilan turadi.

### ⭐ "Jo'natuvchida", "Biriktirilmagan", "Yaratildi" — bittaga birlashtirildi

Bu uchta status tashuvchining **ichki atamasi** va operator ularni
o'qib nima qilishi kerakligini bilmasdi: nimaga biriktirilmagan? kim
jo'natuvchi? nima yaratildi?

Uchalasi ham **bitta narsani** anglatadi — jo'natma ochilgan, lekin
tashuvchi uni hali olib ketmagan, ya'ni **mahsulot hamon bizda**:

| Tashuvchi | Xom status | API matni | Soni |
|---|---|---|---|
| UzPost | `unassigned` | Biriktirilmagan | 11 |
| BTS | kod `100` | Jo'natuvchida | 10 |
| BTS | *(kodsiz, xomsiz)* | Yaratildi | 2 |

Endi uchalasi ham **"Tashuvchi hali olmagan"** deb ko'rsatiladi, guruh
esa **"Bizda turibdi"**. Xom status yo'qolmaydi — u tafsilot oynasida
turadi.

> Qoida xom qiymatga emas, **guruhga** bog'langan (`state === 'created'`):
> yuqoridagi uchtadan bittasida `statusRaw` ham, `statusCode` ham `null`
> (BTS shunday yuboradi), ya'ni kalit bo'yicha jadval uni topa olmasdi.

### ⭐ "Yetkazildi" nima degani — aniqlashtirildi

Bu yozuv **ikki xil o'qilardi** va bu eng qimmat chalkashlik edi:

> "Yetkazildi" = bo'limga yetib bordi, mijoz kelib olsin?
> Yoki = mijoz allaqachon olib ketdi?

Jonlidagi 264 buyurtmaning **223 tasi olib ketish**, yakunlangan 48
jo'natmaning esa **47 tasi** aynan shunday. Ya'ni bu istisno emas,
odatdagi holat. Birinchi ma'noda tushunilsa, operator mahsulotni
**allaqachon olgan** mijozga "kelib oling" deb qo'ng'iroq qilardi.

**Shart aniq va bitta:** tashuvchi mijozga topshirilganini **tasdiqlagan**
bo'lsa — BTS kod `1200`, UzPost `issued_to_recipient` / `issued` /
`delivered`. "Bo'limga yetib keldi" bu guruhga **kirmaydi**: bo'limda
kutayotgan jo'natma "Olishga tayyor" da turadi.

| Qayerda | Nima yoziladi |
|---|---|
| Sanoq kartasi | **"Mijoz oldi"** ("Yetkazildi" emas) |
| Jadval qatori — olib ketish | **"Mijoz olib ketdi"** |
| Jadval qatori — uyga yetkazish | "Yetkazildi" |
| Vaqt chizig'i (olib ketish) | **"Mijoz olib ketdi"** |
| Tafsilot oynasi | to'liq izoh: kim tasdiqlagan, qaysi kod bilan va bu nima **emas**ligi |

> **Bir ma'noga bir matn.** Ilgari faqat umumiy "yetkazildi"
> aniqlashtirilardi va jonlida 24 ta qator "Mijoz olib ketdi", 23 tasi
> esa "Mijozga topshirildi" deb turardi — bir xil holat, ikki xil
> yozuv. Operator ro'yxatni kezganda bu farqni **ma'noli** deb o'ylab,
> orasida nima farq borligini qidirardi. Endi olib ketish
> buyurtmasidagi yakun har doim bitta matn bilan ko'rsatiladi.
>
> **Diqqat:** BTS "bo'limga yetib keldi" signalini bizga **umuman
> yubormaydi** (faqat 100, 300, 1200, 1400 keladi). Ya'ni BTS
> jo'natmasi bo'limda mijozni kutayotganini panel bilmaydi — u to'satdan
> "Mijoz oldi" ga o'tadi. Bu gateway/BTS tomonidagi kamchilik,
> STATUSLAR.md §7 dagi 2-band.

Birinchi uchtasi sahifaning tepasida, **"Harakat kerak"** sarlavhasi
ostida turadi; qolganlari pastda, alohida qatorda — ular ma'lumot, ish
emas.

**Guruhlar bir-birini istisno qiladi.** Har jo'natma aynan bittasiga
tushadi, ya'ni kartalardagi sonlar yig'indisi doim jadvaldagi qatorlar
soniga teng. Jonli ma'lumotda tekshirildi (2026-09-20, 264 qator):
5 ta `ready_for_issue` va 1 ta `first_delivery_attempt` "Yo'lda" ichidan
ajratib olindi, yig'indi esa 264 bo'lib qoldi.

### Qotib qolgan jo'natmalar

Status "Yo'lda" bo'lishi mumkin va u to'g'ri ko'rinadi — lekin **35
kundan beri** o'zgarmayotgan bo'lsa, jo'natma yo'lda emas, qotib
qolgan. Statusning o'zi buni hech qachon aytmaydi: tashuvchi "qotib
qoldim" degan status yubormaydi.

Shuning uchun jadvalda **"Harakatsiz"** ustuni bor (necha kundan beri
`order.updatedAt` o'zgarmagan) va u 7 kundan oshsa qizil bo'ladi.
Tepadagi **"Qotib qolgan"** tugmasi shundaylarni ajratib ko'rsatadi.

> Bu tugma ataylab **karta emas**, uzuq chiziqli qoplama filtr: qotgan
> jo'natma baribir biror guruhda turadi ("Yo'lda", "Olishga tayyor"),
> ya'ni uni karta qilish yuqoridagi "yig'indi teng" qoidasini buzardi.

### ⭐ Qidiruv — PANELDA, telefonning oxirgi 4 raqami bilan ham

Qidiruv serverga **yuborilmaydi**. Sabab: kuzatuv API'sining `q`
parametri faqat buyurtma raqamini topadi. Tekshirildi (2026-09-20):

| So'rov | API natijasi |
|---|---|
| `ORD-BH2MDY6Y` | 1 ta qator |
| `BH2MDY` | 1 ta qator |
| `+998915689779` — **o'sha buyurtmaning telefoni** | **0 ta** |
| `Sulton` — **o'sha buyurtmaning egasi** | **0 ta** |

Ro'yxat esa panelda to'liq yuklanadi, ya'ni qidiruvni shu yerda qilish
ham tezroq (so'rovsiz, **harf yozilishi bilan** — Enter kutilmaydi), ham
kengroq: buyurtma raqami, shtrix-kod, tashuvchi ID'si, qabul qiluvchi
ismi, punkt nomi, manzil va **telefon** bo'yicha topadi.

**Telefonning oxirgi 4 raqami.** Mijoz telefonda "oxirgi to'rt raqami
9779" deb aytadi — to'liq raqamni eslab o'tirmaydi. Shuning uchun raqamli
so'rov telefonning **ichidan** qidiriladi: `9779` ham, `915689779` ham,
`+998 91 568 97 79` ham bir xil topadi. Uchtadan qisqa raqam matn
sifatida qidiriladi — aks holda u deyarli hamma qatorga mos kelib,
natija emas shovqin berardi.

### ⚠️ Xom kalit ekranga chiqib qolgan edi — `knownStatus` tuzog'i

Operator ekranida `ready_for_delivery` degan yozuv chiqdi. Sabab
oddiy, lekin topish qiyin edi:

1. saqlangan yozuvda `knownStatus: false` (API bu statusni bilmaydi);
2. **jonli tekshiruv javobida `knownStatus` maydoni umuman yo'q**;
3. panel jonli javobni qator ustiga yozganda uni `undefined` qilib
   qo'yardi;
4. `knownStatus !== false` sharti `undefined` da ham o'tadi — ya'ni
   tarjimasiz status "tarjima qilingan" deb hisoblanib, xom kalit
   to'g'ridan-to'g'ri ekranga chiqardi.

Ikki joyda tuzatildi:

- jonli javob `knownStatus` haqida hech narsa demasa, **saqlangan
  qiymat o'z joyida qoladi** (`j.knownStatus ?? r.shipment.knownStatus`);
- bayroqqa ishonish o'rniga **matnning o'ziga** qaraladi: `snake_case`
  ko'rinishidagi, faqat kichik lotin harfi va pastki chiziqdan iborat
  matn tarjima emas, kalit (`xomKalitmi`). BTS'ning "Yetkazildi" si bu
  qoidaga tushmaydi, ya'ni haqiqiy tarjimalar zarar ko'rmaydi.

> **`NOMALUM_STATUS` — vaqtinchalik.** Tashuvchi lug'atga kirmagan status
> yuborsa (`knownStatus:false`), panel xom qiymatni ko'rsatishga majbur
> bo'ladi. Shu jadval faqat **jonlida haqiqatan uchragan** va API
> bilmagan statuslarni tarjima qiladi — endi tarjima bilan birga
> **guruhini** ham beradi, aks holda bunday jo'natma "Noma'lum" kartasiga
> tushib, operator uchun amalda yo'qolardi. Har qatori — gateway
> lug'atidagi kamchilik; u yerga qo'shilgach bu yerdan o'chiriladi. API
> tarjimasi **doim ustun** turadi, ya'ni jadval eskirsa ham zarar
> qilmaydi.

### Qaytayotgan jo'natmalar

Qaytish deb **faqat tashuvchining o'zi** "qaytaryapman" degan holat
hisoblanadi: `returned_to_origin`, `returned_to_sender`, `returning`,
`to_be_returned` va h.k. — hammasida `return` o'zagi bor, boshqa hech
bir statusda u uchramaydi.

> **Avvalgi qoida xato edi.** "Topshirilgan, keyin bekor qilingan —
> demak qaytadi" deb hisoblangan va 23 ta chiqqan. Har biri
> tashuvchidan **jonli so'ralganda** ma'lum bo'ldi:
>
> | Nima deb hisoblangan | Jonli javob | Haqiqat |
> |---|---|---|
> | UzPost, bekor (9 ta) | `cancelled` | UzPost jo'natmani bekor qilgan, yo'lga chiqmagan |
> | BTS "Yuboruvchida" (5 ta) | `null` | BTS bu jo'natmani **umuman bilmaydi** |
>
> Ya'ni bekor qilingan buyurtmaning mahsuloti ko'p hollarda hech
> qayerga ketmagan. Ularni "qaytyapti" deb ko'rsatish omborchini yo'q
> posilkani kutishga majbur qilardi.

Guruh (`state`) emas, **xom status** tekshiriladi: buyurtma bekor
qilingan bo'lsa guruhni buyurtma holati bosib ketadi va jo'natma
qaytayotgani ko'rinmay qolardi. Bunday qatorga **"qaytyapti"** belgisi
qo'yiladi.

### API nimani beradi: buyurtmalarni, tashuvchi bazasini EMAS

Bu chegarani bilmasdan "jo'natma yo'qolibdi" degan xulosa chiqariladi.

`/shipments` — kuzatuv API'sining ro'yxati — **bizning buyurtmalar**
ustida ishlaydi, BTS yoki UzPost'ning o'z bazasi ustida emas.
Tekshirildi (2026-09-19):

| Manba | Soni |
|---|---|
| `/shipments` parametrsiz `meta.total` | **262** |
| Mongo: `orders` da `deliveryType` ∈ {bts, uzpost} | **262** |

Raqamlar **aynan** mos. Ya'ni API har bts/uzpost buyurtmasi uchun
bitta qator beradi — shu jumladan jo'natmasi hali ochilmagan 150 tasi
uchun ham (shtrix-kodi bor-yo'g'i 112 ta).

> **Oqibati:** tashuvchining panelida bor, lekin bizning `orders` da
> yo'q jo'natma bu ro'yxatda **hech qachon** ko'rinmaydi. Bunday
> jo'natmani panel tomondan chiqarib bo'lmaydi — u API'ga umuman
> kirmaydi.

### To'liqlik kafolati

Panel API bergan qatorlarning **hammasini** oladi, hech narsani
filtrlamaydi:

- sana oralig'idan tashqari hech narsa kesilmaydi (sukut — **1 oy**,
  "Hammasi" tugmasi butun tarixni ochadi);
- tashuvchi va qidiruv — bo'sh;
- `state` serverga **umuman yuborilmaydi**, holat bo'yicha ajratish
  panelda qilinadi;
- bo'laklar avtomatik yuklanadi, bo'lak hajmi API ruxsat etgan
  maksimum (**200**);
- bo'laklar `orderId` bo'yicha takrorsizlantiriladi — tekshirildi,
  262 ta qatordan hech biri tushmaydi (`orderId` yo'q yoki takroriy
  qator 0 ta).

Yuklangan qator API aytgan `meta.total` dan kam chiqsa, sarlavhada
qizil **"Ro'yxat chala: N / M"** yoziladi. Chala ro'yxatni to'liqdek
ko'rsatish eng yomon holat: operator yo'q jo'natmani qidirib yurardi.

### Jonli yangilash — har ochilishda

Ro'yxat gateway **saqlagan** holatni beradi va u eskirgan bo'lishi
mumkin. Shuning uchun panel ochilganda `POST /tracking/live-refresh`
chaqiriladi: holatlar **tashuvchidan** qayta so'raladi va qatorlar
ustiga yoziladi. Sahifa saqlangan ma'lumot bilan darhol ochiladi,
jonli javob kelgach o'zi yangilanadi.

Natija (261 jo'natma): 113 tasida shtrix-kod bor, 95 tasiga tashuvchi
javob berdi, **7 tasining holati saqlangandan farq qildi** — jumladan
`MM215388278UZ`: `unassigned` → `returned_to_origin`.

> ⚠️ **Jonli tekshiruv FAQAT hamma bo'lak yuklangach boshlanadi.**
> Bo'laklar ketma-ket keladi (100 → 200 → 261) va ro'yxat har safar
> o'sadi. Shartsiz qoldirilsa, jonli so'rov har o'sishda qaytadan
> yuborilardi — 113 ta o'rniga ~360 ta so'rov, va gateway cheklovga
> tushirardi. Brauzerda aynan shunday bo'lgan: sarlavhada doimo "bir
> qismi eski holatda" turardi.

> ⚠️ **Gateway jonli so'rovlarni CHEKLAYDI.** O'lchandi: qamrov 8
> bo'lganda 40 tadan 10 tasi rad etildi va keyingi bir daqiqa davomida
> **hamma** jonli so'rov yiqildi. Ketma-ket yuborilganda 66 ta so'rov
> 9.7 soniyada muammosiz o'tdi — ya'ni cheklov umumiy songa emas,
> **bir vaqtdagi zichlikka** qo'yilgan.
>
> Shuning uchun `JONLI_QAMROV = 2`, natija 90 soniya keshda turadi va
> cheklov xabari kelsa qolgan so'rovlar **to'xtatiladi** (jazo oynasini
> uzaytirmaslik uchun). Bunday holatda sarlavhada "bir qismi eski
> holatda" deb yoziladi.

> ⚠️ **Bo'sh javob saqlangan holat ustiga YOZILMAYDI.** Ba'zi BTS
> jo'natmalariga tashuvchi bo'sh javob beradi (jo'natma uning bazasidan
> o'chgan) — o'lchovda 12 ta. Uni yozib yuborilsa qatorda status umuman
> yo'qolardi, ya'ni operator oldingi ma'lumotdan ham ayrilardi.

> ⚠️ **Poller bekor qilingan buyurtmani kuzatishdan to'xtaydi.** Buyurtma bekor
> qilingach poller statusni yangilashdan to'xtaydi. `MM215388278UZ`
> bazada `unassigned` bo'lib turibdi, UzPost esa jonli so'rovda
> `returned_to_origin` deydi. Ro'yxat saqlangan ma'lumotdan o'qigani
> uchun bunday jo'natma sanoqqa kirmaydi — haqiqatni tafsilot
> oynasidagi **"Tashuvchidan tekshirish"** tugmasi ko'rsatadi.
> To'liq yechish pollerning ishi.

### Sanoq kartalari — panelda hisoblanadi

Kartalar ilgari `/stats` dan kelardi va ro'yxat bilan **uzilib
qolardi**: `/stats` oxirgi 30 kunni sanardi, ro'yxat esa sana filtriga
bo'ysunardi; qaytgan jo'natmani u tashuvchining so'ziga qarab sanardi
("Qaytarildi: 3", aslida 23).

Endi kartalar ham, ro'yxat ham **bitta massivdan** chiqadi va
`holatGuruhi()` bilan ajratiladi — kartalardagi sonlar yig'indisi doim
qatorlar soniga teng, ya'ni ular hech qachon farq qilmaydi.

`state` endi **serverga yuborilmaydi**: API uni sahifa olingandan keyin
qo'llardi (`meta.filteredByState`) va son chala chiqardi.

Sonlar to'liq bo'lishi uchun bo'laklar **o'zi yuklanadi**
(`MAX_AVTO_SAHIFA` = 10). To'siqqa yetilsa sarlavhada "sanoq chala" deb
yoziladi — jim qolib yolg'on son ko'rsatmaydi.

### ⭐ Buyurtma tarkibi — O'Z bazamizdan

Operator "bo'limga borib oling" deb qo'ng'iroq qilayotganda mijoz
**nimani** kutayotganini bilishi kerak. Kuzatuv API'si buni bermaydi:
uning javobidagi `order` obyektida faqat summa, to'lov turi va sanalar
bor (tekshirildi).

Shuning uchun tafsilot oynasi mahsulotlarni alohida so'raydi —
`GET /orders/:id/items`, `orderId` ni gateway javobining o'zi beradi va
u shu Mongo'dagi `orders._id`.

**Nega ro'yxatga qo'shilmagan:** tarkib faqat oyna ochilganda kerak.
Har qator uchun yuklansa, 216 ta jo'natma 216 ta baza so'roviga
aylanardi. Oyna ochilgach javob keshda qoladi (10 daqiqa) — tarkib
o'zgarmaydi, buyurtma allaqachon yig'ilib jo'natilgan.

**Xato oynani yiqitmaydi.** Panel sinov bazasida ishlayotgan bo'lsa,
gateway bergan `orderId` u yerda topilmaydi. Shunda faqat shu blok
xato matnini ko'rsatadi, jo'natmaning qolgan ma'lumoti joyida qoladi.

Mahsulot qatorini yasash `src/orders.js` dagi `mahsulotlar()` da —
taxta bilan **bitta** funksiya. Ikki joyda takrorlansa, variantni
topish sharti (rang + model) bittasida tuzatilib, ikkinchisida eskirib
qolardi.

### Statuslar tarixi YO'Q

Tashuvchining har bir hodisasi (trassaga chiqdi, saralashga tushdi, yetib
bordi, mijozga SMS ketdi) **hech qayerda saqlanmaydi**:

- gateway faqat **joriy** holatni beradi; `/shipments/:key/events` yo'q;
- Mongo'dagi `orders` da ham faqat `shipmentStatusName` — bitta qiymat,
  massiv emas;
- vaqt chizig'idagi `status_changed` — **oxirgi** o'zgarish, bittasi.

Ya'ni "qaysi kuni saralashda edi" degan savolga panel javob bera olmaydi
va buni panel tomonidan tuzatib ham bo'lmaydi: tarixni **poller**
yozishi kerak, u esa gateway'da.

### Status MATNI — API'dan, guruh — paneldan

Statusning o'zbekcha nomi jo'natmaning **o'z javobida** keladi
(`statusLabel`), ya'ni tarjima jadvali frontendda takrorlanmagan.
Tashuvchi yangi status qo'shganda uni faqat gateway lug'atiga qo'shish
kerak.

`/tracking/dictionary` **endi so'ralmaydi**: undan faqat guruhlar
ro'yxati va rang kalitlari olinardi, guruhlar esa endi panelda
(`GURUHLAR`, `config/tracking.js`). Endpoint o'z joyida qoldi — u
boshqa iste'molchiga kerak bo'lishi mumkin.

`config/tracking.js` da uchta narsa bor: guruhlar ro'yxati va ularning
ranglari, statusni guruhga aylantiradigan qoidalar (`holatGuruhi`), va
API bilmagan statuslarning vaqtinchalik tarjimasi.

`knownStatus: false` bo'lsa (va bizda ham tarjimasi bo'lmasa) yonida
ogohlantirish belgisi chiqadi va xom qiymat (`statusRaw`) ko'rsatiladi,
sarlavhada esa "N ta tanilmagan status" deb sanab turiladi.

### Nozik joylar

**`meta.total` — filtrsiz son.** `state` hisoblanadigan qiymat, shuning
uchun u sahifa olingandan **keyin** qo'llanadi va `meta.filteredByState:
true` bo'ladi. Bunday holatda sarlavhada "jami N ta" **yozilmaydi** —
faqat "N ta ko'rsatilmoqda".

**Ro'yxat sahifalab olinadi.** API `limit` ni **200** da cheklaydi
(undan oshsa `422`), jo'natmalar esa undan ko'p — ya'ni "hammasini bitta
so'rovda olish" yo'li yo'q. Ro'yxat `PAGE_SIZE` (100) tadan `offset`
bilan olinadi, "Yana yuklash" tugmasi keyingi bo'lakni qo'shadi, tugma
esa API'ning o'z `meta.hasNextPage` javobiga qarab ko'rinadi.

Bo'laklar `orderId` bo'yicha **takrorsizlantiriladi**: saralash "eng
yangi" bo'lsa, ikki so'rov orasida yangi jo'natma kelib qolsa hammasi
bir pog'ona suriladi va chegaradagi yozuv ikkinchi bo'lakda qayta
kelardi.

Avtomatik yangilanish (45 s) **yuklangan hamma bo'lakni** qamraydi —
aks holda operator ochgan ikkinchi sahifa muzlab qolardi. Bu arzon:
ro'yxat saqlangan ma'lumotdan o'qiydi, tashuvchiga chiqmaydi.

**`?live=true` ro'yxatda ishlatilmaydi.** Har chaqiruv tashuvchining
API'siga so'rov yuboradi, ro'yxatda esa 100 tagacha yozuv bo'ladi — bu
tashuvchini ham, panelni ham cho'ktirardi. Jonli tekshiruv faqat tafsilot
oynasidagi tugma bo'yicha. `live.differsFromStored: true` bo'lsa
"bazadagidan yangiroq" belgisi chiqadi (poller hali yetib bormagan).

**Sana filtri** mahalliy yarim tundan hisoblanadi (`kunBoshi`/`kunOxiri`
`config/board.js` dan) va buyurtma **yaratilgan** vaqtga qo'llanadi.
Oraliqlar: Hammasi, Bugun, Kecha, 7 kun, 1 oy. Sukut — **1 oy**
(foydalanuvchi tanlovi): oylar davomidagi yuzlab yakunlangan jo'natma
kundalik ishni bosib ketmasin.

> ⚠️ **Sanoq kartalari faqat oynaga tushgan qatorlarni sanaydi.** Bir
> oydan eski jo'natma kartaga ham, jadvalga ham kirmaydi — uni qidirish
> uchun **"Hammasi"** ni bosish kerak. Ilgari sukut aynan shu sababdan
> "Hammasi" edi (undan ham oldin "7 kun" — u "Qaytarildi" ni 23 o'rniga
> 1 deb ko'rsatardi).

### Interfeys

Tartib operatorning ish tartibiga mos — **ish birinchi, ma'lumot
keyin**:

1. **"Harakat kerak"** — Muammo, Qaytmoqda, Noma'lum va
   "Qotib qolgan" tugmasi;
2. **"Kuzatuvda"** — qolgan guruhlar (Bizda turibdi, Yo'lda,
   **Olishga tayyor**, Mijoz oldi, Bekor qilindi);
3. filtrlar: tashuvchi, sana, qidiruv, saralash va "Filtrlarni tozalash";
4. ro'yxat.

Kartaga bosilsa o'sha guruh bo'yicha filtrlanadi, qayta bosilsa filtr
olinadi. Faol filtr ostida uning **izohi** yoziladi ("Bo'limda mijozni
kutmoqda — qo'ng'iroq qilib borib oling deyish kerak"), ya'ni "nega bu
yerda atigi 5 ta qator bor?" degan savol tug'ilmaydi.

**Ro'yxat ikki ko'rinishda.** Kompyuterda — jadval (Buyurtma, Holat,
Qabul qiluvchi, **Qayerga**, Shtrix-kod, Summa, **Harakatsiz**).
Telefonda — kartalar: jadval 900 px dan tor ekranga sig'maydi va
operator bitta qatorni o'qish uchun o'ngga-chapga surib chiqardi.

Qatorga bosilsa tafsilot oynasi: guruh va uning **"nima qilish kerak"**
izohi, qabul qiluvchi, **buyurtma tarkibi**, punkt va filial raqami
(nusxalanadi), shtrix-kod (nusxalanadi), kuzatuv havolasi, vaqt chizig'i
va "Tashuvchidan tekshirish" tugmasi. Jo'natma uzoq harakatsiz bo'lsa —
alohida ogohlantirish.

Bir nechta qator belgilansa pastda panel chiqadi: "N ta tanlandi" va
"Holatni tekshirish" (batch). Ro'yxat 45 soniyada avtomatik yangilanadi.
Uzun jadval sahifani emas, **o'zini** aylantiradi.

---

## 13. Tekshirilgan qabul mezonlari

Hammasi haqiqiy brauzerda (Playwright) sinab ko'rilgan:

- [x] Ikki brauzerda taxta ochilgan: birida karta ko'chirilsa, ikkinchisida
      bir necha soniyada o'sha ustunda paydo bo'ladi (sahifa yangilanmasdan)
- [x] "Yangi buyurtma" ustunidagi kartada ko'chirish vaqti yo'q, qolganlarida ikkalasi ham bor
- [x] Karta "Yangi buyurtma"ga qaytarilsa ko'chirish vaqti o'chadi
- [x] Ikki operator bir vaqtda "Tasdiqlash" bossa — biri yutadi, ikkinchisiga
      aniq xato chiqadi, ma'lumot buzilmaydi
- [x] Tasdiqlangan kartani boshqa ustunga sudrab bo'lmaydi
- [x] "Kecha" filtri bugungi zakazlarni ko'rsatmaydi
- [x] "Bekor qilindi"ga ko'chirishda sabab so'raladi, sababsiz o'tmaydi
- [x] Bekor qilishda ombor qoldig'i qaytadi (59 → 62), ikkinchi marta qaytmaydi
- [x] To'lov kutilayotgan (Click, to'lanmagan) buyurtma taxtada umuman ko'rinmaydi
- [x] Telefonda kartani ko'chirish ishlaydi (drag'siz)
- [x] Hech qanday scroll polosasi ko'rinmaydi, lekin hamma joy aylanadi
- [x] Qorong'i tema

**2026-09-20 da qo'shilganlar** (sinov bazasida va jonli kuzatuv
API'sida tekshirilgan):

- [x] "Javob bermadi" → `callback1` + **1 soat**, → `callback2` +
      **24 soat**, → `callback3` + keyingi qo'ng'iroq yo'q
- [x] To'rtinchi bosishda urinish 3 da qoladi (rejadan oshib ketmaydi)
- [x] Tarixga kim, qachon, qaysi ustunga va qanday izoh bilan yozilgani tushadi
- [x] Mas'ul operator birinchi tegingandan keyin o'zgarmaydi (ikkinchi
      operator tegsa ham)
- [x] Qo'lda `callback3` ga ko'chirilsa urinish 3 bo'ladi; "Yangi
      buyurtma"ga qaytarilsa reja butunlay tozalanadi, mas'ul esa qoladi
- [x] Tasdiqlash `crmNextCallAt` ni tozalaydi; ikkinchi operatorning
      tasdig'i 409 bilan rad etiladi
- [x] Sana filtri qo'ng'iroq navbatiga ta'sir qilmaydi: kelajakdagi
      oraliqda ham navbat o'zgarmaydi, yakuniy ustunlar esa bo'shaydi
- [x] Operator ismida `$` bo'lsa ham tarix buzilmaydi (`$literal`)
- [x] Suhbat yakunlansa navbatdan chiqadi (5 → 4), mijoz yana yozsa
      o'zi qaytadi (4 → 5)
- [x] Pochtalarda 264 jo'natmadan 5 ta `ready_for_issue` "Yo'lda" dan
      **"Olishga tayyor"** ga, 1 ta `first_delivery_attempt`
      **"Muammo"** ga ajratildi; kartalar yig'indisi 264 bo'lib qoldi
- [x] Telefonning oxirgi 4 raqami bo'yicha qidiruv o'sha buyurtmani topadi
- [x] Uchala bo'lim ham haqiqiy brauzerda yuklanadi, konsolda **bitta ham
      xato yo'q** (`playwright-core` + cache'dagi chromium — qo'shni
      `search` loyihasida)

> ⚠️ **Yig'ilish yetarli emas.** `npm run build` muvaffaqiyatli tugashi
> sahifa ochilishini bildirmaydi: `columnOf(null)` kabi ishlash paytidagi
> xato faqat brauzerda chiqadi va butun panelni qop-qora ekranga
> aylantiradi (HOLAT.md ga qarang). Chiqarishdan oldin sinov nusxasini
> ko'tarib, sahifani brauzerda ochish kerak.

---

## 14. Buyurtma yaratish

Operator mijoz bilan telefonda gaplashib turib buyurtma ochadi.
Panelning **yagona** bo'limi bo'lib, u do'konga YANGI ma'lumot
qo'shadi: qolgan uchtasi mavjud buyurtmani boshqaradi.

### ⚠️ Bu amal qaytarilmaydi

Bitta bosishda beshta narsa sodir bo'ladi:

| Nima | Qayerda |
|---|---|
| ombor qoldig'i kamayadi | `products.variants.$.stock` |
| promokod shu mijoz uchun yonadi | `promocodes.usedBy` |
| kerak bo'lsa yangi mijoz hisobi ochiladi | `users` |
| buyurtma yoziladi | `orders` |
| mijozga bildirishnoma ketadi | `notifications` + `createdNotifiedAt` |

Shuning uchun tugma **optimistik emas** va undan keyin tasdiq oynasi
chiqadi — u yuqoridagi ro'yxatni ochiq yozadi. "Tasdiqlaysizmi?" degan
quruq savol operatorga hech narsa demasdi.

### ⭐ Sxema BACKEND KODIDAN emas, JONLI BAZADAN tiklangan

Do'konning backendi (`Foz1ljon/connect-backend`) **yopiq repo** va bu
serverda ham yo'q. Shuning uchun buyurtma hujjatining shakli jonli
bazadagi **333 ta buyurtma** o'rganib chiqilib tiklandi:

- **37 ta maydon** istisnosiz hamma hujjatda bor — ya'ni ularning
  hammasi yaratishda yoziladi (bizniki ham shu 37 tasini yozadi;
  tekshirildi, farq yo'q);
- `orderNumber` = `ORD-` + 8 belgi, alifbo `23456789ABCDEFGHJKMNPQRSTUVWXYZ`
  — `0`, `1`, `I`, `L`, `O` yo'q (raqam telefonda aytiladi);
- `totalAmount` = Σ(`variants.price` × `count`) — narx buyurtmada
  **saqlanmaydi**, u har safar mahsulot hujjatidan o'qiladi;
- `finalAmount` = `total + deliveryFee − discountAmount` (8 ta
  buyurtmada tekshirilgan, hammasida aynan mos).

### Yetkazish narxi — o'lchangan, sozlamadan emas

`app_settings` da faqat **ikkita** narx kaliti bor. Qolgani backend
kodining ichida, shuning uchun jonli buyurtmalardan o'lchab olindi
(2026-08-14 dan keyingi, ya'ni hozirgi tarif davridagilar):

| Yetkazish | Narx | Mosligi |
|---|---|---|
| Tezkor | 35 000 (`delivery.pricing.tezkor.fee`) | 67/67 |
| UzPost + uyga | 29 000 | 16/16 |
| UzPost + olib ketish | 0 (total ≥ 70 000) yoki 15 000 | ⚠️ istisnolar bor |
| BTS + uyga | 48 000 | 21/21 |
| BTS + olib ketish | 0 (total ≥ 200 000) yoki 29 000 | 100% |

> ⚠️ **UzPost olib ketishning bo'sag'asi aniq emas.** Jonli
> ma'lumotda `79 000 → 0` va `189 000 → 15 000` bir vaqtda uchraydi,
> `app_settings` da esa uzpost uchun kalit umuman yo'q. Aynan shu
> sababdan hisoblangan narx interfeysda **o'zgartiriladi**: operator
> telefonda mijoz bilan gaplashib turibdi va xato qo'yilgan 15 000 ni
> darhol tuzatadi. Qo'lda qo'yilgan narx sariq ramka bilan belgilanadi
> va yonida "qoida bo'yicha X edi · qaytarish" turadi.

### Summa BRAUZERDA hisoblanmaydi

Interfeys faqat NIMA tanlanganini yuboradi. Ekrandagi har bir son
`POST /orders/quote` javobidan keladi, yaratishda esa server ularni
**qaytadan** hisoblaydi va tanadagi summalarni umuman o'qimaydi.

Ansiz brauzerdagi qiymatni o'zgartirib, 1 so'mga buyurtma ochib qo'yish
mumkin bo'lardi. Yon ta'siri ham muhim: narx o'zgarganda ekrandagi son
bazaga yoziladiganidan farq qilib qolmaydi — mijoz esa ekrandagi sonni
eshitadi.

### Tranzaksiya yo'q, kompensatsiya bor

Baza yakka tugunda ishlaydi (replica set emas), ya'ni ko'p hujjatli
tranzaksiya mavjud emas. Tartib shunday:

1. qoldiq **shartli** kamaytiriladi (`stock >= count`, har qator
   alohida, qaysi biri o'tgani yozib boriladi);
2. promokod **shartli** yoqiladi;
3. buyurtma yoziladi.

Oxirgi qadam yiqilsa, birinchi ikkitasi **orqaga qaytariladi**. Teskari
tartibda (avval buyurtma, keyin qoldiq) qoldig'i yo'q mahsulotga
buyurtma ochilib qolardi — bu esa omborda emas, mijoz kutib turgan
joyda ma'lum bo'lardi.

Bildirishnoma esa buyurtma yozilgandan **keyin** va u yiqilsa butun
amal bekor qilinmaydi: `createdNotifiedAt` faqat xabar haqiqatan
yozilganda to'ldiriladi va interfeys "bildirishnoma yuborilmadi —
mijozga o'zingiz ayting" deb yozadi.

### Qabul qilingan qarorlar

| Savol | Qaror | Sabab |
|---|---|---|
| Mijoz kim? | telefon bo'yicha topiladi, topilmasa **yangi hisob ochiladi** | `userId` majburiy (333/333) — bildirishnoma o'shanga ketadi. Server operator "yangi" desa ham raqamni qayta qidiradi: bitta odamga ikkita hisob ochilmasin |
| Qaysi holatda tug'iladi? | **tasdiqlangan** (`confirmationStatus: 'confirmed'`) | Operator mijoz bilan allaqachon gaplashgan — unga qayta qo'ng'iroq qilish kerak emas. Karta "Tasdiqlandi" ustunida chiqadi |
| Mijozga xabar ketsinmi? | **ha**, do'kon yaratgandek | Buyurtma tarixi bir xil ko'rinadi, mijoz raqamini va summasini o'zi ko'radi |
| Yetkazish narxi? | qoida bo'yicha, lekin **o'zgartirsa bo'ladi** | UzPost qoidasi to'liq tiklanmadi (yuqoriga qarang) |

> Bu to'rttasi foydalanuvchi bilan kelishilmagan — savol berilgan,
> javob kelmagan va tavsiya qilingan variantlar tanlangan. Boshqacha
> bo'lishi kerak bo'lsa, o'zgartiriladigan joylar: `src/new-order.js`
> dagi `confirmationStatus`, bildirishnoma bloki va `mijozniTop()`.

### Pochta bo'limlari — bitta qidiruv maydoni

Bo'limlar ro'yxatini tashuvchi beradi va u do'kon backendi orqali
olinadi — bizda esa u yo'q (kuzatuv gateway'ida ham bunday endpoint
yo'q, tekshirildi). Shuning uchun ro'yxat **allaqachon ishlatilgan**
bo'limlardan quriladi (`orders.pickupOffice` bo'yicha guruhlab).

Interfeysda **bitta maydon**: yozilgan sari bazadan qidiriladi — nom,
manzil va **indeks** bo'yicha. Rejim tugmalari
("Ro'yxatdan tanlash" / "Qo'lda kiritish") yo'q: operator bo'lim nomini
yoki indeksini biladi, qaysi rejimda qidirishini emas.

**⭐ "Indeks" har tashuvchida BOSHQA maydonda.** O'lchandi:

| Tashuvchi | Indeks qayerda | To'liqligi |
|---|---|---|
| BTS | `branchCode` (+ `cityCode`) | **94/94** |
| BTS | `postcode` | **0/94** — hech qachon |
| UzPost | `postcode`, `jurisdictionId` | qisman |

Shuning uchun qidiruv **uchala kod maydonini** ham tekshiradi va
ekranda "qaysi biri bo'lsa o'sha" ko'rsatiladi. Faqat `postcode`
qidirilganda BTS bo'limini indeksi bilan topib bo'lmasdi: `4008`
yozilganda "TOSHLOQ" chiqmasdi. Kod ba'zi hujjatda matn, ba'zisida
son bo'lgani uchun `$regex` bilan birga aniq moslik ham qidiriladi.

**Qidiruv butun kolleksiyaga qo'llanadi, ro'yxatga emas.** Avval eng
ko'p ishlatilgan 400 ta bo'lim olinib, qidiruv o'shalar ichidan
qilinardi — bitta buyurtma ketgan qishloq pochtasi 400 talikka
kirmasdi va uni topib bo'lmasdi. Endi shart Mongo so'rovining ichida.

Bo'lim faqat ro'yxatdan **bosilganda** tanlanadi. Hech narsa
topilmasa, yozilgan matnni o'sha holicha qabul qiladigan bitta tugma
chiqadi — u alohida rejim emas, faqat natija bo'sh bo'lgandagina
ko'rinadi.

### Interfeys

Tartib qo'ng'iroqning tartibiga mos: **mahsulot → mijoz → yetkazish →
qabul qiluvchi → to'lov → promokod/izoh → hisob**.

- mahsulot emas, **variant** tanlanadi — narx ham, qoldiq ham variantda
  turadi; qoldig'i yo'q variant ro'yxatda ko'rinadi, lekin bosilmaydi
  (operator mijozga "yo'q ekan" deb ayta olishi kerak);
- qoldiq yetmasa qator qizil ramkaga o'tadi va tugma bloklanadi;
- tugma o'chiq turganda yonida **nega** o'chiqligi yoziladi
  ("Mijozning telefon raqami kiritilmagan");
- Click + to'lanmagan tanlansa ogohlantirish chiqadi: bunday buyurtma
  CRM taxtasida **umuman ko'rinmaydi** (§5 ga qarang);
- yaratilgach buyurtma raqami katta shriftda turadi — operator uni
  telefonda darhol aytadi — va shakl to'liq tozalanadi.

Tarixda birinchi yozuv **"Operator yaratdi"** bo'ladi (`crmHistory`,
`action: 'create'`), ya'ni buyurtmaning qaydan kelgani ham ko'rinadi.

---

## 15. Fayl tuzilishi

```
operator/
  README.md                 tizim qanday ishlaydi (shu fayl)
  HOLAT.md                  ⭐ hozirgi holat, qarorlar, ochiq savollar
  STATUSLAR.md              ⭐ BTS/UzPost statuslari, tekshiruv natijasi
  server.js                 HTTP: yo'llar, xato ishlovchisi
  ecosystem.config.cjs      PM2 + sozlamalar (baza tanlovi shu yerda)
  nginx.operator.conf       nginx bloklari (qo'lda ulanadi)
  uploads/support/          Support'ga yuborilgan rasmlar (seanssiz beriladi)

  src/
    config.js               sozlamalar, sukut qiymatlar
    mongo.js                ulanish, indekslar
    auth.js                 vazifa portali + imzolangan cookie
    orders.js               ⭐ taxta so'rovi, QO'NG'IROQ REJASI, tarix, atomik o'zgarishlar
    support.js              suhbatlar aggregatsiyasi, javob, yakunlash
    tracking.js             kuzatuv API'siga proksi (IP oq ro'yxati)
    new-order.js            ⭐ BUYURTMA YARATISH — hisob, qoldiq, promokod, kompensatsiya
    upload.js               rasm -> WebP, mutlaq havola
    sse.js                  sof signal oqimi
    seed.js                 sinov nusxasini to'ldirish

  web/src/
    config/
      menu.js               ⭐ chap menyu bandlari
      board.js              ⭐ CRM ustunlari, saralash, reja yordamchilari, sana oraliqlari
      tracking.js           ⭐ HOLAT GURUHLARI, qidiruv, tashuvchilar, sana oraliqlari
      new-order.js          ⭐ shakl holati, yetkazish/to'lov turlari, tekshiruv
    hooks/
      useBoard.js           taxta, optimistik ko'chirish, "javob bermadi", izoh
      useSupport.js         suhbatlar, yozishma, javob, yakunlash
      useTracking.js        jo'natmalar, batch, jonli tekshiruv
      useNewOrder.js        katalog, mijoz, bo'lim qidiruvi; hisob; yaratish
      useRealtime.js        SSE
      useNow.js             bitta sekin soat — kartadagi sanoq o'zi yangilansin
    lib/
      api.js                barcha so'rovlar
      format.js             summa, sana, telefon, sanoq (`countdown`)
    components/
      Sidebar, Login, Sheet
      Board, Column, OrderCard, OrderModal, MoveSheet,
        NoAnswerDialog, CancelDialog, DateFilterSheet   — CRM
      Support, SupportThread                    — Support
      Tracking, ShipmentModal                   — Pochtalar
      NewOrder, ProductPicker, CustomerPicker   — Buyurtma yaratish
```

⭐ bilan belgilanganlar — **yagona manba**: ustunlar, ranglar, menyu
bandlari va matnlar faqat shu fayllarda yoziladi. Ular komponent ichida
takrorlansa, nomni o'zgartirish uchun butun loyihani qidirish kerak
bo'lardi va bittasi albatta esdan chiqardi.

---

## 16. Izohlar — mahsulot izohlari moderatsiyasi

Mijoz ilovada mahsulotga izoh qoldirsa u `comments` ga
`is_verified: 'wait'` bo'lib tushadi va saytda **ko'rinmaydi**. Bu bo'lim
uni ko'rib chiqadi. Kod: `src/comments.js`, `web/src/components/Comments.jsx`,
`web/src/hooks/useComments.js`. Yon menyuda kutayotganlar soni turadi.

### ⭐ Xatti-harakat do'kon adminkasidan O'LCHAB olingan

Adminka repo'si yopiq. Lekin do'kon backend'i har amalni `audit_logs` ga,
mijozga xabarni `notifications` ga yozadi — panel aynan shuni takrorlaydi:

| Amal | Adminkada | `comments` ga | Mijozga |
|---|---|---|---|
| Tasdiqlash | `PATCH …/comments/:id/verify` (52 marta) | `is_verified: 'checked'` | «Izohingiz tasdiqlandi» (`comment_approved`) |
| Javob | `PATCH …/comments/:id/reply` (5 marta) | `reply`, `repliedAt` (Date), `repliedBy` (ObjectId) | «Sotuvchi izohingizga javob berdi», matn `ConnectAdmin: ` + javobning 120 belgisi |
| Rad etish | `DELETE …/comments/:id` (21 marta) | hujjat o'chadi | xabar yo'q |

Bildirishnoma hujjati do'kon yozganiga maydon, tartib, tur va hatto
qiymat bo'yicha aynan mos — jonli hujjatlar bilan solishtirib tekshirilgan.

### ⭐ «Rad etish» = o'chirish, lekin qaytariladi

Do'konda «rad etildi» holati yo'q (`is_verified` faqat `wait`/`checked`).
Adminka keraksiz izohni o'chiradi — panel ham. Farqi: o'chirishdan
**oldin** hujjat to'liq (EJSON, turlari bilan) `data/comments-removed.jsonl`
ga yoziladi; yozilmasa o'chirish boshlanmaydi. «O'chirilganlar» navbatidan
izoh asl `_id` si bilan qaytariladi.

### Reyting

Vitrina izohlar sonini `products.rating_count` / `rating_average` dan
oladi. Har tasdiq, o'chirish va qaytarishdan keyin ular `checked`
izohlardan **qayta hisoblanadi** (faqat shu ikki maydon + `updatedAt`,
qiymat to'g'ri bo'lsa yozilmaydi). O'rtacha — 1 kasr xonasi, do'kon
qiymatlaridan o'lchangan. Sabab: 2026-09-28 da adminka JBL Tune izohini
tasdiqlagach hisoblagich 8 ta tasdiqlangan izoh turib 0 ga tushgan.

### `repliedBy` — kim nomidan

Operatorlar do'kon `users` ida yo'q, `repliedBy` esa do'kon hisobining
ObjectId'si bo'lishi shart. Javob adminka ishlatadigan «Super Admin»
hisobi nomidan yoziladi (`COMMENTS_ACTOR_ID`). Aynan qaysi operator
bosgani `data/comments.log.jsonl` da qoladi.

### Parallel ishlash

Tasdiqlash filtrida `is_verified: 'wait'` bor — ikki operator bir vaqtda
bossa faqat bittasi o'tadi, ikkinchisi 409 oladi, mijozga ikkinchi xabar
ketmaydi. Har amaldan keyin `comments_changed` SSE signali boshqa
operatorlarning ro'yxatini yangilaydi.

### Endpointlar

| | |
|---|---|
| `GET /comments?filter=wait\|unanswered\|answered\|all\|removed&q=&rating=&limit=` | ro'yxat + `meta` (navbat sanoqlari) |
| `GET /comments/waiting-count` | yon menyu belgisi |
| `PATCH /comments/:id/approve` | tasdiqlash |
| `PATCH /comments/:id/reply` `{reply}` | javob yozish / tahrirlash |
| `DELETE /comments/:id/reply` | javobni olib tashlash |
| `DELETE /comments/:id` `{reason}` | rad etish (o'chirish, nusxa bilan) |
| `POST /comments/:id/restore` | o'chirilganni qaytarish |

### Sozlamalar (ixtiyoriy)

`COMMENTS_ACTOR_ID` (sukut `6a54b2d07eb766e1af835199`),
`COMMENTS_SELLER_NAME` (`ConnectAdmin`), `COMMENTS_NOTIFY` (`false` —
mijozga xabar yozilmaydi).

---

## 17. Mijozlar fikri — client-feedback so'rovnomasi

`connectuz.uz/client-feedback` dagi so'rovnoma (PHP, alohida papka) javoblarni
MySQL `client_feedback.feedback` jadvaliga yozadi. Bu bo'lim eski
`client-feedback/admin.php` ning o'rnini bosadi va jadvalni **faqat o'qiydi**.
So'rovnomaning o'ziga tegilmagan.

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `GET` | `/feedback` | ro'yxat + statistika (filtrlangan to'plam bo'yicha) |
| `GET` | `/feedback/today-count` | bugungi fikrlar — menyudagi belgi |
| `GET` | `/feedback/export.csv` | Excel uchun CSV, filtr ro'yxatdagi bilan bir xil |

Filtr: `quality`, `time`, `pickup`, `text=1`, `q`, `from`/`to` (ISO), `limit`, `offset`.

**Sozlash** — `ecosystem.config.cjs` dagi `CF_DB_*`. `CF_DB_USER` bo'sh bo'lsa
bo'lim "sozlanmagan" deydi, panelning qolgani ishlayveradi. Faqat `SELECT`
huquqli alohida foydalanuvchi tavsiya qilinadi:

```sql
CREATE USER 'cf_operator'@'localhost' IDENTIFIED BY '<parol>';
GRANT SELECT ON client_feedback.* TO 'cf_operator'@'localhost';
```

Kod ham himoyalangan: har ulanish `SET SESSION TRANSACTION READ ONLY` bilan ochiladi.

**Vaqt.** `created_at` UTC'da yoziladi (server UTC). Panel uni Toshkent
vaqtida ko'rsatadi; eski `admin.php` UTC'ni xom chiqarardi (5 soat orqada).

Fayllar: `src/feedback.js`, `web/src/components/Feedback.jsx`, `web/src/hooks/useFeedback.js`.

### 16.1. Tayyor javoblar va «Izohga mos javob» (AI)

**Tayyor javoblar** — `data/reply-templates.json` (panelning o'z fayli, umumiy,
SSE `reply_templates_changed`). Fayl yo'q bo'lsa 6 ta boshlang'ich shablon
(3 ta mamnun, 3 ta e'tiroz) bilan ochiladi. `{ism}`, `{mahsulot}` brauzerda
to'ldiriladi. Boshqarish — bo'lim sarlavhasidagi «Tayyor javoblar» tugmasi.

| Metod | Yo'l | Vazifasi |
|---|---|---|
| `GET` | `/comments/templates` | ro'yxat |
| `POST` | `/comments/templates` | `{kind: mamnun\|etiroz, title, text}` |
| `PATCH` / `DELETE` | `/comments/templates/:tid` | tahrirlash / o'chirish |
| `POST` | `/comments/:id/ai-reply` | AI qoralama — **hech narsa yozmaydi** |

**AI** — OpenRouter (`OPENROUTER_API_KEY`, `AI_MODEL`, sukut
`anthropic/claude-sonnet-5.5`). Kalit faqat serverda. Model ko'radigan
kontekst: izoh, mahsulot, mijoz ismi, do'konning oldingi 12 tagacha
izoh+javob juftligi (avval shu mahsulotniki), shu mahsulotdagi boshqa 10 ta
izoh va tayyor javoblar. Qoralama javob maydoniga tushadi — mijozga faqat
operator «Yuborish» ni bosganda ketadi. Va'da (pul qaytarish, chegirma)
berish promptda taqiqlangan. Cheklov: operatorga bir vaqtda 1 ta, daqiqasiga
20 ta. Har qoralama `data/comments.log.jsonl` ga `ai-draft` bo'lib yoziladi
(token soni bilan, kalitsiz). Bitta qoralama ≈ 3.6k token (~$0.01).

Fayllar: `src/reply-templates.js`, `src/ai-reply.js`, `comments.js → aiContext()`,
`web/src/components/ReplyTemplates.jsx`.
