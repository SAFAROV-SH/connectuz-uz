#!/usr/bin/env bash
# Kod o'zgargandan keyin: bazani yangilaydi, frontendni qayta yig'adi va serverni restart qiladi.
#
# `npm run setup` BIRINCHI turadi: yangi kod yangi ustun/jadvalni kutishi mumkin
# (masalan `departments.ipad` — har so'rovdagi `auth()` uni o'qiydi). Server
# migratsiyadan oldin ko'tarilsa, butun tizimda kirish ishlamay qoladi.
# Setup bir necha marta ishlatsa ham xavfsiz — mavjud ma'lumotga tegmaydi.
set -e
cd /var/www/connectuz.uz/vazifa
npm run setup
npm --prefix client run build
pm2 restart Vazifa
pm2 save
echo "✓ Deploy tayyor → https://connectuz.uz/vazifa/"
