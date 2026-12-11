# Instagram va Meta reklama — bilim (connectmobile_uz)

Manba: Meta Graph API v23 (jonli o'rganildi 2026-10-17). Raqamlar o'zgaradi — har doim vosita bilan ol.

## 1. Akkauntlar (DOIRA — faqat shular)
- **Instagram**: `@connectmobile_uz` — "Connect aksesuar | Gaming devicelar", IG_ID `17841480539480861`, biznes akkaunt.
  Bio: gaming aksessuarlar (naushnik, perexodnik, kuller…), O'zbekiston bo'ylab yetkazish, buyurtma: 93 303 36 36.
  Bio havolasi: `connectmobile.uz/app?r=instagram` (ilovaga yo'naltiradi).
- **Facebook sahifa**: "ConnectAksessuar", PAGE_ID `1269184996270914` (IG shu sahifaga ulangan).
- **Reklama kabineti**: "Connect", AD_ID `act_1475148607409980`, valyuta **USD**, vaqt zonasi Asia/Tashkent.
  Kampaniyalar Pixel bilan sotuvga (OUTCOME_SALES) yo'naltirilgan — actions'da `initiate_checkout`, `complete_registration`,
  `offsite_conversion.fb_pixel_*`, `link_click`, `landing_page_view` uchraydi.
- Token boshqa biznes akkauntlarini ham ko'radi, lekin vositalar ularga RUXSAT BERMAYDI. Boshqa akkaunt so'ralsa — faqat
  `ig_competitor` (ommaviy ma'lumot) mumkin.

## 2. Akkaunt ko'rsatkichlari (`ig_overview`)
| Metrika | Ma'nosi |
|---|---|
| reach | Kontentni kamida bir marta ko'rgan NOYOB akkauntlar (reklama ham kiradi) |
| views | Ko'rishlar soni (reels/post/story ko'rsatilishi) — eski "impressions" o'rnida |
| accounts_engaged | O'zaro ta'sir qilgan noyob akkauntlar |
| total_interactions | like + comment + share + save + reply (jami) |
| follows_and_unfollows | obuna / obunadan chiqish |
| profile_links_taps | bio havolasi, qo'ng'iroq, manzil tugmalari bosilishi |
| follower_count (kunlik) | o'sha kuni yangi obuna bo'lganlar — faqat oxirgi 30 kun |
- Insights so'rovi oralig'i ≤ 30 kun (vosita o'zi bo'laklaydi; noyob ko'rsatkichlar bo'laklar yig'indisi bo'lsa — taxminiy).
- Kunlik qiymatlar Tinch okeani vaqti bo'yicha kun chegarasida keladi (Toshkentdan ~12 soat farq) — kunlik tahlilda buni eslat.
- Reach obunachilardan ko'p marta katta bo'lsa — asosan reklama hisobidan (ads_insights bilan solishtir).

## 3. Post / Reels ko'rsatkichlari (`ig_media`)
- REELS: reach, views, likes, comments, saved, shares, total_interactions, ig_reels_avg_watch_time (ms), ig_reels_video_view_total_time (ms).
- FEED (rasm/karusel): + profile_visits, follows (postdan obuna bo'lganlar).
- STORY: faqat 24 soat ichida mavjud (keyin API bermaydi): reach, views, replies, navigation, shares.
- **ER (reach bo'yicha)** = total_interactions / reach × 100. Kichik akkauntlar uchun mo'ljal: <1% sust, 1–3% o'rtacha, 3–6% yaxshi, >6% juda yaxshi (taxminiy).
- Save va share — algoritm uchun eng "qimmat" signal; o'rtacha ko'rish vaqti reels davomiyligiga nisbatan baholanadi.
- Reklama qilingan (boost) post reach'i organikdan farq qiladi — ER'ni solishtirishda buni hisobga ol.

## 4. Auditoriya (`ig_audience`)
- follower_demographics — obunachilar; engaged_audience_demographics — o'zaro ta'sir qilganlar; reached_audience_demographics — ko'rganlar.
- breakdown: age, gender (M/F/U — U = aniqlanmagan), city, country. timeframe: this_week / this_month.
- 100 dan kam akkauntli kesimlar berilmaydi.

## 5. Reklama (`ads_insights`, Connect kabineti)
- spend (USD), impressions, reach, frequency, clicks, inline_link_clicks, ctr (%), cpc (USD), cpm (USD), actions[], cost_per_action_type[].
- level: account / campaign / adset / ad; breakdowns: `age,gender`, `publisher_platform,platform_position`, `region`; time_increment=1 — kunlik.
- **ROAS / CAC** ni hisoblash uchun reklama sarfini (USD) ilova buyurtmalari (orders, so'm) bilan solishtir. Kurs bazada yo'q —
  foydalanuvchidan so'ra yoki taxminiy kursni aniq belgilab ishlat (bilim xotirasida bo'lsa — o'shani).
- Pixel konversiyalari (initiate_checkout va h.k.) — sayt/ilova hodisalari, haqiqiy buyurtma emas; haqiqiy sotuv — `orders`.

## 6. Ilova (connect-store) bilan bog'lash
- Marketing samarasini ilova ma'lumoti bilan tasdiqla: yangi ro'yxatdan o'tganlar (`users.createdAt`), buyurtmalar (`orders`),
  promokod ishlatilishi (`orders.promoCode`), mahsulot ko'rishlari (`product_views`), hafta tanlovi (`weekly_deals`).
- Postdagi mahsulot (caption) ↔ `products.title` bo'yicha qidirib, post chiqqan kundan keyingi ko'rish/sotuv o'zgarishini ko'rsatish mumkin.
- Buyurtmada manba (Instagram/reklama) maydoni YO'Q — atributsiya faqat vaqt bo'yicha korrelyatsiya (buni ochiq ayt).

## 7. YouTube (kanal egasining OAuth ruxsati bilan)
- Ulanish: sahifadagi "▶ YouTube" tugmasi → kanal egasi Google orqali ruxsat beradi (faqat o'qish). Ulanmagan bo'lsa vosita xato
  qaytaradi — foydalanuvchiga tugmani bosishni ayt.
- `yt_overview` — kanal + davr ko'rsatkichlari, `yt_videos` — TOP videolar, `yt_report` — erkin Analytics so'rovi, `yt_data` — Data API.
- Asosiy metrikalar: views, estimatedMinutesWatched (daqiqa), averageViewDuration (soniya), averageViewPercentage (%),
  subscribersGained/Lost, likes, comments, shares. Retention: audienceWatchRatio (elapsedVideoTimeRatio bo'yicha, bitta video).
- Trafik manbalari (`insightTrafficSourceType`): YT_SEARCH (qidiruv), SUGGESTED (tavsiya), BROWSE (bosh sahifa), SHORTS,
  EXT_URL (tashqi sayt/ijtimoiy tarmoq), PLAYLIST, CHANNEL, NOTIFICATION, SUBSCRIBER, ADVERTISING.
- `creatorContentType`: shorts | videoOnDemand | liveStream — Shorts va uzun videoni ALBATTA alohida tahlil qil (ko'rsatkichlari boshqacha).
- Analytics 2–3 kun kechikadi: "bugun/kecha" so'ralsa — buni ayt (Data API'dagi lifetime statistikasi esa jonli).
- Data API kvotasi kuniga 10 000 birlik; `search` = 100 birlik — kam ishlat. Analytics kvotasi alohida va katta.
- Instagram bilan solishtirganda: IG views ≈ ko'rsatilishlar, YouTube views — haqiqiy ko'rishlar; ta'riflar farqini ayt.
