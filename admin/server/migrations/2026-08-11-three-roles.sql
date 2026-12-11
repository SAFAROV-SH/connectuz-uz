-- Tizimda atigi uchta rol qoladi (2026-08-11)
--
--   SuperAdmin  — hamma narsani ko'radi va boshqaradi
--   Manager     — "Sotuv menejeri": mijozlar bilan ishlaydi
--   Hamkor      — hamkor kabineti (`partners` jadvalida)
--
-- Eski 'Admin' roli olib tashlanadi. Bunday xodimlar 'Manager' ga o'tkaziladi:
-- kamroq huquq berish xavfsizroq — kerak bo'lsa SuperAdmin ularni "Adminlar"
-- bo'limidan bir bosishda ko'tara oladi. Teskarisi — bilmagan holda ortiqcha
-- huquq berib yuborish — tuzatib bo'lmaydigan xato bo'lardi.
--
-- Hamkorlarning 'Agent' va 'Ulgurji' turlari ham olib tashlanadi: ular
-- alohida huquq bermasdi, faqat yorliq edi.

-- Avval qiymatlarni ko'chiramiz, keyin ENUM ni toraytiramiz —
-- teskari tartibda qilinsa mavjud qatorlar bo'sh satrga aylanib qolardi.
UPDATE admins   SET `role` = 'Manager' WHERE `role` = 'Admin';
UPDATE partners SET `role` = 'Hamkor'  WHERE `role` <> 'Hamkor';

ALTER TABLE admins
  MODIFY `role` ENUM('SuperAdmin','Manager') NOT NULL DEFAULT 'Manager';

-- Bitta qiymatli ENUM ataylab: ustun o'z joyida qoladi (uni tanlayotgan
-- so'rovlar buzilmaydi), lekin boshqa qiymat yozib bo'lmaydi
ALTER TABLE partners
  MODIFY `role` ENUM('Hamkor') NOT NULL DEFAULT 'Hamkor';
