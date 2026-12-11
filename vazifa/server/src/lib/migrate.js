import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(ROOT, '.env') });

const DB = process.env.DB_NAME;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    username VARCHAR(60) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin','xodim') NOT NULL DEFAULT 'xodim',
    position VARCHAR(120) NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    email VARCHAR(120) NOT NULL DEFAULT '',
    avatar VARCHAR(255) DEFAULT NULL,
    start_date DATE DEFAULT NULL,
    work_from TIME NOT NULL DEFAULT '10:00:00',
    work_to TIME NOT NULL DEFAULT '19:00:00',
    status ENUM('faol','tatilda','nofaol') NOT NULL DEFAULT 'faol',
    duties LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    director_id INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_director (director_id),
    CONSTRAINT fk_dept_director FOREIGN KEY (director_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    assignee_id INT DEFAULT NULL,
    creator_id INT DEFAULT NULL,
    status ENUM('yangi','jarayonda','tekshiruvda','bajarildi') NOT NULL DEFAULT 'yangi',
    priority ENUM('past','orta','muhim') NOT NULL DEFAULT 'orta',
    deadline DATETIME DEFAULT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    completed_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_assignee (assignee_id), KEY idx_status (status), KEY idx_deadline (deadline),
    CONSTRAINT fk_task_assignee FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_task_creator FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS task_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    user_id INT DEFAULT NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL,
    mime VARCHAR(120) NOT NULL DEFAULT '',
    size BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_task (task_id),
    CONSTRAINT fk_file_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS task_comments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    user_id INT DEFAULT NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_task (task_id),
    CONSTRAINT fk_comment_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS warnings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    admin_id INT DEFAULT NULL,
    reason VARCHAR(200) NOT NULL,
    note TEXT,
    warn_date DATE NOT NULL,
    seen_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user (user_id),
    CONSTRAINT fk_warn_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS announcements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    author_id INT DEFAULT NULL,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    important TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS salary_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    admin_id INT DEFAULT NULL,
    period CHAR(7) NOT NULL,
    kind ENUM('avans','tolov','bonus','jarima') NOT NULL DEFAULT 'avans',
    amount BIGINT NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    entry_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user_period (user_id, period),
    CONSTRAINT fk_salary_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * «O'tgan oylardan qolgan» summaning QO'LDA tuzatilgani (`carryFor`, `lib/payroll.js`).
   * Bir xodim + bir oy = bitta qator: shu oy boshidagi qoldiq aynan `amount`
   * deb olinadi, keyingi oylar esa shu nuqtadan avtomatik davom etadi.
   * `amount` manfiy bo'lishi mumkin — oylikdan ortiqcha olingan.
   */
  `CREATE TABLE IF NOT EXISTS salary_carry (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    admin_id INT DEFAULT NULL,
    period CHAR(7) NOT NULL,
    amount BIGINT NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_salary_carry (user_id, period),
    CONSTRAINT fk_salary_carry_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS user_departments (
    user_id INT NOT NULL,
    department_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, department_id),
    KEY idx_dept (department_id),
    CONSTRAINT fk_ud_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ud_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Muddat tarixi — vazifa deadline'i har safar o'zgarganda bitta qator.
   *
   * `old_deadline` NULL bo'lsa — muddat birinchi marta belgilangan,
   * `new_deadline` NULL bo'lsa — olib tashlangan. Ikkalasi ham to'lgan bo'lsa —
   * ko'chirilgan. Shu sababli «kim, qachon, qaysi sanadan qaysisiga» degan
   * savolga har doim javob bor va muddat jimgina surib qo'yilmaydi.
   */
  `CREATE TABLE IF NOT EXISTS task_deadlines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    user_id INT DEFAULT NULL,
    old_deadline DATETIME DEFAULT NULL,
    new_deadline DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_task (task_id, id),
    CONSTRAINT fk_dl_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    CONSTRAINT fk_dl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Bildirishnomalar — xodimga kelgan xabarlar tarixi.
   *
   * Push yuborilgani bilan bir xil yozuv shu yerda ham qoladi: brauzer yopiq
   * bo'lsa yoki ruxsat berilmagan bo'lsa ham xodim qo'ng'iroqcha ostidan
   * o'tkazib yuborganini ko'radi. `url` — bosilganda ochiladigan sahifa.
   */
  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    actor_id INT DEFAULT NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'task',
    title VARCHAR(200) NOT NULL,
    body VARCHAR(500) NOT NULL DEFAULT '',
    url VARCHAR(255) NOT NULL DEFAULT '/',
    task_id INT DEFAULT NULL,
    read_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_user_read (user_id, read_at),
    KEY idx_user_created (user_id, created_at),
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_notif_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Push obunalari — bitta xodimda bir nechta qurilma bo'lishi mumkin
   * (telefon, ish kompyuteri, uydagi brauzer), shuning uchun har biri alohida qator.
   *
   * `endpoint` juda uzun URL bo'lishi mumkin va MySQL indeksi 191 belgidan
   * uzunini ko'tarmaydi — shuning uchun takrorlanish `endpoint_hash` (sha256)
   * bo'yicha tekshiriladi, URL'ning o'zi esa oddiy ustunda yotadi.
   */
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    endpoint VARCHAR(600) NOT NULL,
    endpoint_hash CHAR(64) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    ua VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_endpoint (endpoint_hash),
    KEY idx_user (user_id),
    CONSTRAINT fk_push_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id INT NOT NULL,
    user_id INT NOT NULL,
    read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id, user_id),
    CONSTRAINT fk_read_ann FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
    CONSTRAINT fk_read_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Chiqim kategoriyalari — bir marta yoziladi va keyin qayta tanlanadi.
   *
   * Nomi TAKRORLANMAYDI (`uq_name`): «Kommunal» ikki marta yozilib, hisobot
   * ikkiga bo'linib ketmasin. Rang — analitikadagi ustun va belgining rangi,
   * ro'yxatdan tanlanadi (`routes/expenses.js` dagi `COLORS`).
   */
  `CREATE TABLE IF NOT EXISTS expense_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    color VARCHAR(20) NOT NULL DEFAULT 'brand',
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_expense_category (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Chiqimlar — kompaniya sarf-xarajatlari.
   *
   * Oy `spend_date` dan olinadi, alohida `period` ustuni ATAYLAB yo'q: ikkita
   * ustun bo'lsa ular bir-biriga zid bo'lib qolishi mumkin edi (sana avgust,
   * davr sentabr). Shu sababli hamma hisob `spend_date` bo'yicha va indeks
   * ishlashi uchun oy oralig'i `>= boshi AND < keyingi oy boshi` bilan olinadi.
   *
   * Kategoriya o'chirilsa chiqim YO'QOLMAYDI — `ON DELETE SET NULL` bilan
   * «Kategoriyasiz» bo'lib qoladi, chunki pul baribir sarflangan.
   */
  `CREATE TABLE IF NOT EXISTS expenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT DEFAULT NULL,
    admin_id INT DEFAULT NULL,
    amount BIGINT NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    spend_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_date (spend_date),
    KEY idx_category_date (category_id, spend_date),
    CONSTRAINT fk_expense_category FOREIGN KEY (category_id) REFERENCES expense_categories(id) ON DELETE SET NULL,
    CONSTRAINT fk_expense_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * ————————————————— CHAT —————————————————
   *
   * Xona (`chat_rooms`) ikki xil bo'ladi: bitta UMUMIY (butun kompaniya) va har bir
   * bo'lim uchun bittadan yopiq xona.
   *
   * A'ZOLIK RO'YXATI ATAYLAB SAQLANMAYDI. U `user_departments` dan hisoblanadi
   * (`server/src/lib/chat.js`), shuning uchun:
   *   • bo'limga qo'shilgan xodim chatni darhol ko'radi — alohida qo'shish shart emas;
   *   • bo'limdan chiqarilgan xodim uni darhol yo'qotadi;
   *   • «chatdan chiqish» tugmasi yo'q, chunki chiqadigan yozuvning o'zi yo'q.
   * Ikkinchi ro'yxat bo'lganida u bo'lim a'zoligi bilan bir kun kelib zid bo'lib qolardi.
   *
   * Bo'lim o'chirilsa xonasi ham CASCADE bilan o'chadi.
   */
  `CREATE TABLE IF NOT EXISTS chat_rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kind ENUM('umumiy','bolim') NOT NULL DEFAULT 'bolim',
    department_id INT DEFAULT NULL,
    name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_chat_room_dept (department_id),
    CONSTRAINT fk_room_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Xabarlar.
   *
   * `deleted_at` — YUMSHOQ o'chirish. Xabar o'rnida «Xabar o'chirildi» qoladi,
   * chunki unga berilgan javoblar zanjiri uzilib qolmasligi kerak (Telegram ham
   * shunday qiladi). Biriktirilgan fayl esa diskdan haqiqatan o'chiriladi.
   *
   * `updated_at` SHART: ochiq oynadagi xabar tahrirlansa yoki o'chirilsa, mijoz
   * buni faqat shu ustun orqali sezadi. Usiz yangi xabarlar kelaverar, tahrirlangani
   * esa eski matni bilan qotib qolardi.
   *
   * `mention_all` — «@hamma» belgisi. Har bir a'zoni alohida qatorga yozish o'rniga
   * bitta bayroq: a'zolar ro'yxati baribir o'zgarib turadi, xabar esa o'zgarmaydi.
   */
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    room_id INT NOT NULL,
    user_id INT DEFAULT NULL,
    type ENUM('oddiy','muhim','qaror','savol','fayl','tasdiq') NOT NULL DEFAULT 'oddiy',
    body TEXT,
    reply_to_id BIGINT DEFAULT NULL,
    mention_all TINYINT(1) NOT NULL DEFAULT 0,
    edited_at DATETIME DEFAULT NULL,
    deleted_at DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_chat_room (room_id, id),
    KEY idx_chat_room_updated (room_id, updated_at),
    CONSTRAINT fk_msg_room FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_msg_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_msg_reply FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS chat_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id BIGINT NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL,
    mime VARCHAR(120) NOT NULL DEFAULT '',
    size BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_chat_file_msg (message_id),
    CONSTRAINT fk_cfile_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * @belgilash. Matnda «@Ism Familiya» bo'lib turadi, kim belgilangani esa SHU YERDA
   * id bilan yoziladi — xodim keyin ismini o'zgartirsa ham belgilangani yo'qolmaydi.
   *
   * Login (`username`) ishlatilmaydi: xodim hamkasbining loginini umuman ko'rmaydi
   * (`briefUser`, `server/src/lib/auth.js`), shuning uchun @belgilash ism bo'yicha ishlaydi.
   */
  `CREATE TABLE IF NOT EXISTS chat_mentions (
    message_id BIGINT NOT NULL,
    user_id INT NOT NULL,
    PRIMARY KEY (message_id, user_id),
    KEY idx_mention_user (user_id),
    CONSTRAINT fk_mention_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
    CONSTRAINT fk_mention_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Qayergacha o'qilgani — xona va xodim kesimida bitta qator.
   *
   * O'qilmaganlar soni `id > last_read_id` bilan sanaladi, ya'ni har bir xabar uchun
   * alohida «o'qildi» yozuvi kerak emas: 8 kishilik chatda bu jadval kunlik yuzlab
   * qator o'rniga xodimga bitta qator bo'lib qoladi.
   */
  `CREATE TABLE IF NOT EXISTS chat_reads (
    room_id INT NOT NULL,
    user_id INT NOT NULL,
    last_read_id BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (room_id, user_id),
    CONSTRAINT fk_cread_room FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_cread_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Tasdiqlash so'roviga javoblar (`type = 'tasdiq'` xabari uchun).
   * Bir odam bitta javob beradi va uni almashtira oladi — shuning uchun PRIMARY KEY
   * (xabar + xodim), yangi qator emas.
   */
  `CREATE TABLE IF NOT EXISTS chat_approvals (
    message_id BIGINT NOT NULL,
    user_id INT NOT NULL,
    decision ENUM('ha','yoq') NOT NULL DEFAULT 'ha',
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (message_id, user_id),
    CONSTRAINT fk_appr_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
    CONSTRAINT fk_appr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * Muddat eslatmalari — qaysi vazifa uchun qaysi xabar YUBORILGANI
   * (`server/src/lib/deadlines.js`).
   *
   * `deadline` ustuni shu yerda ATAYLAB takrorlanadi: u xabar QAYSI muddat uchun
   * ketganini saqlaydi. Muddat keyin ko'chirilsa qiymat mos kelmay qoladi va eslatma
   * o'zi qayta «qurollanadi». Aks holda muddati bir haftaga surilgan vazifa haqida
   * xodim boshqa hech qachon ogohlantirilmasdi va eski yozuvlarni tozalaydigan
   * alohida kod kerak bo'lardi.
   */
  `CREATE TABLE IF NOT EXISTS task_alerts (
    task_id INT NOT NULL,
    kind ENUM('soon','due') NOT NULL,
    deadline DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (task_id, kind),
    CONSTRAINT fk_alert_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * HAMKORLAR — kuryer pul sarflaydigan do'kon va ta'minotchilar
   * (Bravo Mobile, SP Phone…).
   *
   * Nomi TAKRORLANMAYDI va katta-kichik harf farq qilmaydi
   * (`utf8mb4_unicode_ci`), shuning uchun «Bravo Mobile» va «bravo mobile»
   * ikkita hamkor bo'lib ketmaydi va hisobot ikkiga bo'linmaydi —
   * chiqim kategoriyalaridagi bilan bir xil qoida.
   */
  `CREATE TABLE IF NOT EXISTS partners (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    color VARCHAR(20) NOT NULL DEFAULT 'brand',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_partner_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * KURYER HISOBI — balansni o'zgartiradigan har bir harakat shu yerda.
   *
   * Balans alohida ustunda SAQLANMAYDI: u shu jurnaldan hisoblanadi
   * (`server/src/lib/courier.js`). Saqlangan qiymat bir kun kelib yozuvlarga
   * zid bo'lib qolardi va qaysi biri to'g'ri ekanini aytib bo'lmasdi.
   *
   *   berildi  (+) buxgalter kuryerga pul berdi
   *   tushum   (+) tezkor zakazda naqd olindi — kuryer qo'lida qoldi
   *   xarajat  (−) hamkorga to'lov
   *   qaytardi (−) buxgalter kuryerdan pulni qaytarib oldi
   *
   * `method` — pul qaysi cho'ntakdan: karta yoki naqd. Ikkalasi alohida
   * sanaladi, chunki naqd pulni qo'lma-qo'l olish kerak, kartadagisini esa
   * o'tkazma bilan yopish kerak.
   *
   * Hamkor o'chirilsa xarajat YO'QOLMAYDI — «Boshqa xarajatlar»ga o'tadi
   * (`ON DELETE SET NULL`) va balans o'zgarmaydi: pul baribir sarflangan.
   */
  `CREATE TABLE IF NOT EXISTS courier_entries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    courier_id INT NOT NULL,
    kind ENUM('berildi','xarajat','tushum','qaytardi') NOT NULL DEFAULT 'xarajat',
    method ENUM('karta','naqd') NOT NULL DEFAULT 'naqd',
    amount BIGINT NOT NULL DEFAULT 0,
    partner_id INT DEFAULT NULL,
    note VARCHAR(255) NOT NULL DEFAULT '',
    entry_date DATE NOT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_courier_date (courier_id, entry_date),
    KEY idx_courier_partner (partner_id),
    KEY idx_courier_kind (kind, entry_date),
    CONSTRAINT fk_cent_courier FOREIGN KEY (courier_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_cent_partner FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE SET NULL,
    CONSTRAINT fk_cent_author FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * XARIDGA BIRIKTIRILGAN MAHSULOTLAR — «10 ta g'alofka × 15 000».
   *
   * Ro'yxat ixtiyoriy (yo'l kirasi uchun chek bo'lmaydi), lekin to'ldirilsa
   * yozuvning summasi AYNAN shundan hisoblanadi (`itemsTotal`). Aks holda
   * «3 ta × 10 000» yozilib, summaga 25 000 kiritilishi mumkin bo'lardi va
   * hisobot qaysi raqamga ishonishni bilmay qolardi.
   */
  `CREATE TABLE IF NOT EXISTS courier_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    entry_id BIGINT NOT NULL,
    name VARCHAR(160) NOT NULL,
    qty INT NOT NULL DEFAULT 1,
    price BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_item_entry (entry_id),
    CONSTRAINT fk_citem_entry FOREIGN KEY (entry_id) REFERENCES courier_entries(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * iPAD SAVDOSI — har bir sotilgan qurilma bitta qator.
   *
   * SOTILGAN NARX ALOHIDA USTUNDA YO'Q: u to'lovlar yig'indisi
   * (`pay_naqd + pay_karta + pay_otkazma`). Mijoz bir qismini naqd, qolganini
   * kartadan to'lashi mumkin — ikkala raqam ham kassaning o'z cho'ntagiga
   * tushishi kerak. Narx ham saqlansa, u to'lovlar bilan bir kun kelib zid
   * bo'lib qolardi. Sof foyda ham saqlanmaydi: `sotilgan − olingan` har safar
   * hisoblanadi (`server/src/lib/ipad.js`).
   */
  `CREATE TABLE IF NOT EXISTS ipad_sales (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    model VARCHAR(120) NOT NULL,
    storage VARCHAR(30) NOT NULL DEFAULT '',
    color VARCHAR(40) NOT NULL DEFAULT '',
    serial VARCHAR(64) NOT NULL DEFAULT '',
    holat ENUM('yangi','ishlatilgan') NOT NULL DEFAULT 'yangi',
    buy_price BIGINT NOT NULL DEFAULT 0,
    pay_naqd BIGINT NOT NULL DEFAULT 0,
    pay_karta BIGINT NOT NULL DEFAULT 0,
    pay_otkazma BIGINT NOT NULL DEFAULT 0,
    customer VARCHAR(120) NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    note VARCHAR(255) NOT NULL DEFAULT '',
    sale_date DATE NOT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_ipad_sale_date (sale_date),
    KEY idx_ipad_sale_model (model),
    CONSTRAINT fk_ipad_sale_author FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * iPAD DO'KONI XARAJATLARI — savdodan tashqari chiqimlar (ijara, yo'l kira,
   * reklama, obed…). Ular sof foydadan ayiriladi va kassadan chiqqan pul
   * sifatida kassa qoldig'ini ham kamaytiradi. Kompaniyaning umumiy
   * «Chiqimlar» bo'limidan ATAYLAB alohida: do'kon foydasi o'z xarajatlari
   * bilan hisoblanadi.
   */
  `CREATE TABLE IF NOT EXISTS ipad_expenses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category VARCHAR(20) NOT NULL DEFAULT 'boshqa',
    method ENUM('naqd','karta','otkazma') NOT NULL DEFAULT 'naqd',
    amount BIGINT NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    spend_date DATE NOT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_ipad_exp_date (spend_date),
    CONSTRAINT fk_ipad_exp_author FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  /**
   * KASSA HARAKATI — savdo ham, xarajat ham bo'lmagan pul harakati:
   *   kirim  (+) kassaga pul qo'yildi (boshlang'ich qoldiq, mayda pul);
   *   chiqim (−) kassadan pul olib ketildi (egasiga/buxgalteriyaga topshirildi).
   * Bular FOYDAGA ta'sir qilmaydi — pul faqat joyini o'zgartiradi. Busiz kassa
   * qoldig'i faqat o'sib borardi va haqiqiy kassa bilan solishtirib bo'lmasdi.
   */
  `CREATE TABLE IF NOT EXISTS ipad_cash (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    kind ENUM('kirim','chiqim') NOT NULL DEFAULT 'chiqim',
    method ENUM('naqd','karta','otkazma') NOT NULL DEFAULT 'naqd',
    amount BIGINT NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    entry_date DATE NOT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_ipad_cash_date (entry_date),
    CONSTRAINT fk_ipad_cash_author FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const run = async () => {
  const root = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASS, multipleStatements: true,
  });
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await root.end();

  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASS, database: DB, timezone: '+05:00',
  });
  for (const sql of TABLES) await db.query(sql);

  // Mavjud bazaga keyin qo'shilgan ustunlar (bir necha marta ishlatsa ham xavfsiz)
  const COLUMNS = [
    ['users', 'salary', 'BIGINT NOT NULL DEFAULT 0'],
    ['users', 'payday', 'TINYINT NOT NULL DEFAULT 5'],
    // Ishdan bo'shatish: bir oyda chegaradan ortiq ogohlantirish olgan xodim
    // (`server/src/lib/discipline.js`). Bo'sh bo'lsa — xodim ishda.
    ['users', 'dismissed_at', 'DATETIME DEFAULT NULL'],
    ['users', 'dismissed_period', 'CHAR(7) DEFAULT NULL'],
    // E'lon qaysi bo'limga chiqarilgan (xodim a'zoligi — `user_departments` jadvalida)
    ['announcements', 'department_id', 'INT DEFAULT NULL'],
    // Moliya bo'limi: a'zolari Chiqimlar bo'limini ko'radi va yuritadi
    // (`canExpenses`, `server/src/lib/perm.js`). Odatda bu — Buxgalteriya.
    ['departments', 'finance', 'TINYINT(1) NOT NULL DEFAULT 0'],
    // Kuryer bo'limi: a'zolarida balans (hamyon) bo'ladi — buxgalter ularga pul
    // beradi, ular hamkorlarga sarflaydi (`canCourier`, `server/src/lib/perm.js`).
    ['departments', 'courier', 'TINYINT(1) NOT NULL DEFAULT 0'],
    // iPad do'koni: a'zolari iPad savdosi, kassa va do'kon xarajatlarini yuritadi
    // (`canIpad`, `server/src/lib/perm.js`). Buxgalteriya ham ko'radi.
    ['departments', 'ipad', 'TINYINT(1) NOT NULL DEFAULT 0'],
    // ── Tashqi panelga (/search — Narx Radar) kirish ──────────────
    //
    // Bo'limning UMUMIY hisobi: bitta login/parol butun bo'lim uchun.
    // `search_login` to'ldirilgan bo'lsa, bo'lim /search ga kira oladi —
    // ya'ni bitta ustun ham hisob, ham "ruxsat bor" belgisi. Bo'sh bo'lsa
    // ruxsat yo'q, ortiqcha `enabled` bayrog'i kerak emas.
    //
    // Bo'lim A'ZOLARI bundan tashqari o'z shaxsiy hisobi bilan ham kiradi
    // (`server/src/routes/portal.js`) — parol tarqalgan taqdirda ham kim
    // kirgani ko'rinib tursin.
    ['departments', 'search_login', 'VARCHAR(64) DEFAULT NULL'],
    ['departments', 'search_password_hash', 'VARCHAR(255) DEFAULT NULL'],
    // ── QAYSI panelga ruxsat ──────────────────────────────────────
    //
    // Avval ruxsat bitta va umumiy edi: `search_login` to'ldirilgan bo'lim
    // portal orqali kiradigan HAMMA panelga kirardi. Panellar ko'paygach
    // (/search — Narx Radar, /operator — qo'ng'iroq taxtasi) bu noto'g'ri
    // bo'lib qoldi: sotuv operatoriga qo'ng'iroq taxtasi kerak, lekin unga
    // tannarx va ustama ko'rsatadigan Narx Radar kerak emas.
    //
    // Vergul bilan ajratilgan ro'yxat, `FIND_IN_SET` bilan tekshiriladi.
    // Sukut `'search'` — ustun qo'shilganda MAVJUD bo'limlar aynan shu
    // qiymatni oladi, ya'ni Product Management'ning hozirgi kirishi
    // buzilmaydi (migratsiya jim turib ruxsatni kengaytirib yubormasin).
    ['departments', 'portals', "VARCHAR(120) NOT NULL DEFAULT 'search'"],
    // ── Kuryer yozuvining SOATI ───────────────────────────────────
    //
    // `entry_date` — DATE, unda soat yo'q. Buxgalter balansni orqa sana va
    // soat bilan yozishi mumkin (pul kechqurun berilgan, ertalab kiritildi),
    // shuning uchun soat alohida ustunda. NULL — eski yozuvlar: ular uchun
    // soat avvalgidek kiritilgan vaqtdan (`created_at`) olinadi.
    ['courier_entries', 'entry_time', 'TIME DEFAULT NULL'],
  ];
  for (const [table, column, def] of COLUMNS) {
    const [[x]] = await db.query(
      'SELECT COUNT(*) c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [DB, table, column]);
    if (!x.c) { await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${def}`); console.log(`  + ${table}.${column}`); }
  }
  // Tashqi kalitlar — ustun qo'shilgandan keyin biriktiriladi (users ↔ departments halqasi
  // bo'lgani uchun CREATE TABLE ichida yozib bo'lmaydi). Bir necha marta ishlatsa ham xavfsiz.
  const FKS = [
    ['announcements', 'fk_ann_department', 'FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE'],
  ];
  for (const [table, name, def] of FKS) {
    const [[x]] = await db.query(
      'SELECT COUNT(*) c FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?',
      [DB, table, name]);
    if (!x.c) { await db.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` ${def}`); console.log(`  + ${table}.${name}`); }
  }

  // Indekslar — ustun qo'shilgandan keyin (bir necha marta ishlatsa ham xavfsiz).
  // `search_login` UNIQUE: ikki bo'lim bir xil login olsa, kirishda qaysi biri
  // ekani noaniq bo'lib qolardi. NULL qiymatlar unique indeksga xalaqit
  // bermaydi, ya'ni ruxsat berilmagan bo'limlar bemalol NULL bo'lib turaveradi.
  const INDEXES = [
    ['departments', 'uq_dept_search_login', 'UNIQUE INDEX `uq_dept_search_login` (search_login)'],
  ];
  for (const [table, name, def] of INDEXES) {
    const [[x]] = await db.query(
      'SELECT COUNT(*) c FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?',
      [DB, table, name]);
    if (!x.c) { await db.query(`ALTER TABLE \`${table}\` ADD ${def}`); console.log(`  + ${table}.${name}`); }
  }

  // Ustun turini kattalashtirish (bir necha marta ishlatsa ham xavfsiz).
  // Majburiyat tavsifi uzun bo'lishi mumkin — TEXT (64 KB) yetmay qolishi mumkin.
  const TYPES = [['users', 'duties', 'longtext', 'LONGTEXT']];
  for (const [table, column, want, def] of TYPES) {
    const [[x]] = await db.query(
      'SELECT DATA_TYPE d FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [DB, table, column]);
    if (x && x.d !== want) {
      await db.query(`ALTER TABLE \`${table}\` MODIFY \`${column}\` ${def}`);
      console.log(`  ~ ${table}.${column} → ${def}`);
    }
  }
  /**
   * Bitta bo'lim → ko'p bo'lim ko'chishi (bir necha marta ishlatsa ham xavfsiz).
   *
   * Ilgari a'zolik `users.department_id` da edi — bitta xodim faqat bitta bo'limda
   * tura olardi. Endi a'zolik `user_departments` jadvalida, shuning uchun bir odam
   * bir vaqtda bir nechta bo'limning a'zosi (va bir nechtasining rahbari) bo'la oladi.
   */
  const [[hasOld]] = await db.query(
    'SELECT COUNT(*) c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [DB, 'users', 'department_id']);
  if (hasOld.c) {
    const [r] = await db.query(
      `INSERT IGNORE INTO user_departments (user_id, department_id)
       SELECT id, department_id FROM users WHERE department_id IS NOT NULL`);
    console.log(`  → a'zoliklar ko'chirildi: ${r.affectedRows}`);
    // Eski ustun qolsa ikkita haqiqat manbai bo'lib qoladi — olib tashlaymiz
    const [[fk]] = await db.query(
      'SELECT COUNT(*) c FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?',
      [DB, 'users', 'fk_user_department']);
    if (fk.c) await db.query('ALTER TABLE users DROP FOREIGN KEY fk_user_department');
    await db.query('ALTER TABLE users DROP COLUMN department_id');
    console.log("  - users.department_id o'chirildi (endi user_departments)");
  }

  /**
   * Muddat tarixi jadvali endi qo'shilgani uchun mavjud vazifalar tarixsiz qolardi.
   * Har biriga «muddat belgilandi» degan boshlang'ich yozuv qo'yamiz — vaqti
   * vazifaning yaratilgan sanasi, muallifi esa uni bergan odam.
   * Bir necha marta ishlatsa ham takrorlanmaydi (`NOT EXISTS`).
   */
  const [dl] = await db.query(
    `INSERT INTO task_deadlines (task_id, user_id, old_deadline, new_deadline, created_at)
     SELECT t.id, t.creator_id, NULL, t.deadline, t.created_at
       FROM tasks t
      WHERE t.deadline IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM task_deadlines d WHERE d.task_id = t.id)`);
  if (dl.affectedRows) console.log(`  + muddat tarixi to'ldirildi: ${dl.affectedRows}`);

  /**
   * Muddat eslatmalari endi qo'shilgani uchun ALLAQACHON kechikkan vazifalar
   * bo'yicha birinchi tekshiruvdayoq o'nlab xabar yog'ilardi. Ularni «xabar
   * yuborilgan» deb belgilab qo'yamiz: bunday vazifalar baribir ro'yxatda
   * «kechikkan» bo'lib qizil turibdi va endi eslatish kech.
   *
   * Kelajakdagi muddatlarga tegilmaydi — ular o'z vaqtida eslatiladi.
   */
  const [al] = await db.query(
    `INSERT IGNORE INTO task_alerts (task_id, kind, deadline)
     SELECT t.id, 'due', t.deadline FROM tasks t
      WHERE t.deadline IS NOT NULL AND t.deadline <= NOW() AND t.status <> 'bajarildi'`);
  if (al.affectedRows) console.log(`  + kechikkan vazifalar belgilandi: ${al.affectedRows}`);

  // Rahbar har doim o'z bo'limining a'zosi — «a'zosiz bo'lim boshlig'i» bo'lmasin
  const [dr] = await db.query(
    `INSERT IGNORE INTO user_departments (user_id, department_id)
     SELECT director_id, id FROM departments WHERE director_id IS NOT NULL`);
  if (dr.affectedRows) console.log(`  + rahbarlar o'z bo'limiga a'zo qilindi: ${dr.affectedRows}`);

  /**
   * Chiqim kategoriyalari — birinchi ishga tushirishda eng ko'p uchraydiganlari.
   * Ro'yxat bo'sh bo'lsagina qo'shiladi, shuning uchun admin o'chirgan
   * kategoriya qaytadan paydo bo'lmaydi (bir necha marta ishlatsa ham xavfsiz).
   */
  const [[{ ec }]] = await db.query('SELECT COUNT(*) ec FROM expense_categories');
  if (ec === 0) {
    await db.query(
      'INSERT INTO expense_categories (name, color, note) VALUES ?',
      [[
        ['Kommunal to‘lovlar', 'amber', 'Svet, suv, gaz, isitish'],
        ['Ijara', 'violet', 'Ofis va ombor ijarasi'],
        ['Internet va aloqa', 'cyan', 'Internet, telefon, xosting'],
        ['Transport', 'brand', 'Yoqilg‘i, yetkazib berish, taksi'],
        ['Ofis xarajatlari', 'ink', 'Kanselyariya, suv, tozalash vositalari'],
        ['Jihoz va texnika', 'emerald', 'Kompyuter, mebel, ta’mirlash'],
        ['Reklama va marketing', 'rose', 'Targ‘ibot, bloger, reklama byudjeti'],
        ['Soliq va yig‘imlar', 'orange', 'Soliqlar, bank komissiyasi'],
      ]]);
    console.log('✓ Chiqim kategoriyalari qo‘shildi');
  }

  console.log('✓ Jadvallar tayyor');

  const [[{ c }]] = await db.query('SELECT COUNT(*) c FROM users');
  if (c === 0) {
    const hash = (p) => bcrypt.hashSync(p, 10);
    await db.query(
      `INSERT INTO users (full_name, username, password_hash, role, position, phone, start_date, duties, status)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      ['Shohijahon Safarov', 'admin', hash('admin123'), 'admin', 'Rahbar', '+998 90 000 00 00',
        '2026-01-05', JSON.stringify([
          { title: 'Jamoani boshqarish', description: 'Xodimlarning ish jarayonini nazorat qilish, kunlik yig‘ilishlarni o‘tkazish va yuzaga kelgan muammolarni hal qilish.' },
          { title: 'Vazifalarni taqsimlash', description: 'Har bir xodimga uning lavozimi va yuklamasiga mos vazifa berish, muddat va prioritet belgilash.' },
          { title: 'Natijalarni nazorat qilish', description: 'Topshirilgan ishlarni tekshirish, sifatiga baho berish va kerak bo‘lsa qayta ishlashga qaytarish.' },
        ]), 'faol']
    );
    console.log('✓ Admin yaratildi → login: admin / parol: admin123');

    if (process.env.SEED_DEMO === '1') {
      const demo = [
        ['Dilnoza Rahimova', 'dilnoza', 'Grafik dizayner', '+998 90 111 22 33', '2026-06-10', [
          { title: 'Mahsulot dizaynlarini tayyorlash', description: 'Yangi mahsulotlar uchun rasm va kartochkalarni brend uslubida tayyorlash. Format 1080×1350, brend ranglari va shrifti saqlanadi.' },
          { title: 'Bannerlar tayyorlash', description: 'Aksiya va e’lonlar uchun banner: sayt, Telegram kanal va Instagram uchun alohida o‘lchamlarda.' },
          { title: 'Tayyor materiallarni vaqtida topshirish', description: 'Har bir vazifa uchun belgilangan muddatda tayyor fayllarni tizimga yuklash va holatini «Tekshiruvda» ga o‘tkazish.' },
        ]],
        ['Javohir Tursunov', 'javohir', 'SMM menejer', '+998 90 222 33 44', '2026-03-02', [
          { title: 'Kontent-reja tuzish', description: 'Har oy boshida keyingi oy uchun kunlik kontent-reja: mavzu, format va joylash vaqti ko‘rsatilgan holda.' },
          { title: 'Post va storylar joylash', description: 'Rejaga muvofiq Instagram va Telegramga materiallarni joylash, izohlarga javob berish.' },
          { title: 'Statistikani tahlil qilish', description: 'Haftalik qamrov, faollik va obunachilar o‘sishini hisobotda taqdim etish.' },
        ]],
        ['Aziza Karimova', 'aziza', 'Sotuv menejeri', '+998 90 333 44 55', '2026-02-14', [
          { title: 'Mijozlar bilan ishlash', description: 'Kiruvchi qo‘ng‘iroq va xabarlarga 15 daqiqa ichida javob berish, mahsulot bo‘yicha to‘liq maslahat berish.' },
          { title: 'Buyurtmalarni rasmiylashtirish', description: 'Buyurtmani tizimga kiritish, yetkazib berish shartlarini kelishish va to‘lovni nazorat qilish.' },
          { title: 'Kunlik hisobot', description: 'Har kuni ish kuni oxirida sotuvlar soni, summasi va yopilmagan murojaatlar bo‘yicha hisobot yuborish.' },
        ]],
        ['Bekzod Umarov', 'bekzod', 'Kontent menejer', '+998 90 444 55 66', '2026-05-20', [
          { title: 'Mahsulot kartochkalari', description: 'Marketpleyslar uchun kartochka: rasm, tavsif va xarakteristikalar to‘liq va xatosiz to‘ldiriladi.' },
          { title: 'Matnlar tayyorlash', description: 'Mahsulot tavsiflari va sayt uchun matnlarni yozish, imlo va uslub jihatidan tekshirish.' },
          { title: 'Marketpleyslarni to‘ldirish', description: 'Uzum, Yandex Market va boshqa platformalarda mahsulot bazasini yangilab borish.' },
        ]],
      ];
      for (const [name, un, pos, phone, sd, duties] of demo) {
        await db.query(
          `INSERT INTO users (full_name, username, password_hash, role, position, phone, start_date, duties)
           VALUES (?,?,?,'xodim',?,?,?,?)`,
          [name, un, hash('12345678'), pos, phone, sd, JSON.stringify(duties)]
        );
      }
      await db.query("UPDATE users SET salary = 5000000, payday = 5 WHERE role = 'xodim'");

      // Namuna bo'limlar: har biriga bitta mas'ul (boshliq) va a'zolar
      await db.query(
        `INSERT INTO departments (id, name, description, director_id) VALUES
          (1,'Marketing bo‘limi','Reklama, kontent-reja va sotuv yo‘nalishi', 3),
          (2,'Media bo‘limi','Dizayn, foto/video va marketpleys materiallari', 2)`);
      // A'zoliklar: Javohir (3) ikkala bo'limda ham turadi — ko'p bo'limli a'zolik namunasi
      await db.query(
        `INSERT IGNORE INTO user_departments (user_id, department_id) VALUES
          (3,1),(4,1),(2,2),(5,2),(3,2)`);
      await db.query(
        `INSERT INTO salary_entries (user_id, admin_id, period, kind, amount, note, entry_date)
         VALUES (2,1,DATE_FORMAT(CURDATE(),'%Y-%m'),'avans',1200000,'Oldindan berildi',CURDATE())`);

      const tasks = [
        ['Instagram uchun Powerbank dizayni', 'Yangi Powerbank mahsuloti uchun Instagram post dizayni. Format 1080×1350. Brend ranglari saqlansin.', 2, 'jarayonda', 'muhim', 1],
        ['Sentyabr kontent-reja', '30 kunlik kontent-reja tayyorlansin, har bir kun uchun mavzu va format ko‘rsatilsin.', 3, 'yangi', 'orta', 3],
        ['Telegram kanal uchun banner', 'Kanal shapkasi va yangi aksiya uchun banner.', 2, 'tekshiruvda', 'orta', 0],
        ['Kunlik sotuv hisoboti', 'Kecha bo‘lgan buyurtmalar bo‘yicha hisobot tayyorlash.', 4, 'bajarildi', 'past', -1],
        ['Uzum uchun 20 ta mahsulot kartochkasi', 'Rasm, tavsif va xarakteristikalar to‘liq to‘ldirilsin.', 5, 'jarayonda', 'muhim', 2],
        ['Reels uchun stsenariy', '3 ta reels stsenariysi kerak.', 3, 'yangi', 'past', 5],
        ['Powerbank fotosessiya tayyorgarligi', 'Fon, yorug‘lik va rekvizitlarni tayyorlash.', 2, 'yangi', 'orta', -2],
      ];
      for (const [t, d, a, st, pr, days] of tasks) {
        await db.query(
          `INSERT INTO tasks (title, description, assignee_id, creator_id, status, priority, deadline, completed_at)
           VALUES (?,?,?,1,?,?, DATE_ADD(CONCAT(CURDATE(),' 18:00:00'), INTERVAL ? DAY), ?)`,
          [t, d, a, st, pr, days, st === 'bajarildi' ? new Date() : null]
        );
      }
      await db.query(
        `INSERT INTO warnings (user_id, admin_id, reason, note, warn_date) VALUES (?,1,?,?,CURDATE())`,
        [3, 'Vazifa vaqtida bajarilmadi', '2 marta eslatilganiga qaramay topshirilmadi.']
      );
      await db.query(
        `INSERT INTO announcements (author_id, title, body, important, department_id) VALUES (1,?,?,1,NULL), (3,?,?,0,1)`,
        ['Yangi rasm formati', '22-avgustdan yangi mahsulot rasmlari 1080×1350 formatda tayyorlanadi. Eski formatdagi materiallar qabul qilinmaydi.',
          'Marketing: haftalik yig‘ilish', 'Har dushanba soat 10:00 da bo‘lim yig‘ilishi. Kontent-reja va sotuv hisoboti bilan tayyor bo‘lamiz.']
      );
      console.log('✓ Namuna ma’lumotlar qo‘shildi');
    }
  } else {
    console.log('• Foydalanuvchilar mavjud, seed o‘tkazib yuborildi');
  }
  await db.end();
};

run().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
