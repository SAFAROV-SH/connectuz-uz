-- ════════════════════════════════════════════════════════════════
--  Bot endi tizimda buyurtma YARATMAYDI.
--
--  Mijoz "Buyurtma berish" ni bosganda faqat ism va telefon so'raladi,
--  so'rov guruhga xabar bo'lib tushadi. Haqiqiy buyurtmani xodim
--  panelda O'ZI qo'lda yaratadi — shu sababli `orders`, `clients`,
--  `products` jadvallariga bot tegmaydi.
--
--  `bot_orders` endi "so'rov" (ariza) ma'nosida ishlatiladi.
-- ════════════════════════════════════════════════════════════════

ALTER TABLE bot_orders
  ADD COLUMN tg_chat_id    BIGINT       DEFAULT NULL COMMENT 'Guruh xabari qaysi chatda',
  ADD COLUMN tg_message_id BIGINT       DEFAULT NULL COMMENT 'Tugmani olib tashlash uchun',
  ADD COLUMN handled_by    VARCHAR(120) DEFAULT NULL COMMENT 'Kim "Gaplashdim" bosgan',
  ADD COLUMN handled_at    DATETIME     DEFAULT NULL,
  MODIFY COLUMN status VARCHAR(30) NOT NULL DEFAULT 'Yangi';

UPDATE bot_orders SET status = 'Yangi' WHERE status = 'Band qilingan';

-- Yetkazish maydonlari endi so'ralmaydi (xodim telefonda kelishadi)
ALTER TABLE bot_orders
  MODIFY COLUMN address       VARCHAR(255) NOT NULL DEFAULT '',
  MODIFY COLUMN delivery_type VARCHAR(30)  NOT NULL DEFAULT '';
