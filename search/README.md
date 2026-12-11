# Narx Radar

Uzum Market, Yandex Market (O'zbekiston) va Asaxiy'dan bitta mahsulotning
narxlarini bir vaqtda yig'ib, taqqoslab beruvchi tizim.

**Manzil:** https://connectuz.uz/search/

**Texnologiya:** React 19 + Vite (interfeys) · Node.js 24 + Express 5 (server) ·
Playwright (marketplace'lardan ma'lumot olish).

Tizim uchta sahifadan iborat boshqaruv paneli — chap menyudan almashadi:

| Menyu | Manzil | Vazifasi |
|---|---|---|
| **Qidiruv** | `/search/` | Uchala marketplace'dan narxlarni yig'ish, taqqoslash, tahlil |
| **Analitika** | `/search/analitika` | Do'kon bazasidagi mahsulotlar: sotuv, tashrif, savat tahlili |
| **Izohlar** | `/search/izohlar` | Mijoz izohlari: tasdiqlash, javob berish, rad etish (moderatsiya) |
| **Sharhlar** | `/search/sharhlar` | Mijoz sharhlari: ko'rish, filtrlash va yangisini qo'shish |
| **Kalit so'zlar** | `/search/kalit-sozlar` | Mahsulot qidiruv kalit so'zlarini qo'lda boshqarish |
| **Afzalliklar** | `/search/afzalliklar` | Mahsulot kartasidagi afzalliklar: qo'lda, AI bilan va nomdan namuna |
| **Yetkazib beruvchilarimiz** | `/search/yetkazib-beruvchilar` | Hamkorlar: brendlar, joylashuv, aloqa, mahsulotlar — tahlil va karta |
| **Linklar** | `/search/linklar` | Kuzatuv havolalari: qaysi manbadan necha marta kirilgan |
| **Kalkulyator** | `/search/kalkulyator` | Tan narxdan minimal sotish narxini hisoblash |
| **Sozlamalar** | `/search/sozlamalar` | Dollar kursi, komissiyalar, xizmat holati, kesh |

---

## Kirish (login/parol)

Panel **yopiq**: `/search/` ga kirgan odam avval login va parol so'raydigan
sahifani ko'radi.

Kim kira olishini panelning o'zi hal QILMAYDI — buni ichki tizim
[vazifa](https://connectuz.uz/vazifa/) belgilaydi. Ruxsat **bo'limga**
beriladi (`Bo'limlar → bo'lim kartasi → 🔑`, faqat admin), hozir u
**«Product Management»** bo'limida. Kirishning ikki yo'li bir vaqtda ishlaydi:

| Yo'l | Kim kiradi |
|---|---|
| **Umumiy hisob** | Bo'lim uchun bitta login/parol — hamma shuni ishlatishi mumkin |
| **Shaxsiy hisob** | Bo'lim **a'zosi** o'zining vazifa logini va paroli bilan |

Xodim bo'limdan chiqarilsa, uning paneldagi ruxsati ham **darhol** yopiladi:
ruxsat har kirishda bazadan o'qiladi, alohida amal talab qilinmaydi.

### Parollar bu yerda saqlanmaydi

Panel login/parolni o'zi tekshirmaydi — vazifa tizimiga yuboradi:

```
POST http://127.0.0.1:3400/api/portal/verify
  x-portal-secret: <VAZIFA_PORTAL_SECRET>
```

Ya'ni bu loyihada na parol, na uning hash'i bor. Parol bir joyda — vazifa
bazasida — turadi va bir joydan almashtiriladi.

### Seans imzolangan cookie'da

Tasdiqlangach panel `narx_sid` cookie'sini beradi: ichida foydalanuvchi va
muddat, ustida HMAC-SHA256 imzo (`src/auth.js`). Serverda hech narsa
saqlanmaydi va bu ataylab:

- `pm2 restart` qilinganda **hech kim tizimdan chiqib ketmaydi** (xotiradagi
  seans jadvali bo'lganda har restart hammani chiqarardi);
- seansni tekshirishga na baza, na vazifaga so'rov kerak — **vazifa vaqtincha
  o'chsa ham** panelda ishlayotganlar uzilmaydi.

Cookie `HttpOnly` (JavaScript o'qiy olmaydi), `SameSite=Lax` (boshqa saytdan
yuborilgan so'rovga qo'shilmaydi), `Secure` va `Path=/search` — ya'ni u
domendagi boshqa ilovalarga umuman bormaydi. Muddat **7 kun** va yarmi
o'tgach har so'rov uni uzaytiradi: kun bo'yi ishlagan odam ish o'rtasida
chiqib qolmaydi.

Imzo buzilgan, muddati o'tgan yoki tanasi o'zgartirilgan cookie qabul
qilinmaydi — bunday so'rov 401 oladi va interfeys kirish oynasiga qaytadi
(qaysi sahifada bo'lishidan qat'i nazar).

### Nima yopiq, nima ochiq

| | |
|---|---|
| **Yopiq** | `/api/…` ning HAMMASI (kirish uchtaligidan tashqari) |
| **Kalit bilan** | `/api/public/products` — seans emas, `X-API-Key` |
| **Ochiq** | `/uploads/…`, `index.html` va `assets/…` |

`/api/public/products` seans cookie'si bilan yopilmagan, lekin ochiq ham
emas: u [o'z kaliti](#tashqi-api--mahsulotlar-royxati) bilan ishlaydi.
Sababi oddiy — uni chaqiradigan dastur brauzer emas va cookie ola bilmaydi.
Kalit sozlanmagan bo'lsa manzil umuman ishlamaydi (503).

`uploads/` ATAYLAB ochiq: sharh rasmlarining manzili jonli do'kon bazasiga
yozilgan va do'kon ilovasi ularni **boshqa domendan, seanssiz** ochadi.
Yopilsa saytdagi sharh rasmlari sinardi. Interfeys bundle'i ham ochiq —
kirish sahifasining o'zi o'sha bundle ichida, ichida esa maxfiy ma'lumot
yo'q: hamma ma'lumot API orqali keladi.

### Sozlama xato bo'lsa ilova ko'tarilmaydi

`AUTH_SECRET` yoki `VAZIFA_PORTAL_SECRET` yo'q bo'lsa server ishga
tushmaydi va sababni logga yozadi. Bu ataylab: "kirish yoqilgan" deb turib
aslida hamma seans yaroqsiz bo'lgan holat eng yomoni — hech kim kira
olmaydi, sabab esa noma'lum qolardi.

> **Sir ikki joyda bir xil bo'lishi shart:** `vazifa/.env` dagi
> `PORTAL_SECRET` va bu yerdagi `ecosystem.config.cjs` dagi
> `VAZIFA_PORTAL_SECRET`.

Barcha seanslarni bekor qilish kerak bo'lsa — `AUTH_SECRET` ni almashtiring
va `pm2 startOrRestart ecosystem.config.cjs --only NarxRadar` bajaring:
eski imzolar mos kelmay qoladi va hamma qaytadan kiradi.

---

Bu — SPA: marshrutlash brauzer tomonida (React Router), sahifa almashganda
hech narsa qayta yuklanmaydi. Davom etayotgan qidiruv oqimi uzilmaydi va
topilgan mahsulotlar joyida qoladi. Har bir manzilga to'g'ridan kirish ham
ishlaydi — server noma'lum yo'llarda `index.html` ni beradi (`/api/` va
`/assets/` bundan mustasno: ular halol 404 qaytaradi).

Har bir mahsulot uchun: **rasm + nom + joriy narx**, chegirma bo'lsa
**eski narx va chegirmadan keyingi narx** hamda chegirma foizi. Uzum
mahsulotlarida qo'shimcha **sotuv soni** ham ko'rsatiladi.

---

## Nega bunday qurilgan

Uchala sayt ham oddiy HTTP so'rovni rad etadi. Ishlab chiqishdan oldin
har biri alohida tekshirildi va quyidagi to'siqlar aniqlandi:

| Sayt | To'siq | Yechim |
|---|---|---|
| **Uzum** | Yandex SmartCaptcha — "Верификация" sahifasida ushlab qoladi. Headless brauzer ham aniqlanadi. | **Headful** chromium (Xvfb virtual ekranida). Captcha ~8 soniyada avtomatik o'tadi. Ma'lumot saytning o'z **GraphQL** javobidan olinadi. |
| **Yandex Market** | React bilan render qilinadi, HTML'da narx yo'q. | Brauzerda `data-auto` atributlari orqali o'qiladi (`snippet-title`, `snippet-price-current`). |
| **Asaxiy** | Cloudflare 403 — **IP darajasida** blok (datacenter IP'lari rad etiladi). Brauzer yordam bermaydi. | HTTP proxy orqali. HTML server tomonda tayyor bo'lgani uchun brauzer kerak emas — eng tez manba (~1–3 s). |

Ikkita nozik joy alohida hal qilindi:

- **Asaxiy qidiruv parametri** `?search=` emas, **`?key=`**. Noto'g'ri parametr
  bilan sayt 1054 sahifalik butun katalogni qaytaradi.
- **Yandex "вместо"** — skrinrider uchun yashirin matn *barcha* kartalarda
  bor va chegirma bo'lmaganda raqamsiz tugaydi. Butun karta matnidan qidirilsa,
  joriy narx xato ravishda "eski narx" bo'lib qoladi. Shuning uchun faqat
  `.ds-visuallyHidden` elementining o'z matni o'qiladi.

- **Yandex tavsiya karuseli** — Yandex so'rov bo'yicha hech narsa topmasa,
  organik natijalar o'rniga "sizga yoqishi mumkin" karuselini chizadi.
  Kartalar bir xil ko'rinadi, faqat `data-auto="searchOrganic"` belgisi
  yo'qoladi. Agar shu tekshirilmasa, "muzlatgich" so'roviga quloqchin, atir
  va aqlli soat qaytadi — o'rtacha narx va tarqoqlik ko'rsatkichlari buziladi.
  Shuning uchun faqat organik natijalar olinadi, topilmasa ochiq aytiladi.

### Sotuv soni

Bu ma'lumotni **faqat Uzum** oshkor qiladi — u ham qidiruv javobida emas,
mahsulot sahifasining SSR payload'ida, `label:"Bu haftada 9 kishi sotib oldi"`
matni sifatida. Alohida raqamli maydon yo'q, shuning uchun matndan o'qiladi va
u **haftalik** ko'rsatkich (jami sotuv emas).

| Sayt | Sotuv soni | Izoh |
|---|---|---|
| **Uzum** | ✅ haftalik | Mahsulot sahifasidan olinadi |
| **Yandex** | ❌ | Na qidiruv kartasida, na mahsulot sahifasida bor |
| **Asaxiy** | ❌ | Umuman ko'rsatmaydi |

Har bir mahsulot uchun sahifani brauzerda ochish juda qimmat bo'lardi
(24 ta sahifa — bir necha daqiqa). Buning o'rniga qidiruv sahifasining
**o'z kontekstidan `fetch`** qilinadi: captcha cookie'lari allaqachon o'sha
kontekstda, javob esa server tomonda tayyor HTML. O'lchov: 8 ta mahsulot
~1.1 soniya, ya'ni Uzum qidiruvi ~15 s dan ~17 s ga o'zgaradi.

Sotuv soni **hamma mahsulotda bo'lavermaydi** — Uzum bu bannerni faqat
shu hafta xaridi bo'lgan mahsulotlarga chizadi. Ma'lumot yo'q bo'lsa `null`
qaytadi va interfeysda hech narsa ko'rsatilmaydi. Yandex va Asaxiy uchun
manba jadvalida ataylab `—` turadi: nol emas, "noma'lum" degani.

Marketplace'lardan keladigan buzuq ma'lumot filtrlanadi: eski narx joriydan
katta, lekin 10 barobardan oshmasligi kerak (Asaxiy 9 169 000 so'mlik telefonga
142 908 089 000 so'm "eski narx" ko'rsatishi kuzatilgan).

### Yandex qidiruvi haqida

Yandex Market'ning o'zbekcha indeksi to'liq emas. Brend va model nomlari
(`iphone 15`, `samsung galaxy s24`, `noutbuk`, `televizor`) yaxshi ishlaydi,
ba'zi o'zbekcha umumiy so'zlar (`muzlatgich`) esa natija bermaydi — bu
tizimning emas, Yandex'ning cheklovi. Bunday holda manba holati qatorida
"Yandex bu so'rov bo'yicha mahsulot topmadi" deb ko'rsatiladi, qolgan ikki
marketplace odatdagidek ishlaydi. Ruscha atama (`холодильник`) bilan
qidirilsa Yandex natija beradi.

### AI mos kelish filtri (kie.ai)

Marketplace qidiruvi so'zma-so'z ishlaydi: **«telefon uchun cooler»** so'roviga
Uzum noutbuk salqinlatgichini, Asaxiy esa *kitob* qaytaradi (chunki tavsifda
"cooler" so'zi bor). Bunday natijalar narx tahlilini buzadi — o'rtacha narx,
mediana va tarqoqlik ma'nosiz bo'lib qoladi.

Shuning uchun natijalar **uch bosqichli AI tekshiruvidan** o'tadi:

| Bosqich | Nima so'raladi | Necha marta |
|---|---|---|
| **1. Mahsulot profili** | «Bu so'rovda aslida qanday mahsulot qidirilyapti?» — kanonik nom, toifa, brend, ta'rif va qamrov | Har bir so'rovga **1 marta**, 24 soat keshlanadi |
| **2. Nomlarni baholash** | Kelgan mahsulot nomlari: har biri shu mahsulotgami? | Har 20 ta nomga 1 chaqiruv; qaror 12 soat keshlanadi |
| **3. Tasdiqlash** | Faqat OLIB TASHLASH qarorlari qayta so'raladi | Belgilanganlari bo'lsa 1 chaqiruv |

#### Profil marketplace nomlarini dalil sifatida ko'radi

Bu bo'lim eng ko'p muammo bergan joy. **«hk 5 pro»** — telefon uchun magnitli
kuler, lekin xuddi shu nomdagi **aqlli soat ham bor**. Model uni ishonch bilan
«aqlli soat» deb bilardi va natijada barcha kullerlar «boshqa toifa» deb olib
tashlanardi — foydalanuvchi qidirgan mahsulot butunlay yo'qolardi.

Javob esa qo'lda edi: marketplace qaytargan nomlarning o'zi
(«HK-5 Pro Kuler telefon uchun sovutgich») mahsulot nimaligini aytadi.
Shuning uchun profil endi **haqiqiy natija nomlarini dalil sifatida** oladi.

Hamma nom ham dalil emas: «hk 5 pro» so'roviga marketplace «Smart Watch HK 11
Pro Max» ni ham qaytaradi. Shuning uchun avval **deterministik saralash** —
so'rov tokenlarining qanchasi nomda uchrashiga qarab tartiblanadi
(`HK 5Pro sovutgich` uchala tokenni oladi, `HK 11 Pro Max` faqat ikkitasini),
so'ng eng mos 12 tasi profil so'roviga qo'shiladi.

Profil endi **oldindan tayyorlanmaydi**: ilgari u marketplace'lar bilan
parallel ketardi, ammo o'sha paytda natijalar hali yo'q edi.

#### `scope` — eng muhim maydon

`scope` (aniq model / umumiy toifa) butun tekshiruv qat'iyligini belgilaydi.
U beqaror bo'lganda bir xil so'rov ikki xil natija berardi: «Apple Type-C
kabel 1m» bir yugurishda 32/32, boshqasida 12/32. Sabab — model «brend +
toifa + o'lchov» ko'rinishidagi so'rovni goh model, goh toifa deb tasniflardi.

Endi qoida aniq yozilgan: **o'lchov va xususiyat (1m, 65W, 10000 mah,
silikon) model belgisi EMAS**. Model belgisi faqat raqam-harf kodi yoki
avlod raqami (`iphone 15`, `hk 5 pro`, `memo cx 07`). Brend + toifa
(`apple type-c kabel`) — bu **toifa**.

#### Brend qoidasi

So'rovda brend bo'lsa u majburiy, lekin **zarur shart, yetarli emas**:
`HK 5 Pro` so'roviga `Smart Watch HK 11 Pro Max` brendi to'g'ri kelsa ham,
mahsulot turi boshqa — olib tashlanadi. Nomda brend umuman yozilmagan bo'lsa
rad etilmaydi: haqiqiy Apple kabeli ko'pincha faqat artikul bilan yoziladi
(`A2795 MQKJ3ZM/A`).

#### Variant nima

«Variant» ta'rifi ikkala bosqich uchun **bitta manbadan** olinadi. Ilgari
baholash bosqichida ulagich turi variant edi, tasdiqlashda esa yo'q —
natijada tasdiqlash noto'g'ri olib tashlashni bekor qilish o'rniga uni
tasdiqlab yuborardi. Variant: Pro/Max/Plus/Ultra/FE, xotira, rang, hajm,
hamda aksessuarlarda uzunlik (1m/2m), quvvat (20W/60W), sig'im (mAh) va
**ulagich turi** (Type-C, Lightning, USB-A).

Muhim tartib: **avval natijalar ekranga chiqadi**, keyin AI javobi kelgach mos
kelmaganlari olib tashlanadi. Tekshiruv **har bir marketplace uchun alohida**
ishlaydi — Asaxiy natijasi 3-soniyada kelsa, uning tozalanishi ham darhol
boshlanadi va sekinroq Uzum'ni kutib turmaydi. Profil so'rovi esa
marketplace'lar bilan **parallel** ketadi.

kie.ai chaqiruvining o'zi ~4 soniya turadi (hatto "ok" so'roviga ham —
o'lchandi), shuning uchun AI hech qachon mahsulotlarni ko'rsatishni
kechiktirmaydi: u fon rejimida ishlaydi.

**Token tejash yechimlari** (bitta qidiruv odatda ~700–900 token):

- javob har bir nom uchun bitta qator: `<raqam>|<1/0>|<sabab>` — o'z raqami
  borligi uchun bitta qator tushib qolsa ham qolganlari siljib ketmaydi
  (ilgari faqat `0/1` qatori edi va bitta yo'qolgan belgi barcha keyingi
  qarorlarni buzardi);
- mahsulot nomi 110 belgigacha qisqartiriladi, bir xil nomlar (turli
  marketplace'da uchraydi) bir marta baholanadi;
- har bir nom qarori keshlanadi — **takroriy qidiruvda API umuman chaqirilmaydi**;
- profil 24 soat keshda turadi, `temperature: 0` — javob barqaror.

**Modellar:** `gemini-3-flash` → `gpt-5-2` (kie.ai orqali, `KIE_MODELS`).
Birinchisi o'zbek/rus/ingliz mahsulot nomlarini yaxshi biladi, toifalarni
aniq ajratadi, tez va arzon. **Agar u yiqilsa** (limit tugadi, model vaqtincha
o'chirilgan, javob kechikdi) — so'rov avtomatik ikkinchi modelga o'tadi, xato
bergan model esa 15 s → 1 daq → 5 daqiqaga navbatdan chiqariladi. Qaysi model
javob berganini `/api/health` → `ai.lastModel` va `ai.perModel` ko'rsatadi.

> **Muhim:** `401 Unauthorized` — modelning emas, **kalitning** xatosi. Barcha
> modellar bitta `KIE_API_KEY` bilan ishlaydi, shuning uchun kalit noto'g'ri
> bo'lsa zaxira model ham yordam bermaydi — tizim buni aniqlab, navbatdagi
> modelga bekorga urinmaydi.
`KIE_WEB_SEARCH=true` bo'lsa profil bosqichi Google Search grounding bilan
aniqlanadi (noma'lum brend/model nomlari uchun; token sarfi ortadi).

**O'tkinchi nosozlik:** kie.ai ba'zan `500`/`524` yoki vaqt tugashi bilan
javob beradi. Bu modelning aybi emas, shuning uchun so'rov o'sha modelga bir
marta qayta yuboriladi va navbatdan chiqarish muddati eng qisqasi (15 s)
bo'ladi. Ilgari bitta tasodifiy `500` modelni 5 daqiqaga o'chirib qo'yardi va
keyingi qidiruvlar ham filtrsiz qolardi (o'lchovda 10 tadan 2 tasi).

**Xavfsizlik qoidasi:** AI ishlamasa (kalit noto'g'ri, limit tugagan, vaqt
tugadi) **hech narsa olib tashlanmaydi** — natijalar avvalgidek to'liq
ko'rsatiladi, sabab esa `/api/health` → `ai.lastError` da qoladi. Ketma-ket
xato bo'lsa xizmat 15 s → 1 daq → 5 daqiqaga chetlab o'tiladi, ya'ni buzuq
kalit har bir qidiruvni sekinlashtirmaydi. Shubhali
holatda model «qoldirish» tomonga og'ishi so'ralgan, ya'ni haqiqiy mahsulot
tasodifan yo'qolmaydi.

Interfeysda **🤖 AI filtr** tugmasi bor: o'chirilsa marketplace bergan xom
natijalar ko'rinadi. Olib tashlanganlar yo'qolmaydi — xabar qatoridagi
**«Ko'rsatish»** tugmasi ularni «mos emas» belgisi bilan qaytaradi.

Tekshirish:

```bash
npm run test:ai -- "telefon uchun cooler"
```

### Analitika

Do'konning o'z bazasidan (MongoDB `connect-store`, `204.168.251.7:27090`)
mahsulotlar tahlili. Baza **boshqa serverda** — uning 27090 porti bizning IP
(`46.62.164.207`) uchun ochilgan. Yopilib qolsa analitika 503 qaytaradi va
sahifada aniq sabab ko'rsatiladi, **qolgan panel odatdagidek ishlayveradi**.

**Bazaga yozish mumkin emas.** Bu jonli do'kon ma'lumoti va bizga faqat o'qish
huquqi berilgan. `src/mongo.js` ulanishdan OLDIN drayverning barcha yozuv
metodlarini (`insertOne`, `updateMany`, `deleteOne`, `bulkWrite`, `drop`,
`createIndex` … — 24 ta) o'chirib qo'yadi: chaqirilsa so'rov serverga
ketmaydi, darhol `Error` tashlanadi. O'qish metodlari tegilmaydi.

#### Ko'rsatkichlar qayerdan olinadi

Muhim jihat: **ko'rsatkichlar mahsulot hujjatida saqlanmaydi** — ular alohida
kolleksiyalarda yotadi va har safar hisoblanadi.

| Ko'rsatkich | Manba | Qanday |
|---|---|---|
| Sotilgan | `orders` | `products[].count` yig'indisi, `status ≠ canceled` |
| Yetkazilgan | `orders` | `status = delivered` bo'lganlari |
| Tushum | `orders` × `products` | sotilgan dona × **joriy** narx (taxminiy) |
| Ko'rilgan | `product_views` | `viewCount` yig'indisi |
| Tashrifchi | `product_views` | hujjatlar soni (har foydalanuvchiga bitta) |
| Savatda | `carts` | `items[].count` yig'indisi (joriy holat) |
| Sevimli | `favourites` | `products[]` ichida uchrashi |
| Narx | `products` | `variants[].price` ning **eng kichigi** |
| Qoldiq | `products` | `variants[].stock` **yig'indisi** |

Uchta qaror alohida izoh talab qiladi:

- **Bekor qilingan buyurtma sotuv emas.** 188 buyurtmaning 90 tasi `canceled` —
  ular hisobga olinmaydi, aks holda sotuv raqami ikki barobar shishib ketardi.
  `delivered` alohida ustunda, chunki `in_transit` hali yakunlanmagan.
- **Narx variantlarda.** Bitta mahsulotda 26 tagacha variant bo'ladi, har
  birining o'z narxi va qoldig'i bor. Jadvalda eng kichik narx ("dan boshlab")
  va qoldiqlar yig'indisi ko'rsatiladi.
- **Tushum taxminiy.** Buyurtma qatorida o'sha paytdagi narx saqlanmagan
  (faqat butun buyurtma summasi bor), shuning uchun mahsulot kesimidagi tushum
  joriy narx bo'yicha hisoblanadi. Ustun sarlavhasida shu aytilgan.

> Ba'zi mahsulotda konversiya 100% dan yuqori chiqadi (masalan 12 marta
> sotilgan, 2 marta ko'rilgan). Bu xato emas: `product_views` yig'ilishi
> buyurtmalardan keyinroq yo'lga qo'yilgan yoki sotuv boshqa kanaldan kelgan.

#### Hisobotlar

16 ta hisobot, har biri **25 tadan** sahifalanadi, ustun sarlavhasini bosib
saralanadi. Jadval oxirida **butun hisobot bo'yicha** jamlanma qatori turadi
(joriy sahifa emas).

| Hisobot | Nima ko'rsatadi |
|---|---|
| Barcha mahsulotlar | Bazadagi hammasi (851 ta) |
| Eng ko'p sotilgan | Bekor qilinmagan buyurtmalar bo'yicha |
| Eng ko'p tushum | Taxminiy tushum bo'yicha |
| **Sotilmayotgan** | Hech sotilmagan (815 ta) — tashrif bo'yicha tartiblangan |
| Ko'p kirilgan | Eng ko'p tashrif olganlar (387 ta) |
| Kam kirilgan | Tashrifi bor, lekin juda kam |
| Umuman ko'rilmagan | Bironta tashrif yo'q (464 ta) |
| Ko'p savatga solingan | Hozir savatda turganlar (101 ta) |
| **Savatda qolgan** | Savatda bor, lekin sotilmagan (83 ta) — konversiya muammosi |
| **Past konversiya** | ≥20 tashrif, CR < 2% — reklama qilinyapti, sotilmayapti |
| Omborda yo'q | Qoldiq tugagan, katalogda turganlar (52 ta) |
| Sevimlilarga qo'shilgan | `favourites` bo'yicha |
| Nofaol mahsulotlar | `status = false` (52 ta) |
| Kategoriyalar | 59 ta kategoriya kesimi |
| Kam kirilgan kategoriyalar | Eng kam tashrif olayotganlari |
| Brendlar | 46 ta brend kesimi |

Yuqorida 8 ta KPI: jami/faol mahsulot, sotilgan dona, taxminiy tushum,
tashrif, savat, **konversiya** (tashrifdan va savatdan sotuvga), sevimlilar,
omborda yo'qlar.

Filtrlar: nom bo'yicha qidiruv, kategoriya, brend, narx oralig'i, qoldiq,
faol/nofaol holat, chegirmadagilar. Filtrlar manzilga yoziladi — havolani
ulashish mumkin. CSV eksport joriy filtrlar bo'yicha, sahifalanmasdan.

#### Nega xotirada hisoblanadi

Ma'lumot kichik (851 mahsulot, 7 647 hujjat), ko'rsatkichlar esa 4 ta
kolleksiyadan yig'iladi. Har bosishda `$lookup` bilan so'rov yuborish o'rniga
ko'rsatkichlar **bir marta** yig'ilib xotirada birlashtiriladi va 5 daqiqa
keshlanadi; filtr, saralash va sahifalash keshdan bajariladi. Natijada jonli
bazaga yuk deyarli tushmaydi, sahifa esa bir zumda ochiladi. **Yangilash**
tugmasi keshni tozalab, bazadan qaytadan o'qiydi.

Pastdagi **«Baza tuzilishi»** paneli barcha 21 kolleksiyani hujjat va indeks
soni bilan ko'rsatadi, hamda har bir ko'rsatkich qaysi manbadan qanday
hisoblanganini ochiq yozadi.

### Izohlar

Do'kon adminkasidagi izoh moderatsiyasining nusxasi (`src/moderation.js`,
`web/src/pages/ModerationPage.jsx`). Mijoz ilovada izoh qoldirsa u
`is_verified: 'wait'` bo'lib tushadi va saytda **ko'rinmaydi** — shu
bo'lim uni ko'rib chiqadi. Yon menyuda kutayotganlar soni turadi.

#### Adminka nima qiladi — bazadan o'lchab olingan

Adminka kodi qo'lda yo'q, lekin do'kon backend'i har amalni `audit_logs`
ga, mijozga xabarni `notifications` ga yozadi. Panel aynan shuni takrorlaydi:

| Amal | Adminkada | `comments` ga | Mijozga |
|---|---|---|---|
| Tasdiqlash | `PATCH …/comments/:id/verify` (52 marta) | `is_verified: 'checked'` | «Izohingiz tasdiqlandi» (`comment_approved`) |
| Javob | `PATCH …/comments/:id/reply` (5 marta) | `reply`, `repliedAt` (Date), `repliedBy` (ObjectId) | «Sotuvchi izohingizga javob berdi», matn: `ConnectAdmin: ` + javobning 120 belgisi |
| Rad etish | `DELETE …/comments/:id` (21 marta) | hujjat o'chadi | xabar yo'q |

Bildirishnoma hujjati do'kon yozganiga maydonma-maydon va turma-tur mos —
`test/moderation.js` buni jonli hujjatlar bilan solishtiradi.

#### Do'konda «rad etildi» holati yo'q

`is_verified` faqat `wait` yoki `checked`. Adminka keraksiz izohni
o'chiradi — panel ham shunday, lekin o'chirishdan **oldin** hujjat to'liq
(EJSON, turlari bilan) `.state/comments-removed.jsonl` ga yoziladi. Nusxa
yozilmasa o'chirish boshlanmaydi. «O'chirilganlar» bo'limidan izoh asl
`_id` si bilan qaytariladi.

#### `repliedBy` — kim nomidan

Panelga vazifa tizimidan kiriladi, bu odamlar do'kon `users` ida yo'q.
`repliedBy` esa do'kon foydalanuvchisining ObjectId'si bo'lishi shart —
shuning uchun javob adminka ishlatadigan hisob (`MODERATION_ACTOR_ID`,
sukut: «Super Admin») nomidan yoziladi. Panelda aynan kim bosgani
`.state/moderation.jsonl` da qoladi (`GET /api/moderation/log`).

#### Reyting

Har tasdiq, o'chirish va qaytarishdan keyin `products.rating_count` /
`rating_average` `checked` izohlardan qayta hisoblanadi. Bu kerak:
2026-09-28 da adminka JBL Tune izohini tasdiqlagach hisoblagich 8 ta
tasdiqlangan izoh turib **0** ga tushib qolgan.

#### Parallel bosish

Tasdiqlash filtrida `is_verified: 'wait'` bor: ikki admin bir vaqtda
bossa faqat bittasi o'tadi, ikkinchisi 409 oladi va mijozga ikkinchi
xabar ketmaydi.

#### Sozlamalar

| ENV | Sukut | |
|---|---|---|
| `MODERATION_ACTOR_ID` | `6a54b2d07eb766e1af835199` | `repliedBy` / `verifiedBy` |
| `MODERATION_SELLER_NAME` | `ConnectAdmin` | bildirishnomadagi sotuvchi nomi |
| `MODERATION_NOTIFY` | `true` | `false` — mijozga xabar yozilmaydi |
| `MODERATION_MAX_REPLY` | `1000` | javob uzunligi chegarasi |

### Sharhlar

Do'kon bazasidagi mijoz sharhlari (`comments`) — ko'rish, filtrlash va
**yangi sharh qo'shish**. Bu butun tizimdagi yagona joy, u bazaga yozadi.

#### Qulf va uning ikkita nuqtali istisnosi

`src/mongo.js` drayverning 24 ta yozuv metodini o'chirib qo'yadi. Qulf
OCHILMADI — uning yoniga ikkita tor eshik qo'yildi (`products` uchun yana
ikkitasi bor: kalit so'zlar va reyting hisoblagichi — pastda):

| | |
|---|---|
| Ruxsat | `comments.insertOne` (sharh) va `users.insertOne` (sharh muallifi) |
| Taqiq | qolgan 19 kolleksiya, hamda `updateOne`, `deleteOne`, `drop`, indekslar — hammasi |

Eshik shunday qurilgan: qulflashdan OLDIN asl metodlar modul ichidagi yopiq
xaritaga olinadi va tashqariga faqat nomi KODDA yozilgan kolleksiyaga
bog'langan `insertOne` chiqariladi. Kolleksiya nomi chaqiruvchidan
olinmaydi, ya'ni xato qilib boshqa kolleksiyaga yozib bo'lmaydi.

Qulfning haqiqiy holati `/api/health` → `mongo.readonly` da ko'rinadi:

```json
{ "locked": true, "exceptions": ["comments.insertOne", "users.insertOne"] }
```

Ikkala eshikda ham faqat `insertOne` bor. Natijada **sharh ham, mijoz ham
o'chirilmaydi va tahrirlanmaydi** — na paneldan, na xato bilan. Mavjud
mijozga umuman tegib bo'lmaydi: faqat yangisini qo'shish mumkin.

#### Sharh soni: nega u `comments` dan olinmaydi

Bu joy uzoq vaqt **jimgina noto'g'ri** ishlagan. Panel sharh qo'shardi,
sharh bazaga tushardi, lekin do'kon uni ko'rsatmasdi: «Memo CX 20» da 5 ta
sharh turib, do'kon **2 ta** deb yozardi.

Sabab: sharhlar soni `comments` dan **sanalmaydi**. U `products` hujjatida
alohida yotadi va do'kon API'si (`gateway.connectmobile.uz`) uni aynan
shundan oladi:

```
products.rating_count      ← do'kon ko'rsatadigan son
products.rating_average
```

Do'konning o'z oqimida sharh `is_verified: "wait"` bo'lib tushadi, admin
uni tasdiqlaganda hisoblagich oshadi. Panel esa sharhni to'g'ridan-to'g'ri
`checked` qilib yozadi — ya'ni **tasdiqlash qadami umuman bajarilmaydi** va
hisoblagich joyida qoladi. O'lchangan holat: 24 ta `checked` sharhga jami
15 ta hisoblangan; 9 ta mahsulotda sharh bor, lekin `rating_count = 0`.

Teskari og'ish ham bor va u bizga aloqasiz: sharh **o'chirilganda**
hisoblagich kamaymaydi. Bazada 6 ta mahsulotda `rating_count > 0`, lekin
bironta sharh yo'q.

#### Uchinchi eshik — `setRating`

Shuning uchun qulfga to'rtinchi (mahsulot bo'yicha ikkinchi) tor eshik
qo'yildi. U `setKeywords` bilan bir xil qurilgan: generik `updateOne`
tashqariga **chiqmaydi**, filtr doim bitta `_id`, operator doim `$set`,
maydon nomlari koddan.

| | |
|---|---|
| Ruxsat | `rating_count` va `rating_average` — boshqa hech narsa |
| Tekshiruv | son — manfiy bo'lmagan butun; o'rtacha — 0…5; sharh yo'q bo'lsa o'rtacha majburan 0 |

Muhim jihat: bu yerda hech narsa **oshirilmaydi** (`$inc` yo'q). Qiymat har
safar `comments` dagi `checked` sharhlardan **qayta hisoblanib
tenglashtiriladi**. Shu sabab amal takrorlansa ham natija bir xil, hamda
o'chirilgan sharhdan qolgan qoldiq ham to'g'rilanadi. Qiymat allaqachon
to'g'ri bo'lsa bazaga umuman yozilmaydi — jonli hujjatga behuda tegilmaydi.

Yangi sharh qo'shilganda hisoblagich **avtomatik** moslanadi. U sharh
yozilgandan KEYIN va alohida `try` ichida bajariladi: hisoblagich yozilmasa
sharh baribir saqlanadi, xato esa javobdagi `rating_sync.error` da qoladi.

#### «Reytingni moslash» tugmasi

Ilgari qo'shilgan sharhlarni orqaga qarab to'g'rilash uchun sahifada
alohida tugma bor. U **ikki qadamli**: avval nima o'zgarishini ko'rsatadi
(bazaga tegmasdan), keyin foydalanuvchi tasdiqlaydi.

Ikki turdagi og'ish **ataylab ajratilgan**, chunki oqibati boshqa:

| Og'ish | Tuzatish nima qiladi | Tugma |
|---|---|---|
| Sharh bor, hisoblagich kichik | faqat **qo'shadi** — mavjud sharhlar do'konda ko'rinadi | asosiy |
| Hisoblagich bor, sharh yo'q | **olib tashlaydi** — vitrinadagi «5★» yo'qoladi | alohida (`prune`) |

Ikkinchisi bizning aybimiz emas va do'kon ko'rinishini o'zgartiradi,
shuning uchun sukut bo'yicha bajarilmaydi — javobda `skipped` ro'yxatida
ko'rinib turadi.

#### Muallif — tanlanadi yoki yaratiladi

Sharh hujjatida muallif ismi ham, rasmi ham YO'Q — faqat `user_id` havolasi
bor, ism va rasm har safar `users` dan olinadi. Ya'ni sharhni erkin matnli
ismga biriktirib bo'lmaydi: muallifning bazada yozuvi bo'lishi SHART.

Shuning uchun formada ikki yo'l bor:

1. **Mavjud mijozdan tanlash** — ism yoki telefon bo'yicha qidiriladi (629 ta);
2. **Yangi mijoz qo'shish** — ro'yxat oxiridagi tugma orqali. Telefon yoki
   Telegram orqali xarid qilgan mijozning ilovada hisobi bo'lmasligi mumkin,
   shunda uning ismi, raqami va rasmi shu yerda kiritiladi.

Mahsulot ham xuddi shunday tanlanadi (851 ta). Ro'yxatlar brauzerga
tashilmaydi — yozilgan matn serverda qidiriladi va 20 tagacha natija
qaytariladi.

#### Yangi mijoz yozuvi ataylab «kirib bo'lmaydigan»

`users` — autentifikatsiya kolleksiyasi, shuning uchun panel yozadigan
hujjat quyidagicha quriladi:

| | |
|---|---|
| `password` | **umuman yozilmaydi** (bazada u faqat 5 ta xodimda bor) |
| `refreshToken` | `null` — faol seans yo'q |
| `devices` | `[]` — bog'langan qurilma yo'q |
| `role` | **doim `"user"`** — kiritilgan ma'lumotdan olinmaydi, ya'ni panel orqali admin yoki kuryer yaratib bo'lmaydi |
| `telegramId` | yozilmaydi (unique sparse indeks — to'qnashuv bo'lmasin) |

`phoneNumber` da bazaning O'ZIDA `unique` indeks turibdi. Demak mavjud
mijozning raqamini kiritib uning hisobini «bosib olish» mumkin emas.
Bunday holatda yangi yozuv **yaratilmaydi**: server 409 bilan o'sha raqamli
mavjud mijozni qaytaradi va panel uni tanlashni taklif qiladi — ikkita bir
xil mijoz paydo bo'lgandan ko'ra mavjudini ishlatgan to'g'ri.

Raqam kiritishda `+998 90 123-45-67`, `901234567`, `998901234567` va
`00998...` — hammasi bir xil `+998901234567` ga keltiriladi, chunki unique
indeks aynan saqlangan matnga qarab ishlaydi.

> **Diqqat:** bu yozuvlar do'konning haqiqiy mijozlar bazasiga tushadi va
> ularga biriktirilgan sharh saytda mijoz sharhi sifatida ko'rinadi.
> Shuning uchun ular haqiqiy odamlarga tegishli bo'lishi kerak. Raqam esa
> keyinchalik o'sha odam ilovaga kirganda ishlatiladi.

#### Maydon turlari — eng jimgina xato

Bazada `user_id` va `product_id` — **ObjectId emas, MATN**; `_id` va
`repliedBy` esa ObjectId; sanalar haqiqiy `Date`. Adashilsa Mongo xato
bermaydi: sharh tushadi, lekin do'kon ilovasi uni topolmaydi.

Shuning uchun hujjat quruvchilar — `buildCommentDoc` va `buildUserDoc` —
alohida, toza funksiyalar. `npm run test:reviews` ularni bazadagi mavjud
hujjatlar bilan maydonma-maydon va TURMA-TUR solishtiradi, hamda test
oxirida hujjat sonlari o'zgarmaganini tekshiradi. Test bazaga hech narsa
yozmaydi.

Ikki kolleksiya tuzilishi bir xil emas va nusxa ko'chirilmaydi: `comments`
da `__v` bor, `users` da yo'q. `users` uchun namuna sifatida eng YANGI
hujjat olinadi — eski yozuvlarda ba'zi maydonlar umuman yo'q
(`deactivatedAt` 242/629 hujjatda).

#### Reyting darhol o'zgarmaydi

`products.rating_average` va `rating_count` alohida saqlanadi va ularni
do'konning o'z backend'i hisoblaydi (faqat `checked` sharhlardan). `products`
qulfda qolgani uchun bizning yozuvimiz u maydonlarga tegmaydi.

Bu allaqachon shunday: «Memo CX 20» da 3 ta sharh bor, o'rtachasi 4.33 —
bazada esa `rating_average = 5`, `rating_count = 2`. Shuning uchun panel
ikkala raqamni ham ko'rsatadi: sharhlardan hisoblangani (yuqoridagi KPI) va
do'kon saqlab qo'ygani (har bir karta ostida).

#### Rasm

Rasm brauzerdan `data:` satri sifatida keladi va shu serverda saqlanadi —
sharh rasmi `uploads/comments/`, mijoz rasmi `uploads/users/` ga. Bazaga
esa uning **to'liq manzili** yoziladi:
`https://connectuz.uz/search/uploads/<papka>/<vaqt>-<uuid>.<kengaytma>`.
Nisbiy manzil bo'lmasligi kerak: uni do'kon ilovasi boshqa domendan ochadi.
Papka nomi chaqiruvchidan kelmaydi — u kodda, aks holda `../` bilan boshqa
joyga yozib yuborish mumkin bo'lardi.

Fayl turi kengaytmaga yoki `data:` sarlavhasidagi MIME'ga qarab emas,
**mazmunning sehrli baytlari** bo'yicha aniqlanadi — HTML yoki skript rasm
niqobida o'tib ketmasin (u bizning domendan berilardi). Ruxsat: JPG, PNG,
WEBP, GIF; 5 MB gacha.

`multer` kabi yangi bog'liqlik qo'shilmadi: bitta so'rov = sharh + uning
rasmi, ya'ni «rasm yuklandi, sharh yozilmadi» degan yarim holat umuman
yuzaga kelmaydi. Sharh bazaga tushmasa, yozilgan fayl darhol o'chiriladi.

> **Zaxira nusxa:** `uploads/` versiyalashga kirmaydi, lekin u o'chirilsa
> jonli bazadagi havolalar sinadi. Zaxira olishda uni ham qo'shing.

#### Nima ko'rinadi

Yuqorida 4 ta KPI (jami sharh, o'rtacha baho, tasdiqlangan nisbati, rasmli
sharhlar), ostida **baholar taqsimoti** — yulduzcha qatoriga bosilsa
o'sha baho bo'yicha filtrlanadi.

Har bir sharh karta ko'rinishida: muallif rasmi va ismi, baho, sana, matn,
rasm (bosilsa kattalashadi), pastida mahsulot chizig'i va do'kon javobi
(bo'lsa). Nishonlar holatni aytadi — **kutmoqda** degan sharh do'kon saytida
hali ko'rinmaydi, **panel orqali** esa shu paneldan qo'shilganini bildiradi.

Filtrlar: matn qidiruvi, mahsulot, baho, holat, rasm bor/yo'q va saralash.
Analitika sahifasidagi kabi ular manzilga yoziladi — havolani ulashish
mumkin, «orqaga» tugmasi kutilganidek ishlaydi.

Yangi sharh oynasida o'ng tomonda **jonli ko'rinish** turadi: u ro'yxatdagi
karta bilan aynan bitta komponent, shuning uchun yozayotganda ko'rgan narsa
keyin chiqadigan narsadan farq qila olmaydi.

Yangi sharh `is_verified: "checked"` bilan yoziladi, ya'ni saytda darhol
ko'rinadi: uni do'kon egasi qo'shyapti, demak allaqachon ko'rib chiqilgan.
Bir mijoz bir mahsulotga ikki marta sharh yozmoqchi bo'lsa forma to'xtaydi va
tasdiq so'raydi (409) — to'siq emas, lekin ataylab bosilishi kerak.

Kim, qachon, qaysi sharhni qo'shgani `.state/reviews.jsonl` jurnalida
qoladi. Do'kon hujjatiga qo'shimcha maydon yozilmaydi: uning ilovasi
kutmagan maydon chalkashlik tug'dirishi mumkin.

Tekshirish:

```bash
npm run test:reviews
```

### Kalit so'zlar

`products.searchKeywords` — do'kon qidiruvi shu maydondan foydalanadi
(unda **indeks** bor, ya'ni o'zgarish darhol ta'sir qiladi).

#### Nega qo'lda tuzatish kerak

Maydonni do'kon ilovasi avtomatik to'ldirgan (`generatedBy: "GPT-5.2"`) va
natija ko'pincha shunchaki mahsulot nomining so'zlarga bo'lingani:

```
"Anker Zolo Compact 25W PD 3.0 USB-C"
  -> ["zaryadlovchi","qurilma","anker","zolo","compact","25w","pd","3","0","usb","c"]
```

`3.0` ikkita ma'nosiz raqamga, `usb-c` ikkita bo'lakka bo'linib ketgan;
`"va"`, `"uchun"` kabi so'zlar esa qidiruvda hech narsa bermaydi. Bitta
mahsulotda butun tavsif so'zlarga ajratilgani uchun **87 ta** kalit so'z bor,
bittasida esa umuman yo'q.

#### Ish navbati

Ro'yxat sukut bo'yicha **kalit so'zi eng kam mahsulotdan** boshlanadi, ya'ni
uni yuqoridan pastga qarab tuzatib borish mumkin. Tepada tez filtrlar:
bo'sh (1 ta) · kam, 5 tadan kam (40 ta) · juda ko'p, 20 tadan ko'p (3 ta).
Tuzatilganlar belgilanadi, shuning uchun qayerda to'xtaganingiz ko'rinadi.

Qidiruv **kalit so'zning o'zi bo'yicha ham** ishlaydi: «bu so'z qaysi
mahsulotlarda bor?» degan savolga javob beradi. Pastdagi so'z bulutida
katalogda eng ko'p ishlatilgan 60 ta so'z turadi — bosilsa o'sha so'z bor
mahsulotlar filtrlanadi.

#### Tahrirlash oynasi

Chapda mahsulotning O'ZI: rasmi, nomi, tavsifi. Kalit so'zni mahsulotni
ko'rmasdan yozib bo'lmaydi, tavsifda esa aynan qidiriladigan so'zlar bo'ladi
(model raqami, material, ulagich turi).

O'ngda kalit so'zlar chip ko'rinishida. Enter, vergul yoki nuqta-vergul —
yangi so'z; tayyor ro'yxatni bir marta yopishtirsa ham bo'ladi. Bo'sh
maydonda Backspace oxirgisini olib tashlaydi.

**O'zgarishlar yig'iladi va faqat «Saqlash» bosilganda yuboriladi.** Yangi
qo'shilganlar yashil, olib tashlanganlar esa chizib ko'rsatiladi — nima
o'zgarayotgani yuborishdan oldin aniq ko'rinadi.

Nom va tavsifdan **takliflar** chiqadi, lekin ular avtomatik qo'shilmaydi:
aynan avtomatik to'ldirish hozirgi sifatsiz natijani keltirib chiqargan,
shuning uchun qaror sizda qoladi.

Kiritilgan qiymatlar bazadagi konvensiyaga keltiriladi — **kichik harf,
chetki probelsiz, takrorsiz**. Bazadagi 1694 ta noyob kalit so'zning
hammasi shunday; aks holda bir xil so'z ikki xil yozilib, qidiruvda biri
ishlab, ikkinchisi ishlamay qolardi.

#### Yozuv eng tor eshikdan o'tadi

Bu tizimdagi **mavjud hujjatni o'zgartiradigan yagona joy**. Sharh va mijoz
eshiklari faqat `insertOne` edi — qo'shish mavjud ma'lumotni buza olmaydi.
Bu esa boshqacha, shuning uchun eshik generik `updateOne` ni **tashqariga
umuman chiqarmaydi**. Uning o'rniga bitta funksiya beriladi —
`setKeywords(id, words)` — va u ichkarida:

| | |
|---|---|
| filtrni o'zi quradi | doim `{ _id: <bitta ObjectId> }` |
| operatorni o'zi quradi | doim `$set`, boshqasi emas |
| maydonni o'zi qo'yadi | `searchKeywords` (+ `updatedAt`) |

Ya'ni chaqiruvchi na filtrni, na maydonni tanlay oladi: **narx, qoldiq,
status yoki variantlarga tegib bo'lmaydi**, ko'p hujjatni birdan
o'zgartirib ham bo'lmaydi. Bu tekshiruvlar eshikning o'zida takrorlanadi,
chunki undan keyin so'rov to'g'ri bazaga ketadi.

Hech narsa o'zgarmagan bo'lsa bazaga umuman tegilmaydi — keraksiz
`updatedAt` yangilanishi ham bo'lmasin.

#### AI bilan yozdirish

`Kalit so'zlar` bo'limidagi **«AI bilan yozdirish»** ko'rinishi: kategoriyani
tanlaysiz, ko'rsatma (prompt) yozasiz, AI kalit so'zlarni yozadi.

**Bo'linish aniq:** prompt matni to'liq sizniki — mahsulot toifasi haqida
nima bilishni siz aytasiz. Javob SHAKLI, raqamlash va tozalash tizimniki.

##### AI tegmaydigan kategoriyalar

«Barcha kategoriyalar» tanlanganda AI butun katalog bo'ylab yuguradi. Lekin
ba'zi kategoriyalarning kalit so'zlari qo'lda, puxta yozilgan va ularga
tegilmasligi kerak. Ilgari buning yagona yo'li — qolgan kategoriyalarni
**bittalab** tanlab chiqish edi (59 ta kategoriya bor).

Endi sozlash panelida yopiq turadigan **«AI tegmaydigan kategoriyalar»**
ro'yxati bor. Belgilangan kategoriyaga AI umuman tegmaydi va ro'yxatda
`⛔` bilan belgilanadi.

Himoya **ikki joyda** tekshiriladi va bu ataylab takror:

| Qayerda | Nima qiladi |
|---|---|
| `keywordCandidates()` | Chetlangan mahsulotlar AI ga **yuborilmaydi** — token ham sarflanmaydi |
| `POST …/ai/apply` | Saqlashdan oldin **yana** tekshiriladi |

Ikkinchisi kerak, chunki natijalar ekranda turadi: kategoriyani yugurtirgandan
KEYIN chetlash mumkin, yoki eski natijali varaq brauzerda ochiq qolishi
mumkin. Oxirgi to'siq har doim serverda bo'lishi kerak.

Yana ikkita ataylab qilingan qaror:

- **Ro'yxat diskda saqlanadi** (`.state/keyword-skip.json`). Brauzerda tursa,
  sahifa yangilanganda yo'qolardi va foydalanuvchi buni sezmay «Barcha
  kategoriyalar» ni yugurtirib, himoyalangan mahsulotlarni qayta yozib
  yuborishi mumkin edi.
- **Kategoriyani alohida tanlab ham yugurtirib bo'lmaydi.** Himoya «Barcha
  kategoriyalar» rejimiga bog'liq emas — chetlangan bo'lsa, chetlangan.

Nechta mahsulot chetlab o'tilgani hisob-kitob qatorida ochiq ko'rsatiladi
(«206 ta chetlandi») — «kutganimdan kam chiqdi» degan savol qolmasin.

Ro'yxat FAQAT AI ga tegishli. Qo'lda tahrirlash (tahrirlash oynasi) — bitta
mahsulotga qaratilgan ongli amal, u to'silmaydi.

##### Javob shartnomasi (JSON)

Model AYNAN shu ko'rinishda qaytarishi so'raladi:

```json
{
  "items": [
    { "i": 1, "keywords": ["type-c kabel", "zaryadlash kabeli", "usb-c shnur"] },
    { "i": 2, "keywords": ["aux kabel", "3.5mm kabel", "audio shnur"] }
  ]
}
```

| Maydon | Nima |
|---|---|
| `i` | Mahsulotning **ro'yxatdagi raqami** (so'rovda berilgani). Majburiy. |
| `keywords` | Kalit so'zlar massivi. |

**Nega har bir yozuvda o'z raqami bor.** Model bitta mahsulotni tushirib
qoldirsa, qolganlari SILJIMAYDI. Bu loyihada allaqachon o'rganilgan dars:
`src/relevance.js` da javob formati aynan shu sababdan `<raqam>|…`
ko'rinishiga o'tkazilgan — raqamsiz ro'yxatda bitta yo'qolgan qator undan
keyingi barcha javoblarni **boshqa mahsulotga yopishtirib yuborardi**.

Raqami kelmagan mahsulot shunchaki o'tkazib yuboriladi va uning eski kalit
so'zlari joyida qoladi. Taxmin qilinmaydi.

Javobni o'qish chidamli qilingan: ```json ... ``` o'ramidagi, izoh bilan
kelgan, o'ramsiz massiv (`[{…}]`) ko'rinishidagi va `keywords` o'rniga
vergulli satr bergan javoblar ham qabul qilinadi. Buzuq JSON — bo'sh natija,
ya'ni hech narsa o'zgarmaydi.

Kelgan so'zlar qo'lda kiritilgani bilan **bir xil qoidadan** o'tadi
(`normalizeKeywords`): kichik harf, takrorsiz, uzunlik chegarasi. Bitta
manba — ikki xil natija bo'lmasin.

##### Modellar

Mos kelish filtri tez va arzon model bilan ishlaydi: u faqat «ha/yo'q»
deydi. Kalit so'z yozish esa boshqa vazifa — xaridor qanday so'z bilan
qidirishini o'ylab topish kerak, ya'ni model mahsulotni **tushunishi** shart.
Shuning uchun bu yerda alohida, chuqurroq navbat turadi:

```
KIE_KEYWORD_MODELS = gpt-5-2,gemini-3-pro
```

kie.ai da mavjudligi tekshirilgan: `gpt-5-2`, `gemini-3-pro`,
`gemini-3-flash`. Claude modellari qo'llab-quvvatlanmaydi (`422`).
Birinchisi yiqilsa ikkinchisiga o'tiladi — filtrdagi kabi.

##### Token sarfi

Partiya 10 ta mahsulotdan. Bitta so'rov ≈ **1 800 token** (kirish ~1 250,
chiqish ~550), ya'ni mahsulotiga ~180 token. Eng katta kategoriya
(«Kabel», 124 ta) ≈ 13 so'rov ≈ 23 000 token.

Partiyalar **ketma-ket** yuboriladi, parallel emas: chuqur modellar sekin va
qimmat, parallel yuborish esa kie.ai tomonida limitga urilardi. Har bir
partiya tugashi bilan natija ekranga chiqadi — oxirigacha kutish shart emas.

Tavsif ham yuboriladi (220 belgigacha): model raqami, material va ulagich
turi aynan tavsifda yoziladi, ular esa kalit so'z uchun eng qimmatli manba.

##### Natija DARHOL saqlanmaydi

Uch qadam: **ko'rsatma → yugurtirish → ko'rib chiqib saqlash.** O'rtadagi
qadam bazaga umuman tegmaydi.

Sabab: prompt bir marta yozilib bitmaydi — birinchi natijani ko'rib, «buni
ham qo'sh», «bunday yozma» deb tuzatiladi. Agar har yugurish darhol bazaga
yozilsa, yomon prompt 124 ta mahsulotni birdan buzib qo'yardi.

Shu sababli **«Nechta»** maydoni bor: avval 3–5 tada sinang, promptni
to'g'rilang, keyin maydonni bo'shatib butun kategoriyaga qo'ying.

Natijada har bir mahsulot uchun eski (chizilgan) va yangi (yashil) kalit
so'zlar yonma-yon ko'rinadi, har birida belgilash katakchasi bor. Saqlash
qo'lda tahrirlash bilan bir xil yo'ldan o'tadi, ya'ni **har birini keyin
qaytarish mumkin**.

Ko'rsatma **kategoriya bo'yicha saqlanadi** (`.state/keyword-prompts.json`) —
kabel uchun yozilgani quloqchinga to'g'ri kelmaydi, keyingi safar esa
qaytadan yozish shart emas.

#### Qaytarish

Har bir tahrirning **oldingi qiymati** `.state/reviews.jsonl` jurnaliga
yoziladi, shuning uchun oxirgi o'zgarishni bekor qilish mumkin —
tahrirlash oynasidagi **«Qaytarish»** tugmasi. Qaytarish ham oddiy yozuv,
u ham jurnalga tushadi, ya'ni uni ham qaytarib olish mumkin.

Tekshirish:

```bash
npm run test:keywords
```

98 ta tekshiruv. Test **mavjud mahsulotlarni o'zgartirmaydi**: yozuv yo'li
mavjud bo'lmagan `_id` bilan sinaladi — so'rov haqiqatan bazaga boradi va
drayver ishlaganini isbotlaydi, lekin bironta hujjat mos kelmaydi.

### Afzalliklar

`products.description` — mahsulot kartasidagi **afzalliklar ro'yxati**:
har qatori bitta afzallik, odatda emoji bilan boshlanadi.

#### Maydon nomi chalg'itmasin

Bazada mahsulot matni ikki joyda va ular boshqa vazifani bajaradi:

| Maydon | Nima | Panel |
|---|---|---|
| `about` | Uzun, erkin tavsif — paragraflar, texnik xususiyatlar | **TEGMAYDI**, qulfda qoladi |
| `description` | Afzalliklar ro'yxati — kartadagi qatorlar | Shu bo'lim boshqaradi |

Ya'ni `description` nomi eski, mazmuni esa — afzalliklar. Chalkashtirish
eng qimmatga tushadigan xato bo'lardi, shuning uchun `about` **hech bir
eshikda umuman yo'q** va buni test alohida tekshiradi.

#### Bazadagi konvensiya (853 mahsulotda o'lchab olingan)

```
852/853 da maydon bor · 1 tasida umuman yo'q
ajratgich: \n (601 ta) va \r\n (40 ta) — ikkalasi ham uchraydi
qatorlarning 96% i emoji bilan boshlanadi (✅ 🛡️ ⚡ 🔌 🔋 🌐 💡)
qator uzunligi 13…209 belgi, o'rtacha 52
qator soni: 5 ta (233 mahsulot) va 6 ta (383) — eng keng tarqalgani
```

Yozishda hammasi `\n` ga keltiriladi: bitta maydonda ikki xil ajratgich
turishi keyin qatorlarni sanashda chalkashlik beradi.

#### Asosiy muammo: 211 ta mahsulotda ro'yxat emas, MATN turibdi

Ularning `description` i bitta uzun paragraf (eng uzuni 1627 belgi) —
afzalliklar ro'yxati o'rniga tavsif nusxasi:

```
PITAKA MagSafe g'ilofi — ultra yupqa va yengil dizaynga ega premium
telefon g'ilofi. Aramid tolali materialdan tayyorlangan bo'lib, …
```

Kartada bu bitta uzun blok bo'lib ko'rinadi va xaridor mahsulotning
afzalligini bir qarashda ololmaydi.

Tekshirilganda ularning faqat **7 tasi** — qator ajratgichi yo'qolgan
ro'yxat (ichida 2+ emoji bor, `✅ Bir 🛡️ Ikki ⚡ Uch`). Qolgan **204 tasi**
haqiqiy matn, ya'ni ularni qaytadan yozish kerak. Shuning uchun ro'yxat
sukut bo'yicha **qatori eng kam mahsulotdan** boshlanadi va tepada
«Matn (ro'yxat emas)» filtri turadi — ish navbati shu.

Tahrirlash oynasida yopishib qolgan qator uchun **qaychi tugmasi** bor:
u emoji chegaralari bo'yicha deterministik ajratadi. Tugma faqat shunday
qatorda ko'rinadi (2+ emoji) — haqiqiy paragrafda u ma'nosiz bo'lardi.

#### Ish guruhlari

Guruhlar **bir-birini qoplamaydi**, ya'ni har bir mahsulot aniq bitta ish
turiga tushadi:

| Guruh | Shart | Hozir |
|---|---|---|
| **Matn (ro'yxat emas)** | bitta qator | 211 ta |
| Bo'sh | umuman yo'q | 1 ta |
| Kam | 2 tadan `BENEFITS_FEW` gacha | 11 ta |
| Ko'p | `BENEFITS_MANY` dan ko'p | 10 ta |

#### Yozuv — beshinchi tor eshik

Bu tizimda mavjud hujjatni o'zgartiradigan **ikkinchi** bo'lim (birinchisi —
kalit so'zlar). Eshik `setKeywords` bilan bir xil qurilgan: generik
`updateOne` tashqariga **chiqmaydi**, filtr doim bitta `_id`, operator doim
`$set`, maydon nomi koddan.

| | |
|---|---|
| Ruxsat | `description` — boshqa hech narsa |
| Tekshiruv | qiymat MATN; qator 300 belgidan, ro'yxat 20 qatordan oshmasin |

Kalit so'zlardan bitta muhim farqi bor: **bu matn do'kon saytida mijozga
ko'rinadi**. Shuning uchun har qadamda ko'rib chiqish imkoni qoldirilgan va
AI natijasi hech qachon darhol saqlanmaydi.

#### Tozalash qoidalari

Kiritilgan qiymatlar bazadagi konvensiyaga keltiriladi:

- qator ichidagi bo'shliqlar bittaga keladi, chetlari qirqiladi;
- bo'sh qatorlar tushib qoladi;
- **takror emoji va registrga qaramasdan** aniqlanadi — «⚡ Tez quvvatlash»
  va «✅ tez quvvatlash» bitta gap, kartada ikki marta turishi xato bo'lib
  ko'rinardi.

#### «O'zgarish yo'q» qatorlar bo'yicha aniqlanadi

Hech narsa o'zgarmagan bo'lsa bazaga tegilmaydi — bu kalit so'zlardagi
bilan bir xil qoida. Lekin bu yerda taqqoslash **matn bo'yicha emas,
qatorlar bo'yicha** bajariladi.

Sabab o'lchab topilgan: 40 ta mahsulotda ajratgich `\r\n`, qolganlarida
`\n`; biz esa doim `\n` yozamiz. Matnni taqqoslasak o'sha 40 tasi **har
safar** «o'zgardi» bo'lib chiqardi — foydalanuvchi oynani ochib hech narsa
tuzatmasdan yopsa ham hujjat qayta yozilib, `updatedAt` behuda
yangilanardi. Qatorlar bir xil bo'lsa kartada ko'rinadigan narsa ham bir
xil, demak tegishga sabab yo'q.

> Bu xatoni ishlab chiqish paytida test o'zi topdi: birinchi yugurishda
> u aynan shunday mahsulotni «o'zgarishsiz» saqlab, hujjatni qayta yozib
> yubordi. Endi test ikkala turdagi mahsulotda ham sinaydi va oxirida
> jurnalga yangi yozuv qo'shilmaganini tekshiradi.

#### Qaytarish

Har bir tahrirning oldingi **matni** jurnalga xom holda yoziladi
(`beforeText`), shuning uchun «Qaytarish» aynan o'sha holatni tiklaydi.

Qaytarish yagona joy, u matnni **aynan** (`exact`) taqqoslaydi va yozadi —
u eski holatni, shu jumladan `\r\n` ajratgichini ham tiklashi kerak.

Qaytarishda tozalash qoidalari **ataylab qo'llanmaydi**: eski qiymat
bazaning o'zidan olingan, ya'ni u ta'rifi bo'yicha haqiqiy ma'lumot —
hatto hozirgi qoidalarga to'g'ri kelmasa ham (masalan 1627 belgilik bitta
qator, bazada bunday 4 ta bor). Tekshiruvdan o'tkazilsa aynan eng buzuq
holatlarni qaytarib bo'lmay qolardi, ya'ni tuzatishdan qo'rqish kerak
bo'lardi.

#### AI bilan yozdirish

Ish tartibi kalit so'zlardagi kabi uch qadamli: **ko'rsatma → yugurtirish →
ko'rib chiqib saqlash**. O'rtadagi qadam bazaga umuman tegmaydi.

Uchta jiddiy farqi bor:

| | Kalit so'z | Afzallik |
|---|---|---|
| Manba | `description` dan 220 belgi | **`about` dan 700 belgi** |
| Partiya | 10 ta mahsulot | **6 ta** (javob uzunroq) |
| Token | ~1 800 / so'rov | **~2 600 / so'rov** |

**Manba `about` olinadi, `description` emas** — bu eng muhim qaror. Aynan
`description` tuzatilayotgan maydon; uni modelga qaytarib berish «bor
narsani qayta yozib ber» degani bo'lardi va 211 ta matnli mahsulotda hech
narsa o'zgarmasdi.

Javob shartnomasi kalit so'zlardagi bilan bir xil mantiqda:

```json
{"items":[{"i":1,"benefits":["🛡️ …","⚡ …"]},{"i":2,"benefits":["…"]}]}
```

`i` — mahsulotning ro'yxatdagi raqami. Model bittasini tushirib qoldirsa
qolganlari **siljimaydi**; raqami kelmagan mahsulot o'tkazib yuboriladi va
eski afzalliklari joyida qoladi.

Javobni o'qish chidamli: ```json o'rami, o'ramsiz massiv, `\n` bilan
kelgan matn — hammasi qabul qilinadi. Model qator boshiga ro'yxat belgisi
qo'shsa (`- `, `• `, `1. `) u olib tashlanadi: matn to'g'ri bo'lsa, shakl
uchun butun mahsulotni tashlab yuborish ortiqcha.

##### AI tegmaydigan kategoriyalar — ALOHIDA ro'yxat

Bu ro'yxat kalit so'zlar bo'limi bilan **bo'linmaydi**
(`.state/benefit-skip.json`). Sabab: kalit so'zlari qo'lda, puxta yozilgan
kategoriyaning afzalliklari ham qo'lda yozilgan bo'lishi shart emas, va
teskarisi. Bitta ro'yxat bo'lganda bir bo'limdagi himoya ikkinchisida
kutilmaganda ishlab, «nega bu kategoriya chetlab o'tildi?» degan savol
tug'ilardi.

Himoya kalit so'zlardagi kabi **ikki joyda** tekshiriladi:
`benefitCandidates()` da (AI ga yuborilmaydi, token ham sarflanmaydi) va
`POST …/ai/apply` da (saqlashdan oldin yana).

Ikkala bo'limning saqlash mexanizmi bitta manbadan olingan
(`src/skipStore.js`, `src/promptStore.js`) — faqat fayli va namunasi
boshqa.

Tekshirish:

```bash
npm run test:benefits
```

93 ta tekshiruv. Test **mavjud mahsulotlarni o'zgartirmaydi**: yozuv yo'li
mavjud bo'lmagan `_id` bilan sinaladi, oxirida esa jurnalga yangi yozuv
qo'shilmagani tekshiriladi.

#### Namuna — mahsulot nomidan karta matni

Bo'limning uchinchi bo'limchasi (`/search/afzalliklar?view=sample`).
Yuqoridagi ikkalasidan **butunlay boshqa ishni** bajaradi:

| Bo'limcha | Mahsulot | Nima qiladi |
|---|---|---|
| **Ro'yxat** | bazada bor | `description` ni qo'lda tuzatadi |
| **AI bilan yozdirish** | bazada bor | `about` ni o'qib, `description` ni yozdiradi |
| **Namuna** | **bazada YO'Q** | faqat nomdan uchala matnni yozadi |

Xodim yangi tovar qo'shayotganda uning nomidan boshqa hech narsa
bo'lmaydi — «Hk-5 Pro» yoki «iPhone orginal kabel 1m». Shu nomni yozib
qo'yish yetadi, natijada uchta matn chiqadi:

| Chiqish | Qayerga tushadi |
|---|---|
| **Nom** | mahsulot nomi |
| **Afzalliklar** | `description` — 5–6 qator |
| **Batafsil tavsif** | `about` — to'liq matn |

Har birining **o'z «nusxa olish» tugmasi** bor (yana bittasi hammasini
birdan oladi) — do'kon admin panelida ular alohida maydonlarga
qo'yiladi.

**Bazaga umuman tegilmaydi.** Bu yerda `_id` yo'q: mahsulot hali
mavjud emas, natija esa faqat ekranda turadi. Shuning uchun bu
bo'limchada na «saqlash», na chetlash ro'yxati, na jurnal bor —
`src/sampleAi.js` `mongo.js` ni umuman chaqirmaydi.

**Internetdan tekshiriladi.** Nom qisqa va noaniq («Hk-5 Pro» — bu
nima?). Model o'z bilimidan yozsa, mavjud bo'lmagan quvvat yoki sig'imni
o'ylab topardi va u to'g'ridan-to'g'ri vitrinaga chiqib ketardi. Shuning
uchun bu — tizimda **Google Search grounding yoqilgan yagona joy**
(qolgan joyda `KIE_WEB_SEARCH=false`, token qimmat). Natija ustida AI
nimani topgani ko'rsatiladi: aniqlangan mahsulot, ishonch darajasi
(`high` / `medium` / `low`) va manbalar. Topa olmagan ko'rsatkichni model
**yozmaydi** — buning o'rniga nimani topmaganini aytadi.

> Ishonch darajasiga qarang: model boshqa mahsulotni tasvirlagan bo'lsa,
> matnning o'zi mukammal ko'rinadi va xato **faqat o'sha qatordan**
> bilinadi.

Yoqib-o'chirish tugmasi bor: internetsiz model faqat o'z bilimidan
yozadi — tezroq va arzonroq, lekin xususiyatlar taxminiy bo'ladi.

##### Ko'rsatma katalogdan o'lchab olingan

Bu bo'limchada tahrirlanadigan prompt **yo'q** — u kodda
(`src/sampleAi.js` dagi `SYSTEM`). Sabab: ko'rsatmadagi har bir raqam
853 ta mahsulot ustida o'lchangan, ya'ni u «uslub tanlovi» emas,
**katalogning o'z konvensiyasi**. O'lchov 599 ta sifatli mahsulotdan
(5–6 qatorli afzallik va 600+ belgili tavsifi bor) olingan:

```
NOM       median 62 belgi (p10 40, p90 84), 10 so'z
          289 tasida «—» ajratgich · 232 tasida raqamli ko'rsatkich
          (60W, 10000mAh, 1m, 15.6") · 162 tasida «uchun» moslik
AFZALLIK  5 ta (233 mahsulot) yoki 6 ta (383) qator
          3628 qatordan 3627 tasi emoji bilan boshlanadi
          median 52 belgi, 7 so'z · nuqta bilan tugamaydi (82/3628)
TAVSIF    median 1411 belgi, 17 qator · 837/852 da emoji bor
          HTML tegi 0 ta · markdown 0 ta
```

Nom uchun formula: **xaridor qidiruvga yozadigan so'z boshida → brend va
model → farqlovchi ko'rsatkich**, moslik esa «X uchun» bilan. Ya'ni
«Telefon uchun magnitli kuller HK-5 Pro — gaming sovutgichi», «iPhone
uchun original Type-C to Type-C kabel 1m».

##### Javob shaklini tizim ushlab turadi

Model tavsifni tayyor matn qilib qaytarmaydi — u **bo'laklarni** beradi
(kirish, xususiyatlar, moslik, afzalliklar, komplekt, yakun), matnni esa
`buildAbout()` katalog skeleti bo'yicha o'zi yig'adi:

```
kirish paragrafi
xususiyat paragraflari (4–6 ta, har biri emoji bilan)
📱 Mos qurilmalar:   ✅ …
🎯 Afzalliklari:     ✅ …
📦 Komplekt:         📌 …
🎁 yakuniy jumla
```

Aynan shu tartib va aynan shu sarlavhalar 194 ta mahsulotda uchraydi,
shuning uchun ular **kodda** turadi va modelga tanlov berilmaydi — aks
holda har mahsulotda boshqa emoji chiqib, kartalar bir-biriga
o'xshamay qolardi. Ikkinchi sabab: JSON ichidagi ko'p qatorli matn
modellarda tez-tez buziladi, bo'laklarda esa bunday xavf yo'q.

##### Nega oqim (SSE), axir so'rov bitta-ku

Javob 60 soniyagacha cho'ziladi (internetdan qidirish + chuqur model),
Cloudflare esa oddiy so'rovni ~100 soniyada uzib qo'yadi. Oqimda har 15
soniyada `: ping` ketadi, ya'ni ulanish jim turmaydi. Ekranda soniya
hisoblagichi ham shu sababdan: jim spinner «osilib qoldi» degan
taassurot berardi.

> **Manzil `/api/benefits/:id` dan OLDIN turishi shart.** `sample` bitta
> bo'lak, ya'ni `/:id` uni mahsulot identifikatori deb ushlab qolardi
> (`refresh` ham aynan shu sababdan o'sha yerda).

Tekshirish:

```bash
npm run test:sample
```

52 ta tekshiruv. Bu test **na bazaga, na tarmoqqa chiqadi** — sinaladigan
hamma narsa toza funksiya. Eng muhimi emoji tekshiruvi: model qaytargan
emoji surrogat juftlikdan iborat va uni `u` bayrog'isiz regex bilan
kesish belgini yarimlatib qo'yadi (`🎮` → `` ). Bu xato ishlab chiqish
paytida haqiqatan uchragan.

### Yetkazib beruvchilarimiz

Hamkorlar — ular qaysi brendni beradi, qayerda joylashgan, telefoni va
bizda nechta mahsuloti bor.

#### Hamkor = `locations` hujjati

Bazada «yetkazib beruvchi» kolleksiyasi yo'q. Uning o'rnini `locations`
bosadi: har mahsulotda `products.location` bor va u mahsulot qaysi
hamkorning rastasidan kelishini bildiradi ("Bravo Mobile", "Malika A32").
Kuryer ham buyurtmani shu nuqtalardan yig'adi (`orders.collectedLocations`).

#### Bazaga YOZILMAYDI

`locations` da telefon, mas'ul shaxs, ish vaqti degan maydon yo'q,
koordinata ham 12 tadan 3 tasida bor. Lekin bu hujjatlarni do'kon ilovasi
ishlatadi, shuning uchun karta ma'lumoti **alohida faylda** turadi:
`.state/suppliers.json`. U o'qishda bazadagi ma'lumot ustiga qo'yiladi.
Yangi yozuv eshigi ochilmagan — `src/mongo.js` dagi qulf o'zgarmagan.
Har tahrir `.state/suppliers-history.jsonl` ga yoziladi (kim, qachon,
nima edi, nima bo'ldi) va oynaning «Tarix» varag'ida ko'rinadi.

> `.state/` versiyalanmaydi — zaxira nusxa olishda `suppliers.json` ni ham qo'shing.

#### Nima hisoblanadi

| Ko'rsatkich | Manba |
|---|---|
| Mahsulot (faol / yashirin / qoldiqsiz) | `products.location`, `status`, `variants[].stock` |
| Brendlar | `products.brand -> brands.title`. Bir xil nomli ikki brend (Xiaomi) — bitta deb sanaladi |
| Qoldiq qiymati | `Σ variants.stock × variants.price` |
| Sotildi | `orders` — faqat `delivered`; summa tanlangan variant narxida (topilmasa eng arzoni) |
| Yo'lda / bekor | `in_transit`+`collecting` / `canceled` |
| Ko'rishlar, reyting, kuryer | `product_views.viewCount`, `rating_*` (baholar soni bo'yicha o'rtacha), `collectedLocations` |
| Karta to'liqligi | telefon, mas'ul, manzil/mo'ljal, koordinata, ish vaqti — 5 tadan nechtasi bor |

**Brendlar** varag'i — «bu brendni kimdan olamiz?»: brend bitta hamkordan
kelsa, o'sha hamkorga bog'liqlik bor; bir nechtadan kelsa, narx va
shartlarni solishtirish mumkin. **Muammolar** varag'i telefonsiz,
koordinatasiz, mahsulotsiz, brendsiz, takror nomli va ma'nosiz manzilli
hamkorlarni yig'adi.

#### Birlashtirish

Bazada bitta hamkor ikki marta kiritilgan ("Mega Star" va "Mega star" —
boshqa manzil bilan). Kartadagi «Birlashtirish» bilan nuqta asosiy
hamkorga biriktiriladi: tahlil bitta qatorda yig'iladi, bazadagi yozuv
joyida qoladi, «Ajratish» bilan qaytariladi. Faqat bir daraja — zanjir va
aylana bo'lmaydi.

Tahlil 5 daqiqa keshda (`ANALYTICS_CACHE_TTL_MS`), karta esa har
so'rovda fayldan qo'shiladi — tahrir darhol ko'rinadi.

### Linklar

Kuzatuv havolalari statistikasi — qaysi manbadan necha marta kirilgani.

Manba — shu serverdagi MySQL `getter` bazasining `refs` jadvali. Uni panel
emas, alohida PHP hisoblagichi to'ldiradi: `…/getter/index.php?r=White`
manzili ochilganda o'sha nomning `soni` ustuni bittaga oshadi (bitta atomar
`INSERT … ON DUPLICATE KEY UPDATE`, ya'ni parallel so'rovlarda ham hisob
yo'qolmaydi).

Bo'lim `getter/stat.php` sahifasining aynan o'zini beradi — o'sha to'rtta
KPI, o'sha tartib (so'rovi ko'pi tepada, teng bo'lsa avval kelgani yuqorida)
va o'sha vaqt zonasi. Ikkala sahifa bir xil raqamni ko'rsatishi shart:
biri ikkinchisiga qarama-qarshi ma'lumot bersa, qaysi biriga ishonishni
bilib bo'lmasdi.

#### Panel bu bazaga YOZMAYDI

Sabab do'kon bazasidagidan ham qat'iyroq: `soni` — shunchaki hisoblagich,
unda **tarix yo'q**. Noto'g'ri `UPDATE` uni buzsa, qaytaradigan joy yo'q —
kelgan so'rovlar hech qayerda alohida yozilmagan.

Shuning uchun `src/getterDb.js` moduldan tashqariga faqat bitta funksiya
chiqaradi:

| | |
|---|---|
| Ruxsat | `select(sql, params)` — SQL matni `SELECT` bilan boshlanishi shart |
| Taqiq | pool ham, drayverning `query` metodi ham tashqariga chiqmaydi |
| Qo'shimcha | `multipleStatements: false` — **ataylab** |

Oxirgi qator qoidaning O'ZI: ko'p buyruq yoqilgan bo'lsa
`SELECT 1; DELETE FROM refs` prefiks tekshiruvidan bemalol o'tib ketardi.
O'chirilgani uchun bunday so'rovni MySQL'ning o'zi sintaksis xatosi deb rad
etadi. SQL matnlari faqat kodda yoziladi, qiymatlar esa `?` orqali
bog'lanadi — so'rov parametri hech qachon SQL ga aylanmaydi.

Mongo'dagi kabi drayver prototiplarini yopish bu yerda kerak emas: u yerda
o'nlab kolleksiya va yozuv metodi bor, bu yerda esa bitta chiqish nuqtasi —
undan o'tmasdan bazaga umuman yetib bo'lmaydi.

Qulfning holati `/api/health` → `getter` da ko'rinadi.

#### Nega bu bo'limda kesh yo'q

Analitika, sharhlar va kalit so'zlar keshlanadi: ular **boshqa serverdagi**
Mongo'dan o'n minglab hujjat o'qiydi.

Bu yerda holat teskari. MySQL **shu serverda**, jadvalda hozir 3 ta qator
(hisoblagich umuman ~900 ta nomgacha o'sgan), so'rov esa bitta shartsiz
`SELECT` — millisekunddan kam turadi. Keshning foydasi nolga yaqin, zarari
esa aniq: sahifaning butun mazmuni **jonli** hisoblagich. Keshlangan sahifa
«oxirgi so'rov 5 daqiqa oldin» deb turib aslida hozirgina kelgan so'rovni
yashirardi va «hisoblagich ishlamayapti» degan noto'g'ri xulosaga olib
kelardi. Shuning uchun har so'rov bazadan o'qiydi.

#### Nima ko'rinadi

Yuqorida 4 ta KPI: jami so'rov, havolalar soni (kuzatuv qachondan
boshlangani bilan), yetakchi havola va oxirgi so'rov («2 soat oldin» hamda
aniq vaqti).

Jadvalda har bir havola: o'rni (birinchi uchtasi ajratib ko'rsatiladi),
nomi, so'rovlar soni, **ulush**, birinchi va oxirgi so'rov vaqti. Ulushda
ikkita raqam bor va ular boshqa narsani aytadi — chiziq uzunligi
**yetakchiga** nisbatan (farq ko'zga tashlansin), foiz esa **umumiy oqimga**
nisbatan. Jadval oxirida butun natija bo'yicha jamlanma qatori turadi.

Qidiruv, saralash va sahifalash **serverda** bajariladi (`stat.php` da ular
brauzerda edi), ya'ni jadval o'sib ketsa ham sahifa og'irlashmaydi.
Filtrlar manzilga yoziladi — havolani ulashish mumkin.

Muhim tafsilot: qidiruv yozilganda **KPI va ulush foizlari o'zgarmaydi**.
Ular har doim to'liq ro'yxat bo'yicha hisoblanadi — «ulush» degani umumiy
oqimdagi hissa, filtrga qarab 100% ga aylanib qolmasligi kerak.

Har bir qatorda **nusxa olish** tugmasi bor — u to'liq kuzatuv manzilini
beradi (`…/getter/index.php?r=Yangi%20yil`). Nom manzilda kodlangan holda
turgani uchun uni qo'lda ko'chirib yozish xatoga olib kelardi.

#### Vaqt

`refs.created_at` va `updated_at` — MySQL `DATETIME`, ya'ni zonasiz. Ular
server soati bo'yicha yoziladi va u UTC (tekshirilgan: `NOW()` =
`UTC_TIMESTAMP()`). Drayverga `timezone: 'Z'` beriladi — qiymat UTC deb
o'qiladi, ya'ni server zonasi keyinchalik o'zgarsa ham sanalar siljib
ketmaydi.

Ekranda ular **Toshkent** vaqtida ko'rsatiladi, brauzer zonasida emas:
raqamlar O'zbekistondagi trafikka tegishli, panelni esa boshqa zonadan ham
ochish mumkin. `getter/stat.php` ham aynan shunday qiladi.

> **Diqqat:** `getter/` papkasidagi PHP kodiga tegilmagan. Panel o'sha
> bazani mustaqil o'qiydi, ya'ni ikkala sahifa bir vaqtda ishlayveradi.

### Kalkulyator

Tan narxdan **minimal sotish narxini** hisoblaydi. Tan narx dollarda ham,
so'mda ham kiritiladi — dollar sozlamalardagi kurs bo'yicha o'giriladi.

Xarajatlar ikki xil hisoblanadi — foizlilari tan narxdan olinadi, qolganlari
har bir sotuvga qat'iy summa bo'lib qo'shiladi:

| Xarajat | Sukutdagi qiymat | Qanday olinadi |
|---|---|---|
| Soliq | 1% | tan narxdan |
| Click komissiyasi | 2% | tan narxdan |
| Pochta e-com | 2.5% | tan narxdan |
| Pochta harajati | 5 000 so'm | har sotuvga |
| Qadoqlash | 3 000 so'm | har sotuvga |

Minimal foyda esa **pog'onali**: summa qanchalik katta bo'lsa, foiz
shunchalik past —

| Tan narx + xarajat | Minimal foyda |
|---|---|
| 50 000 so'mgacha | 30% (lekin kamida 10 000 so'm) |
| 150 000 so'mgacha | 25% |
| 500 000 so'mgacha | 20% |
| 1 000 000 so'mgacha | 15% |
| undan yuqori | 10% |

`Minimal sotish narxi = (tan narx + xarajatlar) + minimal foyda`

> Tan narx 0 bo'lsa ham qat'iy summalar (pochta + qadoqlash = 8 000 so'm)
> qoladi, shuning uchun natija 0 emas: asosga o'sha pog'onadagi minimal
> foyda qo'shiladi.

### Sozlamalar sahifasi

Dollar kursi va sukutdagi xarajatlar **serverda** saqlanadi
(`.state/settings.json`), brauzerda emas. Sabab: kurs kalkulyatorning barcha
hisobiga ta'sir qiladi — localStorage'da bo'lsa har bir brauzer o'z kursini
ko'rar va bir xil mahsulotga ikki xil narx chiqarardi. Kurs o'zgartirilishi
bilan chap menyu, yuqori panel va kalkulyator birdan yangilanadi.

Kiritilgan qiymat serverda tekshiriladi (kurs 1…10 000 000, foizlar 0…100,
so'mdagi xarajatlar 0…100 000 000) — noto'g'ri qiymat 400 bilan rad etiladi
va fayl buzilmaydi. Diskdagi fayldan **faqat tanish maydonlar** o'qiladi:
tuzilish o'zgarganda eski xarajat (masalan olib tashlangan bank komissiyasi)
jimgina hisobga qo'shilib qolmaydi.

Shu sahifada **xizmat holati** ham bor: brauzer ochiqmi, kesh nechta yozuvda,
AI filtri qaysi model bilan ishlayapti yoki qanday xato bergan.

### Tezlik

O'lchov (24 tadan, brauzer issiq):

| Bosqich | Vaqt |
|---|---|
| Asaxiy natijalari | ~2.8 s |
| Yandex natijalari | ~3.7 s |
| **Uzum mahsulotlari** | **~5–7 s** |
| Uzum sotuv soni (keyin qo'shiladi) | +~2 s |
| AI tozalashi (fon rejimida) | +~4–6 s |
| Takroriy qidiruv (kesh) | **~0.03 s** |

Nima tezlashtirildi:

- **Sotuv sonini kutmaymiz.** Uzum mahsulotlari tayyor bo'lishi bilan
  yuboriladi, sotuv soni esa ~2 soniyadan keyin `update` hodisasi bilan
  kartalarga qo'shiladi (ilgari butun natija shuni kutib turardi: −4 s).
- **Captcha cookie'lari diskda** (`.state/uzum.json`). Ilova qayta ishga
  tushganda Uzum captcha'si qayta o'tilardi (~10 s) — endi 0.3 s.
- **GraphQL javobiga hodisa orqali ulanish.** Ilgari har 500 ms da
  tekshirilardi (6 soniyagacha kutish), endi javob kelishi bilan davom etadi.
- **Rasm fayllari yuklanmaydi** (`BLOCK_IMAGES=uzum,yandex`) — rasm
  manzillari GraphQL/HTML ichida qolgani uchun kartalar to'liq chiqadi.
- **Yandex'da qat'iy 1.2 s kutish** o'rniga kartalar tayyorligini kutish (~0.2 s).
- **Brauzer 30 daqiqa ochiq turadi** (ilgari 10) — qayta ochish captcha
  bosqichini qaytarardi.

---

## Ishlatish

Sahifada mahsulot nomini yozib **Qidirish** tugmasini bosing. Natijalar
oqim (SSE) bilan keladi — Asaxiy ~3 s, Yandex ~6 s, Uzum ~15 soniyada chiqadi,
kutib turish shart emas.

- **Manba tanlash** — yuqoridagi rangli tugmachalar orqali yoqib/o'chirish
- **Saralash** — narx bo'yicha, chegirma bo'yicha, **ko'p sotilgani bo'yicha**,
  marketplace bo'yicha
- **↻ Yangilash** — keshni chetlab o'tib, narxlarni qaytadan olish
- **⬇ CSV** — Excel'da ochiladigan fayl (tahlil uchun)

Yuqorida avtomatik hisoblanadigan tahlil ko'rsatiladi: eng arzon taklif,
o'rtacha va mediana narx, narx tarqoqligi, chegirmadagi mahsulotlar soni,
eng ko'p sotilgan mahsulot va marketplace'lar kesimidagi jadval.

---

## API

Barcha manzillar `/search` ostida. **Kirish uchtaligidan tashqari hammasi
seans cookie'sini talab qiladi** — usiz `401 {code:"auth"}` qaytadi.
Buyruq qatoridan sinash uchun avval kirib, cookie'ni saqlang:

```bash
curl -c cookie.txt -X POST https://connectuz.uz/search/api/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"...","password":"..."}'
curl -b cookie.txt 'https://connectuz.uz/search/api/search?q=muzlatgich&limit=10'
```

| Manzil | Vazifasi |
|---|---|
| `GET /api/search?q=iphone+15` | To'liq natija (JSON) |
| `GET /api/stream?q=iphone+15` | SSE oqimi — har manba tayyor bo'lishi bilan |
| `GET /api/export?format=csv&q=...` | CSV yuklab olish |
| `GET /api/export?format=json&q=...` | JSON yuklab olish |
| `POST /api/auth/login` | **Kirish** — `{username, password}`, seans cookie'sini beradi |
| `POST /api/auth/logout` | Chiqish — cookie o'chiriladi |
| `GET /api/auth/me` | Joriy foydalanuvchi (kirilmagan bo'lsa `user: null`, 200) |
| `GET /api/health` | Servis holati, xotira, kesh statistikasi |
| `GET /api/settings` | Sozlamalar (dollar kursi, sukutdagi komissiyalar) |
| `POST /api/settings` | Sozlamalarni saqlash (JSON tana) |
| `POST /api/settings/reset` | Sukutdagi qiymatlarga qaytarish |
| `POST /api/cache/clear` | Keshni tozalash |
| `GET /api/analytics` | Hisobotlar ro'yxati + umumiy ko'rsatkichlar + filtr qiymatlari |
| `GET /api/analytics/report/:id` | Bitta hisobot (sahifalangan jadval) |
| `GET /api/analytics/schema` | Baza tuzilishi: kolleksiyalar, maydonlar, to'ldirilganlik |
| `GET /api/analytics/export?report=...` | Hisobotni CSV qilib yuklash |
| `POST /api/analytics/refresh` | Analitika keshi va sxemani qayta o'qish |
| `GET /api/reviews` | Sharhlar ro'yxati + KPI + filtr qiymatlari |
| `GET /api/reviews/products?q=` | Mahsulot tanlagichi (20 tagacha) |
| `GET /api/reviews/users?q=` | Mijoz tanlagichi (20 tagacha) |
| `POST /api/reviews/users` | **Yangi mijoz** — 409 bo'lsa mavjudi qaytariladi |
| `POST /api/reviews` | **Yangi sharh** — tizimdagi yagona yozuv amali |
| `POST /api/reviews/refresh` | Sharhlar keshini tozalash |
| `POST /api/reviews/rating-sync` | **Do'kon reyting hisoblagichini moslash** — `?dry=1` faqat ko'rsatadi, `?prune=1` sharhsiz qoldiqni ham tozalaydi |
| `GET /api/benefits` | Afzalliklar ro'yxati + KPI + belgilar |
| `GET /api/benefits/:id` | Bitta mahsulot (tahrirlash oynasi uchun) |
| `POST /api/benefits/:id` | **Afzalliklarni saqlash** |
| `POST /api/benefits/:id/revert` | Oxirgi tahrirni bekor qilish |
| `GET /api/benefits/ai/prompt` · `POST` | Kategoriya ko'rsatmasi |
| `GET /api/benefits/ai/skip` · `POST` | **AI tegmaydigan kategoriyalar** (kalit so'zlarnikidan alohida) |
| `GET /api/benefits/ai/preview` | Nechta mahsulot, nechta so'rov |
| `GET /api/benefits/ai/stream` | **AI yozadi** — SSE oqimi, bazaga tegmaydi |
| `POST /api/benefits/ai/apply` | Tanlangan natijalarni saqlash |
| `GET /api/benefits/sample?q=` | **Namuna** — nomdan nom + afzallik + tavsif (SSE, bazaga tegmaydi). `web=0` — internetsiz |
| `GET /api/suppliers` | **Yetkazib beruvchilar**: KPI + hamkorlar + brendlar kesimi. `fresh=1` — keshsiz |
| `GET /api/suppliers/:id` | Bitta hamkor: karta, tahlil, mahsulotlar, tarix |
| `POST /api/suppliers/:id` | **Kartani saqlash** — faqat `.state/suppliers.json`, bazaga tegmaydi |
| `POST /api/suppliers/:id/unmerge` | Biriktirilgan nuqtani ajratish |
| `GET /api/links` | **Kuzatuv havolalari** statistikasi: KPI + jadval |
| `GET /api/public/products` | **Tashqi API** — hamma mahsulot, hamma maydoni bilan. Seans emas, `X-API-Key` talab qiladi (pastga qarang) |
| `GET /api/keywords` | Kalit so'zlar ro'yxati + KPI + so'z buluti |
| `GET /api/keywords/:id` | Bitta mahsulot (tahrirlash oynasi uchun) |
| `POST /api/keywords/:id` | **Kalit so'zlarni saqlash** — yagona o'zgartirish amali |
| `POST /api/keywords/:id/revert` | Oxirgi tahrirni bekor qilish |
| `GET /api/keywords/ai/prompt` | Kategoriya ko'rsatmasini o'qish |
| `POST /api/keywords/ai/prompt` | Ko'rsatmani saqlash |
| `GET /api/keywords/ai/skip` | **AI tegmaydigan kategoriyalar** ro'yxati |
| `POST /api/keywords/ai/skip` | Ro'yxatni saqlash (to'liq almashtiradi) |
| `GET /api/keywords/ai/preview` | Nechta mahsulot, nechta so'rov, nechtasi chetlangan |
| `GET /api/keywords/ai/stream` | **AI yozadi** — SSE oqimi, bazaga tegmaydi |
| `POST /api/keywords/ai/apply` | Tanlangan natijalarni saqlash |

Qo'shimcha parametrlar: `sources=uzum,yandex,asaxiy` · `limit=24` · `fresh=1` ·
`ai=0` (AI filtrisiz xom natijalar)

### Tashqi API — mahsulotlar ro'yxati

Yuqoridagi manzillar panelning o'zi uchun: ular seans cookie'sini talab
qiladi, tashqi dastur esa cookie ololmaydi — u brauzer emas. Shuning uchun
**bitta** manzil alohida qo'yilgan va o'z kaliti bilan ishlaydi:

```
GET /search/api/public/products
    X-API-Key: <PRODUCTS_API_KEY>
```

U `connect-store` bazasidagi **hamma mahsulotni hamma maydoni bilan**
qaytaradi (hozir 853 ta, ~2.5 MB). Projeksiya ataylab yo'q: bazaga yangi
maydon qo'shilsa, u o'zidan javobga tushadi.

```bash
curl -H 'X-API-Key: <kalit>' https://connectuz.uz/search/api/public/products -o mahsulotlar.json
curl 'https://connectuz.uz/search/api/public/products?key=<kalit>&limit=5'   # sinash uchun
```

Kalit uch yo'l bilan yuboriladi — `X-API-Key` sarlavhasi,
`Authorization: Bearer …` yoki `?key=`. Taqqoslash `timingSafeEqual` bilan:
oddiy `===` javob berish vaqti orqali kalitni belgima-belgi topish imkonini
berardi.

| Parametr | Sukut | Vazifasi |
|---|---|---|
| `limit`, `skip` | hammasi | Sahifalash. Tartib `_id` bo'yicha, ya'ni barqaror |
| `status=true\|false` | hammasi | Faqat sotuvdagilar yoki faqat yashirinlar |
| `expand=0` | `1` | Kategoriya/brend/do'kon nomlarini qo'shmaslik |
| `fresh=1` | — | Keshni chetlab o'tib, bazadan qayta o'qish |

Javob:

```json
{
  "ok": true,
  "generatedAt": "2026-09-21T17:11:20.202Z",
  "cacheAgeMs": 37,
  "total": 853, "matched": 853, "count": 853,
  "skip": 0, "limit": 853, "ms": 174,
  "products": [ { "_id": "6a29…", "title": "…", "variants": [ … ] } ]
}
```

`ObjectId` oddiy hex matn (`"6a29a359cdc7efe73a03a750"`), sana esa ISO-8601
bo'lib chiqadi — `{"$oid":…}` ko'rinishidagi BSON qoldig'i javobda yo'q.
`category`, `brand` va `location` ObjectId bo'lib qoladi, ularning nomlari
esa **yoniga** qo'shiladi: `categoryName`, `brandName`, `locationName`,
`locationAddress`. Ya'ni javob shakli kengayadi, buzilmaydi.

**Kalit berilmasa marshrut umuman ishlamaydi** — `503 {code:"not_configured"}`.
Bu ataylab: tasodifan ochiq qolib ketgan manzil eng yomon holat bo'lardi.
Yoqish — `ecosystem.config.cjs` ga `PRODUCTS_API_KEY` yozib,
`pm2 restart NarxRadar`. Kalitni almashtirish eskisini darhol yaroqsiz qiladi:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Butun kolleksiya xotirada **5 daqiqa** ushlanadi (`PRODUCTS_API_TTL_MS`) —
chaqiruvchi tsiklda so'rasa ham jonli baza har safar to'liq skanlanmaydi.
Keshdan kelgan javob ~0 ms, bazadan ~170 ms. `POST /api/cache/clear` bu
suratni ham tashlaydi.

> **Yozuv baribir mumkin emas.** Bu bo'lim `src/mongo.js` dagi qulfga
> tegmaydi va o'zi hech qanday eshik ochmaydi — u faqat `getDb()` dan
> o'qiydi. Beshta tor eshik (sharh, mijoz, kalit so'z, reyting, afzallik)
> qanday bo'lsa shundayligicha qoldi.

`/api/search` javobida `filter` maydoni bor: `{total, kept, removed, dropped[],
examples[], profile}` — nechta natija va nima uchun olib tashlangani.
`/api/stream` da bu **har bir manba uchun alohida** `filter` hodisasi sifatida
(`source` maydoni bilan) yuboriladi — o'sha manba natijasi kelishi bilanoq.

Oqim hodisalari: `start` → `source` (har manba) → `filter` (har manba) →
`update` (Uzum sotuv soni) → `done` (analitika).

```bash
curl 'https://connectuz.uz/search/api/search?q=muzlatgich&limit=10'
curl -o narxlar.csv 'https://connectuz.uz/search/api/export?format=csv&q=muzlatgich'
```

> Eksport manzilida ataylab `.csv` kengaytmasi yo'q — Cloudflare kengaytmasi
> statik bo'lgan yo'llarni 4 soatga keshlab qo'yadi va narx eskirib qolardi.

---

## Cloudflare va kesh

Sayt Cloudflare orqasida turadi va u `.js`, `.css`, `.csv` fayllarni
avtomatik 4 soatga keshlaydi. Bu ikki joyda muammo tug'dirgan va ikkalasi
ham hal qilingan:

- **API javoblari** — `/search/api/...` uchun nginx va ilova `no-store`
  yuboradi, manzillarda kengaytma ishlatilmaydi. Natija: `cf-cache-status: DYNAMIC`.
- **Interfeys fayllari** — `app.js` va `style.css` manzillariga fayl
  mazmunidan olingan hash qo'shiladi (`app.js?v=b25a89979b`), HTML esa
  keshlanmaydi. Kod o'zgarsa hash o'zgaradi va yangilanish darhol yetib boradi.

Kodni o'zgartirgandan keyin `pm2 restart NarxRadar` — hash o'zi yangilanadi,
Cloudflare keshini tozalash shart emas.

---

## Nginx

Ilova `connectuz.uz` konfiguratsiyasida uchta blok bilan beriladi
(**https://connectuz.uz/search/**):

| Location | Nima qiladi |
|---|---|
| `^~ /search/assets/` | Build fayllari **diskdan** beriladi (Node'ga tegmaydi), gzip yoqilgan, 1 yil kesh |
| `^~ /search/api` | API — kesh butunlay o'chirilgan, SSE uchun buferlash yo'q |
| `^~ /search` | Qolgan hammasi 127.0.0.1:3300 ga uzatiladi |

Assetlar uchun alohida blok kerak bo'ldi: `^~ /search` blokida `gzip off`
turadi (SSE oqimi buferlanib qolmasligi uchun), bu esa 277 KB React
bundle'ni siqilmasdan yuborardi. Endi u **104 KB** bo'lib boradi.

Kirish cookie'si (`narx_sid`) oddiy sarlavha bo'lgani uchun nginx sozlamasiga
tegilmadi — u proksi orqali o'zi o'tadi.

`^~` prefiksi muhim: u quyidagi regex location'larni (`\.php$` va statik
fayl kengaytmalari) bu yo'l uchun butunlay o'chiradi — aks holda
`/search/assets/*.js` Node'ga yetib bormasdi.

---

## Boshqarish

```bash
pm2 list                      # holat
pm2 logs NarxRadar            # loglar
pm2 restart NarxRadar         # qayta ishga tushirish
# Testlar ham kirishdan o'tadi — hisob ENV orqali beriladi (parol faylda yozilmaydi)
TEST_LOGIN=<login> TEST_PASSWORD=<parol> npm test    # jonli so'rov bilan
npm run test:reviews          # 156 ta tekshiruv (bazaga yozmaydi)
npm run test:keywords         # 98 ta tekshiruv (mahsulotlarni o'zgartirmaydi)
npm run test:benefits         # 93 ta tekshiruv (mahsulotlarni o'zgartirmaydi)
npm run test:suppliers        # 52 ta tekshiruv (bazaga yozmaydi, karta vaqtinchalik papkada)
npm run test:sample           # 52 ta tekshiruv (bazaga ham, tarmoqqa ham chiqmaydi)
```

### Interfeysni o'zgartirgandan keyin

Interfeys manbasi `web/` da, ishlatiladigan fayllar esa `public/` da —
ular build orqali yaratiladi. Shuning uchun `web/` dagi kodni tahrirlagach:

```bash
npm run build              # web/ -> public/ (Vite, ~3 s)
pm2 restart NarxRadar
```

Server tomonini (`src/`, `server.js`) o'zgartirsangiz build shart emas,
faqat `pm2 restart NarxRadar`.

Ishlab chiqish paytida jonli qayta yuklash bilan:

```bash
npm run web:dev            # http://localhost:5300, API 3300-portga uzatiladi
```

Fayl nomlarida mazmun hash'i bor (`index-C17mX-0U.js`), shuning uchun
Cloudflare keshini tozalash kerak emas: kod o'zgarsa nom o'zgaradi.

Ikkita process ishlaydi:

- **NarxRadarX** — Xvfb virtual ekran (`:99`). Uzum uchun headful brauzer shart.
- **NarxRadar** — ilovaning o'zi (port 3300).

`pm2 save` bajarilgan, server qayta yuklansa ikkalasi avtomatik ko'tariladi.

### Sozlamalar

`ecosystem.config.cjs` ichidagi `env` bo'limi:

| O'zgaruvchi | Sukut | Izoh |
|---|---|---|
| `HEADLESS` | `false` | **O'zgartirmang.** `true` bo'lsa Uzum captcha'da qotib qoladi |
| `DISPLAY` | `:99` | Xvfb ekrani |
| `LIMIT_PER_SOURCE` | `24` | Har manbadan nechta mahsulot |
| `CACHE_TTL_MS` | `900000` | Kesh muddati (15 daqiqa) |
| `MAX_PAGES` | `2` | Bir vaqtda ochiladigan brauzer sahifalari (RAM cheklovi) |
| `BROWSER_IDLE_MS` | `1800000` | Brauzer necha vaqt ochiq turadi (30 daq) |
| `BLOCK_IMAGES` | `uzum,yandex` | Rasm fayllarini yuklamaslik (tezlik) |
| `STATE_TTL_MS` | `43200000` | Saqlangan captcha cookie'lari muddati (12 soat) |
| `ENRICH_SOLD` | `true` | Uzum sotuv sonini olish (`false` — Uzum ~2 s tez bo'ladi) |
| `SOLD_CONCURRENCY` | `12` | Sotuv sonini olishdagi parallel so'rovlar soni |
| `SCRAPE_PROXY` | — | Asaxiy uchun o'z proxy'ingiz (eng ishonchli variant) |
| `JINA_API_KEY` | — | Asaxiy zaxira yo'lining limitini oshiradi |
| `AI_FILTER` | `true` | AI mos kelish filtri (`false` — butunlay o'chadi) |
| `KIE_API_KEY` | — | kie.ai kaliti — https://kie.ai/api-key |
| `KIE_MODELS` | `gemini-3-flash,gpt-5-2` | Modellar navbati — birinchisi yiqilsa keyingisi ishlaydi |
| `KIE_WEB_SEARCH` | `false` | Profil bosqichida Google Search grounding |
| `AI_BATCH` | `20` | Bitta so'rovda baholanadigan nom soni |
| `AI_CONFIRM` | `true` | Olib tashlash qarorini ikkinchi so'rov bilan tasdiqlash |
| `AI_TIMEOUT_MS` | `25000` | AI javobini kutish muddati |
| `AUTH_ENABLED` | `true` | Panelga kirish. **Jonli serverda o'chirilmasin** |
| `AUTH_SECRET` | — | Seans cookie'si imzosi (32+ belgi). Almashtirilsa hamma qaytadan kiradi |
| `AUTH_TTL_MS` | `604800000` | Seans muddati (7 kun; yarmi o'tgach o'zi uzayadi) |
| `AUTH_SECURE` | `true` | Cookie'ning `Secure` bayrog'i (HTTPS). Localhost'da `false` |
| `VAZIFA_URL` | `http://127.0.0.1:3400` | Ichki tizim manzili — kirish shu yerda tekshiriladi |
| `VAZIFA_PORTAL_SECRET` | — | `vazifa/.env` dagi `PORTAL_SECRET` bilan **aynan bir xil** |
| `MONGO_URI` | — | Do'kon bazasi (bo'sh bo'lsa analitika o'chadi) |
| `PUBLIC_URL` | `https://connectuz.uz` | Sharh rasmi manzilining tashqi qismi — u jonli bazaga yoziladi |
| `REVIEWS_PAGE_SIZE` | `20` | Bir sahifadagi sharhlar |
| `UPLOAD_MAX_IMAGE` | `5242880` | Rasmning eng katta hajmi (5 MB) |
| `REVIEWS_CACHE_TTL_MS` | `60000` | Sharhlar keshi (1 daqiqa) |
| `REVIEWS_SYNC_RATING` | `true` | Sharh qo'shilganda `products.rating_count` ni moslash (`false` — do'konda sharh ko'rinmay qoladi) |
| `REVIEWS_RATING_DECIMALS` | `1` | O'rtacha reytingdagi kasr xonalari (`0` — butun songa yaxlitlanadi) |
| `KEYWORDS_PAGE_SIZE` | `20` | Bir sahifadagi mahsulotlar |
| `KEYWORDS_MAX_COUNT` | `60` | Bitta mahsulotdagi eng ko'p kalit so'z |
| `KEYWORDS_FEW` | `5` | «Kam» chegarasi |
| `KEYWORDS_MANY` | `20` | «Juda ko'p» chegarasi |
| `KIE_KEYWORD_MODELS` | `gpt-5-2,gemini-3-pro` | Kalit so'z yozish uchun chuqurroq modellar |
| `AI_KEYWORD_BATCH` | `10` | Bitta so'rovdagi mahsulotlar (~1 800 token) |
| `AI_KEYWORD_DESC` | `220` | Tavsifdan olinadigan belgilar |
| `AI_KEYWORD_MIN` / `MAX` | `8` / `16` | Mahsulotga nechta kalit so'z so'raladi |
| `AI_KEYWORD_TIMEOUT_MS` | `120000` | Chuqur model sekin — keng oyna |
| `BENEFITS_PAGE_SIZE` | `20` | Bir sahifadagi mahsulotlar |
| `BENEFITS_MAX_LINE` | `300` | Bitta afzallik qatorining qattiq chegarasi |
| `BENEFITS_SOFT_LINE` | `120` | Yumshoq chegara — faqat ogohlantirish |
| `BENEFITS_MAX_COUNT` | `20` | Bitta mahsulotdagi eng ko'p afzallik |
| `BENEFITS_FEW` / `MANY` | `5` / `8` | «Kam» va «ko'p» chegaralari |
| `KIE_BENEFIT_MODELS` | `gpt-5-2,gemini-3-pro` | Afzallik yozadigan modellar |
| `AI_BENEFIT_BATCH` | `6` | Bitta so'rovdagi mahsulotlar (~2 600 token) |
| `AI_BENEFIT_DESC` | `700` | `about` dan olinadigan belgilar |
| `AI_BENEFIT_MIN` / `MAX` | `5` / `6` | Mahsulotga nechta afzallik so'raladi |
| `KIE_SAMPLE_MODELS` | `gpt-5-2,gemini-3-pro` | «Namuna» bo'limchasi modellari |
| `AI_SAMPLE_WEB_SEARCH` | `true` | Internetdan tekshirish. **Tizimda yagona joy** — `false` bo'lsa xususiyatlar taxminiy bo'ladi |
| `AI_SAMPLE_MAX_TOKENS` | `3500` | Bitta so'rovda nom + afzallik + ~1400 belgilik tavsif |
| `AI_SAMPLE_TIMEOUT_MS` | `180000` | Qidiruv bilan javob uzoq keladi |
| `AI_SAMPLE_QUERY_MAX` | `200` | Kiritiladigan nom uzunligi |
| `AI_SAMPLE_TITLE_MIN` / `MAX` | `30` / `110` | Nom uzunligi ogohlantirishi (katalogda median 62) |
| `AI_SAMPLE_ABOUT_MIN` | `600` | «Tavsif qisqa» ogohlantirishi (katalogda median 1411) |
| `GETTER_MYSQL_HOST` | `127.0.0.1` | Kuzatuv hisoblagichi bazasi — shu serverda |
| `GETTER_MYSQL_DB` | `getter` | Baza nomi (`refs` jadvali) |
| `GETTER_MYSQL_USER` / `PASSWORD` | — | Bo'sh bo'lsa Linklar bo'limi 503 qaytaradi |
| `LINKS_PAGE_SIZE` | `50` | Bir sahifadagi havolalar |
| `GETTER_LINK_BASE` | `<PUBLIC_URL>/getter/index.php` | «Nusxa olish» beradigan manzil |
| `MONGO_DB` | `connect-store` | Baza nomi |
| `ANALYTICS_PAGE_SIZE` | `25` | Bir sahifadagi qatorlar |
| `ANALYTICS_CACHE_TTL_MS` | `300000` | Agregatsiya keshi (5 daqiqa) |

---

## Asaxiy haqida muhim eslatma

Asaxiy'ning Cloudflare himoyasi **bu serverning IP manzilini** bloklaydi
(datacenter IP). Hozir tizim ochiq matn-proxy orqali ishlayapti va sinovlarda
barqaror natija berdi, lekin bu tashqi xizmatga bog'liqlik.

Uzoq muddatga eng ishonchli yechim — O'zbekiston IP'sidagi o'z proxy'ingiz:

```js
// ecosystem.config.cjs → env
SCRAPE_PROXY: 'http://foydalanuvchi:parol@proxy-manzili:port',
```

O'rnatilgandan keyin `pm2 restart NarxRadar`. Tizim avval to'g'ridan-to'g'ri,
keyin proxy orqali urinadi — kod o'zgartirish shart emas.

---

## Tuzilishi

```
server.js                 Express: sahifa, API, SSE, eksport
ecosystem.config.cjs      PM2: Xvfb + ilova
src/config.js             Sozlamalar (ENV orqali boshqariladi)
src/browser.js            Chromium menejeri: bitta instansiya, kontekst + cookie saqlash
.state/                   Saqlangan captcha cookie'lari (avtomatik yaratiladi)
src/cache.js              TTL + LRU kesh, parallel so'rovlarni birlashtirish
src/util.js               Narx o'qish, buzuq ma'lumotni filtrlash
src/aggregator.js         Manbalarni birlashtirish, analitika, CSV
src/ai.js                 kie.ai mijozi (OpenAI-mos chat completions) + statistika
src/relevance.js          AI mos kelish filtri: mahsulot profili + nomlarni baholash
src/sources/uzum.js       GraphQL orqali (captcha o'tib) + sotuv soni
src/sources/yandex.js     DOM orqali (data-auto atributlari)
src/sources/asaxiy.js     HTML orqali (cheerio, brauzersiz)
src/settings.js           Panel sozlamalari (.state/settings.json)
src/auth.js               Kirish: imzolangan seans cookie'si + vazifa tizimiga so'rov
                          (parol bu loyihada SAQLANMAYDI)
src/mongo.js              Do'kon bazasiga ulanish — yozuv metodlari QULFLANGAN
                          (8 ta tor eshik: sharh, mijoz, kalit so'z, reyting, afzallik,
                          izoh moderatsiyasi, izoh o'chirish, bildirishnoma)
src/getterDb.js           Kuzatuv hisoblagichi bazasi (MySQL) — FAQAT O'QISH
src/suppliers.js          Yetkazib beruvchilar: tahlil (bazadan o'qish) + karta
                          (.state/suppliers.json) — bazaga YOZMAYDI
src/links.js              Linklar: havolalar statistikasi (KPI, filtr, saralash)
src/productsApi.js        Tashqi API: mahsulotlar ro'yxati — kalit + surat,
                          FAQAT O'QISH (qulfga va eshiklarga tegmaydi)
src/schema.js             Baza xaritasi: kolleksiyalar + ko'rsatkich manbalari
src/analytics.js          Analitika hisobotlari, filtr, sahifalash, CSV
src/moderation.js         Izohlar: tasdiqlash, javob, rad etish (+ nusxa va qaytarish)
src/reviews.js            Sharhlar: o'qish, filtr, YOZISH va reyting moslash
src/customers.js          Yangi mijoz yozuvi (parolsiz, seanssiz, role doim "user")
src/keywords.js           Kalit so'zlar: o'qish, tozalash va YOZISH (yagona o'zgartirish)
src/keywordAi.js          AI bilan kalit so'z yozish + JSON javobini o'qish
src/keywordPrompts.js     Kategoriya bo'yicha promptlar (.state/keyword-prompts.json)
src/keywordSkip.js        AI tegmaydigan kategoriyalar (.state/keyword-skip.json)
src/benefits.js           Afzalliklar: o'qish, tozalash va YOZISH (products.description)
src/benefitAi.js          AI bilan afzallik yozish + JSON javobini o'qish
src/benefitPrompts.js     Kategoriya promptlari (.state/benefit-prompts.json)
src/benefitSkip.js        AI tegmaydigan kategoriyalar (.state/benefit-skip.json)
src/sampleAi.js           Namuna: NOMDAN nom + afzallik + tavsif yozish.
                          Bazaga UMUMAN tegmaydi; internetdan tekshiradi
                          (Google grounding yoqilgan yagona joy)
src/skipStore.js          Chetlash ro'yxati mexanizmi — ikkala bo'lim ishlatadi
src/promptStore.js        Prompt saqlash mexanizmi — ikkala bo'lim ishlatadi
src/uploads.js            Rasm saqlash (sehrli baytlar bo'yicha tekshiruv)
src/journal.js            Panel qo'shgan sharhlar jurnali (.state/reviews.jsonl)
uploads/comments/         Sharh rasmlari — bazadagi havolalar shu yerga ishora qiladi
uploads/users/            Mijoz rasmlari

web/                      Interfeys manbasi (React + Vite)
  vite.config.js            `base` va build chiqishi (`../public`)
  src/main.jsx              Kirish nuqtasi, Router va sozlamalar provayderi
  src/App.jsx               Qobiq: yon panel + yuqori panel + marshrutlar
  src/lib/pricing.js        Narx hisobi (toza funksiya, interfeysdan mustaqil)
  src/lib/format.js         Pul/son formatlash — butun panelda bir xil
  src/lib/api.js            Backend bilan aloqa
  src/hooks/useSettings.jsx Kurs va komissiyalar konteksti
  src/hooks/useAuth.jsx     Kirish holati: checking / anon / authed
  src/pages/LoginPage.jsx   Kirish oynasi
  src/hooks/useSearchStream.js  SSE oqimini boshqarish
  src/components/           Yon panel, yuqori panel, UI primitivlari
  src/components/ReviewCard.jsx      Sharh kartasi — ro'yxatda ham, formada ham
  src/components/ReviewComposer.jsx Yangi sharh oynasi + yangi mijoz formasi
  src/components/Stars.jsx          Yulduzcha: ko'rsatish va tanlash
  src/components/KeywordEditor.jsx  Kalit so'zlarni tahrirlash oynasi
  src/components/KeywordAiPanel.jsx AI bo'limchasi: prompt, oqim, natijani tanlash
  src/components/BenefitEditor.jsx  Afzalliklarni tahrirlash oynasi
  src/components/BenefitAiPanel.jsx AI bo'limchasi: prompt, oqim, natijani tanlash
  src/components/BenefitSamplePanel.jsx  Namuna: nomdan uchala matn + nusxa olish
  src/pages/BenefitsPage.jsx        Afzalliklar bo'limi
  src/pages/LinksPage.jsx   Kuzatuv havolalari statistikasi
  src/pages/                Qidiruv · Analitika · Sharhlar · Kalit so'zlar · Linklar · Kalkulyator · Sozlamalar
  src/styles/               Dizayn tokenlari va uslublar (login.css — kirish oynasi)

public/                   Vite BUILD CHIQISHI — qo'lda tahrirlanmaydi
test/run.js               Integratsiya testlari
test/ai.js                kie.ai ulanishi va filtrni tekshirish (npm run test:ai)
test/reviews.js           Qulf, hujjat turlari va sharhlar mantiqi (npm run test:reviews)
test/keywords.js          Yozuv eshigining torligi va kalit so'zlar (npm run test:keywords)
test/benefits.js          Afzalliklar eshigi va matn qoidalari (npm run test:benefits)
test/sample.js            Namuna: skelet, emoji va javobni o'qish (npm run test:sample)
test/products.js          Tashqi API: qorovul, maydonlar, kesh (npm run test:products)
```

Bitta marketplace ishlamay qolsa, qolganlari baribir ko'rsatiladi —
xatolik natija ichida qaytariladi, butun so'rov yiqilmaydi.
