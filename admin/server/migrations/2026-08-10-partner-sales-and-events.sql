-- Hamkorning o'z sotuvi + bildirishnomalar uchun (2026-08-10)

-- `self_sold` — hamkor mahsulotni o'z kanali orqali sotgan.
-- Bunday mahsulot uchun kompaniya hamkorga pul qarzdor emas, shuning uchun
-- barcha "olishim kerak" hisoblari bu qatorlarni chetlab o'tadi.
ALTER TABLE products
  ADD COLUMN self_sold TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
  ADD COLUMN sold_at   DATETIME NULL AFTER self_sold,
  ADD INDEX idx_products_sold_at (sold_at);

-- Mavjud sotilganlar uchun sanani buyurtmalardan tiklaymiz
UPDATE products p
SET p.sold_at = COALESCE(
      (SELECT MAX(o.created_at) FROM orders o
        WHERE o.product_id = p.id AND o.status = 'Sotildi'),
      p.created_at)
WHERE p.status = 'Sotildi' AND p.sold_at IS NULL;

-- Mahsulot holati o'zgarishlari tasmasi — bildirishnomalar shu yerdan o'qiladi.
-- Alohida jadval kerak, chunki `products` ustunidagi vaqt tamg'asi har qanday
-- tahrirda ham yangilanardi va soxta bildirishnoma berardi.
-- Kolatsiya `products` bilan bir xil bo'lishi shart: MySQL 8 ning standarti
-- utf8mb4_0900_ai_ci, jadvallar esa utf8mb4_unicode_ci — aralashsa JOIN
-- "Illegal mix of collations" xatosi bilan qulaydi.
CREATE TABLE IF NOT EXISTS product_events (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id  VARCHAR(30)  NOT NULL COLLATE utf8mb4_unicode_ci,
  partner_id  INT UNSIGNED NULL,
  status      VARCHAR(30)  NOT NULL,
  source      ENUM('admin','partner') NOT NULL DEFAULT 'admin',
  admin_id    INT UNSIGNED NULL,
  detail      VARCHAR(255) NULL,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_events_id_partner (partner_id, id),
  INDEX idx_events_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
