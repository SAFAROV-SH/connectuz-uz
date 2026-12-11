# Loyiha holati — 2026-09-20

Bu fayl **ish holatini** yozib qo'yadi: nima qurilgan, nima jonlida ishlab
turibdi, qanday qarorlar qabul qilingan va nima ochiq qolgan.

Tizimning o'zi qanday ishlashi — [README.md](README.md) da.

---

## 1. Hozir nima ishlab turibdi

**Manzil:** `https://connectuz.uz/operator`
**Xizmat:** pm2 → `OperatorCRM`, port `127.0.0.1:3500`
**Baza:** ⚠️ **JONLI** — `connect-store` (`204.168.251.7:27090`)

| Bo'lim | Holat |
|---|---|
| CRM — qo'ng'iroq taxtasi | ishlayapti |
| Support — yozishmalar | ishlayapti, javob va rasm yuboriladi |
| Pochtalar — BTS/UzPost | ishlayapti, faqat o'qish |
| Buyurtma yaratish | ⚠️ **yangi** — sinov bazasida tekshirilgan, jonlida hali ishlatilmagan |

## 2026-11-03 — Menyu tartibi va «Buyurtma yaratish» dizayni

- Menyu (foydalanuvchi talabi): CRM → Pochtalar → Buyurtma yaratish → Support → Eslatmalar →
  Mijozlar fikri → Izohlar → Hamkorlar. «Izohlar» ro'yxatda aytilmagan edi — o'chirilmadi,
  «Mijozlar fikri» dan keyin qo'yildi (`web/src/config/menu.js`).
- «Buyurtma yaratish»: har bo'lim alohida karta (ramka, raqam + ikonka, izoh), orasi ochildi,
  «Hisob» ham karta. Faqat ko'rinish — mantiq o'zgarmagan (`NewOrder.jsx` → `Bolim`). Jonli build qilindi.

## 2026-11-03 — YANGI BO'LIM: Hamkorlar

Operator uchun kontaktlar ma'lumotnomasi. Uch qism:
- **Pochta (va boshqa xizmat) hamkorlari** — `data/partners.json` (panelniki). Call-center raqamlari,
  mas'ul kontaktlar (ism, lavozim, telefon, Telegram, izoh), «Telegramda yozish», nusxa/qo'ng'iroq.
  Operatorlar qo'shadi/tahrirlaydi. Fayl yo'q bo'lsa foydalanuvchi bergan ma'lumot bilan ochiladi:
  UzPost (1165, Baxtiyor Jo'rayev @bahtiyor1976), BTS Pochta (+998 71 207 08 09).
- **Doimiy ma'lumotlar** — qoidalar, hamkorga bog'langan yoki umumiy. Hamkor o'chsa qoidasi umumiy bo'lib qoladi.
- **Mahsulot hamkorlari** — FAQAT O'QISH, product manager sahifasidan: `search` panelining
  «Yetkazib beruvchilar» bo'limi = bazadagi `locations` + `search/.state/suppliers.json` (telefon,
  mas'ul, `mergeInto` → filiallar, `archived` ko'rsatilmaydi). Brendlar — mahsulotlardan
  (`locations[]`/`location`), «noBrand» tashlanadi. Qoida `search/src/suppliers.js` → `buildModel` bilan bir xil.
  ⚠️ 2026-11-03 holatida PM hali birorta telefon kiritmagan (`suppliers.json` yo'q) — jadvalda «kiritilmagan».
- Kod: `src/partners.js`, `server.js` (§ Hamkorlar), `web/src/components/Partners.jsx`, `hooks/usePartners.js`.
- Sinov nusxasida (3599; soxta PM fayli, jonli bazadan faqat o'qish) API va brauzer (kompyuter/telefon) tekshirildi.
- 2026-11-03 jonliga o'rnatildi (foydalanuvchi «restart qil» dedi). Avval:
  restart bo'lmaguncha «Hamkorlar» bo'limi 404 bilan xato ko'rsatadi (boshqa bo'limlar ishlaydi).

## 2026-11-03 — YANGI BO'LIM: Eslatmalar

Operator mijoz bilan gaplashdi, masala ertaga hal bo'ladi yoki qayerdadir muammo topildi —
shu zahoti eslatma yoziladi: nima qilish kerak, qachon, mas'ul kim, mijoz/buyurtma (ixtiyoriy), izoh.
Bajarilmaguncha faol; ro'yxat Kechikkan / Bugun / Keyingi. «Bajarildi», «Keyinga surish»
(1 soat, 3 soat, ertaga 09:00/14:00, dushanba, qo'lda), tahrirlash, o'chirish, qayta ochish, tarix.
- Saqlash: `data/reminders.json` (panelning o'z fayli, do'kon bazasiga YOZMAYDI). Buyurtma va
  mijoz bazadan faqat o'qiladi (`/reminders/order-lookup`, `/reminders/order/:key`, `/customers`).
- Mas'ullar: vazifa'da xodimlar ro'yxati endpointi yo'q → panelga SHAXSIY hisob bilan kirgan har
  kim `data/operators.json` ga o'zi yoziladi (`noteOperator` oraliq qatlami). Boshlang'ich: admin
  (Ibrohim), diyor. Bo'limning umumiy hisobi ro'yxatga kirmaydi; «Biriktirilmagan» = butun jamoa.
- Yon menyu belgisi: MENGA biriktirilgan yoki biriktirilmagan, muddati bugun (Toshkent) tugaydigan
  yoki o'tgan faol eslatmalar. SSE `reminders_changed`.
- Kod: `src/reminders.js`, `server.js` (§ Eslatmalar), `web/src/components/Reminders.jsx`,
  `ReminderEditor.jsx`, `reminderTime.js`, `hooks/useReminders.js`, `config/menu.js`.
- Sinov nusxasida (3599, sinov bazasi, alohida `REMINDERS_DIR`) tekshirildi: yaratish, buyurtma
  bo'yicha mijozni to'ldirish, filtrlar, qidiruv, surish, bajarildi (2-marta → 409), qayta ochish,
  tahrir, o'chirish, 400/404/401; brauzerda kompyuter va telefon, konsolda xato yo'q.
- 2026-11-03 17:04 jonliga o'rnatildi (zaxira: `operator-backup-20261103-eslatmalar.tar.gz`). Jonlida API o'qish yo'llari tekshirildi; sinov eslatmasi yaratilmagan.

## 2026-11-01 — Support: ikki tomonli chat + «AI'ni to'xtatish»; Pochtalar: 5 ta holat

Zaxira: `/var/www/connectuz.uz/operator-backup-20261101-0853.tar.gz` (o'zgarishlardan oldin).

**Support — chat ko'rinishi.** Telegramdagidek: mijoz CHAPDA, AI va operator O'NGDA
(AI — binafsha, «AI yordamchi»; operator — ko'k, ismi bilan). Kun ajratgichlari,
ketma-ket xabarlar zich, vaqt pufakcha ichida.

**Support — «AI'ni to'xtatish».** Sarlavhadagi tugma `supportthreadstates`
(`_id` = userId) ga `aiPausedAt/aiPausedByName` yozadi (`PATCH /support/threads/:userId/ai`).
To'xtatilganda mijozning har xabari «Operator kutmoqda» ga tushadi. «Yakunlash»
belgini o'chiradi → mijoz yana yozsa AI javob beradi. Banner ichida «AI'ni yoqish» ham bor.
- ⚠️ **Do'kon backendi o'zgarmaguncha AI baribir javob beradi.** Patch tayyor:
  `connect-backend-ai-pause.patch` (bazasi `eb14258`, `ai-chat.service.ts` → `send()`
  belgini tekshiradi, `reply: null, operatorMode: true` qaytaradi). tsc: yangi xato yo'q.
  Push/deploy QILINMAGAN. Mobil ilova `reply: null` ni ko'tarishini tekshirish kerak.
- Panel buni o'zi sezadi: to'xtatilgandan keyin AI javobi paydo bo'lsa qizil
  ogohlantirish chiqadi (`aiIgnored`).
- Sinov bazasida: to'xtatish → yakunlash (belgi o'chdi) → qayta ochish, 400 xato yo'li — o'tdi.

**Pochtalar — faqat 5 ta holat** (foydalanuvchi talabi): Kuryerda · Yo'lda · Olishga
tayyor · Yetkazilgan · Qaytarilgan. «Muammo», «Noma'lum», «Bekor qilindi», «Qotib
qolgan» kartalari va «jo'natmasi ochilmagan» ogohlantirishi olib tashlandi.
- Guruh `web/src/config/tracking.js` → `holatGuruhi()`. Gateway qatoriga server
  Mongo'dan `status`, `confirmationStatus`, `deliveryStage` qo'shadi (`src/tracking.js` → `boyit`).
- Bekor qilingan (qaytmagan) va CRM navbatidagi (`pending`) buyurtmalar ro'yxatga kirmaydi.
- Qaytarilgan = `deliveryStage:'returned'` yoki tashuvchi statusida `return`, yoki BTS 1400
  «Muddati tugadi» (yetkazilmagan bo'lsa). Do'kon `delivered` degan bo'lsa — Yetkazilgan.
- Jonli ma'lumotda (426 qator): Kuryerda 2, Yo'lda 9, Olishga tayyor 7, Yetkazilgan 145,
  Qaytarilgan 12; 251 yashirin. Brauzerda konsol xatosiz.

> Eslatma: do'kon backendi kodi endi bor — `/var/www/connectuz.uz/ai/analytic/_ref/connect-backend`
> (`git fetch` ishlaydi). Quyidagi «backend repo'si o'qilmadi» degan yozuvlar eskirgan.

## 2026-10-27 — CRM: tasdiqlashda hamkor tanlash / «Tugagan»

Do'konda bir mahsulotga bir nechta hamkor (`products.locations`, asosiysi birinchi)
qo'shildi. Endi tasdiqlash (karta «Tasdiqlandi» ga ko'chirilganda) oyna ochadi:
har mahsulot ostida hamkorlar va qizil «Tugagan». Yagona hamkor oldindan tanlangan,
bir nechta bo'lsa tanlanmaguncha tasdiqlanmaydi.
- Tasdiq: `PATCH /orders/:id/confirm` `{ sources }` → `products[i].sourceLocation`
  (ObjectId) — kuryer panelidagi bilan bir xil, «Yig'ib olish» shunga qarab guruhlaydi.
- «Tugagan»: `PATCH /orders/:id/out-of-stock` `{ rows }` → «Mahsulot tugagan: …»
  sababi bilan bekor, qolgan qatorlar qoldig'i qaytadi, tugagan variant qoldig'i 0,
  promokod qaytadi, mijozga bildirishnoma. Click'da to'langan pul QAYTMAYDI (ogohlantirish chiqadi).
- Sinov bazasida 17/17 tekshiruv o'tdi (jonli `locations` vaqtincha nusxalandi, keyin
  tozalandi). ⚠️ Jonlida hali bosilmagan; 2026-10-27 holatida jonlida 2+ hamkorli mahsulot yo'q.
- Backend repo'si bu yerda yo'q — `sourceLocation` turi va «tugagan» qoidasi
  o'zgarish ta'rifidan olingan. Stok faqat aynan o'sha rang+model variantida 0 qilinadi.
- «Bekor qilingan → Tasdiqlandi» tiklashda hamkor so'ralmaydi (eski tanlov qoladi, yo'q bo'lsa asosiy filial).

## 2026-10-13 — Support «Jonli chat» (AI) ga o'tkazildi

Eski `supportmessages` to'xtagan (oxirgi mijoz xabari 2026-10-07), ilova 2026-10-02 dan
AI chatdan foydalanadi. Support endi `ai_conversations` / `ai_messages` ni o'qiydi,
operator javobi mijozning ochiq suhbatiga yoziladi. Batafsil — `src/support.js`, README §11.
- O'qish jonli bazada, yozish (javob, yopiq suhbatga 409, yakunlash) sinov bazasida
  soxta suhbat bilan tekshirildi va tozalandi. ⚠️ Jonlida birinchi javobdan keyin
  mijoz ilovasida ko'ringanini tekshiring.
- ⚠️ Javob bazaga to'g'ridan yoziladi — admin endpointi orqali emas. Agar backend
  operator xabarida push/socket yuborsa, u bu yerdan KETMAYDI (ilova qayta
  yuklaganda ko'rinadi).
- `authorId: null` (panel hisoblari `users` da yo'q), ism `authorName` da.

## 2026-10-13 — CRM: mijozning buyurtmalar tarixi

Kartada «Muvaffaqiyatli: N ta zakaz» (N — mijozning `status:'delivered'`
buyurtmalari; mijozi o'chirilganda ko'rsatilmaydi). Buyurtma oynasida —
mijoz blokidan keyin — tarix: 4 tadan, «Yana» bilan keyingi 4 ta, joriy
buyurtma belgilangan. `GET /customers/:userId/orders`, faqat o'qiydi.
Holat nomlari endi `web/src/config/board.js` → `ORDER_STATUS` da (Support ham shundan o'qiydi).
- Jonli bazada API tekshirildi (11 ta buyurtmali mijoz: 4+4+3). Interfeys brauzerda ko'rilmagan.

## 2026-10-08 — Izohlar: tayyor javoblar + AI «Izohga mos javob»

6 ta boshlang'ich shablon (qo'lda qo'shish/tahrirlash/o'chirish bor) va OpenRouter
orqali AI qoralama. Batafsil — README §16.1.
- Jonli bazadagi izohlarda AI sinaldi (1★ shikoyat, kirillcha 5★) — ohang to'g'ri, va'da bermaydi.
- AI va shablonlar bazaga yozmaydi; yuborish avvalgidek operator tugmasi bilan.
- ⚠️ OpenRouter kaliti chatda ochiq yuborilgan — vaqti kelib almashtirish tavsiya qilinadi.

## 2026-10-08 — YANGI BO'LIM: Mijozlar fikri

`client-feedback/admin.php` panelga ko'chirildi (statistika, taqsimot, filtrlar,
ro'yxat, CSV). MySQL'ni faqat o'qiydi. Batafsil — README §17.
- ⚠️ `CF_DB_USER`/`CF_DB_PASS` hali bo'sh — to'ldirilmaguncha bo'lim "sozlanmagan" deydi.
- Sinov nusxasida (3599-port) API va interfeys tekshirildi, konsolda xato yo'q.
- Eski `admin.php` o'z joyida qoldi — kerak bo'lmasa keyin yopiladi.

## 2026-09-28 — CRM: yakuniy ustunlardan qaytarish

Tasdiqlangan kartani navbatga qaytarish (tasdiq qaytariladi) yoki
bekor qilishga o'tkazish; bekor qilinganni istalgan ustunga TIKLASH
(qoldiq va promokod qayta band). Yo'lga chiqqan / jo'natmali buyurtma
faqat bekor qilinadi. Batafsil — README §9.
- Sinov bazasida 16/16 tekshiruv o'tdi. ⚠️ Jonlida hali bosilmagan.

## 2026-09-28 — Pochtalar: jo'natmani yashirish

Qatordagi 👁‍🗨 tugmasi yoki belgilanganlar → "Yashirish". Tashuvchi va
bazaga TEGMAYDI — `data/tracking-hidden.json`, umumiy, qaytariladi
(sarlavhadagi "N ta yashirilgan"). API sinovdan o'tgan (yashirish,
takror, qaytarish, 400/404/401); interfeys brauzerda ko'rilmagan.
Batafsil — README §12 «Yashirish».

## 2026-09-28 — YANGI BO'LIM: Izohlar

Mahsulot izohlarini tasdiqlash, javob berish va rad etish. Batafsil —
[README §16](README.md#16-izohlar--mahsulot-izohlari-moderatsiyasi).

- Adminka repo'si yopiq — xatti-harakat `audit_logs` va `notifications`
  izlaridan tiklandi; bildirishnoma shakli jonli hujjatlarga aynan mos.
- ⚠️ **Jonlida yozuv amallari hali bosilmagan** — tasdiqlash va javob
  haqiqiy mijozga xabar yuboradi, shuning uchun sinab ko'rilmadi.
  O'qish, filtr, qidiruv va xato holatlari (400/404) tekshirilgan.
  Birinchi tasdiqdan keyin: izoh saytda chiqdimi, mijozga xabar
  tushdimi, mahsulot reytingi to'g'rimi — uchalasini ko'ring.
- ⚠️ JBL Tune 305/310 da reyting 0 (8 ta tasdiqlangan izoh bor) — do'kon
  adminkasi buzgan. Shu mahsulotdagi har qanday amal (tasdiq, rad etish, qaytarish) uni o'zi to'g'rilaydi.

## 2026-09-20 — YANGI BO'LIM: buyurtma yaratish

Operator telefon orqali qabul qilgan buyurtmani panelning o'zidan
ochadi. Chap menyuda to'rtinchi band.

Tizim qanday ishlashi — [README §14](README.md#14-buyurtma-yaratish) da.
Bu yerda qaror va ogohlantirishlar.

### ⚠️ JONLIDA HALI ISHLATILMAGAN

Butun bo'lim **sinov bazasida** (`connect-store-crm-test`) qurilgan va
tekshirilgan. Jonli bazada birorta ham sinov buyurtmasi
yaratilmagan — ataylab: yaratilgan buyurtma ombor qoldig'ini
kamaytiradi va haqiqiy mijozga bildirishnoma yuboradi.

**Birinchi jonli buyurtmani odam ochsin va natijani tekshirsin:**
buyurtma raqami, summasi, mijozning ilovasiga tushgan xabar va
`products.variants.stock` — to'rttasi ham kutilgandek bo'lishi kerak.

### Backend repo'si O'QILMADI

`https://github.com/Foz1ljon/connect-backend` — **yopiq repo**.
GitHub API 404 qaytaradi, `git clone` login so'raydi. Kod bu serverda
ham yo'q: do'kon backendi `204.168.251.7` da turadi, bu yerda faqat
uning bazasi ko'rinadi.

Shuning uchun buyurtma yaratish qoidalari **jonli bazadagi 333 ta
buyurtmadan tiklandi**. Aniqlangani:

| Narsa | Natija |
|---|---|
| `orders` maydonlari | **37 ta**, istisnosiz hamma hujjatda — bizniki ham shu 37 tasini yozadi |
| `orderNumber` | `ORD-` + 8 belgi, alifbo `23456789ABCDEFGHJKMNPQRSTUVWXYZ` |
| `totalAmount` | Σ(`variants.price` × `count`) — narx buyurtmada saqlanmaydi |
| `finalAmount` | `total + fee − discount` (8/8 aniq mos) |
| Ombor | `variants.$[v].stock`, `arrayFilters` rang+model bo'yicha |
| Promokod | `promocodes.usedBy` ga `userId` |
| Bildirishnoma | `notifications` + `createdNotifiedAt` |

### ⚠️ OCHIQ QOLGAN: UzPost olib ketish narxi

Qoidani to'liq tiklab bo'lmadi. Jonli ma'lumotda `79 000 → bepul` va
`189 000 → 15 000` bir vaqtda uchraydi, `app_settings` da esa uzpost
uchun narx kaliti **umuman yo'q** (faqat `tezkor.fee` va
`bts.freePickupThreshold` bor).

Hozirgi yechim: bo'sag'a **70 000** deb olindi va narx interfeysda
**qo'lda o'zgartiriladi** — qo'lda qo'yilgani sariq ramka bilan
belgilanadi. Operator telefonda turibdi, xato narxni darhol tuzatadi.

**Backend kodi qo'lga tushsa** — `src/new-order.js` dagi `NARX`
jadvalini o'sha yerdagi qoida bilan almashtirish kerak. Boshqa hech
narsa o'zgarmaydi.

### Qarorlar — foydalanuvchi bilan KELISHILMAGAN

To'rtta savol berilgan edi, javob kelmadi. Tavsiya qilingan variantlar
tanlandi:

| Savol | Tanlangani | O'zgartirish joyi |
|---|---|---|
| Mijoz kim? | telefon bo'yicha topiladi, topilmasa yangi `users` hujjati ochiladi | `mijozniTop()` |
| Qaysi holatda? | **tasdiqlangan** — darhol yig'ishga, "Tasdiqlandi" ustuniga | `confirmationStatus` |
| Mijozga xabar? | **ha**, do'kon yaratgandek | bildirishnoma bloki |
| Yetkazish narxi? | qoida bo'yicha + qo'lda o'zgartirish | `NARX`, `hisoblaFee()` |

Hammasi `src/new-order.js` da, bitta-ikkita qator.

### Boshqa yechimlar

> **2026-10-29: UzPost — endi TO'LIQ ro'yxat.** Foydalanuvchi: "barcha
> pochtalar chiqmayapti, 100000 ham chiqmayapti". UzPost (Shipox)
> bo'limlarni ochiq endpointda beradi, token kerak emas:
> `GET https://prodapi.pochta.uz/api/v1/public/warehouses` → 1775 ta.
> `id` = do'kondagi `pickupOffice.officeId`. `src/uzpost-offices.js`:
> xotira + `data/uzpost-offices.json` kesh, 24 soatda orqa fonda
> yangilanadi, UzPost ishlamasa oxirgi ro'yxat qoladi. Qidiruv lotin/
> kirillni tenglashtiradi (`toshkent` = `Тошкент`, `qo'ng'irot` =
> `Қўнғирот`), tartib: indeks aniq → indeks boshlanishi → nom →
> o'zimizda ko'p ishlatilgani. Tekshirildi: `100000` → Тошкент
> почтамти, `171615` → Сарой, `marhamat` → 11 ta. BTS — eski usulda.

**Pochta bo'limlari ro'yxati — o'z buyurtmalarimizdan.** Tashuvchining
to'liq ro'yxatini do'kon backendi beradi; kuzatuv gateway'ida bunday
endpoint yo'q (tekshirildi). Shuning uchun ro'yxat `orders.pickupOffice`
bo'yicha guruhlab quriladi.

> **2026-09-20, foydalanuvchi so'rovi bo'yicha qayta ishlandi.** Rejim
> tugmalari ("Ro'yxatdan tanlash" / "Qo'lda kiritish") olib tashlandi —
> endi bitta qidiruv maydoni: nom, manzil va **pochta indeksi** bo'yicha.
>
> Ikkita xato tuzatildi:
>
> 1. **Qo'lda kiritishda bitta harfdan keyin maydon yo'qolardi.**
>    Birinchi harf yozilishi bilan `pickupOffice.name` to'lib,
>    komponent "bo'lim tanlandi" ko'rinishiga o'tib ketardi — ya'ni
>    Enter bosilgandek bo'lardi. Endi bo'lim faqat ro'yxatdan
>    BOSILGANDA tanlanadi.
> 2. **Qidiruv faqat eng ko'p ishlatilgan 400 ta bo'lim ichidan
>    qilinardi.** Bitta buyurtma ketgan qishloq pochtasi unga kirmasdi
>    va operator uni hech qachon topolmasdi. Endi shart Mongo
>    so'rovining ichida, butun kolleksiyaga qo'llanadi.
>
> Topilmasa — yozilgan matnni o'sha holicha qabul qiladigan tugma
> chiqadi (alohida rejim emas, faqat natija bo'sh bo'lganda).
>
> **3-xato (foydalanuvchi topdi): BTS bo'limini indeksi bilan topib
> bo'lmasdi.** `4008` yozilganda "TOSHLOQ" chiqmasdi. Sabab —
> qidiruv faqat `postcode` ga qarardi, BTS'da esa u **94 tadan
> 0 tasida** to'lgan: indeks `branchCode` da turadi (94/94), shahar
> kodi `cityCode` da (94/94). UzPost'da aksincha. Endi uchala kod
> maydoni ham qidiriladi va ekranda "qaysi biri bo'lsa o'sha"
> ko'rsatiladi.
>
> Guruhlash kaliti ham tuzatildi: `officeId` → `branchCode` → nom.
> BTS'da `officeId` 94 tadan 23 tasida `null` — faqat nomga
> tayanilsa, bir xil nomli ikki filial bitta qatorga qo'shilib
> ketardi.
>
> Jonli ma'lumotda tekshirildi: BTS — `4008` → TOSHLOQ,
> `4014` (cityCode) → TOSHLOQ, `3028` → SAMARQAND, `4020` →
> UCHKO'PRIK, `samarqand` → SAMARQAND; UzPost — `marhamat`,
> `190108`, `17161` (nomdagi indeks), `termiz`, `qarshi`. Brauzerda:
> bitta harf yozilganda maydon joyida qoladi, `4008` → bitta qator
> (indeks bilan), tanlash va "topilmadi" tugmasi ishlaydi, konsolda
> xato yo'q.

**Tranzaksiya yo'q — kompensatsiya bor.** Baza yakka tugunda
(replica set emas). Qoldiq shartli kamaytiriladi, promokod shartli
yoqiladi, so'ng buyurtma yoziladi; oxirgisi yiqilsa birinchi ikkitasi
qaytariladi.

**Summa brauzerdan olinmaydi.** Server uni mahsulot hujjatidan qayta
hisoblaydi va tanadagi summalarni umuman o'qimaydi.

### Sinovda topilgan va tuzatilgan uchta xato

1. **Birinchi mahsulot qo'shilganda "Mahsulot tanlanmagan" xatosi
   chaqnab o'tardi** — `enabled` sharti shakldan, kesh kaliti esa
   kechiktirilgan qiymatdan o'qirdi. Endi ikkalasi bitta manbadan.
2. **"Tezkor" ni bosib ko'rib qaytganda "olib ketadi" jimgina "uyga
   yetkazish" ga aylanib qolardi** — narx ham, maydonlar ham
   o'zgarib ketardi. Endi `pickupType` ga tegilmaydi.
3. **Ikkita maydon tez ketma-ket to'ldirilsa biri yo'qolardi**
   (ism yozib, darhol familiyaga o'tilganda) — ichki obyekt eskirgan
   nusxadan yangilanardi. Endi funksional yangilagich (`setIchki`).

Yana: yaratilgandan keyin mijoz qidiruvidagi matn qolib ketardi —
keyingi qo'ng'iroqda tasodifan o'sha mijoz tanlanib ketishi mumkin
edi. Endi `key` bilan tozalanadi.

### Sinov bazasida tekshirilgani

Haqiqiy brauzerda (Playwright), konsolda bitta ham xato yo'q:

| Tekshiruv | Natija |
|---|---|
| UzPost olib ketish, 210 000 | yetkazish **0** |
| BTS olib ketish, 210 000 | yetkazish **0** (bo'sag'a 200 000) |
| BTS uyga | **48 000** |
| Tezkor | **35 000** |
| WHITE promokodi | − 40 000, `usedBy` ga mijoz qo'shildi |
| Qo'lda 20 000 | jami qayta hisoblandi, sariq ramka + "qaytarish" |
| Mavjud mijoz (`+998 95 975 20 08`) | qidiruvda topildi, tanlandi |
| Yangi mijoz (`+998 93 777 66 55`) | `users` ga yozildi, `isVerified: false` |
| Bir xil raqam ikkinchi marta | **ikkinchi hisob ochilmadi** — mavjudi topildi |
| Ombor qoldig'i | 88 → 87 |
| Buyurtma hujjati | jonlidagi bilan **maydonma-maydon bir xil** |
| Bildirishnoma | `notifications` ga yozildi, `createdNotifiedAt` to'ldirildi |

---

## 2026-09-20 (kechqurun) — Pochtalar bo'limiga uchta o'zgarish

Foydalanuvchi so'rovi bo'yicha. Uchalasi jonli bazada va haqiqiy
brauzerda tekshirilgan (konsolda xato yo'q).

**1. "Olishga tayyor" kartasi pastki qatorga ko'chirildi.** Endi u
"Kuzatuvda" qatorida, **"Yo'lda" dan keyin** turadi. "Harakat kerak"
qatorida Muammo, Qaytmoqda, Noma'lum va "Qotib qolgan" qoldi.

> Guruhning `harakat: true` bayrog'i **o'zgarmadi** — tafsilot
> oynasidagi "nima qilish kerak" izohi o'shandan chiqadi. Karta
> qatorini endi alohida `bolim` maydoni belgilaydi (`kartaBolimi`).
> Ikkalasi bitta bayroqqa bog'liq bo'lganda kartani ko'chirish izohni
> ham o'chirib yuborardi.

**2. Sukutdagi sana oralig'i — "1 oy".** Ilgari "Hammasi" edi.
Eslatma o'z kuchida: sanoq kartalari faqat oynaga tushgan qatorlarni
sanaydi, ya'ni bir oydan eski jo'natmani qidirish uchun **"Hammasi"**
ni bosish kerak. Bu README §12 da yozib qo'yilgan.

**3. Jo'natma oynasida endi buyurtma TARKIBI ko'rinadi.** Mahsulot
rasmi, nomi, rangi/modeli, soni va narxi; mijoz izohi bo'lsa — u ham.

> Kuzatuv API'si tarkibni bermaydi (javobidagi `order` da faqat summa
> va to'lov turi). Shuning uchun u o'z bazamizdan alohida so'raladi:
> yangi **`GET /orders/:id/items`**, `orderId` ni gateway javobining
> o'zi beradi. Ro'yxatga qo'shilmadi — 216 ta qator 216 ta baza
> so'roviga aylanardi; oyna ochilgach javob 10 daqiqa keshda qoladi.
>
> Mahsulot qatorini yasash `src/orders.js` dagi `mahsulotlar()` ga
> ajratildi — taxta bilan bitta funksiya.
>
> Sinov bazasida gateway bergan `orderId` topilmaydi: shunda faqat shu
> blok "Buyurtma bu bazada topilmadi" deb yozadi, oynaning qolgani
> joyida qoladi.

**Tekshirilgani (jonli, 2026-09-20):** kartalar qatori — Harakat
kerak: Muammo 1, Qaytmoqda 3, Noma'lum 0, Qotib qolgan 9; Kuzatuvda:
Bizda turibdi 21, Yo'lda 14, **Olishga tayyor 5**, Mijoz oldi 47, Bekor
qilindi 84. Sana chipi "1 oy" da. `ORD-Q6PNJ5US` oynasida tarkib 2 ta
mahsulot bilan chiqdi. `/orders/crm` javobi o'zgarmadi (mahsulotlar
joyida).

---

## 2026-09-20 da qo'shilgani

Uchta ish qilindi. Hammasi sinov bazasida (`connect-store-crm-test`) va
jonli kuzatuv API'sida tekshirilgan.

### 1. Qo'ng'iroq rejasi va harakatlar tarixi (CRM)

Ilgari operator kartani qo'lda surardi va "nechanchi urinish", "qachon
qayta qo'ng'iroq qilish kerak" degan ma'lumot **hech qayerda yo'q edi** —
u operatorning yodida turardi.

Endi kartada **"Javob bermadi"** tugmasi bor va reja serverda:

| Urinish | Karta qayerga | Keyingi qo'ng'iroq |
|---|---|---|
| 1 | Qayta aloqa (1) | 1 soatdan keyin |
| 2 | Qayta aloqa (2) | 24 soatdan keyin |
| 3 | Qayta aloqa (3) | yo'q — bekor qilishni kutadi |

Kartada nechanchi urinish, keyingi qo'ng'iroqqa qancha qolgani (vaqti
kelgan bo'lsa qizil) va **mas'ul operator** ko'rinadi. Qayta aloqa
ustunlari endi **qo'ng'iroq vaqti bo'yicha** saralanadi — vaqti kelgani
tepada.

Har bir harakat `orders.crmHistory` ga yoziladi: kim, qachon, qaysi
ustunga, qanday izoh bilan. Tarix buyurtma oynasida ko'rinadi.

> **Uchinchi urinishdan keyin avtomatik bekor qilish YO'Q** — bu
> foydalanuvchi bilan kelishilgan qaror. Karta "Qayta aloqa (3)" da
> qoladi, tugma "Bekor qilish" ga aylanadi va sabab oldindan
> to'ldiriladi. Bekor qilish qoldiqni qaytaradi va mijozga bildirishnoma
> yuboradi — oxirgi qadamda odam turgani xavfsizroq.

**Sana filtri endi qo'ng'iroq navbatiga qo'llanmaydi** (§3.6 yopildi):
24 soatlik qayta qo'ng'iroq 3 kunlik filtr tufayli yo'qolib qolmasin.

### 2. Suhbatni yakunlash (Support)

"Rahmat" deb yozilgan xabar ham navbatda abadiy osilib turardi — javob
berilmaguncha belgi nolga tushmasdi. Endi yozishma sarlavhasida
**"Yakunlash"** tugmasi bor: suhbat navbatdan chiqadi, **mijoz yana
yozsa o'zi qaytadi**.

Holat alohida kolleksiyada — `supportthreadstates` (`_id` = `users._id`).
`supportmessages` ga yozib bo'lmaydi: uni mijozning ilovasi o'qiydi va
xizmat belgisi uning chatida xabar bo'lib chiqib qolardi.

### 3. Pochtalar bo'limi qaytadan

**Asosiy muammo:** "Yo'lda" kartasi ichida **"Olishga tayyor"** jo'natmalar
turardi — API lug'atida `ready_for_issue` ning guruhi `in_transit`
(STATUSLAR.md §7 dagi 1-band).

Ilgari bu "gateway tomonida tuzatilsin" deb qoldirilgan edi, chunki
guruh bo'yicha filtr serverga yuborilardi. **Endi u yuborilmaydi** va
ro'yxat to'liq yuklanadi — ya'ni guruhni panelda hisoblash mumkin bo'ldi.

Guruhlar "jo'natma qayerda" emas, **"men nima qilishim kerak"** bo'yicha
qayta tuzildi. Jonli ma'lumotda natija (264 jo'natma):

| | Eski (API) | Yangi (panel) |
|---|---|---|
| Olishga tayyor | — (Yo'lda ichida) | **5** |
| Muammo | — (Yo'lda ichida) | **1** |
| Yo'lda | 19 | 14 |
| Noma'lum | 1 | 0 |
| Jo'natma ochilmagan | 48 | **ro'yxatga kirmaydi** |

Ko'rsatiladigan qatorlar: **216** (264 tadan). Kartalardagi sonlar
yig'indisi doim shunga teng — guruhlar bir-birini istisno qiladi.

**"Yetkazildi" aniqlashtirildi.** Bu yozuv ikki xil o'qilardi —
"bo'limga yetib bordi, mijoz kelib olsin" ham, "mijoz olib ketdi" ham.
Yakunlangan 48 jo'natmaning **47 tasi olib ketish** buyurtmasi, ya'ni
bu istisno emas: birinchi ma'noda tushunilsa, operator mahsulotni
allaqachon olgan mijozga qo'ng'iroq qilardi.

Endi karta **"Mijoz oldi"**, qator **"Mijoz olib ketdi"** (olib
ketishda) yoki "Yetkazildi" (uyga), vaqt chizig'i ham shunday, tafsilot
oynasida esa shart ochiq yozilgan. Shart: tashuvchi mijozga
topshirilganini tasdiqlagan bo'lsa (BTS 1200, UzPost
`issued_to_recipient` / `issued` / `delivered`) — "bo'limga yetib
keldi" bu guruhga kirmaydi, u "Olishga tayyor" da.

**Jo'natmasi ochilmagan buyurtmalar ro'yxatdan chiqarildi.**
`not_created` guruhidagi **48 qatorning birortasida ham shtrix-kod
yo'q** — tashuvchida bunday jo'natma umuman yo'q, ya'ni bu pochta
jo'natmasi emas. Foydalanuvchi qarori: yaratilmagan pochta bu
ro'yxatda kerak emas. Endi 264 tadan **216 tasi** ko'rsatiladi.

> Bitta istisno qoldirildi: 48 tadan **46 tasida** buyurtma holati
> `in_transit` / `delivered`, ya'ni do'kon uni "yo'lda" deb biladi,
> tashuvchida esa jo'natma yo'q. Bu §3.2 dagi nosozlik (~8,7 mln
> so'm) va uning **soni** sarlavhada qizil bilan turadi — qatorlar
> ko'rsatilmaydi, lekin 46 ta buyurtma jimgina yo'qolib ketmaydi.

**Uchta status bittaga birlashtirildi.** "Biriktirilmagan" (uzpost
`unassigned`, 11 ta), "Jo'natuvchida" (bts 100, 10 ta) va "Yaratildi"
(bts, kodsiz, 2 ta) — uchalasi ham bitta narsani anglatadi: jo'natma
ochilgan, tashuvchi uni olib ketmagan, mahsulot **bizda**. Endi
uchalasi **"Tashuvchi hali olmagan"**, guruh esa **"Bizda turibdi"**.

**`ready_for_delivery` xom kalit bo'lib ekranga chiqib qolgandi.**
Sabab: jonli tekshiruv javobida `knownStatus` maydoni yo'q, panel esa
uni saqlangan qiymat ustiga yozib `undefined` qilardi — `knownStatus
!== false` sharti esa `undefined` da ham o'tadi. Ikki joyda
tuzatildi: jonli javob bu maydon haqida hech narsa demasa saqlangani
qoladi, va matnning o'ziga qarab `snake_case` kalit tarjima emasligi
aniqlanadi.

Qo'shimcha: **"Qotib qolgan"** filtri (7+ kun harakatsiz),
**"Harakatsiz"** ustuni, telefonning **oxirgi 4 raqami** bo'yicha
qidiruv, telefonda kartali ko'rinish, "Harakat kerak" / "Kuzatuvda"
bo'limlari.

> **Qidiruv nega panelda.** Kuzatuv API'sining `q` parametri faqat
> buyurtma raqamini topadi. Tekshirildi: `ORD-BH2MDY6Y` → 1 ta qator,
> o'sha buyurtmaning telefoni (`+998915689779`) → **0 ta**, egasining
> ismi (`Sulton`) → **0 ta**.

### ⚠️ Shu kuni qo'yilib, shu kuni tuzatilgan — qop-qora ekran

Birinchi chiqarilishdan keyin panel umuman ochilmadi: ekran qop-qora
edi. Sabab — `CancelDialog` dagi bitta qator:

```js
const [sabab, setSabab] = useState(() => (bekorgaTayyor(order) ? NO_ANSWER_REASON : ''));
```

Oynalar taxta bilan birga **doim chizilgan** turadi va `order` ular
ochilgunicha `null` bo'ladi. React esa `useState` boshlang'ich qiymatini
`if (!order) return null` tekshiruvidan **oldin** hisoblaydi — ya'ni
`columnOf(null)` chaqirilib, `order.status` da xato otilardi va butun
daraxt yiqilardi.

`columnOf` endi buyurtmasiz chaqiruvga bardosh beradi (`'new'`
qaytaradi), `bekorgaTayyor` esa `null` ni oldindan rad etadi.

**Saboq:** yig'ilish (`npm run build`) bunday xatoni **ko'rmaydi** — u
faqat brauzerda chiqadi. Shuning uchun endi chiqarishdan oldin sahifa
haqiqiy brauzerda yuklanadi (`playwright-core` va cache'dagi chromium
qo'shni `search` loyihasida bor):

```bash
# sinov nusxasi
AUTH_ENABLED=false AUTH_SECURE=false PORT=3501 \
  MONGO_DB=connect-store-crm-test node server.js
# so'ng sahifani ochib, console xatolarini o'qish
```

Uchala bo'lim ham shu yo'l bilan tekshirildi: konsolda bitta ham xato
yo'q, "Javob bermadi" oynasi, buyurtma tarixi, suhbatni yakunlash
(belgi 5 → 4 → 5) va Pochtalardagi kartalar ishlaydi.

---

**2026-09-19 da tuzatilgan — Pochtalar hammasini ko'rsatmasdi.**
Ro'yxat bitta `limit=100` so'rovi bilan olinardi va qolganiga yetish
yo'li yo'q edi: sarlavhada "jami 261 ta" deb yozilardi, lekin 101-chisi
umuman ochilmasdi. Endi ro'yxat `offset` bilan sahifalanadi
("Yana yuklash" tugmasi), bo'laklar `orderId` bo'yicha
takrorsizlantiriladi va "hammasini belgilash" `batch` ning 100 talik
chegarasidan oshsa oldindan ogohlantiradi. Tekshirildi: 261 tadan 261
tasi yig'ildi, takroriy qator yo'q.

**2026-09-19 da tuzatilgan — Pochtalarda status xato ko'rsatilardi.**
Panel tashuvchining **aniq** holatini (`statusLabel`) tashlab, 8 ta
qo'pol guruhdan birini (`stateLabel`) ko'rsatardi. Natijada
`ready_for_issue` — pochta bo'limida mijozni kutayotgan jo'natma —
"Yo'lda" deb turardi. Endi aniq status ko'rsatiladi, ikkala tashuvchida
ham. Jonli ma'lumotda 9 xil statusning matni o'zgardi:

| Tashuvchi | Ilgari | Endi | Soni |
|---|---|---|---|
| UzPost | Yo'lda | **Olishga tayyor** | 5 |
| UzPost | Yo'lda | Saralash markazida | 4 |
| UzPost | Yo'lda | Birinchi yetkazish urinishi | 1 |
| UzPost | Yetkazildi | Mijozga topshirildi | 23 |
| UzPost | Yaratildi | Biriktirilmagan | 14 |
| UzPost | Qaytarildi | Jo'natuvchiga qaytarildi | 3 |
| UzPost | Noma'lum | Yetkazishga tayyor | 1 |
| BTS | Yo'lda | Jo'natish ofisida | 9 |
| BTS | Yaratildi | Jo'natuvchida | 14 |

Qo'shni xizmatlar tegilgan: `Vazifa` (portal ruxsati panelga bog'landi),
`NarxRadar` (endi o'z panel nomini yuboradi). Ikkalasi ham qayta ishga
tushirilgan va tekshirilgan.

### Buyruqlar

```bash
cd /var/www/connectuz.uz/operator

npm run build                      # interfeysni qayta yig'ish
pm2 restart OperatorCRM            # kod o'zgarsa yetarli
pm2 logs OperatorCRM --lines 50

# Sozlama (ecosystem.config.cjs) o'zgarsa — restart YETARLI EMAS:
pm2 delete OperatorCRM && pm2 start ecosystem.config.cjs && pm2 save
```

> `pm2 restart --update-env` saqlangan eski muhitni ishlatadi va
> `ecosystem.config.cjs` ni qayta o'qimaydi. Bu bir marta chalg'itgan:
> baza jonliga o'tkazilgan deb o'ylanib, aslida sinovda qolib ketgan edi.

### Sinov muhiti

Jonli mijozga sinov xabari yubormaslik uchun alohida baza bor:

```bash
npm run seed:reset                 # sinov bazasini to'ldirish

# Sinov nusxasini alohida portda ko'tarish:
AUTH_ENABLED=false AUTH_SECURE=false PORT=3501 \
  MONGO_DB=connect-store-crm-test node server.js
```

`connect-store-crm-test` — o'sha serverdagi ALOHIDA baza. Seed jonlidan
faqat **o'qiydi** (mahsulot, mijoz, promokod, 12 ta suhbat) va sinov
buyurtmalarini o'zi yasaydi.

---

## 2. Qabul qilingan qarorlar

Bular muhokama qilinib tanlangan — kodga qarab tushunib bo'lmaydi.

| Savol | Qaror | Sabab |
|---|---|---|
| CRM jonli bazaga qanday yozsin? | **To'g'ridan-to'g'ri Mongo'ga** (confirm/cancel ham) | Foydalanuvchi tanlovi. Ombor qoldig'i, promokod va bildirishnoma mantiqi qaytadan yozilgan |
| Navbat bo'sh — nimada sinaymiz? | **Alohida sinov bazasi** | Jonlida `pending`+`collecting` odatda 0 ta |
| Operatorlar qanday kiradi? | **vazifa portali** orqali | Bitta xodim, bitta login; parol panelda saqlanmaydi |
| Sotuv bo'limi qaysi panellarga? | **Faqat `/operator`** | Aks holda sotuv xodimi Narx Radarda tannarxni ko'rardi |
| Support javobi qayerga? | **Mongo'ga** (Telegramga emas) | Foydalanuvchi tanlovi — pastdagi "ochiq" bo'limga qarang |

---

## 3. Ochiq savollar / keyingi qadamlar

### 3.1. UzPost qaytgan jo'natma HECH NARSA qilmaydi ⚠️ ENG MUHIMI

2026-09-19 da topildi. Ikki tashuvchiga **turlicha munosabat** bor:

| Tashuvchi | Holat | Tizim nima qiladi |
|---|---|---|
| BTS | kod 1400 "Muddati tugadi" | **avtomatik bekor qiladi** (`cancelReason: "BTS: Muddati tugadi"`) — qoldiq qaytadi, promokod qaytadi, mijozga xabar ketadi ✅ |
| UzPost | `returned_to_origin` | **hech narsa** — buyurtma `in_transit` da qotib qoladi ❌ |

Jonlida 3 ta shunday buyurtma bor (**510 498 so'm**), 9–16 kundan beri
turibdi. Har birida tekshirildi:

- `cancelReason` — bo'sh;
- ombor qoldig'i **qaytarilmagan** (mahsulot omborda, tizim sotilgan deb biladi);
- promokod **qaytarilmagan** — `usedBy` da mijoz IDsi hamon turibdi.
  `ABDUMALIKOV` bir martalik kod edi, ya'ni mijoz uchun behuda yonib ketgan;
- mijozga bildirishnoma ketmagan.

**"Qaytarildi" sanog'i — 2026-09-19 da ikki marta tuzatildi.**

1. Avval karta serverdan (`/stats`) kelardi va sana filtridan uzilgan
   edi. Endi karta ham, ro'yxat ham bitta massivdan hisoblanadi
   (`holatGuruhi`), sukutdagi oraliq esa "Hammasi" ga o'tkazildi.
2. Keyin qaytish qoidasi **noto'g'ri keng** ekani aniqlandi:
   "topshirilgan + bekor qilingan" deb 23 ta sanalgan edi. Har biri
   tashuvchidan jonli so'ralganda 9 ta UzPost jo'natmasi `cancelled`
   (yo'lga chiqmagan), 5 ta BTS jo'natmasini esa BTS **umuman
   bilmasligi** (`null`) ma'lum bo'ldi. Qoida tuzatildi: qaytish deb
   faqat tashuvchi aytgani (`return` o'zagi bor status) hisoblanadi.

**Hozir karta 3 ni ko'rsatadi va bu saqlangan ma'lumotga mos.**

> ⚠️ Lekin haqiqiy son — **4 ta**. `MM215388278UZ` bazada `unassigned`
> bo'lib turibdi, UzPost esa `returned_to_origin` deydi: buyurtma bekor
> qilingach **poller statusni yangilashdan to'xtaydi**. Bu pollerning
> kamchiligi — panel saqlangan ma'lumatdan o'qiydi va uni ko'ra
> olmaydi. `batch` endpointi ham jonli emas, saqlanganini qaytaradi
> (tekshirildi).

**Jonli yangilash qo'shildi (2026-09-19).** Panel har ochilganda
holatlarni tashuvchidan qayta so'raydi (`POST /tracking/live-refresh`)
va saqlangan ma'lumot ustiga yozadi. Shu sababli `MM215388278UZ` endi
topiladi va **"Qaytarildi: 4"** ko'rsatiladi.

> Gateway jonli so'rovlarni cheklaydi (qamrov 8 da 40 tadan 10 tasi rad
> etilgan, keyin bir daqiqa hamma jonli so'rov yiqilgan). Qamrov 2 ga
> tushirildi, kesh 90 s, cheklovga tushilsa to'xtaydi va interfeys
> "bir qismi eski holatda" deb yozadi.

**Hal qilinmagan savollar:**

- **Kuzatuv API buyurtmalarni beradi, tashuvchi bazasini emas.**
  `/shipments` ning `meta.total` = 262, Mongo'dagi bts+uzpost
  buyurtmalar ham 262 — aynan mos. Ya'ni tashuvchining panelida bor,
  bizning `orders` da yo'q jo'natma panelda **hech qachon**
  ko'rinmaydi. Panel o'z tomonidan 262 tadan 262 tasini oladi
  (tekshirildi), ya'ni yo'qotish panelda emas.
- **7 ta identifikator bizda umuman yo'q.** UzPost: `MM202376695UZ`,
  `MM209457249UZ`, `MM202423665UZ`. BTS: `900117486371`,
  `400817381048`, `400117227969`, `302817136440`. Na `orders` da, na
  kuzatuv API'sida — jonli bazadagi **21 ta kolleksiyaning
  hammasi** qidirildi. BTS kodlari format jihatdan ham boshqa: bizdagilar
  `019917488075` ko'rinishida (`019` bilan boshlanadi), bulari
  `900/400/302` bilan. Ehtimol BTS qaytish uchun ALOHIDA yuk xati
  ochadi va uning raqami boshqa bo'ladi — tekshirish kerak.
- **BTS qaytish uchun YANGI shtrix-kod ochadi — sabab topildi.**
  Rasmiy hujjat o'qildi: `POST /v1/waybill-return/create` javobida
  `parent_barcode` (asl) va `return_barcode` (yangi) bo'ladi. Biz faqat
  aslini kuzatamiz, shuning uchun qaytish ko'rinmaydi. Foydalanuvchi
  bergan `900.../400.../302...` raqamlari katta ehtimol bilan
  `return_barcode`. To'liq tahlil — [TASHUVCHI-API.md](TASHUVCHI-API.md).
- **BTS kodlari 900/1000 — bo'shliq EMAS.** Rasmiy ro'yxatda ham aynan
  12 ta kod bor; 900 va 1000 umuman mavjud emas. Avvalgi yozuv
  tuzatildi.
- BTS "Muddati tugadi" (3 ta) — jo'natma bo'limda yotib muddati
  tugagan, jismonan qaytadi, lekin BTS uni "qaytarildi" demaydi.
  Sanoqqa kirsinmi?
- Poller bekor qilingan buyurtmani ham kuzatib tursinmi (terminal
  holatgacha)?

### 3.2. 92 ta buyurtma `in_transit` da qotib qolgan ⚠️

Jami **~17,6 mln so'm**. Katta qismi umuman harakatsiz:

| Soni | Holat | Eng eskisi | Summa |
|---|---|---|---|
| 25 | uzpost — **jo'natma umuman ochilmagan** | 35 kun | 4 452 780 |
| 20 | bts — **jo'natma umuman ochilmagan** | 35 kun | 4 236 600 |
| 11 | uzpost `unassigned` (UzPost olmagan) | 26 kun | 1 539 978 |
| 10 | bts "Yuboruvchida" (hali bizda) | 25 kun | 3 265 990 |
| 9 | bts "Jo'natish ofisi" | 26 kun | 1 654 000 |
| 3 | uzpost qaytgan (3.1 ga qarang) | 16 kun | 510 498 |
| 2 | bts — statussiz | 32 kun | 434 000 |

45 tasida **jo'natma raqami ham yo'q**: buyurtma "yo'lda" deb turibdi,
lekin hech qachon tashuvchiga topshirilmagan. Bularni kim yopishi
kerakligi hal qilinmagan.

### 3.3. Support javobi Telegramga bormaydi ⚠️

Mijozning har bir xabari Telegramga uzatiladi va operatorlar odatda
**o'sha yerda** javob berishadi. Panel javobni faqat Mongo'ga yozadi —
mijoz uni ilovada darhol ko'radi, lekin **Telegram guruhidagi hamkasb
ko'rmaydi** va savolga ikkinchi marta javob berishi mumkin.

Hozircha yumshatilgan: javob maydoni ostida ogohlantirish bor, har
xabarda kim javob bergani ko'rsatiladi, SSE signali boshqa operatorlarga
darhol boradi.

**To'liq yechish uchun kerak:** Telegram bot tokeni va support guruhining
`chat_id` si. Ular bu serverda yo'q (asosiy backendda). Berilsa, javob
ikkala kanalga ham ketadigan qilinadi.

### 3.4. Gateway tomonida qolgan kamchiliklar ⚠️

> To'liq tahlil va har bir statusning ma'nosi — **[STATUSLAR.md](STATUSLAR.md)**
> da. 2026-09-19 da jonli bazadagi 326 buyurtmaning **barcha 17 xil**
> statusi tekshirildi: hammasi to'g'ri qabul qilinyapti. Quyidagilar —
> guruhlash (`state`) bilan bog'liq, manbada qolgan muammolar.

Statuslarning matni ham, guruhi ham **panelda tuzatildi**
(2026-09-20) — lekin manbadagi kamchilik o'z joyida qoldi. Manba —
`gateway.connectmobile.uz` (boshqa server, `204.168.251.7`; kodi bu
yerda yo'q). Bularni o'sha jamoaga aytish kerak, chunki gateway'ning
boshqa iste'molchilari ham bor:

**1. `ready_for_issue` noto'g'ri guruhda.** Lug'atda uning `state` i
`in_transit`. Aslida jo'natma yo'lda emas — u pochta bo'limida mijozni
**kutib turibdi**.

> ✅ **Panelda aylanib o'tildi.** Guruh endi panelda hisoblanadi
> (`holatGuruhi`) va bunday jo'natma alohida **"Olishga tayyor"**
> kartasiga tushadi. Bu mumkin bo'ldi, chunki `state` filtri serverga
> umuman yuborilmaydi. Gateway tuzatilsa ham panel qoidasi zarar
> qilmaydi — u xom statusga qaraydi.

Gateway uchun taklif o'zgarmadi: `ready_for_issue` va
`ready_for_pickup` uchun alohida `state` (`awaiting_pickup`,
`tone: success`).

**2. `ready_for_delivery` lug'atda umuman yo'q.** `knownStatus:false`
bilan keladi. Panelda `NOMALUM_STATUS` orqali "Yetkazishga tayyor" deb
tarjima qilinyapti va **guruhi ham** beriladi (uyga yetkazishda
`in_transit`, olib ketishda "Olishga tayyor") — aks holda u "Noma'lum"
kartasiga tushib, operator uchun amalda yo'qolardi. Lug'atga
qo'shilgach o'sha qator o'chiriladi.

**3. `first_delivery_attempt` va `partially_delivered`** ham noto'g'ri
guruhda (mos ravishda `in_transit` va `delivered`) — birinchisida
kuryer mijozni topmagan, ikkinchisida buyurtma to'liq yetkazilmagan.
Ikkalasi ham panelda **"Muammo"** guruhiga o'tkazildi.

### 3.5. Tashuvchi hodisalari tarixi — BTS'da bor, UzPost'da yo'q

> **Tuzatish.** Oldin bu bandda "tarix hech qayerda yo'q" deb yozilgan
> edi. BTS uchun bu noto'g'ri: `shipmentTrackingUrl` — BTS'ning kuzatuv
> sahifasi — to'liq ro'yxatni sanalari bilan beradi (Trassada,
> Распределительный Центр, Belgilangan joyga etib keldi, Qabul
> qiluvchiga sms yuborildi, Jo'natma yetkazib berildi). Panelda havola
> bor: tafsilot oynasidagi "Tashuvchi saytida kuzatish". 54 ta BTS
> jo'natmasidan 31 tasida havola saqlangan.
>
> UzPost'da bunday havola **0 ta** — quyidagi tahlil o'sha yerga
> tegishli. Panel ichida jadval qilish uchun esa gateway o'sha sahifani
> o'qib berishi kerak.



So'ralgan edi: *trassada, saralashda, yetib borgan, SMS yuborilgan —
shu holatlar va sanalari*. **Hozir bu ma'lumot bizda yo'q** — panelda
emas, umuman hech bir tizimimizda:

- gateway faqat joriy holatni beradi (`/shipments/:key/events` — 404,
  tekshirilgan);
- jonli Mongo'dagi `orders` da bitta `shipmentStatusName` maydoni bor,
  tarix massivi yo'q (200 ta jo'natmali buyurtmada tekshirilgan);
- vaqt chizig'idagi `status_changed` — faqat **oxirgi** o'zgarish.

Ma'lumotning o'zi UzPost tomonida bor (mijoz uni pochta.uz da ko'radi),
lekin UzPost'ning API hujjati ochiq emas — hamkorlik kaliti kerak.

**Yechish yo'li (panelda emas, gateway'da):** poller har safar status
o'zgarganda uni massivga qo'shib borsin
(`shipmentStatusHistory: [{status, at}]`). Shundan keyin panel vaqt
chizig'ini to'liq ko'rsatadi — bu tomoni tayyor, faqat ma'lumot kutadi.
Eslatma: tarix **o'sha kundan** boshlab yig'iladi, o'tmishdagi
jo'natmalarniki tiklanmaydi.

### 3.6. ✅ YOPILDI — qo'ng'iroq navbati 3 kunlik filtrga bog'liq edi

Sukutdagi sana oralig'i — 3 kun — barcha ustunlarga qo'llanardi, ya'ni
4 kun oldin kelgan tasdiqlanmagan buyurtma taxtada ko'rinmasdi.

**2026-09-20 da tuzatildi** (foydalanuvchi tanlovi): chapdagi to'rtta
ustun sana filtridan **ozod**, filtr faqat "Tasdiqlandi" va "Bekor
qilindi" ga qo'llanadi. Bu qo'ng'iroq rejasi uchun shart edi — 24
soatlik qayta qo'ng'iroq 3 kunlik filtr tufayli yo'qolib ketardi.

Bundan tashqari navbat so'rovda **birinchi** saralanadi (`_navbatda`):
limit (100 ta) yakuniy kartalarga ketib, qo'ng'iroq kutayotgan buyurtma
javobga tushmay qolmasin.

### 3.7. Kichikroq narsalar

- **Support** da faqat rasm yuboriladi; mijoz fayl (PDF, hujjat) yuborsa
  panel uni ko'rsatmaydi — bazada bunday xabar hozir yo'q.
- Chap menyuda hozir uchta band. To'rtinchisi qo'shilsa, sahifalar
  orasida o'tish uchun router kerak bo'lishi mumkin (hozir oddiy holat).

---

## 4. Kirish ma'lumotlari

### Panel (vazifa portali orqali)

| Hisob | Login | Izoh |
|---|---|---|
| Sotuv bo'limi (umumiy) | `sotuv` | parol bir marta ko'rsatilgan, bazada faqat hash |
| Diyor Usibjonov | `diyor` | o'z vazifa paroli bilan |

Yangi a'zo qo'shish: **vazifa → Bo'limlar → Sotuv bo'limi → A'zolar**.
Panel ruxsatini o'zgartirish: o'sha kartadagi **kalit** tugmasi (u yerda
endi qaysi panelga ruxsat berish belgilanadi).

### Tashqi manbalar

| Nima | Qayerda |
|---|---|
| Mongo (jonli do'kon) | `204.168.251.7:27090` / `connect-store` |
| Mongo (sinov nusxasi) | o'sha server / `connect-store-crm-test` |
| Kuzatuv API | `https://gateway.connectmobile.uz/api/tracking` |
| vazifa portali | `http://127.0.0.1:3400/api/portal/verify` |

Barcha sir va manzillar `ecosystem.config.cjs` da.

> **Kuzatuv API IP oq ro'yxati ostida** va faqat shu serverning
> manzilidan (`46.62.164.207`) javob beradi. Server IP'si o'zgarsa,
> Pochtalar bo'limi `503 Kuzatuv xizmatiga ruxsat yo'q` qaytaradi — bu
> operatorning emas, sozlamaning xatosi.

---

## 5. Vazifa tizimiga kiritilgan o'zgarish

Panel ruxsati avval **umumiy** edi: `search_login` qo'yilgan bo'limning
a'zosi portal orqali kiradigan **hamma** panelga kirardi. Panellar
ko'paygach bu noto'g'ri bo'lib qoldi.

Qo'shilgani — `departments.portals` ustuni (vergul bilan ajratilgan
ro'yxat, `FIND_IN_SET` bilan tekshiriladi):

| Fayl | O'zgarish |
|---|---|
| `server/src/lib/migrate.js` | `portals` ustuni (sukut `'search'`) |
| `server/src/routes/portal.js` | `panel` parametri, ikkala tekshiruvda `FIND_IN_SET` |
| `server/src/routes/departments.js` | `portals` ni saqlash va qaytarish |
| `client/src/pages/Departments.jsx` | panel tanlash katakchalari |

Migratsiya mavjud qatorlarga `'search'` berdi — Product Management'ning
kirishi buzilmadi. Ikkala panel (`/search`, `/operator`) endi o'z nomini
yuboradi.

**Hozirgi ruxsat matritsasi:**

| Bo'lim | `/operator` | `/search` |
|---|---|---|
| Sotuv bo'limi | ✓ | ✗ |
| Product Management | ✗ | ✓ |

---

## 6. Jonli bazaga nima yozilgan

Ish davomida jonli bazaga **ataylab** kiritilganlar:

- `orders` — ikkita indeks: `{confirmationStatus:1, confirmedAt:-1}`,
  `{status:1, updatedAt:-1}`;
- `supportmessages` — bitta indeks: `{createdAt:-1}`.

**2026-09-20 da qo'shilgani** — operatorlarning ishi natijasida paydo
bo'ladigan ma'lumot (oldindan hech narsa yozilmagan, migratsiya yo'q):

- `orders` hujjatiga yangi maydonlar: `crmAttempts`, `crmNextCallAt`,
  `crmOwnerName`, `crmOwnerLogin`, `crmHistory` — maydoni yo'q eski
  hujjat `0` / `null` / `[]` deb o'qiladi;
- yangi kolleksiya: **`supportthreadstates`** — suhbat yakunlangani
  (`_id` = `users._id`, `closedAt`, `closedByName`). Uni **faqat shu
  panel** yozadi va o'qiydi; do'konning boshqa hech bir qismi u haqda
  bilmaydi, ya'ni mijozning ilovasiga hech qanday ta'siri yo'q.

Boshqa hech narsa. Sinov davomida jonli ma'lumot **o'zgartirilmagan**:
har bosqichda tekshirilgan (`crmStageByName`, `confirmedByName`,
`canceledByName` — jonlida 0 ta; bizning nom bilan yozilgan support
xabari — 0 ta).

Panel jonli rejimda ishlayotgani uchun bundan **keyin** operatorlar
yozadigan o'zgarishlar haqiqiy bo'ladi.

---

## 7. Zaxira nusxalar

| Nima | Qayerda |
|---|---|
| nginx (operator bloklari qo'shilgunga qadar) | `/etc/nginx/sites-available/connectuz.uz.bak-20260918-175820` |
| nginx (uploads bloki qo'shilgunga qadar) | `/etc/nginx/sites-available/connectuz.uz.bak-20260918-221209` |

Nginx o'zgarishlari: `/operator`, `/operator/api`, `/operator/api/stream`
(SSE uchun buferlash o'chirilgan) va `/operator/uploads/support/`
(seanssiz, statik).
