# Connect Mobile — Ichki boshqaruv tizimi (V1)

Xodimlar, vazifalar, ogohlantirishlar va e'lonlar uchun ichki tizim.
**Stack:** React 18 + Vite + TailwindCSS (frontend), Node.js + Express + MySQL 8 (backend), pm2 + nginx.

## Manzil
- Sayt: `https://connectuz.uz/vazifa/`
- `vazifa.connectuz.uz` → asosiy manzilga 301 bilan yo'naltiriladi
- Ichki port: `127.0.0.1:3400` (pm2 process nomi: **Vazifa**)

> Ilova `/vazifa` prefiksida ishlaydi: Vite `base: '/vazifa/'`, React Router `basename`,
> API va fayl manzillari `lib/api.js` dagi `BASE` orqali shakllanadi. Prefiksni
> o'zgartirish uchun shu uch joyni emas, faqat `vite.config.js` dagi `base` ni
> va nginx location'larini almashtirish yetarli.

## Kirish
| Rol | Login | Parol |
|---|---|---|
| Admin | `admin` | `admin123` |
| Demo xodimlar | `dilnoza`, `javohir`, `aziza`, `bekzod` | `12345678` |

> ⚠️ Birinchi kirishdayoq admin parolini **Profil → Parolni o'zgartirish** orqali almashtiring.

## Struktura
```
vazifa/
├── server/src/          # Express API
│   ├── index.js         # kirish nuqtasi, statik dist + /uploads
│   ├── lib/             # db.js (MySQL pool), auth.js (JWT), upload.js, migrate.js
│   ├── lib/perm.js      # rollar va ko'rish chegaralari (admin / boshliq / xodim)
│   ├── lib/push.js      # bildirishnomalar va Web Push (VAPID)
│   ├── lib/image.js     # avatar siqish (sharp — 512px WebP)
│   ├── lib/depts.js     # bo'lim a'zoligi (ko'p bo'limli) yordamchilari
│   ├── lib/time.js      # vaqt zonasi — Toshkent (UTC+5), davr yordamchilari
│   ├── lib/payroll.js   # ish haqi hisobi (maosh va chiqimlar uchun umumiy)
│   ├── lib/chat.js      # chat xonalari, a'zolik va xabar turlari qoidalari
│   ├── lib/courier.js   # kuryer balansi — harakat turlari va hisob formulasi
│   ├── lib/deadlines.js # muddat eslatmalari (har daqiqada tekshiradi)
│   ├── routes/          # auth, users, departments, tasks, warnings, announcements,
│   │                    # dashboard, salary, expenses, courier, notifications, chat
│   └── routes/portal.js # tashqi panel (/search) uchun kirish tekshiruvi
├── client/              # React (Vite) — build natijasi client/dist
│   ├── public/          # manifest.webmanifest, sw.js, ikonkalar (PWA)
│   └── src/{pages,components,lib}
├── uploads/             # avatarlar, vazifa va chat fayllari
├── .env                 # DB, JWT, port sozlamalari (chmod 600)
├── ecosystem.config.cjs # pm2 konfiguratsiyasi
└── deploy.sh            # build + restart
```

## Buyruqlar
```bash
./deploy.sh                  # frontendni yig'ish + serverni restart
npm run setup                # DB va jadvallarni yaratish (mavjud bo'lsa tegmaydi)
npm run avatars -- --yes     # mavjud avatarlarni siqish (bir marta)
SEED_DEMO=1 npm run setup    # namuna ma'lumotlar bilan
pm2 logs Vazifa              # loglar
pm2 restart Vazifa           # restart
npm run dev:server           # lokal ishlab chiqish (watch)
npm run dev:client           # Vite dev server → localhost:5273
```

## Rollar
- **ADMIN** — xodim qo'shadi/tahrirlaydi/o'chiradi, **bo'lim ochadi va mas'ul tayinlaydi**, istalgan xodimga
  vazifa beradi, barcha vazifalarni ko'radi, **ogohlantirish beradi (faqat u)**, umumiy yoki bo'lim e'loni
  chiqaradi, **maoshlarni belgilaydi va avans/to'lov kiritadi**, **chiqimlarni yuritadi**.
- **BO'LIM BOSHLIG'I** — o'z bo'limi a'zolariga **vazifa va muddat beradi**, **faqat o'z bo'limiga e'lon**
  chiqaradi. A'zolarining ogohlantirishlarini **ko'radi, lekin o'zi bera olmaydi**. Xodim ma'lumotlari,
  maoshi va logini unga **ko'rinmaydi ham, o'zgartira ham olmaydi**.
- **XODIM** — faqat o'ziga tegishli vazifalarni ko'radi, holatini o'zgartiradi, izoh va fayl yuboradi,
  **o'ziga vazifa qo'sha oladi** (pastdagi bo'limga qarang), ogohlantirish/e'lonlarni o'qiydi,
  profilini tahrirlaydi, **o'z maoshini ko'radi (o'zgartira olmaydi)**.

### Bo'limlar
Bo'lim — `departments` jadvali: nomi, tavsifi, **`director_id`** (mas'ul xodim) va
**`finance`** (a'zolari Chiqimlarni ko'radimi — pastdagi «Chiqimlar» bo'limiga qarang).
Manzil: **`/bolimlar`** (faqat admin menyusida).

Boshliq **qaysi** bo'limga rahbarligi hamma joyda yoziladi — profil, xodim kartasi, xodimlar
ro'yxati, jamoa va yon menyu. Nomlanish bitta joyda: `roleLabel` va `ledDepts`
(`client/src/lib/utils.js`) `led` (rahbarlik) bilan `departments` (a'zolik) ni kesishtiradi.
`led` uchta ko'rinishning hammasida keladi (`publicUser`, `teamUser`, `briefUser`) — bo'lim
va uning mas'uli maxfiy emas.

> **Bir xodim bir nechta bo'limda tura oladi.** A'zolik `user_departments` jadvalida
> (`user_id` + `department_id`), shuning uchun bitta odam bir vaqtda Marketing va Media
> a'zosi bo'lishi ham, **ikkalasiga rahbar** bo'lishi ham mumkin. Rahbarlik esa
> `departments.director_id` orqali — bir odam nechta bo'limga ko'rsatilgan bo'lsa,
> shunchasining boshlig'i.

Bo'limga a'zo qilishning ikki yo'li bir xil ma'lumotga yozadi va bir-biriga xalaqit bermaydi:
xodim formasidagi **«Bo'limlari»** (bir nechtasini belgilash) va bo'lim kartasidagi
**«A'zolar»** (faqat o'sha bo'lim ro'yxatini almashtiradi — xodimning boshqa
bo'limlardagi a'zoligi joyida qoladi).

> **«Boshliq» alohida rol emas.** `departments.director_id` shu xodimni ko'rsatsa — u o'sha bo'limning
> boshlig'i. Shuning uchun rol va bo'lim hech qachon bir-biriga zid bo'lib qolmaydi: mas'ulni almashtirish
> uchun yagona joy o'zgaradi. `users.role` hamon `admin` yoki `xodim`.

Boshliq tayinlanganda avtomatik shu bo'lim a'zosi bo'ladi — **boshqa bo'limlardagi a'zoligiga
tegilmaydi**. Bo'limdan chiqarilgan xodim o'sha bo'lim rahbarligidan ham ozod bo'ladi
(«a'zo bo'lmagan boshliq» holati bo'lmaydi). Bo'lim o'chirilsa a'zolik yozuvlari va bo'lim
e'lonlari o'chadi, xodimlarning o'zi esa qoladi.

Xodim bir nechta bo'limda bo'lsa, uni **har bir bo'lim boshlig'i** boshqaradi: vazifa beradi,
ogohlantiradi va o'z bo'lim e'lonini ko'rsatadi. Shart bitta joyda — `manages`
(`server/src/lib/perm.js`) xodim bo'limlari bilan boshliq bo'limlarining kesishuvini tekshiradi.

**Admin ham bo'limga a'zo va hatto mas'ul bo'la oladi**, lekin u boshliqqa **bo'ysunmaydi**: boshliq
adminga vazifa ham, ogohlantirish ham bera olmaydi va uning vazifalarini ko'rmaydi. Shu sababli admin
a'zo boshliqning «Bo'limim» ro'yxatida, panel raqamlarida va vazifa biriktirish tanlovida chiqmaydi —
bo'lim kartasida (`/bolimlar`) esa ko'rinadi. Qoida bitta joyda: `membersOf` va `manages`
(`server/src/lib/perm.js`) admin rolini istisno qiladi.

### Narx paneliga kirish (`/search`)

Bo'limga **tashqi panel** — [Narx Radar](https://connectuz.uz/search/) ochish mumkin:
narx qidiruvi, do'kon analitikasi, sharhlar va kalit so'zlar. Boshqaruv shu yerda:
**Bo'limlar → bo'lim kartasi → 🔑 tugmasi** (faqat admin).

Ruxsat **odamga emas, BO'LIMGA** beriladi. `departments.search_login` to'ldirilgan
bo'lsa, o'sha bo'lim panelga kira oladi — ya'ni bitta ustun ham hisob, ham
"ruxsat bor" belgisi. Kirishning ikki yo'li bir vaqtda ishlaydi:

| Yo'l | Kim | Izoh |
|---|---|---|
| **Umumiy hisob** | bo'limning o'zi | Bitta login/parol — kartada o'rnatiladi |
| **Shaxsiy hisob** | bo'lim **a'zolari** | O'z `username` va paroli bilan; jurnalda kim kirgani ko'rinadi |

Admin har doim kira oladi (ruxsatni o'zi beradi, o'zi ham ko'rsin).

> **A'zolikni bekor qilsangiz — paneldagi ruxsat ham darhol yopiladi.** Ruxsat har
> kirishda bazadan o'qiladi, ya'ni xodim ishdan ketganda alohida amal qilish
> shart emas: uni bo'limdan chiqarish kifoya. Ishdan bo'shatilgan
> (`dismissed_at`) va bloklangan (`status = nofaol`) xodim ham parol to'g'ri
> bo'lsa ham o'tolmaydi.

**Parol faqat bir marta ko'rinadi.** Bazada `bcrypt` izi saqlanadi, shuning uchun
uni keyin qayta ko'rsatib bo'lmaydi — unutilsa, o'sha oynadan yangisi yaratiladi.
Login `users.username` bilan **to'qnashmaydi**: kirishda ikkala hisob bir xil
maydonga kiritilgani uchun bir xil login ikki ma'noga ega bo'lib qolardi,
shuning uchun saqlashda ikkala jadval ham tekshiriladi.

Hash hech qachon API'dan chiqmaydi, login esa **faqat adminga** ko'rinadi
(`strip`, `server/src/routes/departments.js`) — bo'limlar ro'yxatini hamma
xodim ko'radi. Boshqalarga faqat `search_access: true/false` belgisi boradi.

#### Panel qanday tekshiradi

Panel parollarni **saqlamaydi**. U login/parolni shu yerga yuboradi:

```
POST /vazifa/api/portal/verify     (server/src/routes/portal.js)
  x-portal-secret: <PORTAL_SECRET>
  { "username": "...", "password": "..." }
```

Eshik ikki qavat himoyalangan: `.env` dagi `PORTAL_SECRET` bilan mos kelmagan
so'rov 403 oladi (taqqoslash `timingSafeEqual` — sirni belgima-belgi topib
bo'lmaydi), bitta login uchun 10 ta xatodan keyin esa 15 daqiqaga yopiladi.
Javob ataylab kambag'al: "login yoki parol noto'g'ri"dan boshqa hech nima
aytilmaydi, ya'ni bunday login bor-yo'qligi ham oshkor qilinmaydi.

`PORTAL_SECRET` **ikki joyda bir xil** bo'lishi shart:

| Fayl | O'zgaruvchi |
|---|---|
| `/var/www/connectuz.uz/vazifa/.env` | `PORTAL_SECRET` |
| `/var/www/connectuz.uz/search/ecosystem.config.cjs` | `VAZIFA_PORTAL_SECRET` |

Sir o'zgartirilsa ikkalasi ham yangilanib, ikkala ilova qayta ishga
tushirilishi kerak.

### Kim nimani ko'radi
| | Admin | Bo'lim boshlig'i | Xodim |
|---|---|---|---|
| Vazifalar | hammasi | o'ziniki + bo'limi a'zolariniki | faqat o'ziniki |
| Vazifa berish | istalgan xodimga | faqat bo'limi a'zosiga (admindan tashqari) | **faqat o'ziga** |
| Vazifani tahrirlash | hammasini | o'zi berganini | o'zi o'ziga qo'yganini (boshqasida — faqat holatini) |
| Ogohlantirish berish | istalganiga | **—** | — |
| Ogohlantirishni ko'rish | hammasini | bo'limi a'zolariniki | faqat o'ziniki |
| Ogohlantirishni o'chirish | istalganini | **—** | — |
| E'lon | umumiy yoki istalgan bo'limga | faqat o'z bo'limiga | — |
| Chat xonalari | hammasi | umumiy + a'zo bo'lgan bo'limlari | umumiy + a'zo bo'lgan bo'limlari |
| Chatda «Muhim»/«Qaror» | istalgan xonada | faqat o'z bo'limi xonasida | **—** |
| Chat xabarini o'chirish | istalganini | o'z xonasida istalganini | faqat o'zinikini |
| Xodim ma'lumoti | to'liq, tahrirlaydi | ism/lavozim/telefon/vazifa — **tahrirlamaydi** | faqat ochiq maydonlar |
| Bo'lim a'zoligi | belgilaydi (bir nechta) | — | — |
| Maosh | belgilaydi | **ko'rmaydi** | faqat o'ziniki (buxgalter — hammasini yuritadi\*) |
| Chiqimlar | yuritadi va ko'radi | **ko'rmaydi**\* | **ko'rmaydi**\* |
| Kuryer balansi | barcha kuryerlarni yuritadi | **ko'rmaydi**\*\* | faqat o'z hamyonini\*\* |
| Bo'limlar | ochadi/tahrirlaydi | — | — |

\* Bundan yagona istisno — **moliya bo'limi** (Buxgalteriya) a'zolari: rolidan qat'i
nazar Chiqimlar bo'limini ko'radi va yuritadi (pastdagi «Chiqimlar» bo'limiga qarang).

\*\* Kuryer balansi ham bo'lim belgisiga bog'langan: **moliya** bo'limi a'zolari
barcha kuryerlarni yuritadi, **kuryer** bo'limi (`departments.courier`) a'zolarida esa
o'z hamyoni ochiladi. Odam ikkala bo'limda tursa — **buxgalter** hisoblanadi va hamyoni
ochilmaydi (o'ziga balans bera olmaydi). Boshliqlik bu yerda hech nima bermaydi (pastdagi
«Kuryer balansi» bo'limiga qarang).

Chegara **serverda** qo'yilgan — `server/src/lib/perm.js`. Frontend'dagi `isAdmin`/`isDirector`/`canAssign`
faqat tugmalarni yashirish uchun, himoya emas.

## Maxfiylik
Xodim boshqa xodimning faqat **ismi, lavozimi, bo'limi, rasmi, ish boshlagan sanasi, ish vaqti va
telefonini** ko'radi (`briefUser` — `server/src/lib/auth.js`). Vazifalari, ogohlantirishlari, emaili,
logini va maoshi yopiq.

Bo'lim boshlig'i o'z a'zosini bir pog'ona kengroq — `teamUser` — ko'rinishida ko'radi: yuqoridagilarga
qo'shimcha **holati, majburiyatlari, vazifalari va ogohlantirishlari**. **Maosh, login va email bu
ko'rinishda umuman yo'q** — ular javobga qo'shilmaydi ham.

Uch ko'rinish `server/src/lib/auth.js` da: `publicUser` (o'zi va admin) → `teamUser` (bo'lim boshlig'i) →
`briefUser` (hamkasb). Qaysi biri ishlatilishini `viewUser(u, viewer)` hal qiladi.

## Maosh
- Har xodimda `salary` (oylik) va `payday` (to'lov kuni) — admin va **moliya bo'limi
  a'zolari** (buxgalteriya) belgilaydi va yozuv kiritadi (`salaryOnly`, `canSalary`).
- `salary_entries` jadvali oy (`period = YYYY-MM`) kesimida yozuvlarni saqlaydi:
  `avans` (oldindan berilgan), `tolov` (qolganini berish), `bonus` (ustama), `jarima` (ushlanma).
- Hisob: `hisoblangan = oylik + bonus − jarima`, `qolgan = hisoblangan − (avans + tolov)`.
- Oylik keyingi oyning `payday`-kunida beriladi (avgust oyligi → 5-sentabr).
- **O'tgan oylardan qolgan summa (qoldiq)** — oylik to'liq olinmagan bo'lsa, qolgani keyingi
  oyga o'tadi va **yig'ilib boradi** (avgustda 1 mln + sentabrda 500 ming → oktabrda 1,5 mln).
  Oylikdan **ortiqcha** olingan bo'lsa farq manfiy bo'lib o'tadi va keyingi oylikdan ayiriladi.
  `qolgan = shu oyning qolgani + qoldiq` — javobda `carry`, `month_remaining`, `remaining`, `due`.
  - Qoldiq **saqlanmaydi** — `salary_entries` dan hisoblanadi (`carryFor`, `server/src/lib/payroll.js`),
    shuning uchun eski oyga yozuv qo'shilsa/o'chirilsa keyingi oylar o'zi to'g'rilanadi.
  - Hisob **tizimdagi birinchi maosh yozuvi oyidan** boshlanadi (keyin ishga kirgan bo'lsa —
    `start_date` oyidan); ishdan bo'shatilganga `dismissed_period` dan keyin oylik yozilmaydi.
  - Oylik miqdori tarixiy emas: `users.salary` o'zgartirilsa o'tgan oylar ham yangi miqdor
    bilan qayta hisoblanadi — oylik o'zgarganda qoldiq ham o'zgaradi.
  - **Qo'lda tuzatish** — admin va buxgalter (`salaryOnly`) xodim kartasidagi qoldiq katagini
    bosib, shu oy uchun qoldiqni o'zi belgilaydi (qarz yoki ortiqcha olingan). Yozuv
    `salary_carry` jadvalida (xodim + oy = bitta qator): o'sha oy boshidagi qoldiq aynan shu
    summa, undan oldingi tarix hisobga olinmaydi, keyingi oylar esa shu nuqtadan avtomatik
    davom etadi. «Avtomatik» tugmasi tuzatishni o'chiradi va hisob o'z holiga qaytadi.
    API: `PUT` / `DELETE /api/salary/:userId/carry`.
  - **Chiqimlar** bo'limiga qoldiq qo'shilmaydi: u yerda oyning hisoblangan ish haqi turadi,
    qoldiq esa o'sha summalarning hali to'lanmagan qismi (ikki marta sanalmasin).
- Manzil: `/maosh` — xodimda «Maoshim», adminda «Maoshlar». Pastki menyuda shu tugma turadi,
  «Xodimlar» esa faqat admin yon menyusida (xodim uchun u Profil ichidagi «Jamoa» bo'limi).
- Shu yerdagi raqamlar **Chiqimlar** bo'limiga ham boradi: oyning ish haqi kompaniyaning
  eng katta chiqimi sifatida umumiy hisobga qo'shiladi (pastdagi «Chiqimlar» bo'limiga qarang).

## Chiqimlar
Kompaniya sarf-xarajatlari. Manzil: **`/chiqimlar`**. Ko'radi va yuritadi:
**admin** hamda **moliya bo'limi a'zolari** (`financeOnly` butun routerga qo'yilgan:
`server/src/routes/expenses.js`; qoida — `canExpenses`, `server/src/lib/perm.js`).

### Kim kiradi — moliya bo'limi
Chiqimlarni buxgalter yozib boradi, demak uni ko'rishi ham kerak. Buning uchun
**alohida rol ochilmagan** — huquq bo'lim a'zoligi orqali beriladi:
`departments.finance = 1` qo'yilgan bo'limning **barcha a'zolari** Chiqimlarni
ko'radi. Boshqaruv joyi: **`/bolimlar`** → bo'limni tahrirlash →
**«Chiqimlarni ko'radi»** belgisi (bo'lim kartasida yashil chip bo'lib turadi).

Odatda bu bitta bo'lim — **Buxgalteriya**, lekin belgi bir nechtasiga qo'yilsa ham ishlaydi.

> Belgi bo'lim **nomiga bog'lanmagan**. Aks holda bo'limni qayta nomlash huquqni
> jimgina uzib qo'yardi va buni hech kim sezmasdan qolardi.

A'zolik `auth()` da **har so'rovda** bazadan o'qiladi (`canExpenses` → `u.finance`),
shuning uchun bo'limdan chiqarilgan xodim eski token bilan ham ichkariga o'tolmaydi.
Boshliqlik bu yerda hech nima bermaydi: Marketing boshlig'i kompaniya chiqimlarini
ko'rmaydi. Buxgalterga **Chiqimlar, Maoshlar va Kuryer balansi** to'liq ochiladi
(`canExpenses`, `canSalary`, `canCourierAdmin`); xodimlar va bo'limlarni boshqarish
**adminda qoladi**.

> ⚠️ Chiqimlar sahifasida oyning **umumiy ish haqi summasi** ko'rinadi (u eng katta
> chiqim). Xodimlarning **alohida oyliklari** esa bu yerda yo'q — ular faqat maosh
> bo'limida va faqat adminda.

Ekranda **ikki xil chiqim** birlashadi:
- **qo'lda kiritiladigan chiqimlar** (`expenses`) — kommunal, ijara, reklama…
  har biri kategoriyaga tegishli;
- **xodimlar ish haqi** — u alohida kiritilmaydi, `users.salary` va `salary_entries`
  dan **avtomatik** hisoblanadi.

> **Ish haqi nega qo'lda yozilmaydi?** Aks holda admin bir xil raqamni ikki joyga
> (maosh va chiqim) kiritishi kerak bo'lardi va ular albatta bir-biriga to'g'ri
> kelmay qolardi. Formula bitta joyda — `server/src/lib/payroll.js`, uni maosh
> bo'limi ham, chiqimlar ham shu yerdan oladi.

`Umumiy chiqim = qo'lda kiritilganlari + o'sha oyning ish haqi`.

### Kategoriyalar
Kategoriya **bir marta yoziladi va keyin qayta tanlanadi** (`expense_categories`).
Chiqim formasida mavjudlari chip ko'rinishida turadi, «Yangi» tugmasi esa o'sha
yerning o'zida yangisini yaratadi — ikkinchi qadamga o'tish shart emas.

Nom **takrorlanmaydi** (`uq_expense_category`) va katta-kichik harf farq qilmaydi
(`utf8mb4_unicode_ci`), shuning uchun «Kommunal» va «kommunal» ikkita kategoriya
bo'lib ketmaydi va hisobot ikkiga bo'linmaydi. Har bir kategoriyaning rangi bor —
kesim va grafikda shu rang ishlatiladi (`EXPENSE_COLORS`, `client/src/lib/utils.js`,
serverdagi `COLORS` bilan bir xil).

> Kategoriya o'chirilsa **chiqimlar yo'qolmaydi** — ular «Kategoriyasiz» bo'lib
> qoladi (`ON DELETE SET NULL`) va umumiy summa o'zgarmaydi. Pul baribir sarflangan,
> uni hisobotdan yo'qotib yuborish xato bo'lardi.

### Analitika
| Ko'rinish | Nima ko'rsatadi |
|---|---|
| Umumiy chiqim kartasi | oyning jami yuki, ish haqi va boshqa chiqimlar nisbati bilan |
| Kategoriyalar kesimi | har bir kategoriyaga qancha va necha foiz sarflangani |
| Oylar bo'yicha | joriy va o'tgan oy — faqat taqqoslash uchun, bosilmaydi |
| Yillik | joriy yil bo'yicha qo'lda kiritilgan chiqimlar |

Kesimdagi ustun uzunligi **eng katta qatorga** nisbatan olinadi (umumiy summaga
emas): aks holda bitta yirik chiqim qolganini ko'rinmas ingichka chiziqqa
aylantirib qo'yardi. Foiz esa umumiydan hisoblanadi va yonida yoziladi.

Oy `spend_date` dan olinadi — alohida `period` ustuni **ataylab yo'q**, chunki
ikkita ustun bir-biriga zid bo'lib qolishi mumkin (sana avgust, davr sentabr).
Indeks ishlashi uchun oy oralig'i `>= boshi AND < keyingi oy boshi` bilan olinadi
(`monthRange`, `server/src/lib/time.js`), `DATE_FORMAT(...) = ?` bilan emas.

> **Ish haqi tarixiy emas.** `users.salary` — hozirgi qiymat, tizim oylik miqdorining
> tarixini saqlamaydi, shuning uchun o'tgan oylar joriy oyliklar asosida qayta
> hisoblanadi (bonus va ushlanmalar esa o'sha oyniki). Bu maosh sahifasidagi
> «oxirgi 6 oy» ro'yxati bilan bir xil yondashuv va sahifada shunday izohlanadi.

Ish haqiga **`nofaol` xodim kirmaydi** — ishdan bo'shatilgan odamga oylik
to'lanmaydi va uni chiqim deb ko'rsatish hisobotni shishirib yuborardi. Bonus va
jarima esa o'sha oyda kiritilgan bo'lsa hisobga olinadi: pul haqiqatan chiqib ketgan.

## Kuryer balansi
Kuryerning qo'lidagi pul va uning harakati. Manzil: **`/kuryer`** — kuryerda «Balansim»,
buxgalterda «Kuryer balansi».

Uch xil ishtirokchi bor va ular **ataylab** ajratilgan (`server/src/lib/perm.js`):
- **buxgalter** (`canCourierAdmin`) — admin va **moliya** bo'limi a'zolari: barcha kuryerlarni
  ko'radi, balans beradi, pulni qaytarib oladi, hamkorlarni va **kuryerlar ro'yxatini** yuritadi;
- **kuryer** (`isCourier`) — **kuryer bo'limi** (`departments.courier = 1`) a'zosi: faqat o'z
  balansi va tarixi. Pulni ishlatadi, tezkor zakaz tushumini yozadi va pulni buxgalteriyaga
  topshiradi. **Balans berish** va **kuryerlar ro'yxati** unga yopiq;
- qolganlar bu bo'limni umuman ko'rmaydi.

> Kuryerlar bo'limining **boshlig'i** ham boshqalarning pulini ko'rmaydi — pul hisobi
> buxgalteriya ishi. Belgilar (`u.finance`, `u.courier`) har so'rovda bazadan o'qiladi,
> shuning uchun bo'limdan chiqarilgan odam eski token bilan ham o'tolmaydi.

### To'rt xil harakat
| Tur | Tugma | Balansga | Kim yozadi |
|---|---|---|---|
| **Balans berildi** | «Balans berish» | + | **faqat buxgalter** |
| **Xarajat** | «Pulni ishlatish» | − | kuryer yoki buxgalter |
| **Tezkor zakaz tushumi** | «Zakaz tushumi» | + | kuryer yoki buxgalter |
| **Buxgalteriyaga topshirildi** | «Pulni topshirish» | − | kuryer yoki buxgalter |

Kuryerga yopiq **yagona** amal — **balans berish**: aks holda u o'ziga o'zi pul
yozib qo'yardi va hisobning ma'nosi qolmasdi. Qolgan uchtasi uning o'z ishi,
shu jumladan **pulni topshirish** ham: pulni qaytarayotgan odam kuryerning o'zi,
shuning uchun uni buxgalter kelguncha kutib turishi shart emas. Qoida bitta
joyda — `KINDS[].self` va `isSelfKind` (`server/src/lib/courier.js`), mijozdagi
`COURIER_KINDS` esa o'sha ro'yxatning takrori.

> Kuryer pulni o'zi topshirganda **buxgalteriyaga bildirishnoma ketadi**
> (admin va moliya bo'limi a'zolariga). Aks holda pul kelgani ekranda turardi-yu,
> uni hech kim ko'rmasdi. Teskarisi ilgarigidek: buxgalter yozsa xabar kuryerga boradi.

**Tur o'zgarmaydi, faqat tuzatiladi.** Kuryer o'zi yozgan yozuvni (xarajat,
tushum, topshirish) keyin to'g'irlay oladi — xato terilgan summani tuzatish
uning o'z ishi. «Balans berildi» esa unga tahrirlashda ham yopiq.

Har bir yozuv **karta** yoki **naqd** bo'ladi, shuning uchun balans ikki cho'ntakda alohida
ko'rsatiladi: naqd pulni qo'lma-qo'l olish kerak, kartadagisini o'tkazma bilan yopish kerak —
bitta raqamga qo'shib yuborilsa, buxgalter kuryerdan nima olishi kerakligini bilmay qoladi.

**Balans alohida ustunda saqlanmaydi** — `courier_entries` jurnalidan hisoblanadi
(`BALANCE`, `server/src/lib/courier.js`). Saqlangan qiymat bir kun kelib yozuvlarga zid bo'lib
qolardi va qaysi biri to'g'ri ekanini hech kim ayta olmasdi. Shu sababli **balans davrsiz**:
oy tanlagich faqat tarixni va hamkorlar kesimini filtrlaydi, kuryer qo'lidagi pul oy
almashgani uchun nolga tushmaydi.

### Pulni ishlatish — hamkorlarga va boshqa xarajatlar
Xarajat **ikki xil** bo'ladi va hamma joyda alohida ko'rsatiladi:

| Bo'lak | Nima | Hamkor | Izoh |
|---|---|---|---|
| **Hamkorlarga** | ro'yxatdagi hamkorga to'lov | tanlanishi **shart** | ixtiyoriy |
| **Boshqa xarajatlar** | yo'l kirasi, ro'yxatda yo'q do'kon va h.k. | yo'q | **majburiy** |

**Bo'lak alohida ustunda saqlanmaydi** — `partner_id` dan chiqadi: hamkor bor bo'lsa
«Hamkorlarga», yo'q bo'lsa «Boshqa xarajatlar» (`EXPENSE_TARGETS`, `server/src/lib/courier.js`;
mijozda `targetOf`, `client/src/lib/courier.js`). Shuning uchun migratsiya kerak emas va
eski yozuvlar ham o'z-o'zidan to'g'ri bo'lakka tushadi. `hamkor + boshqa = xarajat` har doim.

Forma savollarni shu tartibda beradi: **qaysi turdagi xarajat → kimga → qancha → nimaga**.
Kuryer uni ko'pincha yo'lda, telefonda to'ldiradi, savollar ham aynan shu ketma-ketlikda
tug'iladi. Yangi yozuvda «Hamkorga» tanlangan turadi, hamkorni esa tanlash **majburiy** —
bosishni unutgan kuryer buni sezmay qolmasin.

«Boshqa xarajat» da yozuvda boshqa hech qanday ma'lumot qolmaydi — nima olingani faqat
izohda yoziladi, shuning uchun izoh so'raladi. Qoida serverda ham bor (`noteRequired`),
uni mijoz tomonidan aylanib o'tib bo'lmaydi.

Ikki bo'lak ko'rinadigan joylar:
- **oylik ko'rsatkichlar** — ikkinchi qator: «Jami ishlatildi», «Hamkorlarga», «Boshqa xarajatlar»
  (summa va soni; `month.hamkor` / `month.boshqa`, `TARGET_SUMS`);
- **Xarajatlar kesimi** — ikki bo'lak va ularning ulushi, ostida hamkorlar ro'yxati
  (`breakdown.<oraliq>.hamkor|boshqa|rows`);
- **To'lov tarixi** — qatordagi belgi («Boshqa xarajat» yoki hamkor nomi) va buxgalterdagi
  tur filtri («— Hamkorlarga», «— Boshqa xarajatlar»).

> **«Yangi hamkor» tugmasi faqat buxgalterda.** Hamkorlar ro'yxatini buxgalteriya
> yuritadi — har kuryer o'zicha yozgan do'kon nomlari («Bravo», «bravo mobil»,
> «Bravo M.») ro'yxatni ikkilantirib, hisobotni ham ikkiga bo'lib yuborardi.
> Kuryerga «Boshqa» + izoh shu ish uchun yetarli.

Xaridga **mahsulotlar** biriktirilsa («10 ta g'alofka × 15 000») summa aynan shulardan
hisoblanadi va qo'lda kiritilgani e'tiborga olinmaydi (`finalAmount`) — bitta xarid uchun
ikkita har xil raqam saqlanib qolmasin.

### To'lov tarixida soat
Har bir qatorda sanadan keyin **soat** turadi — pul qachon ishlatilgani kun
davomida ham ko'rinib tursin.

Soat `created_at` dan olinadi, `entry_date` dan emas: `entry_date` — **DATE**
ustuni, unda soat umuman yo'q va u orqa sana bilan qo'yilishi ham mumkin
(«kechagi xarajatni bugun yozdim»). Shu sababli ikkalasi yonma-yon, alohida
turadi: sana — yozuv **qaysi kunga tegishli**, soat — u **qachon kiritilgan**.
Vaqt Toshkent kalendarida o'qiladi (`fmtHm`, `client/src/lib/utils.js`), ya'ni
xodimning telefoni boshqa zonada bo'lsa ham soat siljimaydi.

### Tezkor zakazlar soni
Oylik kartalarda summaning ostida o'sha turdagi yozuvlar **soni** turadi —
«**7 ta tezkor zakaz**», «3 ta xarajat». Kuryer kuni qanday o'tganini bu raqam
summadan ko'ra tezroq aytadi: mijozdan olingan pul miqdori bilan zakazlar soni
ikki xil savol va ikkalasi ham kerak. Buxgalterning kuryer kartasida ham shu
raqam ko'rinadi.

**Soni nol bo'lsa ham yoziladi** («0 ta tezkor zakaz»). Ilgari o'sha joyda
turning odatdagi izohi turardi va sanoq umuman ko'rinmasdi — kuryer «hali zakaz
yo'q» bilan «bu yerda sanoq yuritilmaydi» ni farqlay olmasdi. Qoida bitta
joyda — `countLabel` (`client/src/lib/courier.js`).

Oylik raqamlar `KIND_COUNTS` (`server/src/lib/courier.js`) bilan sanaladi va
javobga `month.counts` bo'lib boradi — summalar bilan bitta so'rovda keladi,
qo'shimcha yuk yo'q.

#### Alohida karta — kunlik, haftalik, oylik, umumiy
Tezkor zakazlarning **o'z kartasi** bor: «Tezkor zakazlar soni» — katta raqam
(«**7 ta**») va yonida o'sha zakazlardan tushgan pul. Tepasida to'rtta tugma:
**Kunlik · Haftalik · Oylik · Umumiy**.

Sanoq **har bir `tushum` yozuvidan** chiqadi: kuryer mijozdan pul olganda bitta
yozuv qo'shadi, demak yozuvlar soni zakazlar soniga teng. Alohida hisoblagich
ustuni **yo'q** — balans qanday jurnaldan hisoblansa, sanoq ham shundan
(`ORDER_COUNTS`, `server/src/lib/courier.js`). Saqlangan raqam bir kun kelib
yozuvlarga zid bo'lib qolardi.

> **`Umumiy` — davrsiz**, xuddi balans kabi: oy tanlagich unga ta'sir qilmaydi.
> Qolgan uchtasi hamkorlar kesimi bilan **aynan bir xil kunga** tayanadi
> (joriy oyda — bugunga, o'tgan oyda — o'sha oyning oxirgi kuniga), shuning
> uchun ikkala karta bir sahifada boshqa-boshqa kunni ko'rsatib qolmaydi.
> Oraliqlar bitta joyda hisoblanadi — `ranges` (`server/src/routes/courier.js`).

To'rtala oraliq ham serverdan **bitta javobda** keladi (`orders.kun` / `.hafta` /
`.oy` / `.umumiy`), shuning uchun tugma bosilganda so'rov ketmaydi — raqam shu
zahoti almashadi. Tanlangan oraliq brauzer xotirasida qoladi
(`cm-courier-orders`) va hamkorlar kesimining tanlovidan (`cm-courier-range`)
**alohida** saqlanadi: ular boshqa-boshqa savolga javob beradi, biriga «kunlik»,
ikkinchisiga «umumiy» qo'yilgan bo'lsa birga sakrab ketmasligi kerak.

Karta uch joyda turadi: kuryerning **o'z sahifasida**, buxgalterning **umumiy
panelida** (barcha kuryerlar yig'indisi) va **kuryer kartasi** oynasida.
Kuryerlar ro'yxatidagi har bir kartada esa qisqa qator turadi:
«Tezkor zakaz: 7 ta / jami 34 ta».

### Xarajatlar kesimi — kunlik, haftalik, oylik
Kesim kartasida uchta tugma turadi: **Kunlik · Haftalik · Oylik**. Uchala oraliq
ham serverdan **bitta javobda** keladi (`breakdown.kun` / `.hafta` / `.oy`),
shuning uchun tugma bosilganda hech qanday so'rov ketmaydi — raqam shu zahoti
almashadi. Kesim kichkina (bir necha o'nlab qator), uchta `GROUP BY` esa
qo'shimcha so'rov-javobdan arzonroq tushadi.

Kun va hafta **qaysi kunga tayanadi**: joriy oy tanlangan bo'lsa — bugunga,
o'tgan oy tanlangan bo'lsa — o'sha oyning oxirgi kuniga. Shu sababli ro'yxat
hech qachon ma'nosiz bo'sh qolmaydi.

Sarlavha ostida **aynan qaysi sanalar** olingani yozib turadi («Bugun,
11.09.2026», «07.09.2026 – 13.09.2026»). Bu shart: «haftalik» degan so'zning
o'zi qaysi hafta ekanini aytmaydi, hafta esa **dushanbadan** boshlanadi va oy
chegarasidan chiqib ketishi mumkin — 1-sentabrdagi hafta 31-avgustdan boshlanadi.
Hafta ataylab **kesilmaydi**: «shu hafta» degani shu hafta, oyning bo'lagi emas.

Tanlangan oraliq brauzer xotirasida qoladi (`cm-courier-range`) — kuniga o'n
marta ochiladigan sahifa har safar «oylik»ka qaytib turmasin.

**Hamkorlar** (`partners`) — kuryer pul sarflaydigan do'konlar. Nomi takrorlanmaydi va
katta-kichik harf farq qilmaydi; hamkor o'chirilsa xarajatlar «Boshqa xarajatlar»ga o'tadi
(`ON DELETE SET NULL`) va balans o'zgarmaydi — chiqim kategoriyalaridagi bilan bir xil qoida.

> Kuryer qo'lidagi pul kompaniyaning **chiqimi emas** — u faqat joyini o'zgartirgan.
> Haqiqiy chiqim mahsulot olinganda paydo bo'ladi va uni buxgalter **Chiqimlar** bo'limiga
> o'zi kiritadi.

### Kuryerlar ro'yxati
Kim kuryer ekani **shu sahifadan** boshqariladi: **Kuryer balansi → «Kuryerlar»** tugmasi
(kuryerlar ro'yxati ustidagi «Ro'yxatni boshqarish» ham shu oynani ochadi). Oynada xodim
qidirib qo'shiladi va bir tugma bilan ro'yxatdan chiqariladi.

Ro'yxatni **buxgalter ham** yuritadi: kim pul berayotgan bo'lsa, kimga berilishini ham o'sha
belgilaydi — buning uchun `/bolimlar` ga (u faqat adminda ochiladi) borish shart emas.

A'zolik **yangi joyga yozilmaydi**: `POST`/`DELETE /api/courier/staff` o'sha
`user_departments` jadvalini o'zgartiradi. Ya'ni bu uchinchi eshik — xodim formasidagi
«Bo'limlari» va bo'lim kartasidagi «A'zolar» bilan bir xil ma'lumotga yozadi va ular
bir-biriga xalaqit bermaydi.

Ro'yxatga tushmaydiganlar: **admin** (uning ekrani har doim buxgalter ko'rinishi, ya'ni
«Balansim» sahifasini umuman ko'rmaydi), ishdan bo'shatilgan va bloklangan xodim.
Kuryer qo'shilganda unga bildirishnoma ketadi — menyusida «Balansim» paydo bo'lganini
darhol bilsin.

**Chiqarish yozuvlarni o'chirmaydi.** Qo'lida pul qolgan odam ro'yxatda «Bo'limda emas»
belgisi bilan turaveradi — aks holda hisob-kitob ochiq qolib, pul kimdaligi ekrandan
yo'qolib ketardi. Shu sababli chiqarishdan oldin balansi ko'rsatiladi va avval pulni
qabul qilish taklif qilinadi. Xodimning o'zi va boshqa bo'limlardagi a'zoligi tegilmaydi.

> **Moliya va kuryer belgisi bitta bo'limda turmasin.** Ro'yxat oynasi buni ogohlantirish
> bilan ko'rsatadi va admin o'sha yerdan alohida «Kuryerlar» bo'limini ocha oladi hamda
> eski bo'limdan belgini yecha oladi.

**Kuryerlik buxgalterlikdan ustun.** Belgilar baribir bitta bo'limda qolib ketsa, o'sha
bo'lim a'zosi ham kuryer, ham buxgalter bo'lardi — ya'ni **o'ziga balans berib**, o'zini
kuryerlar ro'yxatiga qo'shib, o'z yozuvini to'g'irlab yuborardi. Pul hisobida bunday holat
bo'lmasligi kerak: pulni beradigan odam bilan uni oladigan odam bir kishi emas.

Shuning uchun qoida **konfiguratsiyaga tayanmaydi** — hamyoni bor odam (kuryer) hech qachon
buxgalter huquqini olmaydi:

```js
canCourierAdmin = (u) => isAdmin(u) || (!!u.finance && !isCourier(u));   // lib/perm.js
```

Bo'lim belgilari xato qo'yilgan bo'lsa ham chegara joyida qoladi: bunday odam o'z hamyonini
ko'radi, boshqa kuryerlarni esa ko'rmaydi. **Admin bundan mustasno** — uning huquqi rolidan
keladi va u kuryerlar ro'yxatiga umuman tushmaydi.

## Buxgalteriya
**Alohida bo'lim** — `/buxgalteriya`. Pul sahifalari uning ICHIDA:
`/buxgalteriya/chiqimlar`, `/buxgalteriya/kuryer`, `/buxgalteriya/maosh`, `/buxgalteriya/ipad`.
Bosh sahifasida ichki bo'limlar kartalari, tepada esa ichki bo'limlar qatori turadi
(`client/src/components/Finance.jsx` — `FinanceLayout`, `FinanceHome`).

Bo'lim **buxgalterga** ochiladi — admin va moliya bo'limi (Buxgalteriya) a'zolari; menyuda
pul sahifalari o'rnida bitta «Buxgalteriya» tugmasi turadi.

### To'liq buxgalteriya paneli — `/bugalter`
Bosh sahifa (`/buxgalteriya`) endi **buxgalteriya paneliga avtomatik kiritadi**:
`FinanceHome` `POST /api/portal/bugalter-ticket` dan 60 soniyalik bir martalik chipta oladi
(imzo — `.env` dagi `BUGALTER_SSO_SECRET`, bugalter/.env dagi `SSO_SECRET` bilan bir xil) va
`/bugalter/sso#t=…` ga o'tadi — login so'ralmaydi. Panel ochilmasa eski kartalar ko'rinadi.
Panel kuryer balansi, chiqim va maoshni shu bazadagi jadvallarga yozadi; kuryerga bildirishnoma
`POST /api/portal/notify` (`x-portal-secret`) orqali keladi. Batafsil: `/var/www/connectuz.uz/bugalter/README.md`.

Eski manzillar (`/chiqimlar`, `/kuryer`, `/maosh`, `/ipad`) qoladi (`Legacy`): buxgalter ularga
kirsa bo'lim ichidagi sahifaga o'tkaziladi, qolganlar esa o'z sahifasini shu yerda ko'radi —
kuryer «Balansim», oddiy xodim «Maoshim», iPad sotuvchisi «iPad».

## iPad do'koni
Manzil: **`/ipad`**. Kiradi: admin, moliya bo'limi va **iPad bo'limi** a'zolari
(`departments.ipad = 1` — `/bolimlar` → bo'lim → «iPad do'koni» belgisi; `canIpad`,
`server/src/lib/perm.js`). Sotuvchi faqat o'zi kiritgan yozuvni tahrirlaydi, buxgalter — hammasini.

| Jadval | Nima |
|---|---|
| `ipad_sales` | sotilgan qurilma: model, xotira, rang, IMEI, holati, **olingan narx**, to'lovlar (`pay_naqd`, `pay_karta`, `pay_otkazma`), mijoz |
| `ipad_expenses` | do'kon xarajati: `ijara`, `yol`, `reklama`, `obed`, `kommunal`, `maosh`, `boshqa` (izoh majburiy) + qaysi puldan |
| `ipad_cash` | kassa harakati: `kirim` (kassaga qo'yildi) / `chiqim` (olib ketildi — kimga, izoh majburiy) |

**Hech qanday natija saqlanmaydi** — hammasi yozuvlardan hisoblanadi (`server/src/lib/ipad.js`):
- sotilgan narx = `pay_naqd + pay_karta + pay_otkazma` (aralash to'lov ham bo'ladi);
- **sof foyda = sotilgan − olingan**, marja = foyda / sotilgan;
- oy sof foydasi = Σ savdo foydasi − Σ do'kon xarajatlari;
- **kassa** har bir cho'ntak uchun: `+ savdo − xarajat + kirim − chiqim`. Kunlik oynada:
  kun boshida → savdodan tushdi → xarajatga ketdi → qo'shildi/olindi → **kun oxirida**.

Kassa harakati foydaga ta'sir qilmaydi (pul faqat joyini o'zgartiradi). Do'kon xarajatlari
kompaniyaning umumiy «Chiqimlar»idan ataylab alohida — do'kon foydasi o'z xarajati bilan hisoblanadi.

## Bosh sahifadagi raqamlar
Barcha statistika shartlari **bitta joyda** — `server/src/lib/stats.js`:
| Ta'rif | Ma'nosi |
|---|---|
| `OPEN` | yopilmagan vazifa |
| `OVERDUE` | yopilmagan + muddati `NOW()` dan o'tgan |
| `FOCUS` | yopilmagan + muddati bugun yoki o'tgan yoki muddatsiz |
| `IN_PROGRESS` | `jarayonda` yoki `tekshiruvda` |
| `DONE_TODAY` | bugun yopilgan |

Kartalar: **Bugungi vazifalar** = `FOCUS`, **Bugun bajarildi** = `DONE_TODAY`,
**Jarayonda** = `IN_PROGRESS`, **Kechikkan** = `OVERDUE` (`FOCUS` ichidagi qism).
Bajarilgan vazifa «Bugungi vazifalar» ga hech qachon qo'shilmaydi va
pastdagi «Bugungi vazifalarim» ro'yxati aynan `FOCUS` to'plami — karta soni
ro'yxat uzunligi bilan doim teng. `SUM(shart)` o'rniga `SUM(CASE WHEN … THEN 1 ELSE 0 END)`
ishlatiladi, shuning uchun `LEFT JOIN` dagi NULL yig'indini buzmaydi.
Xodimlar ro'yxatidagi raqamlar (`server/src/routes/users.js`) ham shu ta'riflardan oladi.

## Majburiyatlar
`/ogohlantirishlar` sahifasi ikki bo'limga bo'lingan: **Ogohlantirishlar** va **Majburiyatlar**
(tanlangan bo'lim brauzer xotirasida saqlanadi — `cm-warn-tab`).
- **Xodim** — o'z majburiyatlarini raqamlangan ro'yxatda ko'radi (o'zgartira olmaydi).
- **Admin** — barcha xodimlarning majburiyatlarini ko'radi va qalam tugmasi orqali tahrirlaydi
  (`PUT /api/users/:id` faqat `duties` maydoni bilan — qolgan ma'lumotlar tegilmaydi).

Har bir majburiyat — **nomi va tavsifi**: `{ title, description }`. Nomi bir qatorga
sig'ishi kerak (200 belgi), **tavsif uzunligi cheklanmagan** — `users.duties` ustuni
`LONGTEXT` (4 GB gacha). Ro'yxatda 2 qatordan uzun tavsif «Batafsil» bilan ochiladi,
tahrirlashda maydon yozilgan matnga qarab o'zi cho'ziladi. Nomi bo'sh qatorlar saqlanmaydi.

Ko'rsatish va tahrirlash bitta joyda — `client/src/components/Duties.jsx`
(`DutyList` va `DutyEditor`). Profil, xodim kartasi, xodim formasi va Majburiyatlar
bo'limi shu komponentlardan foydalanadi.

Majburiyatlar `users.duties` ustunida JSON matn sifatida yotadi. Eski yozuvlar oddiy
matnlar massivi bo'lgan — `parseDuties` (`server/src/lib/auth.js`) ularni o'qishda
tavsifsiz majburiyatga aylantiradi, shuning uchun bazani ko'chirish shart emas. `/api/dashboard/sync` dagi
`users` belgisi duties uzunligini ham hisobga oladi — admin tahrirlasa, xodimning sahifasi
o'zi yangilanadi.

## Ogohlantirish va ishdan bo'shatish
Ogohlantirishni **faqat admin** beradi va o'chiradi — bo'lim boshlig'i ham bera olmaydi
(`adminOnly`, `server/src/routes/warnings.js`). Sabab: ogohlantirish ishdan bo'shatishga
olib keladigan rasmiy hujjat, shuning uchun mas'uliyat bir odamda qoladi. Ko'rish chegarasi
esa o'zgarmagan: boshliq a'zolarining ogohlantirishlarini ko'radi.

**Qoida:** bir oyda **3 tadan ORTIQ** ogohlantirish olgan xodim ishdan bo'shatiladi —
ya'ni 3-tasi oxirgi ogohlantirish, 4-tasi hisobni bloklaydi. Shart bitta joyda —
`WARN_LIMIT` (`server/src/lib/discipline.js`). Oy ogohlantirish **sanasi** (`warn_date`)
bo'yicha sanaladi, shuning uchun orqa sana bilan kiritilgan yozuv ham to'g'ri oyga tushadi.

Chegara oshgan zahoti:
- `users.dismissed_at` va `dismissed_period` to'ldiriladi, holat `nofaol` ga o'tadi;
- kirishda parol to'g'ri bo'lsa ham **403** qaytadi (`routes/auth.js`);
- ochiq sessiya ham darhol uziladi — token amal qilsa ham `auth()` har so'rovda tekshiradi.

Javob `dismissed: true` belgisi bilan keladi. Mijoz uni oddiy xatolik o'rniga
**«Siz ishdan bo'shatildingiz»** ekraniga aylantiradi (`DismissedScreen`): qaysi oy,
nechta ogohlantirish, qaror sanasi va kimga murojaat qilish kerakligi.

**Xodim ogohlantirishni o'tkazib yubora olmaydi.** O'qilmagan ogohlantirish bo'lsa,
istalgan sahifada yopib bo'lmaydigan oyna chiqadi (`WarningAlert`, `client/src/components/Discipline.jsx`):
darajaga qarab rangi va matni o'zgaradi (1 — sariq, 2 — to'q sariq, 3 — qizil «oxirgi ogohlantirish»),
3 katakli shkala nechtasi ishlatilganini ko'rsatadi va «yana N ta — ishdan bo'shatilasiz» deb ogohlantiradi.
Oyna faqat **«Tanishdim»** tugmasi bilan yopiladi — shunda `warnings.seen_at` belgilanadi.
Ro'yxatni ochish endi ogohlantirishni «o'qildi» qilmaydi.

Admin ogohlantirish berayotganda xodimning shu oydagi holatini va bu yozuv nima bilan
tugashini ko'radi («Bu 4-ogohlantirish — saqlansa xodim DARHOL ishdan bo'shatiladi»).

**Xatoni to'g'irlash** ikki yo'l bilan:
- ortiqcha ogohlantirishni o'chirish — chegaradan tushsa hisob avtomatik ochiladi (`relax`);
- xodim kartasidagi **«Ishga qaytarish»** tugmasi (yoki holatni `faol` qilish) — chetlashtirish
  belgisi olib tashlanadi, ogohlantirishlar tarixi esa qoladi.

Chegarani o'zgartirish uchun `WARN_LIMIT` ikki joyda bir xil bo'lishi kerak:
`server/src/lib/discipline.js` va `client/src/components/Discipline.jsx`.

## E'lonlar
Har bir e'londa **manzil** bor — `announcements.department_id`:
- `NULL` — butun kompaniya (faqat **admin** chiqara oladi),
- raqam — faqat o'sha **bo'lim a'zolari** ko'radi.

Bo'lim boshlig'i e'lonni faqat o'z bo'limiga yozadi — manzil maydoni unga ko'rsatilmaydi ham
(bir nechta bo'limga mas'ul bo'lsa tanlov chiqadi). Ko'rish chegarasi `annScope`
(`server/src/lib/perm.js`), tahrirlash huquqi esa javobdagi `can_edit` bilan keladi.

## Chat
Ichki yozishmalar. Manzil: **`/chat`** — menyuda **hamma xodimda** turadi.

Ikki xil xona bor:
- **Umumiy chat** — butun kompaniya, barcha xodimlar a'zo;
- **bo'lim chati** — har bir bo'lim uchun bittadan, **yopiq**: faqat o'sha bo'lim a'zolari ko'radi.

### A'zolik saqlanmaydi — hisoblanadi
Chatning alohida a'zolar ro'yxati **yo'q**. Xona a'zosi kimligi har so'rovda
`user_departments` dan hisoblanadi (`server/src/lib/chat.js`). Shu sababli:

- xodim bo'limga qo'shilgan zahoti chatni ko'radi — **alohida qo'shish shart emas**;
- bo'limdan chiqarilgan xodim uni **darhol** yo'qotadi, eski token ham yordam bermaydi;
- **«chatdan chiqish» tugmasi yo'q**, chunki o'chiradigan yozuvning o'zi yo'q.

> Ikkinchi ro'yxat bo'lganida u bo'lim a'zoligi bilan bir kun kelib zid bo'lib qolardi —
> xodim bo'limdan chiqarilgan, lekin chatda qolib ketgan. Hisoblanadigan a'zolikda bunday
> holat **mumkin emas**.

Xonalar ham qo'lda yaratilmaydi: `ensureRooms()` yetishmayotganini o'zi qo'shadi va bo'lim
qayta nomlansa xona nomini ham moslaydi. **`/bolimlar` da yangi bo'lim ochilsa — chati o'zi
paydo bo'ladi**, bo'lim o'chirilsa xonasi ham o'chadi (`ON DELETE CASCADE`).

### Xabar turlari
| Tur | Ko'rinishi | Kim yozadi |
|---|---|---|
| **Oddiy xabar** | oddiy pufakcha | hamma |
| **Savol** | sariq kartochka | hamma |
| **Fayl** | rasm to'ri yoki fayl kartochkasi (10 tagacha, 25 MB) | hamma |
| **Tasdiqlash so'rovi** | «Tasdiqlayman / Rad etaman» tugmalari va natijasi | hamma |
| **Muhim xabar** | qizil kartochka, xona tepasida **qadalib** turadi | admin va bo'lim boshlig'i |
| **Qaror** | binafsha kartochka | admin va bo'lim boshlig'i |

«Muhim» va «Qaror» — rasmiy xabarlar (birinchisi hammaning tepasida turadi, ikkinchisi qabul
qilingan qarorni yozib qo'yadi), shuning uchun ularni **mas'ul odam** yozadi — tizimning qolgan
qismidagi mantiq bilan bir xil (ogohlantirishni ham faqat admin beradi). **Umumiy chatda ularni
faqat admin** yozadi: u butun kompaniyaga tegishli va bo'lim boshlig'ining vakolatidan tashqarida.

> «Tasdiqlash so'rovi» bu ro'yxatda **yo'q** — ruxsat so'rash pastdan yuqoriga ham boradi:
> xodim boshlig'idan tasdiq so'ray olishi kerak. Javob bergan odam fikrini keyin
> o'zgartira oladi, shuning uchun javob yangi qator emas, mavjudi yangilanadi.

Chegara **serverda** — `canPostType` (`server/src/lib/chat.js`). Mijozdagi tugmalar
(`allowed_types`) faqat ko'rinish uchun.

### @belgilash
`@` yozilganda xona a'zolari ro'yxati chiqadi. Matnda **`@Ism Familiya`** bo'lib turadi,
kim belgilangani esa `chat_mentions` da **id bilan** yoziladi — xodim keyin ismini
o'zgartirsa ham belgilangani yo'qolmaydi.

Login (`username`) ataylab ishlatilmagan: xodim hamkasbining loginini umuman ko'rmaydi
(`briefUser`), shuning uchun belgilash **ism bo'yicha** ishlaydi.

**`@hamma`** — xonadagi barchani chaqiradi, uni faqat admin va bo'lim boshlig'i ishlatadi.
Faqat **shu xona a'zosini** belgilash mumkin: aks holda xodim o'zi ko'rmaydigan xona haqida
begonaga bildirishnoma yuborardi.

### Kim nimani qila oladi
- **Admin** — barcha xonalarni o'qiydi va yozadi (tizimning «admin — hammasi» qoidasi).
- **Bo'lim boshlig'i** — o'z xonasida «Muhim»/«Qaror» yozadi va **istalgan xabarni o'chira oladi**.
- **Xodim** — o'z xabarini tahrirlaydi va o'chiradi.

Xabar **yumshoq o'chiriladi**: o'rnida «Xabar o'chirildi» qoladi, shunda unga berilgan javoblar
zanjiri uzilmaydi. Biriktirilgan fayl esa diskdan haqiqatan olib tashlanadi.

### Bildirishnoma spam bo'lmasligi uchun
Oddiy chat xabarlari qo'ng'iroqcha ro'yxatida **xona bo'yicha yig'iladi** — xonaga tegishli
o'qilmagan yozuv bitta bo'ladi va yangi xabar kelganda o'sha yozuv yangilanadi
(«Media bo'limi — 5 ta o'qilmagan»). Aks holda faol chat bir kunda butun ro'yxatni ko'mib
tashlar va u yerdagi vazifa xabarlari ko'rinmay qolardi.

**Push esa har xabarda ketadi** (Telegram'dagiday), qurilmada ular `sw.js` dagi
`tag: chat-<roomId>` bilan bitta bildirishnomaga to'planadi. **@belgilash**, **Muhim**,
**Qaror** va **Tasdiqlash so'rovi** yig'ilmaydi — ular alohida ko'rinib turishi kerak.

> **Admin — istisno.** U barcha xonalarni **ko'radi**, lekin bildirishnoma faqat o'zi **a'zo**
> bo'lgan xonalardan (va @belgilanganida) keladi. Aks holda har bir bo'limning har bir xabari
> uning telefoniga tushardi va bildirishnomalar butunlay foydasiz bo'lib qolardi.

### Jonli yangilanish
WebSocket **ishlatilmagan** — loyihaning qolgan qismi ham polling'ga qurilgan va nginx
sozlamasi o'zgarishsiz qolishi kerak. Buning o'rniga ikki qatlam:

| Qatlam | Manzil | Oraliq | Nima uchun |
|---|---|---|---|
| Butun ilova | `/api/dashboard/sync` | 10 s | menyudagi belgi va xonalar ro'yxati |
| **Ochiq xona** | `/api/chat/rooms/:id/updates` | **3 s** | yangi va o'zgargan xabarlar |

`updates` faqat `id > after` **yoki** `updated_at > since` bo'lgan xabarlarni qaytaradi, ya'ni
arzon. Ikkinchi shart **shart**: usiz tahrirlangan xabar ochiq oynada eski matni bilan,
o'chirilgani esa o'rnida qotib qolardi. Vaqt kursori ataylab **bir soniya orqada** —
xuddi shu soniyada tahrirlangan xabar `>` shartidan o'tolmay yo'qolib qolmasin.

Sahifa fon rejimida (`document.hidden`) so'rov yubormaydi va ilovaga qaytilganda darhol
tekshiradi — `client/src/lib/live.jsx` dagi naqsh bilan bir xil.

### O'qilmaganlar
Qayergacha o'qilgani `chat_reads` da xona va xodim kesimida **bitta qator** bo'lib turadi
(`last_read_id`), soni esa `id > last_read_id` bilan sanaladi. Har bir xabar uchun alohida
«o'qildi» yozuvi kerak emas — aks holda jadval kunlik yuzlab qator bilan to'lardi.
Xonaga kirilganda «Yangi xabarlar» chizig'i aynan shu joyda chiziladi.

## Jonli yangilanish
`GET /api/dashboard/sync` — har bir bo'lim uchun yengil "o'zgarish belgisi" (`rev`) va menyu belgilari.
Belgilar ham ko'ruvchining huquqiga qarab chegaralanadi — boshliq bo'limi vazifalarini, xodim esa
faqat o'zinikini sanaydi.
Brauzer uni har 10 soniyada so'raydi (`client/src/lib/live.jsx`), fon rejimida so'rov yubormaydi,
ilovaga qaytilganda darhol tekshiradi. Belgi o'zgargandagina sahifa o'z ma'lumotini qayta yuklaydi —
shu sababli yangi vazifa, izoh, fayl yoki e'lon sahifani yangilamasdan chiqadi (`useLiveRefresh`).

## Ma'lumotlar bazasi (`vazifa`)
`users`, `departments`, **`user_departments`**, `tasks`, `task_files`, `task_comments`, `warnings`,
`announcements`, `announcement_reads`, `salary_entries`, **`notifications`**, **`push_subscriptions`**,
**`task_deadlines`**, **`expense_categories`**, **`expenses`**, **`task_alerts`**,
**`chat_rooms`**, **`chat_messages`**, **`chat_files`**, **`chat_mentions`**,
**`chat_reads`**, **`chat_approvals`**, **`partners`**, **`courier_entries`**, **`courier_items`**.

`expenses` va `expense_categories` — kompaniya chiqimlari (pastdagi bo'limga qarang).

`chat_*` — ichki yozishmalar (yuqoridagi «Chat» bo'limiga qarang). Xona A'ZOLARI ro'yxati
jadval sifatida **yo'q**: u `user_departments` dan hisoblanadi.

`task_alerts` — qaysi vazifa uchun qaysi muddat eslatmasi yuborilgani. `deadline` ustuni shu
yerda ataylab takrorlanadi: muddat ko'chirilsa qiymat mos kelmay qoladi va eslatma o'zi qayta
qurollanadi (pastdagi «Bildirishnomalar» bo'limiga qarang).

`courier_entries` / `courier_items` / `partners` — kuryer balansi (yuqoridagi «Kuryer balansi»
bo'limiga qarang). Balans ustuni **yo'q**: u shu jurnaldan hisoblanadi.

`departments.finance` — moliya bo'limi belgisi: a'zolari Chiqimlar bo'limini ko'radi va
barcha kuryerlarning hisobini yuritadi.

`departments.courier` — kuryer bo'limi belgisi: a'zolarida balans (hamyon) ochiladi.
Ikkala belgi bir bo'limda turmasligi kerak.

`departments.search_login` / `search_password_hash` — bo'limning **narx paneliga**
(`/search`) kirish hisobi. `search_login` bo'sh bo'lsa ruxsat yo'q. Login unique
indeksda: ikki bo'lim bir xil login ololmaydi. Yuqoridagi «Narx paneliga kirish»
bo'limiga qarang.

`notifications` — xodimga kelgan xabarlar; `push_subscriptions` — qurilma obunalari
(bir xodimda bir nechta qurilma bo'lishi mumkin). Ikkalasi ham `ON DELETE CASCADE`.

`users.dismissed_at` / `users.dismissed_period` — ishdan bo'shatilgan xodim (pastdagi bo'limga qarang).

`user_departments` — xodim ↔ bo'lim bog'lanishi (ko'pga-ko'p). Ilgari a'zolik `users.department_id`
ustunida edi va bitta bo'lim bilan cheklardi; `npm run setup` eski ustundagi ma'lumotni
avtomatik ko'chirib, ustunni olib tashlaydi.

> `npm run setup` yangi ustun/jadvallarni mavjud bazaga xavfsiz qo'shadi va kerak bo'lsa
> ustun turini kattalashtiradi (bir necha marta ishlatsa bo'ladi).

## Vaqt zonasi
Butun tizim **Toshkent (UTC+5)** vaqtida ishlaydi — server OS yoki MySQL qanday zonada
turishidan qat'i nazar:
- **MySQL sessiyasi** har ulanishda `SET time_zone = '+05:00'` bilan sozlanadi
  (`server/src/lib/db.js`). Busiz `NOW()` va `CURDATE()` server zonasida (ko'pincha UTC)
  ishlaydi va «bugungi vazifalar», «kechikkan», «bugun bajarildi» raqamlari 5 soatga siljiydi.
- **Node tarafda** sana kerak bo'lsa `server/src/lib/time.js` dagi `today()` / `now()` / `period()`
  ishlatiladi. `new Date().toISOString()` UTC sanasini beradi va yarim tundan keyin
  ogohlantirish/maosh yozuvini bir kun orqaga yozib yuboradi.
- **Brauzerda** sanalar hech qachon foydalanuvchi zonasida o'qilmaydi ham, ko'rsatilmaydi ham:
  `client/src/lib/utils.js` matnni Toshkent vaqti deb o'qib, yana Toshkent kalendarida chiqaradi.
  Shu sababli muddat xodim qayerda bo'lishidan qat'i nazar bir xil ko'rinadi.

Zonani almashtirish kerak bo'lsa — `.env` da `APP_TZ` va `DB_TZ`, hamda
`client/src/lib/utils.js` dagi `TZ_MINUTES`.

## Bildirishnomalar

Yangi vazifa va izohdan xodim darhol xabardor bo'ladi. Har bir xabar **ikki joyga** boradi:
`notifications` jadvaliga yozuv (sarlavhadagi qo'ng'iroqcha ro'yxati) va qurilmaga **Web Push**.
Shu sababli ruxsat berilmagan yoki brauzer yopiq bo'lsa ham xabar yo'qolmaydi — xodim uni
keyinroq qo'ng'iroqcha ostidan ko'radi.

| Hodisa | Kimga boradi |
|---|---|
| Yangi vazifa biriktirildi | mas'ul xodimga |
| Vazifa boshqa xodimga o'tkazildi | yangi mas'ulga |
| Vazifaga izoh yozildi | mas'ul, vazifani bergan va suhbatdagilarga |
| **Muddatga 1 soat qoldi** | mas'ul xodimga |
| **Muddat tugadi** | mas'ul xodimga **va** vazifani berganga |
| Chatga xabar | xona a'zolariga (xona bo'yicha yig'iladi) |
| Chatda @belgilash | belgilangan xodimga (alohida, yig'ilmaydi) |
| Chatda Muhim / Qaror / Tasdiqlash so'rovi | xona a'zolariga (alohida) |

**O'z amali uchun hech kimga xabar bormaydi** — shart bitta joyda, `notify()`
(`server/src/lib/push.js`) `actorId` ni taqqoslab tashlab yuboradi.

### Muddat eslatmasi
Muddat yaqinlashganda va o'tganda xodim xabar oladi — buni `server/src/lib/deadlines.js`
har **daqiqada** tekshiradi.

Har bir yuborilgan xabar `task_alerts` ga yoziladi va u yerda xabar **qaysi muddat uchun**
ketgani ham saqlanadi. Shu sababli bir xil muddat uchun xabar ikkinchi marta ketmaydi, muddat
**ko'chirilsa** esa yozuvdagi qiymat mos kelmay qoladi va eslatma **o'zi qayta qurollanadi** —
eski yozuvlarni tozalaydigan alohida kod kerak emas.

Ogohlantirish vaqti `.env` dagi **`DEADLINE_SOON_MINUTES`** bilan sozlanadi (default `60`).

> Muddati **3 soatdan ko'p** oldin o'tgan vazifalar uchun xabar yuborilmaydi. Busiz server bir
> necha kun o'chib qolganda yoki funksiya birinchi marta ishga tushganda allaqachon kechikkan
> o'nlab vazifa bo'yicha bir vaqtda push yog'ilardi — ular baribir ro'yxatda «kechikkan» bo'lib
> qizil turibdi. Shu sababli `npm run setup` mavjud kechikkan vazifalarni «xabar yuborilgan»
> deb belgilab qo'yadi.

Tekshiruv **bitta jarayonda** ishlaydi (pm2 `instances: 1, exec_mode: 'fork'`), shuning uchun
xabar ikki marta ketmaydi. Ilova bir necha nusxada ishga tushirilsa, bu yerga qulf kerak bo'ladi.

Push jo'natish so'rovni **kutib turmaydi**: bazaga yozuv tushgach javob qaytadi, qurilmalarga
jo'natish fonda ketadi (FCM sekin javob bersa vazifa qo'shish sekinlashmasin). Obuna eskirgan
bo'lsa (404/410) o'zi o'chiriladi.

VAPID kalitlari `.env` da — `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT`. Ular bo'lmasa
tizim xatoga tushmaydi: push yuborilmaydi, qo'ng'iroqcha ro'yxati esa ishlayveradi.
Yangi kalit kerak bo'lsa: `node -e "console.log(require('web-push').generateVAPIDKeys())"`.

> Kalit almashtirilsa barcha qurilmalar qaytadan obuna bo'lishi kerak —
> `push_subscriptions` jadvalini bo'shatib qo'ying.

### Ilova qilib o'rnatish (PWA)
Sayt bosh ekranga o'rnatiladi: `client/public/manifest.webmanifest` va `sw.js`.
Service worker ATAYLAB fayl keshlamaydi — uning yagona vazifasi push xabarini ko'rsatish
va bosilganda kerakli sahifani ochish (ilova ochiq bo'lsa yangi oyna ochilmaydi).
`sw.js` va manifest `Cache-Control: no-cache` bilan beriladi (`server/src/index.js`),
aks holda keshda qotib qolardi.

Ruxsat brauzer oynasi bilan **to'g'ridan-to'g'ri so'ralmaydi**: avval nima uchun kerakligi
tushuntiriladi va faqat tugma bosilgandan keyin so'raladi. Sabab — bir marta «Bloklash»
bosilsa brauzer boshqa hech qachon so'ramaydi. «Keyinroq» bosilsa taklif **7 kundan keyin**
qaytadi (`cm-push-hidden`, `cm-install-hidden` — brauzer xotirasida).

> **iPhone'da push faqat ilova bosh ekranga qo'shilgandan keyin ishlaydi** (Apple cheklovi).
> Shu sababli iOS'da avval o'rnatish ko'rsatmasi chiqadi, ruxsat esa undan keyin so'raladi.

Boshqarish: **Profil → Bildirishnomalar** (yoqish/o'chirish va sinov xabari) yoki
qo'ng'iroqcha ro'yxati ostidagi qator.

## Vazifa oqimi
`Yangi → Jarayonda → Tekshiruvda → Bajarildi` (kompyuterda kartani sudrab ko'chirish, telefonda tab orqali).

### O'ziga vazifa qo'shish
**Har bir xodim o'ziga vazifa qo'sha oladi** — o'z ishini rejalashtirish uchun. Kimga
biriktirish mumkinligi bitta joyda hal qilinadi — `canAssignTo` (`server/src/routes/tasks.js`):
admin — istalganiga, boshliq — bo'limi a'zosiga yoki o'ziga, **xodim — faqat o'ziga**.
Shu sababli `POST /api/tasks` da `leadOnly` yo'q: huquq eshikda emas, mas'ulni
tanlashda tekshiriladi.

> **Bunday vazifa yashirin emas.** Ko'rish chegarasi o'zgarmagan (`taskScope`,
> `server/src/lib/perm.js`), shuning uchun xodim o'ziga qo'ygan vazifani **bo'lim
> boshlig'i ham, admin ham** o'z ro'yxatida darhol ko'radi. Xodim bironta bo'limda
> bo'lmasa — tabiiyki, faqat admin ko'radi.

O'zi o'ziga qo'ygan vazifa **to'liq o'ziniki**: nomini, muddatini o'zgartiradi va
kerak bo'lsa o'chiradi. Shart ikki tomonlama — `creator_id` VA `assignee_id`
ikkalasi ham o'zi bo'lishi kerak (`controls`, `server/src/routes/tasks.js`).
Aks holda **boshliq bergan vazifani xodim tahrirlab yoki o'chirib yuborardi**;
unday vazifada u avvalgidek faqat holatni almashtiradi. Mas'ulni o'zgartirish esa
baribir yopiq — xodim vazifasini hamkasbiga o'tkaza olmaydi.

Ro'yxat **yaratilgan vaqt bo'yicha teskari** tartibda keladi (`created_at DESC`), shuning uchun
doskaning har bir ustunida — «Bajarildi» ichida ham — eng so'nggi vazifa tepada turadi.

## Muddat (deadline)
Muddat `<input type="datetime-local">` bilan emas, `DeadlinePicker` orqali tanlanadi
(`client/src/components/Deadline.jsx`): tez tanlash (bugun / ertaga / 3 kundan / bir hafta),
kalendar va soat. Boshlang'ich soat — xodimning **ish tugash vaqti** (`work_to`).

Kalendar hisobi `Date.UTC` bilan qilinadi — `new Date(y, m, d)` brauzer zonasiga qarab bir kun
surilib ketishi mumkin. Hafta **dushanbadan** boshlanadi.

### Muddat tarixi
Muddat har safar o'zgarganda `task_deadlines` jadvaliga bitta qator tushadi: kim, qachon,
qaysi sanadan qaysisiga. Uch holat farqlanadi — `old_deadline` NULL bo'lsa **belgilandi**,
`new_deadline` NULL bo'lsa **olib tashlandi**, ikkalasi to'lsa **ko'chirildi** (necha kunga
surilgani ham hisoblanadi). Tarix vazifa oynasida, muddat chiplarining ostida ko'rinadi.

Taqqoslash `dl()` (`server/src/routes/tasks.js`) orqali daqiqagacha kesib qilinadi: bazadan
`"2026-08-28 18:00:00"`, formadan `"2026-08-28T18:00"` keladi — normallashtirilmasa har
saqlashda «o'zgardi» deb hisoblanib, tarix bekorga to'lib ketardi. Shu sababli **faqat holat
almashtirilsa tarixga hech nima yozilmaydi**.

## Rasmlar
Avatar saqlashdan oldin siqiladi (`server/src/lib/image.js`): **512 px WebP, sifat 90**,
EXIF burchagi hisobga olinadi va kichraytirishdan keyin yengil `sharpen` qo'llanadi —
shuning uchun tiniqlik yo'qolmaydi. Amalda 1.9 MB'lik telefon rasmi ~70 KB bo'lib qoladi.
Fayl diskka asl holida umuman tushmaydi: `multer` uni xotirada ushlaydi.

**Vazifaga biriktirilgan fayllarga tegilmaydi** — ular ish natijasi va asl sifatida yuklab
olinishi kerak.

Mavjud avatarlarni bir yo'la siqish uchun:
```bash
npm run avatars            # nima o'zgarishini ko'rsatadi, fayllarga tegmaydi
npm run avatars -- --yes   # siqadi; asl fayllar uploads/avatars/_asl/ ga ko'chadi
```

## Nginx
- `/etc/nginx/sites-available/connectuz.uz` — `^~ /vazifa/` bloklari:
  `/vazifa/uploads/` diskdan, `/vazifa/api/` keshsiz, qolgani Node'ga proksi
  (`proxy_pass .../;` prefiksni kesib tashlaydi).
- `/etc/nginx/sites-available/vazifa.connectuz.uz` — subdomen uchun 301 redirect.
