# Connect Mobile — biznes va `connect-store` bazasi bo'yicha bilim

Manba: backend (Foz1ljon/connect-backend, NestJS + Mongoose), admin panel (Foz1ljon/connect-admin, Vue)
va jonli bazani o'rganish (2026-10-16). Raqamlar (hujjat soni va h.k.) o'zgarib turadi — har doim vosita bilan tekshir.

## 1. Biznes
- **Connect Mobile** — original gadjet va aksessuarlar onlayn do'koni: mobil ilova (Android/iOS) + connectmobile.uz.
  Mahsulotlar: quvvatlagich, kabel, quloqchin, powerbank, g'ilof, kuller, smart soat va h.k.
- Mahsulotlar bir nechta **do'kon nuqtalaridan** (`locations`: Connect Mobile, Bravo Mobile, Malika A12, Mega Star, SP Phone…)
  olinadi — kuryer buyurtmani shu nuqtalardan yig'adi (`orders.collectedLocations`).
- Yetkazish: **Tezkor** (faqat Toshkent, kuryer, ~3.5 soat, 35 000 so'm), **UzPost** (butun O'zbekiston, 1–7 kun,
  tarif API bo'yicha), **BTS** (1–3 kun, punkt yoki uygacha). Punktdan olish: `pickupType=pickup`, uygacha: `home`.
- To'lov: **COD** (`cod`, "Borgandan keyin" — naqd, mahsulot olinganda) yoki **Click** (`click`, onlayn karta).
- Rollar: `user` (mijoz), `courier` (kuryer — buyurtmani telefon orqali tasdiqlaydi, yig'adi, pochtaga topshiradi),
  `admin`, `super_admin`. Mijoz statistikasida FAQAT `role: "user"` va `deletedAt: null`.
- Vaqt zonasi: **Asia/Tashkent (UTC+5)**. Bazadagi sanalar UTC. "Bugun", "1-oktyabr" — Toshkent kuni:
  `{"$date":"2026-10-01T00:00:00+05:00"}`. Kunlik guruhlash: `{"$dateToString":{"format":"%Y-%m-%d","date":"$createdAt","timezone":"Asia/Tashkent"}}`
  yoki `$dateTrunc` + `timezone: "Asia/Tashkent"`. Hafta dushanbadan boshlanadi (`startOfWeek: "monday"`).

## 2. Buyurtma hayot sikli (`orders`)
1. Mijoz checkout qiladi → `status: "collecting"`, `confirmationStatus: "pending"`.
   - Click tanlab hali to'lamagan bo'lsa (`paymentMethod:"click"` + `paymentStatus:"unpaid"`) — bu **"to'lov kutilmoqda"**:
     admin/kuryer ro'yxatiga TUSHMAYDI, 30 daqiqada to'lanmasa avtomatik bekor bo'ladi. Statistikada odatda chiqarib tashlanadi:
     `{"$nor":[{"paymentMethod":"click","paymentStatus":"unpaid"}]}`.
2. Kuryer mijozga qo'ng'iroq qiladi (CRM taxtasi): javob bo'lmasa `crmStage` = `callback1` → `callback2` → `callback3`
   (`crmAttempts`, `crmHistory[]`, `crmOwnerName`). Mijoz tasdiqlasa `confirmationStatus:"confirmed"`, `confirmedAt`, `confirmedBy`.
   Rad etsa → `status:"canceled"` (+ `cancelReason`), stok va promokod qaytariladi.
3. Kuryer nuqtalardan yig'adi, pochtaga topshiradi → `status:"in_transit"`, `handedOffAt`. BTS/UzPost jo'natma:
   `externalShipmentId`, `shipmentBarcode`, `shipmentStatusCode/Name`, `shipmentCost` (BIZ to'laydigan haqiqiy tashish narxi).
4. `deliveryStage` — mijozga ko'rinadigan nozik holat (status'ni o'zgartirmaydi): `accepted`, `in_transit`,
   `ready_for_pickup` (punktga yetdi, `readyForPickupAt`), `out_for_delivery`, `delivered`, `canceled`, `returned`, `failed`. Ko'p eski buyurtmada null.
5. Yakun: `status:"delivered"` yoki `"canceled"` (terminal — qaytib o'zgarmaydi).

Holat nomlari (admin panel): collecting="Yig'ilmoqda", in_transit="Yo'lda", delivered="Yetkazildi", canceled="Bekor qilindi".
To'lov holati: unpaid="To'lanmagan", paid="To'langan". Usul: cod="Borgandan keyin", click="Click".
Yetkazish: tezkor="Tezkor", uzpost="UzPost", bts="BTS".

### Buyurtma summalari (so'm)
- `totalAmount` — mahsulotlar summasi (chegirmali narxlar bilan), `deliveryFee` — mijoz to'laydigan yetkazish haqi
  (`deliveryFeeSource`: api/fallback/free), `discountAmount` — promokod chegirmasi, **`finalAmount`** = mijoz to'laydigan YAKUNIY summa.
- Buyurtmada mahsulotning sotilgan paytdagi narxi SAQLANMAYDI — faqat `products[]: {productId, count, colorLabel, modelLabel}`.
  Mahsulot bo'yicha tushum kerak bo'lsa: joriy narx × dona (TAXMINIY — buni aytib o't) yoki buyurtma `totalAmount`'ini taqsimlash.
- `promoCode` (matn) / `promoCodeId` → promocodes. `recipientName/Phone` — boshqa odam nomiga bo'lsa.

## 3. RASMIY KO'RSATKICHLAR (admin panel bilan bir xil bo'lishi SHART)
| Ko'rsatkich | Ta'rif (backend kodi) |
|---|---|
| Dashboard "Tushum" | `status:"delivered"` buyurtmalarning `finalAmount` yig'indisi, davr `createdAt` bo'yicha. Naqd/onlayn kesimi — `paymentMethod`. |
| Dashboard buyurtmalar soni | barcha buyurtmalar (`createdAt` bo'yicha), holat kesimida |
| Foyda hisobi (Sozlamalar → Moliya) | `finance_summary` vositasi — AYNAN backend formulasi: davrda yaratilgan, bekor qilinmagan, to'lov kutilmayotgan buyurtmalar. Tushum = Σ finalAmount. Xarajat = COGS (variant `costPrice` × dona) + logistika (`shipmentCost`, bo'lmasa sozlamadagi zaxira) + komissiya (Click % — faqat onlayn; UzPost/BTS e-com % — faqat COD) + soliq % (tushumdan) + qadoqlash (buyurtma × narx). Foyda = tushum − xarajat. |
| To'lovlar bo'limi "To'langan summa" | `payments` da `state:"paid"`, bekor qilingan buyurtmalarnikisiz. `provider`: `click` (onlayn) yoki `cash` (naqd — yozuv buyurtma YETKAZILGANDA yaratiladi). |
| Kam qolgan mahsulot | variantlar qoldig'i yig'indisi 1…10 (`LOW_STOCK_MAX = 10`) |
| Tugagan mahsulot | variantlar qoldig'i yig'indisi = 0 |
| Faol mahsulot | `status: true` |
| Foydalanuvchilar | `deletedAt: null` (soft-delete qilinganlar sanalmaydi) |
| Top sotilgan (dashboard) | `delivered` buyurtmalar bo'yicha `products.count` yig'indisi |

Agar so'rovchi boshqa ta'rif nazarda tutsa (masalan "tushum" = bekor qilinmaganlarning hammasi) — qaysi ta'rifni ishlatganingni ANIQ ayt.
Sozlama stavkalari: `app_settings` (`finance.*`, `delivery.pricing.*`), tarixi: `setting_history` (`key, value, previous, effectiveFrom`).

## 4. Kolleksiyalar (asosiylari)
### products — mahsulotlar
- `title`, `description` (⚠️ AFZALLIKLAR ro'yxati, qator boshida emoji), `about` (uzun tavsif), `discount` (FOIZ 0–100; >100 bo'lsa so'mda),
  `category` → categories, `brand` → brands (null bo'lishi mumkin), `location` → locations, `images[]`, `colorImages[]`,
  `status` (true=sotuvda), `isOriginal`, `rating_average`, `rating_count` (comments'dan avtomatik hisoblanmaydi — alohida maydon),
  `searchKeywords[]`, `generatedBy`, `splitByColor`, `vatPercent`, `createdAt` (⚠️ ba'zan STRING — sana filtrida `$toDate` kerak bo'lishi mumkin).
- **`variants[]`** — narx va qoldiq SHU YERDA: `{colorLabel, modelLabel, price, stock, costPrice}`. Variantda `_id` yo'q.
  Narx = `{"$min":"$variants.price"}`, qoldiq = `{"$sum":"$variants.stock"}`, chegirmali narx = `round(price*(1-discount/100))`.
  `costPrice` — tannarx; ⚠️ ba'zan dollarda kiritilgan (masalan 11.7) yoki null.
- `workflowStage` — kartochka tayyorlash: base → info → design → approval → ready (Dizayn jarayoni Kanban).
### categories — `name`, `parent` (null = ildiz; ierarxiya bor), `sortOrder`, `isActive`, `photo`. products.category bitta (ko'pincha ichki) kategoriyaga ishora qiladi — ildiz bo'yicha guruhlash uchun parent'ga $lookup.
### brands — nom **`title`** maydonida (name EMAS).
### locations — do'kon nuqtalari: `name`, `address`, `carrier`, `lat/long`, `isActive`.
### users — `firstName`, `lastName`, `phoneNumber` ("+998..."), `role`, `isVerified`, `age`, `gender`, `telegramId`,
  `devices[]: {platform: android|web|ios, lastUsedAt, appBuild}`, `deletedAt`/`purgeAt` (soft-delete, 30 kun), `createdAt`.
### carts — har foydalanuvchiga 1 ta: `userId`, `items[]: {productId, count, colorLabel, modelLabel, addedAt}` (joriy holat, tarix emas).
### favourites — har foydalanuvchiga 1 ta: `userId`, `products[]` (ObjectId).
### product_views — har (user, product) juftligiga 1 hujjat: `viewCount`, `totalDurationMs`, `lastViewedAt`, `createdAt` (birinchi ko'rish).
  Ko'rishlar = Σ viewCount; noyob tomoshabin = hujjatlar soni.
### payments — `orderId`, `userId`, `provider` (click|cash), `state` (pending|paid|canceled), `amount`, `providerTransId`, `performTime` (ms).
### promocodes — `code`, `discountType` (FIXED so'm | PERCENT), `discountValue`, `minOrderAmount`, `maxDiscountAmount`,
  `usageLimit`, `expiryDate`, `isActive`, `usedBy[]`, `savedBy[]` (users). Haqiqiy foydalanish — orders.promoCode bo'yicha.
### comments — sharhlar. ⚠️ `product_id` va `user_id` **STRING** (ObjectId emas!). `rating` 1–5, `is_verified`: checked|wait, `reply`.
### notifications — `title`, `body`, `type`, `recipientIds[]`, `readBy[]`, `data.event` (new_order, order_handed_off, …). data.*Id — STRING.
### audit_logs — admin/kuryer harakatlari: `user_id` (STRING), `user_role`, `action`, `entity_type`, `entity_id` (STRING), `old_values`, `new_values`, `path`.
### sms_logs — OTP SMS: `phone` ("998..." — + belgisiz), `type` (login_otp|reset_otp), `status` (sent|failed), `provider` (eskiz).
### supportmessages — qo'llab-quvvatlash chati: `userId`, `sender` (user|operator), `text`, `operatorName`, `readByUser`. supportthreadstates — yopilgan suhbatlar (`closedAt`, `closedByName`).
### ai_conversations / ai_messages — ilovadagi AI yordamchi suhbatlari: `role`, `text`, `products[]`, `handoff` (operatorga yo'naltirildi),
  `failed`, `toolsUsed[]`, `model`, `promptTokens`, `completionTokens`, `costUsd`, `latencyMs`.
### weekly_deals / weekly_deal_votes — "Hafta tanlovi": nomzod mahsulotlar, ovozlar (`candidates[].votes`, `totalVotes`), chegirma foizi.
### featuredproducts (bosh sahifa tanlovi), sliders, banners (`targetModel`: "Category"/"Brands"), app_settings (kalit-qiymat).
### Bo'sh/ishlatilmaydigan: feedbacks, contests, contest_participants, sessions, ai_knowledge, ai_staff_messages, production/materials/norms/… (boshqa loyiha qoldig'i).

## 5. Tip tuzoqlari (eng ko'p xato)
- ObjectId: orders.userId, orders.products[].productId, carts/favourites/product_views/payments/supportmessages.userId, products.category/brand/location.
- **STRING**: comments.product_id, comments.user_id, audit_logs.user_id/entity_id/target_user_id, notifications.data.*Id.
  To'g'ri: `{"product_id": "6a6e…"}`; $lookup qilsang: `{"$toString":"$_id"}` yoki `{"$toObjectId":"$product_id"}`.
- `orders.userId` ba'zan o'chirilgan foydalanuvchiga ishora qiladi → $lookup bo'sh bo'lishi mumkin (`preserveNullAndEmptyArrays`).
- Summalar int/double aralash; `app_settings.value` boolean yoki son.
- sms_logs.phone "+"siz, users.phoneNumber "+" bilan.

## 6. Kuzatuv API (BTS/UzPost) — jonli tekshiruv
- Manba: `gateway.connectmobile.uz/api/tracking` (backend `tracking` moduli, IP oq ro'yxati bilan himoyalangan, faqat o'qiydi).
  OperatorCRM ("Pochtalar" bo'limi) ham shuni ishlatadi. `?live=true` → backend tashuvchiga haqiqiy so'rov yuboradi, natija bazaga YOZILMAYDI.
- Bazadagi holatni fon poller / BTS webhook yangilaydi, u orqada qolishi mumkin — shuning uchun API'dagi holat bazadan farq qilishi tabiiy.
- Holatlar (`state`): not_created (jo'natma ochilmagan), created (yaratildi), in_transit (yo'lda), delivered, canceled, failed, returned, unknown.
- BTS kodlari: 100 Jo'natuvchida, 300 Jo'natish ofisida, 600 Qopga joylandi, 700 Tashishda, 800 Yetkazish ofisida (punktda),
  1100 Kuryer yetkazmoqda, 1200+ yakuniy (1200 yetkazildi, 1300 bekor). UzPost: matnli status (`ready_for_issue` = olishga tayyor,
  `issued_to_recipient` = mijozga topshirildi, `returned_to_origin` = qaytarildi va h.k.).
- Gateway bir vaqtdagi jonli so'rovlarni cheklaydi — vositalar 2 tadan yuboradi; bitta so'rov ~0.3–0.7 s.

## 7. Foydali pipeline'lar
- Kunlik buyurtma/GMV: `[{"$match":{createdAt:{$gte:..}, status:{$ne:"canceled"}}}, {"$group":{"_id":{"$dateToString":{"format":"%Y-%m-%d","date":"$createdAt","timezone":"Asia/Tashkent"}},"n":{"$sum":1},"gmv":{"$sum":"$finalAmount"}}}, {"$sort":{"_id":1}}]`
- Sotilgan mahsulotlar + nomi: `$unwind:"$products"` → `$group` productId bo'yicha `$sum:"$products.count"` → `$lookup` products (`pipeline:[{$project:{title:1,variants:1,category:1,brand:1}}]`).
- Kategoriya bo'yicha sotuv: yuqoridagi + `$lookup` categories (+ kerak bo'lsa parent).
- Konversiya (ichki): product_views → carts → orders: ko'rgan userlar, savatga qo'shgan, buyurtma bergan (noyob userId'lar).
- Kogorta / qaytgan mijoz: userId bo'yicha birinchi buyurtma oyi (`$min: createdAt`) va keyingi buyurtmalar.
- Bekor qilish tahlili: `status:"canceled"` → `cancelReason`, `confirmationStatus` (pending'da bekor = mijoz telefonga javob bermagan/voz kechgan), `deliveryType`, `paymentMethod`.
- Kuryer samaradorligi: `courierId`/`confirmedBy` → users; tasdiqlash vaqti = `confirmedAt − createdAt`; topshirish = `handedOffAt − confirmedAt`.
- Yetkazish tezligi: `readyForPickupAt − handedOffAt`, delivered buyurtmalarda `updatedAt` taxminiy yakun vaqti.
