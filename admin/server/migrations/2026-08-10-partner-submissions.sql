-- Hamkor qo'shgan mahsulotlar uchun moderatsiya navbati (2026-08-10)
--
-- Hamkor mahsulotni to'g'ridan-to'g'ri `products` ga yoza olmaydi — avval shu
-- jadvalga tushadi. SuperAdmin ko'rib chiqib tasdiqlagandagina `products` ga
-- haqiqiy mahsulot yaratiladi. Shu sababli sotuvdagi vitrina hech qachon
-- tekshirilmagan yozuv bilan ifloslanmaydi.
--
-- Kolatsiya `products`/`partners` bilan bir xil (utf8mb4_unicode_ci) bo'lishi
-- shart: MySQL 8 ning standarti utf8mb4_0900_ai_ci, aralashsa JOIN
-- "Illegal mix of collations" xatosi bilan quladi.

CREATE TABLE IF NOT EXISTS partner_submissions (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  partner_id    INT UNSIGNED NOT NULL,

  -- Mahsulot maydonlari `products` bilan bir xil turda — tasdiqlashda
  -- qiymatlar hech qanday o'zgarishsiz ko'chiriladi
  category      VARCHAR(60)  NOT NULL DEFAULT '',
  emoji         VARCHAR(8)   DEFAULT '📱',
  name          VARCHAR(200) NOT NULL,
  `condition`   VARCHAR(10)  DEFAULT 'A+',
  battery       TINYINT UNSIGNED  NULL,
  cycle         SMALLINT UNSIGNED NULL,
  -- Hamkor so'ragan summa (tasdiqlangach mahsulotning `buy_price` i bo'ladi)
  buy_price     DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  -- Sotuv narxini faqat admin qo'yadi; hamkor uni ko'rmaydi ham, kirita olmaydi ham
  price         DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  region        VARCHAR(30)  DEFAULT '',
  imei          VARCHAR(50)  DEFAULT '',
  serial        VARCHAR(50)  DEFAULT '',
  screen        VARCHAR(60)  DEFAULT '',
  body          VARCHAR(60)  DEFAULT '',
  box           TINYINT(1)   DEFAULT 0,
  -- `verified` ataylab yo'q: "tekshirilgan" belgisini kompaniya qo'yadi,
  -- uni admin tasdiqlash oynasida belgilaydi
  sim           VARCHAR(40)  DEFAULT '',
  face_id       VARCHAR(20)  DEFAULT '',
  touch_id      VARCHAR(20)  DEFAULT '',
  buttons       VARCHAR(40)  DEFAULT '',
  buttons_note  VARCHAR(200) DEFAULT '',
  camera        VARCHAR(40)  DEFAULT '',
  camera_note   VARCHAR(200) DEFAULT '',
  true_tone     VARCHAR(20)  DEFAULT '',
  speaker       VARCHAR(40)  DEFAULT '',
  speaker_note  VARCHAR(200) DEFAULT '',
  keyboard      VARCHAR(40)  DEFAULT '',
  ports         VARCHAR(60)  DEFAULT '',
  ports_note    VARCHAR(200) DEFAULT '',
  charger       VARCHAR(40)  DEFAULT '',
  note          TEXT,

  -- Moderatsiya holati
  status        ENUM('Kutilmoqda','Tasdiqlandi','Rad etildi') NOT NULL DEFAULT 'Kutilmoqda',
  reject_reason VARCHAR(255) NOT NULL DEFAULT '',
  reviewed_by   INT UNSIGNED NULL,
  reviewed_at   DATETIME NULL,
  -- Tasdiqlangach yaratilgan mahsulot ID si (izlanish uchun, FK emas:
  -- mahsulot keyin o'chirilsa ham ariza tarixi saqlanib qolishi kerak)
  product_id    VARCHAR(30) NULL,

  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  KEY idx_sub_partner_status (partner_id, status),
  KEY idx_sub_status_created (status, created_at),
  KEY idx_sub_imei (imei),
  CONSTRAINT fk_sub_partner FOREIGN KEY (partner_id)
    REFERENCES partners (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ariza rasmlari. Tasdiqlanganda qatorlar `product_images` ga ko'chiriladi,
-- fayllar esa joyidan qimirlamaydi — yo'l o'zgarmagani uchun ko'chirish shart emas.
CREATE TABLE IF NOT EXISTS partner_submission_images (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  submission_id INT UNSIGNED NOT NULL,
  path          VARCHAR(500) NOT NULL,
  is_main       TINYINT(1) DEFAULT 0,
  sort_order    TINYINT UNSIGNED DEFAULT 0,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sub_img (submission_id),
  CONSTRAINT fk_sub_img FOREIGN KEY (submission_id)
    REFERENCES partner_submissions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
