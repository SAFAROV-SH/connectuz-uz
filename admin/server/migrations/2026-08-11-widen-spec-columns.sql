-- Kategoriya maydonlari uchun ustunlarni kengaytirish (2026-08-11)
--
-- MacBook ro'yxati kelgach ma'lum bo'ldiki, ba'zi tanlov matnlari ustunga
-- sig'maydi. Baza STRICT_TRANS_TABLES rejimida ishlaydi — sig'magan qiymat
-- jimgina qirqilmaydi, "Data too long" xatosi bilan SAQLASH UMUMAN
-- BAJARILMAYDI. Ya'ni bu kengaytirishsiz MacBook qo'shib bo'lmasdi.
--
--   touch_id VARCHAR(20) — "Bu modelda mavjud emas" 22 belgi, SIG'MAYDI
--   keyboard VARCHAR(40) — "bilinar bilinmas yaltirash bor" 30 belgi, tiqilinch
--   ports    VARCHAR(60) — "Hammasi ishlaydi" YOKI erkin izoh yoziladi
--   body     VARCHAR(60) — MacBook "Umumiy holati": erkin izoh yoziladi
--   charger  VARCHAR(40) — "Komplektda yo'q" sig'adi, lekin zaxira qoldiramiz
--
-- Erkin izoh yoziladigan ikkitasiga (ports, body) 200 belgi beriladi —
-- `..._note` ustunlari bilan bir xil. Faqat kengaytirish, ya'ni mavjud
-- ma'lumot o'zgarmaydi va orqaga qaytarish ham xavfsiz.

ALTER TABLE products
  MODIFY `touch_id` VARCHAR(60)  DEFAULT '',
  MODIFY `keyboard` VARCHAR(80)  DEFAULT '',
  MODIFY `ports`    VARCHAR(200) DEFAULT '',
  MODIFY `body`     VARCHAR(200) DEFAULT '',
  MODIFY `charger`  VARCHAR(60)  DEFAULT '';

ALTER TABLE partner_submissions
  MODIFY `touch_id` VARCHAR(60)  DEFAULT '',
  MODIFY `keyboard` VARCHAR(80)  DEFAULT '',
  MODIFY `ports`    VARCHAR(200) DEFAULT '',
  MODIFY `body`     VARCHAR(200) DEFAULT '',
  MODIFY `charger`  VARCHAR(60)  DEFAULT '';
