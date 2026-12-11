-- "Admin" roli qo'shiladi (2026-08-11)
--
-- Endi tizimda to'rtta rol bor:
--
--   SuperAdmin — hamma narsa. Kompaniyaning umumiy moliyaviy manzarasi
--                (statistika, hisob-kitob, kunlik tushum, sozlamalar,
--                jurnal) FAQAT shu rolga ko'rinadi
--   Admin      — kundalik boshqaruv: katalog, hamkorlar va sotuv
--                menejerlari. Kompaniya statistikasini ko'rmaydi va
--                SuperAdmin akkauntlariga tegina olmaydi
--   Manager    — "Sotuv menejeri": mijozlar, buyurtma, zalog
--   Hamkor     — hamkor kabineti (`partners` jadvalida)
--
-- Bu ENUM ni kengaytirish, ya'ni mavjud qatorlarga ta'sir qilmaydi.

ALTER TABLE admins
  MODIFY `role` ENUM('SuperAdmin','Admin','Manager') NOT NULL DEFAULT 'Manager';
