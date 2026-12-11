# Statuslar — BTS va UzPost

Bu fayl **tizimga kelayotgan har bir statusni** va panel uni qanday
tushunishini yozib qo'yadi.

Tekshiruv sanasi: **2026-09-19**, jonli baza (`connect-store`) va jonli
kuzatuv API'si bo'yicha.

---

## 1. Avval: ikki tashuvchi ikki xil ishlaydi

Bu farqni bilmasdan qolgan hamma narsa chalkash ko'rinadi.

| | **BTS** | **UzPost** |
|---|---|---|
| Nimani yuboradi | **raqamli kod** (100…1400) | **matnli kalit** (`ready_for_issue`) |
| Matn qo'shadimi | ha, lekin **turli tilda** | yo'q |
| Nima bo'yicha tanib olamiz | **kod bo'yicha** | kalit bo'yicha |

**BTS'ning matni ishonchsiz.** Bitta kod turli yozuvda keladi:

```
kod 1200  ->  "Yetkazildi"      va  "Доставлен"
kod 1400  ->  "Muddati tugadi"  va  "Срок истек"
kod 100   ->  "Yuboruvchida"    va  "Yuboruvchida (У ОТПРАВИТЕЛЯ)"
```

Shuning uchun BTS **kod bo'yicha** taniladi — matn o'zgarsa ham hech
narsa buzilmaydi. UzPost'da kod umuman yo'q (`statusCode: null`), ya'ni
u faqat kalit bo'yicha taniladi va lug'atdagi bitta kamchilik darhol
"tanilmagan status" bo'lib chiqadi.

---

## 2. Har bir statusning IKKI darajasi bor

Kuzatuv API har jo'natma uchun ikkita narsa qaytaradi:

| | Nima | Misol | Qayerda ishlatiladi |
|---|---|---|---|
| **Aniq status** | tashuvchi aytgan holat | `Olishga tayyor` | jadvalda **shu** ko'rinadi |
| **Guruh** (`state`) | 8 ta katta guruhdan biri | `Yo'lda` | rang, sanoq kartalari, filtr |

Panel **aniqini** ko'rsatadi. Ilgari guruhni ko'rsatardi va shuning
uchun `ready_for_issue` ("pochta bo'limida sizni kutyapti") taxtada
"Yo'lda" deb turardi.

> ⚠️ **Guruhni endi API emas, PANEL hisoblaydi** (2026-09-20). Quyidagi
> sakkizta guruh — API'niki; panelniki operator ishiga moslangan va
> ular §7 da. Bu jadval API javobini o'qish uchun kerak.

**API'ning sakkizta guruhi:**

| Guruh | Nomi | Rang | Ma'nosi |
|---|---|---|---|
| `not_created` | Jo'natma ochilmagan | kulrang | hali tashuvchiga topshirilmagan |
| `created` | Yaratildi | ko'k | ochilgan, lekin yo'lga chiqmagan |
| `in_transit` | Yo'lda | sariq | harakatda |
| `delivered` | Yetkazildi | yashil | mijoz oldi |
| `failed` | Yetkazilmadi | qizil | yetkazib bo'lmadi |
| `returned` | Qaytarildi | qizil | bizga qaytyapti |
| `canceled` | Bekor qilindi | qizil | bekor |
| `unknown` | Noma'lum | kulrang | **lug'atda yo'q status** |

---

## 3. Operator uchun eng muhimi: qaysi status HARAKAT talab qiladi

Statuslarni "qayerda" emas, **"men nima qilishim kerak"** bo'yicha
o'qish qulayroq.

### 🟢 Hech narsa qilmaysiz — kutasiz

Jo'natma normal harakatda. BTS: 200, 300, 400, 500, 600, 700, 1100.
UzPost: `in_sorting_facility`, `sorted`, `in_transit`, `dispatched`,
`at_hub`, `out_for_delivery`, `delivering` va shunga o'xshashlar.

### 🟡 MIJOZGA QO'NG'IROQ QILISH KERAK

| Status | Ma'nosi | Nima qilish kerak |
|---|---|---|
| `ready_for_issue` · `ready_for_pickup` | pochta bo'limida **mijozni kutyapti** | mijozga "borib oling" deb aytish |
| BTS **800** "Yetkazish ofisida" | olib ketish buyurtmasida — **xuddi shu ma'no** | xuddi shunday |
| `first_delivery_attempt` | yetkazishga urinib ko'rildi | mijoz javob bermadimi — aniqlash |
| `recipient_not_available` | mijoz joyida yo'q | qayta vaqt kelishish |
| `recipient_mobile_switched_off` · `..._no_response` | telefon o'chiq / javob yo'q | boshqa raqam topish |
| `bad_recipient_address` | manzil noto'g'ri | manzilni aniqlashtirish |
| `cod_not_ready` | to'lov tayyor emas | to'lovni hal qilish |
| `on_hold` · `postponed` | to'xtatilgan / keyinga qoldirilgan | sababini bilish |

> ⚠️ Bu ro'yxatning birinchi ikki qatori — **eng ko'p yo'qotiladigan
> pul**. Jo'natma bo'limda yotadi, mijoz bilmaydi, muddati tugaydi va
> orqaga qaytadi. Hozir jonlida `ready_for_issue` da **5 ta** jo'natma
> turibdi.

### 🔴 Yakunlangan — endi hech narsa qilinmaydi

`delivered`, `issued_to_recipient`, `returned_to_origin`, `cancelled`,
BTS 1200 / 1300 / 1400.

---

## 4. BTS — to'liq jadval (12 ta kod)

`*` = jonli bazada haqiqatan uchragan.

| Kod | | Ruscha nomi | Panelda | Guruh |
|---|---|---|---|---|
| 100 | * | У отправителя | Jo'natuvchida | `created` |
| 200 | | Курьер принял | Kuryer qabul qildi | `in_transit` |
| 300 | * | В офисе отправления | Jo'natish ofisida | `in_transit` |
| 400 | | Во внутренней перевозке | Ichki tashishda | `in_transit` |
| 500 | | В РЦ | Saralash markazida | `in_transit` |
| 600 | | В мешке | Qopga joylandi | `in_transit` |
| 700 | | В перевозке | Tashishda | `in_transit` |
| 800 | | В офисе доставки | Yetkazish ofisida | `in_transit` ⚠️ |
| ~~900~~ | | *mavjud emas* | — | — |
| ~~1000~~ | | *mavjud emas* | — | — |
| 1100 | | Курьер доставляет | Kuryer yetkazmoqda | `in_transit` |
| 1200 | * | Доставлен | **Mijoz olib ketdi** / Yetkazildi | `delivered` |
| 1300 | | Удалён | O'chirildi | `canceled` |
| 1400 | * | Срок истек | Muddati tugadi | `canceled` |

### Kod 1200 — "olishga tayyor" EMAS, "mijoz oldi"

Bu savol alohida tekshirildi, chunki olib ketish buyurtmasida
"Yetkazildi" ikki xil o'qilardi.

BTS'ning **o'z kuzatuv sahifasida** (`shipmentTrackingUrl`) to'liq
hodisalar ro'yxati bor. Uchta yetkazilgan jo'natma ochib ko'rildi va
tartib uchalasida ham bir xil:

```
Belgilangan joyga etib keldi     <- bo'limga yetib bordi
Qabul qiluvchiga sms yuborildi   <- mijozga "keling" deyildi
Jo'natma yetkazib berildi        <- kod 1200 SHU YERDA qo'yiladi
```

Oxirgi ikki hodisa orasidagi farq: **20 daqiqa**, **1 soat 54 daqiqa**,
**6 soat 24 daqiqa**. Agar 1200 "bo'limga yetib bordi" degani bo'lganda,
u "etib keldi" bilan bir vaqtda qo'yilardi. Demak:

> **Kod 1200 = mijoz haqiqatan olib ketgan.** Bu yakuniy holat, harakat
> talab qilmaydi.

Shuning uchun panel olib ketish buyurtmasida **"Mijoz olib ketdi"** deb
yozadi; uyga yetkazishda esa "Yetkazildi" qoladi.

> **Tuzatish (2026-09-20).** Ilgari bu yerda "UzPost'ning
> `issued_to_recipient` allaqachon aniq — unga tegilmadi" deb yozilgan
> edi. Natijada jonlida **24 ta** qator "Mijoz olib ketdi", **23 tasi**
> esa "Mijozga topshirildi" deb turardi — bir xil holat, ikki xil
> yozuv. Operator bu farqni ma'noli deb o'ylab, orasida nima farq
> borligini qidirardi.
>
> Endi **olib ketish buyurtmasidagi har qanday `delivered`** (BTS 1200,
> `issued`, `issued_to_recipient`) bitta matn bilan ko'rsatiladi:
> **"Mijoz olib ketdi"**. Sanoq kartasi ham "Yetkazildi" emas,
> **"Mijoz oldi"**; vaqt chizig'idagi yakunlovchi bosqich ham shunday.
> Tafsilot oynasida esa sharti ochiq yoziladi: qaysi kod bilan
> tasdiqlangan va bu "bo'limga yetib keldi" degani **emas**ligi.

**Diqqat: "olishga tayyor" momenti bizga yetib kelmaydi.** BTS uni o'z
sahifasida ko'rsatadi ("Belgilangan joyga etib keldi" + SMS), lekin
bizga kod sifatida kelmaydi — biz faqat 100, 300, 1200, 1400 ni
ko'ramiz. Ya'ni BTS jo'natmasi bo'limda kutayotganini panel **bilmaydi**.

> **Tuzatish (2026-09-19).** Ilgari bu yerda "900 va 1000 — lug'atdagi
> bo'shliq" deb yozilgan edi. BTS'ning rasmiy hujjati o'qildi
> (`docs.bts.uz/page/status`) va unda ham aynan shu **12 ta kod** bor:
> 900 va 1000 **umuman mavjud emas**. Ya'ni bizdagi lug'at to'liq va
> to'g'ri, bo'shliq yo'q.

**BTS'da "qaytarildi" statusi YO'Q.** 12 ta kodning birortasi ham
qaytishni bildirmaydi. Qaytish alohida amal bilan qilinadi
(`POST /v1/waybill-return/create`) va u **yangi shtrix-kod** ochadi
(`return_barcode`). Biz faqat asl kodni kuzatganimiz uchun qaytgan
jo'natma panelda ko'rinmaydi. Tafsilot —
[TASHUVCHI-API.md](TASHUVCHI-API.md).

---

## 5. UzPost — to'liq jadval (67 ta kalit)

UzPost bitta ma'noni bir necha xil yozishi mumkin (`canceled` va
`cancelled`), shuning uchun kalit ko'p. Pastki chiziqlar e'tiborga
olinmaydi: `ready_for_issue` = `readyforissue`.

### Yaratildi (7)
`draft` Qoralama · `new` / `neworder` Yangi · `created` Yaratildi ·
`unassigned` * Biriktirilmagan · `confirmed` Tasdiqlandi ·
`at_sender` Jo'natuvchida

### Yo'lda (27)
`assigned` Biriktirildi · `assigned_to_courier` Kuryerga biriktirildi ·
`assigned_to_driver` Haydovchiga biriktirildi ·
`out_for_pickup` Olib ketishga chiqdi · `arrived` Yetib keldi ·
`first_pickup_attempt` Birinchi olish urinishi · `picked_up` Olib ketildi ·
`accepted` / `received` Qabul qilindi · `registered` Ro'yxatga olindi ·
`in_sorting_facility` * Saralash markazida · `sorted` Saralandi ·
`sorting` Saralanmoqda · `in_transit` / `transit` / `on_the_way` Yo'lda ·
`dispatched` Jo'natildi · `arrived_at_hub` Filialga yetib keldi ·
`arrived_at_warehouse` Omborga yetib keldi · `at_hub` Filialda ·
`at_warehouse` Omborda · `out_for_delivery` Yetkazishga chiqdi ·
`delivering` Yetkazilmoqda · `arrived_at_delivery_address` Manzilga yetib keldi ·
`first_delivery_attempt` * Birinchi yetkazish urinishi ⚠️ ·
**`ready_for_issue` * · `ready_for_pickup` — Olishga tayyor** ⚠️

### Yetkazildi (4)
`delivered` Yetkazildi · `issued` Topshirildi ·
`issued_to_recipient` * Mijozga topshirildi ·
`partially_delivered` Qisman yetkazildi ⚠️

### Yetkazilmadi (14)
`delivery_failed` / `failed_delivery` / `failed` Yetkazilmadi ·
`recipient_not_available` Mijoz joyida yo'q ·
`bad_recipient_address` Manzil noto'g'ri ·
`recipient_mobile_switched_off` Telefon o'chiq ·
`recipient_mobile_no_response` Telefon javob bermadi ·
`delivery_on_hold` Yetkazish to'xtatildi · `on_hold` Kutilmoqda ·
`postponed` Keyinga qoldirildi · `cod_not_ready` To'lov tayyor emas ·
`lost` Yo'qoldi · `damaged` Shikastlandi ·
`item_is_lost_or_damaged` Yo'qolgan yoki shikastlangan

### Qaytarildi (7)
`to_be_returned` Qaytarilishi kerak · `out_for_return` Qaytarishga chiqdi ·
`returning` Qaytarilmoqda · `return_started` Qaytarish boshlandi ·
`returned` Qaytarildi · `returned_to_origin` * / `returned_to_sender`
Jo'natuvchiga qaytarildi

### Bekor qilindi (8)
`canceled` / `cancelled` * Bekor qilindi ·
`canceled_by_driver` Haydovchi bekor qildi · `rejected` Rad etildi ·
`delivery_rejected` Yetkazish rad etildi · `deleted` O'chirildi ·
`expired` Muddati tugadi · `closed` Yopildi

### Lug'atda YO'Q, lekin jonlida keldi ❌
`ready_for_delivery` — panelda vaqtincha **"Yetkazishga tayyor"** deb
tarjima qilinyapti (`NOMALUM_STATUS`, `web/src/config/tracking.js`).

---

## 6. Tekshiruv: tizimda hozir nima kelayapti

Jonli bazadagi **barcha** buyurtma (326 ta, shundan 113 tasida jo'natma
bor) bo'yicha **17 xil** status kombinatsiyasi topildi. Har biri
oxirigacha tekshirildi:

| Tashuvchi | Kod | Xom qiymat | Panelda ko'rinadi | Holat |
|---|---|---|---|---|
| uzpost | — | `issued_to_recipient` (23) | Mijozga topshirildi | ✅ |
| uzpost | — | `unassigned` (14) | Biriktirilmagan | ✅ |
| uzpost | — | `cancelled` (8) | Bekor qilindi | ✅ |
| uzpost | — | `ready_for_issue` (5) | **Olishga tayyor** | ✅ tuzatildi |
| uzpost | — | `in_sorting_facility` (4) | Saralash markazida | ✅ |
| uzpost | — | `returned_to_origin` (3) | Jo'natuvchiga qaytarildi | ✅ |
| uzpost | — | `first_delivery_attempt` (1) | Birinchi yetkazish urinishi | ✅ |
| uzpost | — | `ready_for_delivery` (1) | Yetkazishga tayyor | ✅ yopildi |
| bts | 1200 | Yetkazildi (24) | Yetkazildi | ✅ |
| bts | 100 | Yuboruvchida (14) | Jo'natuvchida | ✅ |
| bts | 300 | Joʻnatish ofisi (9) | Jo'natish ofisida | ✅ |
| bts | 1400 | Muddati tugadi (2) | Muddati tugadi | ✅ |
| bts | 1200 | Доставлен (1) | Yetkazildi | ✅ |
| bts | 1400 | Срок истек (1) | Muddati tugadi | ✅ |
| bts | 100 | Yuboruvchida (У ОТПРАВИТЕЛЯ) (1) | — | ✅ |
| uzpost | — | *(jo'natma yo'q)* (87) | Jo'natma ochilmagan | ✅ |
| bts | — | *(jo'natma yo'q)* (63) | Jo'natma ochilmagan | ✅ |

**Natija: 17 tadan 17 tasi to'g'ri qabul qilinadi.** Tanilmagan status
qolmadi.

> Eslatma: buyurtmaning o'zi bekor qilingan bo'lsa, jo'natma statusidan
> qat'i nazar "Bekor qilindi" ko'rinadi. Bu to'g'ri — buyurtma holati
> ustun turadi.

### Kelajakda yangi status kelsa

Panel uni **yo'qotmaydi**: xom qiymatni ko'rsatadi, yoniga
ogohlantirish belgisi qo'yadi va **sarlavhada "N ta tanilmagan status"**
deb sanab turadi. Ya'ni yangi status kelganini birinchi ochgan odam
darhol ko'radi.

---

## 7. Guruhlash kamchiliklari — panelda aylanib o'tildi

> **2026-09-20 da o'zgardi.** Ilgari bu yerda "bularni panelda tuzatib
> bo'lmaydi" deb yozilgan edi, chunki guruh bo'yicha filtr **serverga
> yuborilardi** va panelda qayta aniqlansa sanoq ro'yxatga mos kelmay
> qolardi.
>
> `state` endi serverga **umuman yuborilmaydi** (ro'yxat to'liq
> yuklanadi, filtr ham sanoq ham panelda), ya'ni e'tiroz kuchini
> yo'qotdi. Guruh endi `holatGuruhi()` da — `web/src/config/tracking.js`.

| # | Manbadagi muammo | Panelda | Gateway'da |
|---|---|---|---|
| 1 | `ready_for_issue` · `ready_for_pickup` → `in_transit` | ✅ **"Olishga tayyor"** guruhi | ❌ qoldi |
| 2 | BTS "bo'limga yetib keldi" bizga **umuman kelmaydi** | ⚠️ qoida yozilgan (BTS 800 + olib ketish), lekin BTS bu kodni yubormaydi | ❌ qoldi |
| 3 | BTS **900**, **1000** lug'atda yo'q | — (rasmiy ro'yxatda ular umuman mavjud emas) | — |
| 4 | `ready_for_delivery` lug'atda yo'q | ✅ tarjima + **guruh** beriladi | ❌ qoldi |
| 5 | `first_delivery_attempt` → `in_transit` | ✅ **"Muammo"** guruhi | ❌ qoldi |
| 6 | `partially_delivered` → `delivered` | ✅ **"Muammo"** guruhi | ❌ qoldi |

Panel qoidasi **xom statusga** qaraydi, guruhga emas — shuning uchun
gateway tuzatilganda ham u zarar qilmaydi va uni o'chirish shart emas.

**Gateway jamoasiga taklif o'zgarmadi:** `awaiting_pickup` degan yangi
`state` qo'shilsin (`tone: success`), unga `ready_for_issue`,
`ready_for_pickup` va olib ketish buyurtmalaridagi BTS 800 kirsin.
Gateway'ning boshqa iste'molchilari ham bor, ya'ni tuzatish faqat shu
panel uchun emas.

### Panelning guruhlari — jonli ma'lumotdagi natija

2026-09-20, API bergan 264 ta yozuv:

| Panel guruhi | Soni | Eski (API) | Izoh |
|---|---|---|---|
| **Olishga tayyor** | 5 | Yo'lda ichida edi | bo'limda mijozni kutmoqda |
| **Muammo** | 1 | Yo'lda ichida edi | `first_delivery_attempt` |
| **Qaytmoqda** | 4 | 3 | bittasida buyurtma bekor, jo'natma qaytyapti |
| **Bizda turibdi** | 23 | "Jo'natuvchida" | tashuvchi hali olmagan |
| Yo'lda | 14 | 19 | |
| **Mijoz oldi** | 48 | "Yetkazildi" | 47 tasi olib ketish |
| Bekor qilindi | 121 | 122 | |
| Noma'lum | 0 | 1 | `ready_for_delivery` tarjima qilindi |
| ~~Jo'natma ochilmagan~~ | 48 | 48 | **ro'yxatga kirmaydi** |

Ko'rsatiladigan qatorlar: **216**. Guruhlar bir-birini **istisno
qiladi**, ya'ni kartalardagi sonlar yig'indisi doim jadvaldagi
qatorlar soniga teng (brauzerda tekshirilgan: 216 = 216).

**Jo'natma ochilmagan** guruhi ro'yxatdan butunlay chiqarildi: bu
48 qatorning **birortasida ham shtrix-kod yo'q**, ya'ni tashuvchida
bunday jo'natma umuman mavjud emas. Shundan 46 tasida buyurtma
"yo'lda" deb turibdi — bu tizimdagi nosozlik va uning soni
sarlavhada ogohlantirish bo'lib qoladi.

---

## 8. BTS'da hodisalar tarixi BOR — o'z sahifasida

Ilgari "tarix hech qayerda yo'q" deb yozilgan edi; **BTS uchun bu
noto'g'ri**. `shipmentTrackingUrl` — BTS'ning kuzatuv sahifasi — to'liq
ro'yxatni sanalari bilan ko'rsatadi:

```
24.08.2026 12:03  Buyurtma berildi
24.08.2026 15:54  Jo'natma ofisga qa`bul qilindi
24.08.2026 17:25  Посылка принята на склад
24.08.2026 18:45  Trassada
24.08.2026 19:44  Посылка принята в Распределительный Центр
24.08.2026 19:47  Посылка добавлена в мешок
25.08.2026 17:35  Посылка принята в Распределительный Центр
26.08.2026 08:40  Belgilangan joyga etib keldi
26.08.2026 08:40  Qabul qiluvchiga sms yuborildi
26.08.2026 10:34  Jo'natma yetkazib berildi
```

Panelda bu havola allaqachon bor: tafsilot oynasidagi **"Tashuvchi
saytida kuzatish"** tugmasi. 54 ta BTS jo'natmasidan **31 tasida**
havola saqlangan.

**UzPost'da bunday havola yo'q** (0 ta) — u yerda tarix haqiqatan
yetib kelmaydi.

Ya'ni: BTS uchun tarix **bir bosish naridagi**, lekin panel ichida
jadval bo'lib chiqmaydi — buning uchun gateway o'sha sahifani o'qib
berishi kerak bo'lardi.

---

## 9. Hujjatlar haqida ochiq gap

**Ikkala tashuvchining hujjati ham topildi va o'qildi** (2026-09-19):

- **BTS** — `docs.bts.uz`. Menyu va sahifalar **login'siz ko'rinadi**
  (avvalroq "login ostida" deb yozilgani noto'g'ri edi: bosh sahifa
  `/page/auth-login` ga yo'naltiradi, lekin o'sha sahifaning o'zi
  hujjatni ko'rsatadi).
- **UzPost** — `uzpost.docs.apiary.io`, xom hujjat
  `jsapi.apiary.io/apis/uzpost.apib` (68 KB). Host `prodapi.pochta.uz`,
  platforma Shipox.

Yuqoridagi jadvallar to'rtta manbadan tasdiqlangan: ikkala rasmiy
hujjat, kuzatuv API'sining `/dictionary` javobi va jonli bazadagi
barcha buyurtmalarning xom statuslari.
