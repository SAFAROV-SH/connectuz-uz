-- ════════════════════════════════════════════════════════════════
--  Telegram bot (Mini App) jadvallari — panel bilan BITTA bazada
--
--  Mahsulot, kategoriya va rasmlar uchun alohida jadval YO'Q: bot
--  to'g'ridan-to'g'ri panelning `products` / `product_images` /
--  `categories` jadvallaridan o'qiydi. Shu sababli sinxronizatsiya
--  (eski `import.php`) ham kerak emas — ma'lumot bitta joyda turadi.
--
--  Bu yerdagi jadvallar faqat botning O'ZIGA tegishli: savat,
--  sevimlilar, Telegram foydalanuvchilari, bildirishnomalar, banner.
--  Haqiqiy buyurtma esa panelning `orders` jadvaliga tushadi —
--  `bot_orders` uni faqat mijozga ko'rsatish uchun guruhlaydi.
-- ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS bot_users (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  tg_id       BIGINT       DEFAULT NULL,
  name        VARCHAR(120) NOT NULL DEFAULT '',
  username    VARCHAR(64)  DEFAULT '',
  phone       VARCHAR(30)  DEFAULT '',
  avatar      VARCHAR(500) DEFAULT '',
  client_id   INT UNSIGNED DEFAULT NULL,
  last_seen   DATETIME     DEFAULT CURRENT_TIMESTAMP,
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bot_user_tg (tg_id),
  KEY idx_bot_user_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Har bir mahsulot — bitta dona, shuning uchun `qty` yo'q:
-- savatda mahsulot yo bor, yo yo'q. UNIQUE kalit ikki marta
-- qo'shilishining oldini oladi.
CREATE TABLE IF NOT EXISTS bot_cart (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id  VARCHAR(64)  NOT NULL,
  user_id     INT UNSIGNED DEFAULT NULL,
  product_id  VARCHAR(30)  NOT NULL,
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cart_item (session_id, product_id),
  KEY idx_cart_user (user_id),
  KEY idx_cart_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bot_wishlist (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id  VARCHAR(64)  NOT NULL,
  user_id     INT UNSIGNED DEFAULT NULL,
  product_id  VARCHAR(30)  NOT NULL,
  created_at  DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_wish_item (session_id, product_id),
  KEY idx_wish_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mijozga ko'rsatiladigan "buyurtma" — bitta savatdagi hamma mahsulot.
-- Panelda esa har bir mahsulot alohida `orders` qatori bo'ladi.
CREATE TABLE IF NOT EXISTS bot_orders (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_no      VARCHAR(30)  NOT NULL,
  user_id       INT UNSIGNED DEFAULT NULL,
  client_id     INT UNSIGNED DEFAULT NULL,
  full_name     VARCHAR(120) NOT NULL DEFAULT '',
  phone         VARCHAR(30)  NOT NULL DEFAULT '',
  address       VARCHAR(255) NOT NULL DEFAULT '',
  delivery_type VARCHAR(30)  NOT NULL DEFAULT 'Olib ketadi',
  note          TEXT,
  total_usd     DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_uzs     DECIMAL(14,2) NOT NULL DEFAULT 0,
  items_count   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status        VARCHAR(30)  NOT NULL DEFAULT 'Band qilingan',
  created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bot_order_no (order_no),
  KEY idx_bot_order_user (user_id),
  KEY idx_bot_order_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- `order_id` — panelning haqiqiy buyurtmasiga havola. Nomi/narxi/rasmi
-- nusxalanadi: mahsulot keyin o'chirilsa ham buyurtma tarixi ma'noli qoladi.
CREATE TABLE IF NOT EXISTS bot_order_items (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  bot_order_id INT UNSIGNED NOT NULL,
  order_id     VARCHAR(40)  DEFAULT NULL,
  product_id   VARCHAR(30)  NOT NULL,
  name         VARCHAR(200) NOT NULL DEFAULT '',
  image        VARCHAR(500) DEFAULT '',
  price        DECIMAL(12,2) NOT NULL DEFAULT 0,
  currency     VARCHAR(3)   NOT NULL DEFAULT 'USD',
  PRIMARY KEY (id),
  KEY idx_boi_order (bot_order_id),
  CONSTRAINT fk_boi_order FOREIGN KEY (bot_order_id) REFERENCES bot_orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bot_notifications (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  title      VARCHAR(160) NOT NULL DEFAULT '',
  body       TEXT,
  icon       VARCHAR(30)  DEFAULT 'bell',
  link       VARCHAR(255) DEFAULT '',
  is_read    TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_user (user_id, is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bot_banners (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  image_url  VARCHAR(500) NOT NULL,
  link       VARCHAR(500) DEFAULT NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  created_at DATETIME     DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mahsulot holati tasmasiga bot ham yozadi (buyurtma bot orqali kelganda),
-- shuning uchun manba ro'yxatiga 'bot' qo'shiladi.
ALTER TABLE product_events
  MODIFY COLUMN source ENUM('admin','partner','bot') NOT NULL DEFAULT 'admin';
