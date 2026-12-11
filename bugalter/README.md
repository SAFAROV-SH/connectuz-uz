# Connect Mobile — Buxgalteriya (TZ v1.0)

Buyurtma bazasi (MongoDB), kuryer tizimi, pochta API ma'lumotlari va buxgalteriya
kiritmalarini **bitta moliyaviy jurnalga** bog'laydigan panel.
TZ: `docs/Connect_Mobile_Buxgalteriya_Texnik_Topshiriq.pdf`.

- Manzil: **https://connectuz.uz/bugalter/**
- Ichki port: `127.0.0.1:3700`, pm2 nomi: **Bugalter**
- Stack: Node.js + Express, MySQL 8 (`bugalter` bazasi), MongoDB (faqat o'qish), React + Vite + Tailwind

## Kirish — vazifa orqali avtomatik

Vazifa'dagi **«Buxgalteriya»** menyusi bosilganda (`/vazifa/buxgalteriya`):

1. vazifa `POST /api/portal/bugalter-ticket` — 60 soniyalik, **bir martalik** chipta (JWT, `BUGALTER_SSO_SECRET`);
2. brauzer `/bugalter/sso#t=…` ga o'tadi (chipta `#` da — serverga va jurnalga tushmaydi);
3. panel chiptani tekshiradi, `jti` ni `sso_used` ga yozadi (qayta ishlatib bo'lmaydi) va HttpOnly cookie seansini ochadi.

Zaxira yo'l: `/bugalter/login` — vazifa login/paroli bilan.

Huquq **har so'rovda** vazifa bazasidan qayta o'qiladi (`server/src/lib/auth.js`):

| Rol | Kim | Nima qila oladi |
|---|---|---|
| asoschi | vazifa admini | hammasi + sozlamalar, davrni yopish/ochish, qo'lda tuzatish |
| buxgalter | `departments.finance = 1` bo'lim a'zosi (Buxgalteriya) | ko'rish va kiritish (balans, xarajat, maosh, hamkor, pul) |
| rahbar | jamoa bo'limiga bog'langan vazifa bo'limining boshlig'i | faqat «Bo'limlar kesimi» — o'z bo'limi |

Bloklangan / ishdan bo'shatilgan / bo'limdan chiqarilgan xodim eski cookie bilan ham o'tolmaydi.

`SSO_SECRET` (bu yerda) = `BUGALTER_SSO_SECRET` (vazifa/.env). O'zgartirilsa ikkala ilova restart qilinadi.

## Ma'lumot manbalari

| Manba | Qayerda | Qanday |
|---|---|---|
| Buyurtma, mahsulotlar, to'lovlar (Click / naqd), API dostavka narxi | Mongo `connect-store` (`orders`, `payments`, `products`, `notifications`, `audit_logs`) | **faqat o'qish** — drayver yozuv metodlari qulflangan (`lib/mongo.js`) |
| Kuryer hamyoni, chiqimlar, maosh, hamkorlar | vazifa MySQL (`courier_entries`, `expenses`, `salary_entries`, `partners`) | o'qiladi va **bitta tranzaksiyada** yoziladi |
| Jurnal, hisoblar, sozlamalar, bog'lanishlar | `bugalter` MySQL | o'zi |

Mongo bazasining to'liq tavsifi: `/var/www/connectuz.uz/search/db.txt`.

Muhim faktlar (jonli bazada tekshirilgan):
- `finalAmount = totalAmount − discountAmount + deliveryFee` (419/419). P = total − discount, D = deliveryFee.
- Yetkazilgan COD buyurtmada do'kon `payments` ga `provider: 'cash'` yozadi: pochtada — **EKOM**, tezkorda — **kuryer naqdi**.
- Mongo'da «topshirilgan sana» maydoni yo'q — `notifications` (order_status_changed → delivered), `audit_logs`, naqd to'lov vaqti, oxirida `updatedAt` dan olinadi va **birinchi ko'rilganda saqlanadi**.
- Katalog `variants.costPrice` ko'pincha dollarda (11.7) — 1 000 so'mdan kichigi tannarx deb olinmaydi.

## Yagona jurnal (ikki tomonlama yozuv)

`ledger_entries` + `ledger_lines`: har yozuv qatorlari yig'indisi **0** (musbat — debet, manfiy — kredit).
Hisoblar rejasi — `server/src/lib/chart.js`:

| Kod | Ma'nosi |
|---|---|
| `cash:{id}` | bank / kassa / biznes karta (`accounts`) |
| `courier:{userId}:naqd\|karta` | kuryer hamyoni (vazifa bilan teng) |
| `ar:customer`, `ar:click`, `ar:uzpost`, `ar:bts` | mijozdan / provayderdan olinadigan |
| `clearing:courier:{userId}` | do'kon «kuryer oldi» degan, lekin hamyonga yozilmagan tezkor pul |
| `inventory`, `inventory:packaging` | tovar va qadoq qoldig'i |
| `ap:partner:{id}`, `ap:carrier:{p}`, `ap:salary:{userId}`, `ap:other`, `tax:payable`, `loan` | qarzlar |
| `equity:owner`, `equity:opening` | kapital |
| `rev:sales`, `rev:delivery`, `rev:other` | daromad |
| `exp:cogs`, `exp:delivery:{p}`, `exp:commission:{p}`, `exp:packaging`, `exp:tax`, `exp:salary`, `exp:cat:{id}`, `exp:courier_other`, `exp:other` | xarajat |

Invariantlar (TZ 7):
- pul — butun so'm; stavkalar bazis punktda (2% = 200);
- yozuv **o'chirilmaydi**: tuzatish — teskari yozuv (`reversal_of`) + sabab;
- `source_system + source_id + event_type + version` UNIQUE — takroriy kirim yo'q;
- manbadan kelgan hodisa «kerakli holat» sifatida quriladi (`lib/postings.js`), `lib/ledger.js → applyDesired` hash bilan solishtiradi: o'zgarmagan — hech narsa, o'zgargan — eski versiya teskari yozuv bilan yopiladi va yangisi yoziladi (API qayta yuborilsa takror yo'q; kech kelgan narx natijani yangilaydi);
- **yopilgan davrga** avtomatik o'zgarish yozilmaydi — «Tekshirish kerak» ga `yopiq_davr` bo'lib tushadi.

### Hodisalar → yozuv (`lib/postings.js`)

| Hodisa | Yozuv |
|---|---|
| Buyurtma topshirildi (`sale`) | Dr mijoz P+D / Cr savdo P, dostavka D; Dr tannarx T / Cr tovar; Dr qadoq Q; (soliq — baza tanlansa) |
| API dostavka narxi (`shipment`) | Dr dostavka xarajati A / Cr pochtaga qarz. A null — yozuv YO'Q |
| To'lov (`payment`) | Click → Click'dan olinadigan, 2%; naqd+pochta → EKOM olinadigan, 2%/3%; naqd+tezkor → kuryer yig'gan (`clearing`) |
| Kuryer: berildi / qaytardi | kompaniya hisobi ↔ kuryer hamyoni (foyda va jami pul o'zgarmaydi) |
| Kuryer: tushum | kuryer hamyoni / `clearing` |
| Kuryer: xarajat | hamkorga → tovar (ombor); boshqa → `exp:courier_other` |
| Chiqim | xarajat (hisob davri, bo'lim) / to'langani — hisob, qolgani — qarz |
| Oylik hisoblandi (`accrual`) | oy oxirida: ish haqi xarajati / xodimga qarz (oylik + bonus − jarima) |
| Avans / to'lov | xodimga qarz / hisob (xarajat emas — ikki marta sanalmaydi) |
| Provayderdan bankka (`settlement`) | bank + ushlanmalar / provayderdan olinadigan (savdo qayta yozilmaydi) |

Vazifa'da kiritilgan, kompaniya hisobi ko'rsatilmagan yozuvlar `suspense` ga tushadi
(«Tekshirish kerak → Hisob ko'rsatilmagan»): hisobni biriktiring yoki **Sozlamalar → Sukut hisoblar**.

## Sinxronlash

`lib/sync.js` — har `SYNC_INTERVAL_SEC` (180 s) da va «Yangilash» tugmasida:
Mongo → `src_orders / src_order_items / src_payments` → kuryer bog'lanishi → barcha hodisalar jurnalga → «Tekshirish kerak».
Bir vaqtda bitta jarayon (`GET_LOCK('bugalter_sync')`). Qo'lda: `npm run sync`.

Tannarx snapshoti (`order_costs`) buyurtma birinchi ko'rilganda yoziladi (katalogdan — **taxminiy**),
keyin katalog o'zgarsa ham o'zgarmaydi. Buyurtma oynasida haqiqiy xarid narxi kiritiladi yoki
katalog narxi tasdiqlanadi. Taxminiy yoki yo'q tannarx bor ekan, davr natijasi **vaqtinchalik**.

## Sahifalar

Dashboard · Buyurtmalar · Kuryerlar · Pochta va yetkazish · Hamkorlar · Xodimlar · Xarajatlar ·
Ombor · Pul hisoblari · Bo'limlar kesimi · Hisobot va jurnal · Tekshirish kerak · Sozlamalar.
Har bir yakuniy raqam bosilganda tarkibi (`/api/drill`) ochiladi; jurnal qatoridan manba va tuzatish tarixi.

**Kuryerlar** sahifasida xarid kiritish paneli YO'Q (TZ 6) — kuryer uni vazifa'dagi «Balansim»da yuritadi.
Bu yerdan berilgan balans `vazifa.courier_entries` ga yoziladi va kuryerga push-bildirishnoma ketadi
(`POST /vazifa/api/portal/notify`, `x-portal-secret`).

## AI yordamchi

O'ng pastdagi «AI yordamchi» (faqat asoschi va buxgalter). Server: `server/src/routes/ai.js` → OpenRouter
(`OPENROUTER_API_KEY`, `AI_MODEL` — `.env`; sukut `anthropic/claude-opus-5.5`).
Modelning yagona vositasi `api_get` — panelning o'z GET endpointlarini **so'ragan foydalanuvchi seansi bilan**
chaqiradi (oq ro'yxat, faqat o'qish). Shuning uchun javobdagi raqamlar ekrandagining aynan o'zi; hech narsa o'zgartirilmaydi.
Har savol `audit` jadvaliga (`ai.chat`, token va narx bilan) yoziladi; chegara — foydalanuvchiga 10 daqiqada 40 savol.

## Buyruqlar

```bash
./deploy.sh            # setup + client build + pm2 restart
npm run setup          # jadvallar (mavjudiga tegmaydi)
npm run sync           # bir martalik sinxron
npm test               # TZ 9 qabul sinovlari (21 ta). Jurnal testlari jonli bazada
                       # tranzaksiya ichida ishlaydi va ROLLBACK qilinadi — iz qolmaydi
pm2 logs Bugalter
```

## Ishga tushirishdan oldin tasdiqlanadi (TZ)

Sozlamalar sahifasida, asoschi tomonidan:
- komissiya bazalari (sukut: Click 2%, UzPost EKOM 2%, BTS EKOM 3%);
- **Aloqabank 1%** qaysi operatsiyaga — sukut: hech biriga;
- **soliq bazasi** — sukut: hisoblanmaydi;
- API narxida komissiya bormi — sukut: yo'q;
- bepul dostavka chegarasi chegirmadan oldinmi/keyinmi — sukut: oldin;
- tezkor yetkazishning haqiqiy xarajati — sukut 0 (kuryer xarajati ish haqida);
- pul hisoblarining **boshlang'ich qoldig'i** (Pul hisoblari → hisob → tahrirlash).

Uzum Nasiya — keyingi bosqich.

## Nginx

`/etc/nginx/sites-available/connectuz.uz` — `^~ /bugalter/api/` (keshsiz) va `^~ /bugalter/` bloklari.
Papka sayt ildizida turgani uchun butun prefiks Node'ga yo'naltirilgan: manba kodi, `.env` va hujjatlar
diskdan to'g'ridan-to'g'ri berilmaydi.
