#!/usr/bin/env bash
# Kod o'zgargandan keyin: baza jadvallari → frontend → restart.
set -e
cd /var/www/connectuz.uz/bugalter
npm run setup
npm --prefix client run build
pm2 restart Bugalter || pm2 start ecosystem.config.cjs
pm2 save
echo "✓ Deploy tayyor → https://connectuz.uz/bugalter/"
