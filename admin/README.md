# Connect Marketplace — Admin panel v2.0

PHP loyihaning Node.js (Express) + React (Vite) ga to'liq ko'chirilgan versiyasi.

## Tuzilma

```
server/          Express API      → 127.0.0.1:3200 (pm2: ConnectAdmin)
client/          React manbasi    → Vite, base = /admin/
dist/            Yig'ilgan frontend (Express shu papkani tarqatadi)
uploads/         Rasmlar — eski PHP davri (accessories/, devices/, logo/) va
                 yangilari (products/, partners/) bitta papkada
```

Ilova `connectuz.uz/admin` da yashaydi. Eski PHP paneli va `testun/` oraliq
papkasi olib tashlandi (zaxira: `/var/www/backups/admin-*-2026-09-01.tar.gz`).

## Ishga tushirish

```bash
# Backend
cd server && npm install && pm2 restart ConnectAdmin

# Frontend (o'zgartirishdan keyin ALBATTA qayta yig'ish kerak)
cd client && npm install && npm run build
```

Foydali buyruqlar:

```bash
pm2 logs ConnectAdmin      # loglar
pm2 restart ConnectAdmin   # qayta ishga tushirish
pm2 status                 # holat
curl localhost:3200/admin/api/health
```

## Sozlamalar

Barcha sozlamalar `server/.env` faylida: DB ulanishi, `JWT_SECRET`, port, yuklash chegaralari.
`JWT_SECRET` ni o'zgartirsangiz barcha sessiyalar bekor bo'ladi.

## Xavfsizlik modeli

- Kirish — HttpOnly cookie ichidagi JWT (12 soat). Token JS orqali o'qilmaydi.
- Rollar serverda tekshiriladi:
  - `SuperAdmin` — to'liq huquq (adminlar, jurnal, sozlamalar)
  - `Admin` — ma'lumotlarni tahrirlash
  - `Manager` — faqat ko'rish
- Login urinishlari 15 daqiqada 10 tagacha cheklangan.
- Eski PHP parollar (`$2y$` bcrypt) o'zgarishsiz ishlayveradi.

## Hamkor mahsulotlari (moderatsiya)

Hamkor mahsulotni to'g'ridan-to'g'ri `products` ga qo'sha olmaydi. Kabinetdagi
"Mahsulot qo'shish" formasi arizani `partner_submissions` jadvaliga yozadi.
SuperAdmin "Hamkor mahsulotlari" bo'limida ko'rib chiqadi:

- **Tasdiqlash** — sotuv narxi kiritiladi va bitta tranzaksiyada `products` da
  haqiqiy mahsulot yaratiladi, rasm qatorlari `product_images` ga ko'chadi
  (fayllar joyidan qimirlamaydi), ariza yopiladi.
- **Rad etish** — sabab majburiy. Hamkor sababni ko'radi, arizani tuzatib
  saqlaydi va u avtomatik navbatga qaytadi.

Hamkor sotuv narxini (`price`) na kirita oladi, na ko'radi — u faqat o'zi
oladigan summani (`buy_price`) so'raydi. "Tekshirilgan" belgisini ham faqat
tasdiqlayotgan admin qo'yadi.

Migratsiya: `server/migrations/2026-08-10-partner-submissions.sql`

## API

Barcha yo'llar `/admin/api` ostida. `auth/*`, `health` va `export` dan
tashqari hammasi avtorizatsiya talab qiladi.

| Resurs | Endpointlar |
|---|---|
| Auth | `POST auth/login`, `POST auth/logout`, `GET auth/me`, `POST auth/change-password` |
| Dashboard | `GET dashboard` |
| Mahsulotlar | `GET/POST products`, `GET/PUT/DELETE products/:id`, `DELETE products/:id/images/:imageId` |
| Buyurtmalar | `GET/POST orders`, `GET orders/reserved`, `GET/PUT orders/:id`, `POST orders/:id/complete`, `POST orders/:id/cancel` |
| Zaloglar | `GET zalogs`, `GET zalogs/history`, `POST zalogs/:orderId/complete`, `POST zalogs/:orderId/cancel` |
| Mijozlar | `GET/POST clients`, `GET/PUT/DELETE clients/:id` |
| Hamkorlar | `GET/POST partners`, `GET/PUT/DELETE partners/:id`, `GET partners/payments/all`, `POST partners/payments` |
| Adminlar | `GET/POST admins`, `PUT/DELETE admins/:id` — faqat SuperAdmin |
| Hamkor arizalari | `GET submissions`, `GET submissions/counts`, `GET submissions/:id`, `POST submissions/:id/approve`, `POST submissions/:id/reject`, `DELETE submissions/:id` — faqat SuperAdmin |
| Hamkor kabineti | `GET portal/categories`, `GET/POST portal/submissions`, `PUT/DELETE portal/submissions/:id`, `DELETE portal/submissions/:id/images/:imageId` |
| Boshqa | `categories`, `settings`, `logs`, `statistics`, `hisob`, `managers`, `telegram` |
| Ochiq | `GET export` — sotuvdagi mahsulotlar (tashqi xizmatlar uchun) |

`export.php` ga kelgan eski so'rovlar `api/export` ga 301 bilan yo'naltiriladi.

## Nginx

`/etc/nginx/sites-available/connectuz.uz` da ikkita blok:

```nginx
location ^~ /admin/testun { rewrite ^/admin/testun/?(.*)$ https://$host/admin/$1 permanent; }
location ^~ /admin        { proxy_pass http://127.0.0.1:3200; ... }
```

`^~` majburiy — usiz `\.php$` va statik kengaytma regex'lari SPA fayllarini
ushlab qolib, 404 qaytaradi. Birinchi blok eski `/admin/testun/...` havolalarni
yangisiga 301 bilan yo'naltiradi (uzunroq prefiks — nginx uni oldin tanlaydi).
