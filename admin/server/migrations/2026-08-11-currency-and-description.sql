-- Valyuta va tavsif (2026-08-11)
--
-- Aksessuarlarning bir qismi UZS da, bir qismi USD da sotiladi. Shu paytgacha
-- butun tizim narxni USD deb hisoblardi, shuning uchun har bir yozuv o'z
-- valyutasini olib yuradi.
--
-- `orders.currency` ataylab alohida ustun: buyurtma `price` ni sotuv payti
-- holicha nusxalab oladi, valyuta ham xuddi shunday muzlatilishi kerak.
-- Aks holda mahsulotning valyutasi keyin o'zgartirilsa eski buyurtmalar
-- boshqa summani ko'rsatib qolardi.
--
-- `description` — mahsulotning ochiq tavsifi (aksessuarlar uchun kerak).
-- Mavjud `note` dan farqi: `note` xodimlarning ichki izohi va ochiq
-- eksportga chiqmaydi, `description` esa mijoz ko'radigan matn.

ALTER TABLE products
  ADD COLUMN `currency`    ENUM('USD','UZS') NOT NULL DEFAULT 'USD' AFTER `price`,
  ADD COLUMN `description` TEXT NULL AFTER `note`;

ALTER TABLE partner_submissions
  ADD COLUMN `currency`    ENUM('USD','UZS') NOT NULL DEFAULT 'USD' AFTER `price`,
  ADD COLUMN `description` TEXT NULL AFTER `note`;

ALTER TABLE orders
  ADD COLUMN `currency` ENUM('USD','UZS') NOT NULL DEFAULT 'USD' AFTER `price`;

-- Mavjud buyurtmalarning valyutasi mahsulotidan olinadi (hozircha hammasi USD)
UPDATE orders o
  JOIN products p ON p.id = o.product_id
   SET o.currency = p.currency;
