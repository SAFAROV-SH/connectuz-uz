# BTS va UzPost API'lari — to'g'ridan-to'g'ri ulanish uchun

Maqsad: jo'natmalarni **bizning Mongo'dan emas, tashuvchining o'z
bazasidan** olish. Hozirgi kuzatuv API'si `orders` ustida ishlaydi va
Mongo'da yo'q jo'natma hech qachon ko'rinmaydi.

Hujjatlar 2026-09-19 da o'rganildi. Manbalar:
`http://docs.bts.uz/page/...` va `https://uzpost.docs.apiary.io/`
(xom hujjat: `https://jsapi.apiary.io/apis/uzpost.apib`).

---

## 1. Asosiy topilma: nega qaytganlar ko'rinmaydi

### BTS — qaytish YANGI shtrix-kod ochadi

BTS status ro'yxatida **"qaytarildi" degan status umuman yo'q** (pastda
to'liq ro'yxat — 12 ta kod, hammasi tekshirildi). Qaytish alohida amal:

```
POST /v1/waybill-return/create
  orderId, categoryCommentId?, description?

javob:
  parent_barcode   <- asl jo'natma
  return_barcode   <- YANGI, qaytish uchun ochilgan shtrix-kod
  status: "return_created"
```

**Shuning uchun qaytgan jo'natma bizga ko'rinmaydi:** biz faqat
`parent_barcode` ni kuzatamiz, qaytish esa **boshqa raqam** ostida
ketadi. Bu foydalanuvchi bergan raqamlarning formati nega boshqacha
ekanini ham tushuntiradi:

| | Ko'rinishi |
|---|---|
| Bizdagi (asl) | `019917488075` — `019` bilan |
| BTS panelidan olingan | `900117486371`, `400817381048`, `400117227969`, `302817136440` |

Ular katta ehtimol bilan `return_barcode` qiymatlari.

### UzPost — status bor, lekin bizga yetib kelmaydi

UzPost'da `returned_to_origin` statusi bor va u ishlaydi. Muammo
boshqada: buyurtma bekor qilingach **poller kuzatishdan to'xtaydi** va
bazadagi status eskirib qoladi.

---

## 2. BTS API

**Auth.** `POST /auth/login` → `access_token` (1 kun) + `refresh_token`
(30 kun). Keyingi so'rovlarda `Authorization: Bearer {access_token}`.

**Kerakli endpoint — jo'natmalar ro'yxati:**

```
GET /v1/order/list?beginDate=YYYY-MM-DD&endDate=YYYY-MM-DD

sarlavhalar: Authorization, Content-Type, Accept, language: uz

javob:
  data.items[]  orderId, clientId, wcs_code, barcode, customer, status,
                pickup_type, dropoff_type, sender, receiver, cargo, cost,
                senderDate, receiverDate, tracking, goods, photo ...
  data._meta    totalCount, pageCount, currentPage, perPage
  data._links   self, first, last, next, prev
```

Bu **BTS'ning o'z bazasidan** beradi — bizning Mongo'ga bog'liq emas.
Sana oralig'i **majburiy**, shuning uchun to'liq tortish uchun oralig'ni
bo'lib-bo'lib so'rash kerak.

**Boshqa foydali endpointlar:**

| Vazifa | Yo'l |
|---|---|
| Bitta buyurtma | `GET /v1/order/detail` (`/page/order-detail`) |
| Kuzatuv | `/page/tracking` |
| Statuslar ma'lumotnomasi | `/page/status` |
| Qaytarish | `POST /v1/waybill-return/create` |
| Bekor qilish sabablari | `/page/order-cancel-reasons` |

**Webhook — eng to'g'ri yo'l.** Poller o'rniga BTS o'zi xabar yuboradi:

```
POST /v1/webhook/webhook-config
  webhook_url    ochiq havola (form-data qabul qiladi)
  environment    production | test
  has_token      ixtiyoriy
  itx-apiKey     ixtiyoriy, 512 belgigacha

kelayotgan xabar:
  clientId, orderId, barcode, status{id, code, name}, date
```

### BTS statuslari — to'liq ro'yxat (rasmiy)

| Kod | Nomi |
|---|---|
| 100 | У отправителя |
| 200 | Курьер принял |
| 300 | В офисе отправления |
| 400 | Во внутренней перевозке |
| 500 | В РЦ |
| 600 | В мешке |
| 700 | В перевозке |
| 800 | В офисе доставки |
| 1100 | Курьер доставляет |
| 1200 | Доставлен |
| 1300 | Удалён |
| 1400 | Срок истек |

> **900 va 1000 YO'Q.** Ilgari "lug'atda bo'shliq" deb belgilangan edi —
> rasmiy hujjat bo'yicha bunday kodlar umuman mavjud emas. Bizdagi
> lug'at **to'liq va to'g'ri**.

---

## 3. UzPost API

Host: **`https://prodapi.pochta.uz`**. Platforma — **Shipox** (shuning
uchun statuslar `ready_for_issue`, `in_sorting_facility` ko'rinishida).

**Hisob ochish:** UzPost vakili yoki **(99871) 233 57 47** orqali
"Merchant API Account" so'raladi.

**Auth.**

```
POST /api/v1/customer/authenticate
  { "username": "...", "password": "...", "remember_me": true }
javob: data.id_token   (24 soat amal qiladi)
keyin: Authorization: Bearer {id_token}
```

**Kerakli endpoint — jo'natmalar ro'yxati:**

```
GET /api/v1/customer/orders

  from_date_time   ixtiyoriy
  to_date_time     ixtiyoriy
  status           ixtiyoriy, vergul bilan ajratilgan ro'yxat
  search           ixtiyoriy
  order_by         ixtiyoriy
  page             sukut 0
  size             sukut 20, MAKSIMUM 200

javob: data.total, data.list[]
  order_number, status, created_date, last_status_date, payment_type,
  charge, paid, cod, locations[], customer{...}, charge_items[] ...
```

Sana oralig'i **majburiy emas** — ya'ni UzPost'dan hammasini sahifalab
tortish mumkin.

**Hodisalar tarixi — AUTENTIFIKATSIYASIZ:**

```
GET /api/v1/public/order/{order_number}/history_items

javob: data.list[]
  status, status_desc, date, warehouse{id, name}, lat, lon, driver
```

> Bu — ilgari "hech qayerda yo'q" deb yozilgan **hodisalar tarixi**.
> UzPost uchun u bor, ochiq va kalit talab qilmaydi.

**Boshqalar:** `GET /api/v1/public/order/{order_number}` (kuzatuv),
`GET /api/v1/customer/order/{id}/mobile` (tafsilot),
`PUT /api/v1/customer/order/cancel?barcode=` (bekor qilish),
`GET /api/v1/service_types`, `GET /api/v2/jurisdiction/choose/list`.

---

## 4. Nima kerak — hozir YO'Q narsalar

Bu serverda tashuvchilarning kaliti **yo'q**. Tekshirildi: barcha
`.env` fayllar (`bot/server`, `admin/server`, `bot/.botenv`) va
`ecosystem.config.cjs`. Ularda faqat gateway'ning kaliti
(`TRACKING_API_KEY`) bor, tashuvchiniki emas.

Ishni boshlash uchun kerak:

| Tashuvchi | Kerak |
|---|---|
| **BTS** | login + parol (`POST /auth/login` uchun), production host manzili (hujjatda `apitest.bts.uz:28345` — bu SINOV) |
| **UzPost** | Merchant API hisobi: username + parol (`prodapi.pochta.uz`) |

---

## 5. Taklif qilinadigan ish tartibi

1. **UzPost hodisalar tarixi** — kalit kerak emas, hoziroq ulash
   mumkin. Bu "trassada / saralashda / yetib bordi" savolini yopadi.
2. **BTS webhook** — poller o'rniga. Status o'zgarishi darhol keladi,
   ro'yxatni qayta-qayta so'rash shart emas.
3. **Ikkala `list` endpointi** — jo'natmalar tashuvchi bazasidan
   olinadi, `orders` bilan `barcode` bo'yicha bog'lanadi. Mongo'da yo'q
   jo'natma ham ko'rinadi.
4. **BTS `return_barcode`** — qaytish shtrix-kodi saqlansin va asl
   jo'natma bilan bog'lansin. Shundan keyin "Qaytarildi" haqiqiy son
   ko'rsatadi.

> **Bu ish qayerda bajarilishi kerak.** To'g'ri joyi — gateway
> (`gateway.connectmobile.uz`, `204.168.251.7`), chunki tashuvchi
> kalitlari va poller o'sha yerda. Operator paneliga qo'yilsa, ikkita
> tizim tashuvchiga alohida-alohida so'rov yuboradigan bo'lib qoladi va
> kalit ikki joyda saqlanadi.
