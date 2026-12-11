/* ==========================================================================
   PORTFOLIO MAʼLUMOTLARI — saytdagi barcha matn emas, balki ishlar va havolalar shu yerda.
   Oʻzgartirgandan keyin:  cd /var/www/connectuz.uz/gwhat && npm run build

   Video qanday qoʻshiladi:
   • YouTube:   yt: "VIDEO_ID"          (youtube.com/watch?v=VIDEO_ID dagi qism)
   • Instagram: instagram: "https://www.instagram.com/reel/XXXX/"
                poster: "img/reels/nom.webp"   ← muqova rasmi (public/ papkasiga qoʻyiladi)
   • Oʻz fayli: video: "media/nom.mp4", poster: "media/nom.webp"   (public/media/ ga)
                video boʻlsa, u Instagram'dan ustun — sayt ichida toza ochiladi.

   Videosi ham, havolasi ham yoʻq element saytda koʻrinmaydi.
   ========================================================================== */

/* Bogʻlanish — boʻsh qoldirilganlari saytda chiqmaydi */
export const contact = {
  telegram: "ravshanvw", // @ belgisisiz
  instagram: "", // masalan: "timur.video"
  phone: "+998 90 666 66 90",
};

/* "Biz kimlar bilan ishlaganmiz" — logo: public/img/logos/<nom>.webp */
export const partners = [
  {
    group: "Yirik kontent-meykerlar va streamerlar",
    items: [
      { name: "Cardinal PUBG", logo: "cardinal", reach: "3M" },
      { name: "YAKUDZA", logo: "yakudza", reach: "2M" },
      { name: "Aslamboi PUBG", logo: "aslamboi", reach: "2M" },
      { name: "Ultra GAMING", logo: "ultra", reach: "1.6M" },
    ],
  },
  {
    group: "Ommaviy loyihalar va ijodkorlar",
    items: [
      { name: "Lapar Davron", logo: "lapar", reach: "1.2M" },
      { name: "Hasan Package", logo: "hasan", reach: "800K" },
      { name: "teoTIMUR", logo: "teotimur", reach: "600K" },
      { name: "Ballu PUBG", logo: "ballu", reach: "600K" },
      { name: "Devid PUBG", logo: "devid", reach: "300K" },
      { name: "POLKOVNIK PUBG", logo: "polkovnik", reach: "100K" },
    ],
  },
  {
    group: "Brendlar va kompaniyalar",
    items: [{ name: "Connect Mobile", logo: "connect", reach: "50K" }],
  },
];

/* 03 — YouTube uchun: 2 ta yoʻnalish × 3 ta video.
   Thumbnail: public/img/thumbs/<VIDEO_ID>.webp (boʻlmasa YouTube'dan olinadi) */
// Zaxira:
// { yt: "K8HbEQ3aOpY", channel: "Connect Mobile", logo: "connect",  title: "Bu ikkita $90lik telefonga PUBG Mobile oʻrnatsak?" },

export const youtube = [
  {
    title: "Syomka & Montaj & Motion Graphic",
    items: [
      { yt: "sQcFt4KY_aQ", channel: "Polkovnik PUBG", logo: "polkovnik", title: "Jizzaxda Aslamboidan eksklyuziv intervyu" },
      { yt: "aSawSm_L7M8", channel: "Polkovnik PUBG", logo: "polkovnik", title: "Eng boy va taniqli UPG kompyuter doʻkoni asoschisi — Shaxzod Kasimov" },
      { yt: "ARrptv8unUU", channel: "Connect Mobile", logo: "connect", title: "Ikkalasi ham 120 FPS ochadi, lekin? iPad Pro M1 va M5 + unboxing" },
    ],
  },
  {
    title: "Montaj & Motion Graphic",
    items: [
      { yt: "8otcU50klrc", channel: "Cardinal PUBG", logo: "cardinal", title: "CARDINAL vs FAYOZOV M24 TDM — PUBG MOBILE" },
      { yt: "x-XosYN48qM", channel: "Connect Mobile", logo: "connect", title: "Optimizatsiyaning oʻzi foydasi bormi? Fayl, programma, 120 FPS" },
      { yt: "-RQY0Uvn3nw", channel: "Cardinal PUBG", logo: "cardinal", title: "Bu qiz nega menga ishonmadi — PUBG MOBILE" },
    ],
  },
];

/* 04 — Instagram uchun: 2 ta yoʻnalish × 4 ta vertikal video.
   Har bir element: { channel, instagram: "https://www.instagram.com/reel/...", video: "media/x.mp4", poster: "img/x.webp" }
   poster boʻsh boʻlsa — kartada Instagram belgisi chiqadi, bosilganda reel sayt ichida ochiladi. */

export const instagram = [
  {
    title: "Syomka & Montaj & Motion Graphic",
    // Videolar: public/media/ig-smm-N.mp4, muqovalar: public/img/reels/ig-smm-N.webp
    // v — fayl almashtirilganda oshiriladi (Cloudflare eski faylni 30 kun keshlaydi)
    items: [1, 2, 3, 4].map((n) => ({ channel: "", video: `media/ig-smm-${n}.mp4?v=4`, poster: `img/reels/ig-smm-${n}.webp?v=4` })),
  },
  {
    title: "Montaj & Motion Graphic",
    items: [1, 2, 3, 4].map((n) => ({ channel: "", video: `media/ig-mmg-${n}.mp4?v=4`, poster: `img/reels/ig-mmg-${n}.webp?v=4` })),
  },
];

/* 06 — Bizning texnikalarimiz. Rasm: public/img/gear/<nom>.webp (oq fonli mahsulot rasmi)
   Yuqori qator: kamera + stabilizator (size: "lg" — katta karta), pastki qator: 4 ta karta.
   kit — rasm ustidagi kichik belgi. */
export const gear = [
  {
    type: "Kamera",
    brand: "Sony Cinema Line",
    name: "FX30",
    image: "img/gear/fx30.webp",
    size: "lg",
    desc: "Kinematografik rang va chuqurlik — reklama, intervyu va YouTube syomkalari uchun asosiy kamera.",
    specs: ["Super 35 sensor", "4K 120p", "10-bit 4:2:2", "S-Cinetone · S-Log3"],
  },
  {
    type: "Stabilizator",
    brand: "DJI Ronin",
    name: "RS 4",
    image: "img/gear/dji-rs4.webp",
    size: "lg",
    desc: "Harakatdagi syomkalarda silliq va titramaydigan kadr.",
    specs: ["3 kg gacha yuk", "12 soatgacha ishlash", "Vertikal syomka"],
  },
  {
    type: "Mikrofon",
    brand: "DJI",
    name: "DJI Mic",
    image: "img/gear/dji-mic.webp",
    kit: "2 TX + 1 RX + zaryad keysi",
    desc: "Ikki kishilik intervyu va podkastlarda toza, simsiz ovoz.",
    specs: ["250 m gacha masofa", "Ichki yozuv", "15 soatgacha ishlash"],
  },
  {
    type: "Yoritish",
    brand: "Godox",
    name: "SL60W",
    image: "img/gear/godox-sl60w.webp",
    desc: "Asosiy (key) yorugʻlik manbai.",
    specs: ["60 W", "5600 K", "CRI 95+", "Bowens"],
  },
  {
    type: "Yoritish",
    brand: "Bowens mount",
    name: "Parabolic SoftBox",
    image: "img/gear/parabolic-softbox.webp",
    desc: "Yuzga yumshoq va bir tekis tushadigan yorugʻlik.",
    specs: ["Chuqur parabolik shakl", "Diffuzor"],
  },
  {
    type: "Yoritish",
    brand: "Nanlite",
    name: "PavoTube II 30C",
    image: "img/gear/pavotube-30c.webp",
    kit: "1 KIT",
    desc: "Rangli fon, aksent va kreativ yorugʻlik.",
    specs: ["RGBWW", "2700–12000 K", "Ichki batareya"],
  },
];

/* Videooperatorlik (hozircha saytda ishlatilmaydi): 3 ta YouTube + 3 ta Instagram */
export const operator = {
  youtube: [
    { yt: "sQcFt4KY_aQ", channel: "Polkovnik PUBG", logo: "polkovnik", title: "Jizzaxda Aslamboidan eksklyuziv intervyu" },
    { yt: "aSawSm_L7M8", channel: "Polkovnik PUBG", logo: "polkovnik", title: "Eng boy va taniqli UPG kompyuter doʻkoni asoschisi — Shaxzod Kasimov" },
    { yt: "AffS7MkRijs", channel: "teoTIMUR", logo: "teotimur", title: "LAN turnir $1000 — aslida kim yutgandi?" },
  ],
  instagram: [
    { channel: "Connect aksesuar", instagram: "", video: "", poster: "" },
    { channel: "", instagram: "", video: "", poster: "" },
    { channel: "Namangan Life", instagram: "", video: "", poster: "" },
  ],
};

/* 05 — Grafik dizayn: YouTube prevyu (16:9) va Reels thumbnail (9:16).
   Rasm: public/img/covers/<nom>.webp. title — ixtiyoriy (kattalashtirilganda tagida chiqadi).
   Prevyu'da birinchi rasm katta boʻlib chiqadi — eng kuchli ishni birinchi qoʻying. */
export const design = [
  {
    title: "YouTube prevyu",
    kind: "h",
    items: [
      { image: "img/covers/prevyu-1.webp" },
      { image: "img/covers/prevyu-2.webp" },
      { image: "img/covers/prevyu-3.webp" },
    ],
  },
  {
    title: "Reels thumbnail",
    kind: "v",
    items: [
      { image: "img/covers/thumb-1.webp" },
      { image: "img/covers/thumb-2.webp" },
      { image: "img/covers/thumb-3.webp" },
      { image: "img/covers/thumb-4.webp" },
    ],
  },
];
