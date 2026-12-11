/**
 * `npm run setup` — buxgalteriya bazasi va jadvallari. Bir necha marta
 * ishlatsa ham xavfsiz: mavjud jadval va ma'lumotga tegmaydi.
 *
 * Bu baza faqat BUXGALTERIYANING o'z ma'lumotini saqlaydi: jurnal, hisoblar,
 * manba nusxalari (Mongo'dan), bog'lanishlar va sozlamalar. Kuryer hamyoni,
 * chiqimlar va maosh vazifa bazasida qoladi — bu yerda faqat ularning
 * qo'shimcha belgisi (qaysi hisobdan to'langani, qaysi bo'limga tegishli).
 */
import './env.js';
import mysql from 'mysql2/promise';

const DB = process.env.DB_NAME || 'bugalter';
const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const TABLES = [
  // Sozlamalar: tariflar, komissiyalar, soliq bazasi va h.k. (rules.js → DEFAULT_SETTINGS)
  `CREATE TABLE IF NOT EXISTS settings (
    k VARCHAR(64) PRIMARY KEY,
    v JSON NOT NULL,
    updated_by INT DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ${T}`,

  // Kompaniya pul hisoblari: bank, kassa, biznes kartalar. Kuryer hamyonlari
  // bu yerda EMAS — ular vazifa.courier_entries dan keladi.
  `CREATE TABLE IF NOT EXISTS accounts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    type ENUM('bank','kassa','karta','boshqa') NOT NULL DEFAULT 'kassa',
    opening_balance BIGINT NOT NULL DEFAULT 0,
    opening_date DATE DEFAULT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    note VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_account_name (name)
  ) ${T}`,

  // Jamoa bo'limlari (TZ 2): Marketing va kontent, Sotuv va operator, ...
  // Bo'lim — operatsiyaning belgisi, vazifa bo'limlari bilan bir xil emas.
  `CREATE TABLE IF NOT EXISTS cost_centers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    sort INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    UNIQUE KEY uq_cc_name (name)
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS cc_budgets (
    cc_id INT NOT NULL,
    period CHAR(7) NOT NULL,
    amount BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (cc_id, period),
    CONSTRAINT fk_budget_cc FOREIGN KEY (cc_id) REFERENCES cost_centers(id) ON DELETE CASCADE
  ) ${T}`,

  // Vazifa bo'limi → jamoa bo'limi (xodim oyligi qaysi bo'limga yozilishi uchun)
  `CREATE TABLE IF NOT EXISTS cc_vazifa_map (
    vazifa_department_id INT PRIMARY KEY,
    cc_id INT NOT NULL,
    CONSTRAINT fk_ccmap_cc FOREIGN KEY (cc_id) REFERENCES cost_centers(id) ON DELETE CASCADE
  ) ${T}`,

  // Xodim → jamoa bo'limi (qo'lda; bo'lim xaritasidan ustun)
  `CREATE TABLE IF NOT EXISTS user_cc (
    vazifa_user_id INT PRIMARY KEY,
    cc_id INT DEFAULT NULL,
    CONSTRAINT fk_ucc_cc FOREIGN KEY (cc_id) REFERENCES cost_centers(id) ON DELETE SET NULL
  ) ${T}`,

  // Hisob davrlari: yopilgan davrga avtomatik o'zgarish yozilmaydi
  `CREATE TABLE IF NOT EXISTS periods (
    period CHAR(7) PRIMARY KEY,
    status ENUM('ochiq','yopiq') NOT NULL DEFAULT 'ochiq',
    closed_by INT DEFAULT NULL,
    closed_by_name VARCHAR(120) NOT NULL DEFAULT '',
    closed_at DATETIME DEFAULT NULL,
    note VARCHAR(255) NOT NULL DEFAULT ''
  ) ${T}`,

  /**
   * YAGONA MOLIYAVIY JURNAL (TZ 7 — LedgerEntry).
   * Yozuv o'chirilmaydi va o'zgartirilmaydi. Xato — teskari yozuv (reversal)
   * va sabab bilan tuzatiladi. `source_system + source_id + event_type + version`
   * takroriy kirimni to'sadi.
   */
  `CREATE TABLE IF NOT EXISTS ledger_entries (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    source_system VARCHAR(30) NOT NULL,
    source_id VARCHAR(64) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    version INT NOT NULL DEFAULT 1,
    accounting_date DATE NOT NULL,
    paid_date DATE DEFAULT NULL,
    order_id VARCHAR(24) DEFAULT NULL,
    memo VARCHAR(255) NOT NULL DEFAULT '',
    created_by INT DEFAULT NULL,
    created_by_name VARCHAR(120) NOT NULL DEFAULT '',
    reversal_of BIGINT DEFAULT NULL,
    reversed_by BIGINT DEFAULT NULL,
    reason VARCHAR(255) NOT NULL DEFAULT '',
    posted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_event (source_system, source_id, event_type, version),
    KEY idx_le_date (accounting_date),
    KEY idx_le_order (order_id),
    KEY idx_le_source (source_system, source_id)
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS ledger_lines (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    entry_id BIGINT NOT NULL,
    account VARCHAR(64) NOT NULL,
    amount BIGINT NOT NULL,
    department_id INT DEFAULT NULL,
    memo VARCHAR(255) NOT NULL DEFAULT '',
    KEY idx_ll_entry (entry_id),
    KEY idx_ll_account (account),
    KEY idx_ll_dept (department_id),
    CONSTRAINT fk_ll_entry FOREIGN KEY (entry_id) REFERENCES ledger_entries(id)
  ) ${T}`,

  // Manba hodisasining HOZIRGI jurnal yozuvi (versiyasi va izi bilan)
  `CREATE TABLE IF NOT EXISTS postings (
    source_system VARCHAR(30) NOT NULL,
    source_id VARCHAR(64) NOT NULL,
    event_type VARCHAR(40) NOT NULL,
    entry_id BIGINT NOT NULL,
    version INT NOT NULL DEFAULT 1,
    hash CHAR(40) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (source_system, source_id, event_type)
  ) ${T}`,

  // ── Do'kon bazasidan (Mongo) nusxa — hisob shu nusxa ustida ──────
  `CREATE TABLE IF NOT EXISTS src_orders (
    order_id CHAR(24) PRIMARY KEY,
    order_number VARCHAR(32) NOT NULL,
    status VARCHAR(20) NOT NULL,
    delivery_type VARCHAR(20) NOT NULL DEFAULT '',
    pickup_type VARCHAR(20) DEFAULT NULL,
    service VARCHAR(20) DEFAULT NULL,
    payment_method VARCHAR(20) NOT NULL DEFAULT '',
    payment_status VARCHAR(20) NOT NULL DEFAULT '',
    total_amount BIGINT NOT NULL DEFAULT 0,
    discount_amount BIGINT NOT NULL DEFAULT 0,
    delivery_fee BIGINT NOT NULL DEFAULT 0,
    final_amount BIGINT NOT NULL DEFAULT 0,
    shipment_cost BIGINT DEFAULT NULL,
    shipment_cost_source VARCHAR(20) DEFAULT NULL,
    shipment_cost_ref VARCHAR(40) DEFAULT NULL,
    shipment_cost_at DATETIME DEFAULT NULL,
    shipment_status VARCHAR(80) DEFAULT NULL,
    shipment_barcode VARCHAR(64) DEFAULT NULL,
    external_shipment_id VARCHAR(64) DEFAULT NULL,
    courier_mongo_id CHAR(24) DEFAULT NULL,
    recipient_name VARCHAR(120) DEFAULT NULL,
    recipient_phone VARCHAR(40) DEFAULT NULL,
    pickup_name VARCHAR(200) DEFAULT NULL,
    promo_code VARCHAR(40) DEFAULT NULL,
    cancel_reason VARCHAR(200) DEFAULT NULL,
    handed_off_at DATETIME DEFAULT NULL,
    created_at DATETIME NOT NULL,
    created_day DATE NOT NULL,
    delivered_at DATETIME DEFAULT NULL,
    delivered_day DATE DEFAULT NULL,
    src_updated_at DATETIME DEFAULT NULL,
    synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_so_status (status),
    KEY idx_so_delivered (delivered_day),
    KEY idx_so_created (created_day),
    KEY idx_so_number (order_number)
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS src_order_items (
    order_id CHAR(24) NOT NULL,
    idx INT NOT NULL,
    product_id CHAR(24) NOT NULL,
    title VARCHAR(255) NOT NULL DEFAULT '',
    color VARCHAR(80) DEFAULT NULL,
    model VARCHAR(120) DEFAULT NULL,
    qty INT NOT NULL DEFAULT 1,
    catalog_price BIGINT DEFAULT NULL,
    PRIMARY KEY (order_id, idx),
    KEY idx_soi_product (product_id)
  ) ${T}`,

  /**
   * TANNARX SNAPSHOT (TZ 7: "Xarid tannarxi snapshot sifatida saqlanadi").
   * Birinchi marta ko'rilganda yoziladi va katalog narxi keyin o'zgarsa ham
   * O'ZGARMAYDI. `source`: katalog (taxminiy, tasdiqlanmagan) | xarid | qolda.
   */
  `CREATE TABLE IF NOT EXISTS order_costs (
    order_id CHAR(24) NOT NULL,
    idx INT NOT NULL,
    product_id CHAR(24) NOT NULL,
    qty INT NOT NULL DEFAULT 1,
    unit_cost BIGINT DEFAULT NULL,
    source ENUM('katalog','xarid','qolda') NOT NULL DEFAULT 'katalog',
    confirmed TINYINT(1) NOT NULL DEFAULT 0,
    note VARCHAR(255) NOT NULL DEFAULT '',
    updated_by INT DEFAULT NULL,
    updated_by_name VARCHAR(120) NOT NULL DEFAULT '',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (order_id, idx)
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS src_payments (
    payment_id CHAR(24) PRIMARY KEY,
    order_id CHAR(24) NOT NULL,
    provider VARCHAR(20) NOT NULL,
    state VARCHAR(20) NOT NULL,
    amount BIGINT NOT NULL DEFAULT 0,
    provider_trans_id VARCHAR(80) DEFAULT NULL,
    paid_at DATETIME DEFAULT NULL,
    paid_day DATE DEFAULT NULL,
    created_at DATETIME NOT NULL,
    KEY idx_sp_order (order_id),
    KEY idx_sp_day (paid_day)
  ) ${T}`,

  // API xarajatining har bir o'zgarishi — eski qiymat izsiz yo'qolmasin (TZ 8)
  `CREATE TABLE IF NOT EXISTS shipment_cost_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id CHAR(24) NOT NULL,
    cost BIGINT DEFAULT NULL,
    ref VARCHAR(40) DEFAULT NULL,
    seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_sch_order (order_id)
  ) ${T}`,

  // Mongo kuryeri (users.role=courier) ↔ vazifa xodimi
  `CREATE TABLE IF NOT EXISTS courier_links (
    mongo_user_id CHAR(24) PRIMARY KEY,
    name VARCHAR(120) NOT NULL DEFAULT '',
    phone VARCHAR(40) NOT NULL DEFAULT '',
    vazifa_user_id INT DEFAULT NULL,
    auto TINYINT(1) NOT NULL DEFAULT 1
  ) ${T}`,

  // ── Vazifa yozuvlariga buxgalteriya belgisi ─────────────────────
  // Kuryer yozuvi: qaysi kompaniya hisobidan berilgan/qabul qilingan,
  // tezkor tushum qaysi buyurtmaniki, hamkor xaridi tovarmi yoki xarajatmi.
  `CREATE TABLE IF NOT EXISTS courier_meta (
    courier_entry_id BIGINT PRIMARY KEY,
    account_id INT DEFAULT NULL,
    order_id CHAR(24) DEFAULT NULL,
    classify ENUM('tovar','xarajat') DEFAULT NULL,
    created_by INT DEFAULT NULL,
    UNIQUE KEY uq_cm_order (order_id)
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS expense_meta (
    expense_id INT PRIMARY KEY,
    department_id INT DEFAULT NULL,
    account_id INT DEFAULT NULL,
    accounting_period CHAR(7) DEFAULT NULL,
    paid_amount BIGINT DEFAULT NULL,
    document VARCHAR(255) NOT NULL DEFAULT ''
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS salary_meta (
    salary_entry_id INT PRIMARY KEY,
    account_id INT DEFAULT NULL
  ) ${T}`,

  // ── Buxgalteriyaning o'z operatsiyalari ─────────────────────────
  // Hamkor (yetkazib beruvchi): tovar kirimi, to'lov/avans, qaytarish
  `CREATE TABLE IF NOT EXISTS partner_ops (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    partner_id INT NOT NULL,
    kind ENUM('kirim','tolov','qaytarish') NOT NULL,
    amount BIGINT NOT NULL,
    account_id INT DEFAULT NULL,
    op_date DATE NOT NULL,
    document VARCHAR(255) NOT NULL DEFAULT '',
    note VARCHAR(255) NOT NULL DEFAULT '',
    items JSON DEFAULT NULL,
    entry_id BIGINT DEFAULT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_po_partner (partner_id, op_date)
  ) ${T}`,

  // Pul operatsiyalari: ichki o'tkazma, egasi kiritgan/olgan, kredit, boshqa daromad
  `CREATE TABLE IF NOT EXISTS money_ops (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    kind VARCHAR(30) NOT NULL,
    from_account INT DEFAULT NULL,
    to_account INT DEFAULT NULL,
    amount BIGINT NOT NULL,
    op_date DATE NOT NULL,
    order_id CHAR(24) DEFAULT NULL,
    department_id INT DEFAULT NULL,
    note VARCHAR(255) NOT NULL DEFAULT '',
    entry_id BIGINT DEFAULT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ${T}`,

  // Provayderdan bankka tushum (pochta EKOM, Click). settlement_id takrorlanmaydi.
  `CREATE TABLE IF NOT EXISTS settlements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    provider ENUM('click','uzpost','bts') NOT NULL,
    settlement_id VARCHAR(80) NOT NULL,
    account_id INT NOT NULL,
    closed_amount BIGINT NOT NULL,
    received BIGINT NOT NULL,
    withheld_delivery BIGINT NOT NULL DEFAULT 0,
    bank_fee BIGINT NOT NULL DEFAULT 0,
    other_fee BIGINT NOT NULL DEFAULT 0,
    op_date DATE NOT NULL,
    note VARCHAR(255) NOT NULL DEFAULT '',
    entry_id BIGINT DEFAULT NULL,
    created_by INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_settlement (provider, settlement_id)
  ) ${T}`,

  // Sinxronlash holati va topilgan muammolar ("Tekshirish kerak")
  `CREATE TABLE IF NOT EXISTS sync_state (
    name VARCHAR(40) PRIMARY KEY,
    last_run DATETIME DEFAULT NULL,
    last_ok DATETIME DEFAULT NULL,
    last_error VARCHAR(500) DEFAULT NULL,
    stats JSON DEFAULT NULL
  ) ${T}`,

  `CREATE TABLE IF NOT EXISTS sync_issues (
    k VARCHAR(120) PRIMARY KEY,
    kind VARCHAR(40) NOT NULL,
    ref VARCHAR(64) NOT NULL DEFAULT '',
    message VARCHAR(500) NOT NULL,
    data JSON DEFAULT NULL,
    first_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_issue_kind (kind)
  ) ${T}`,

  // Kim nima qildi (jurnaldan tashqari amallar: sozlama, davr yopish, bog'lash)
  `CREATE TABLE IF NOT EXISTS audit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT DEFAULT NULL,
    user_name VARCHAR(120) NOT NULL DEFAULT '',
    action VARCHAR(60) NOT NULL,
    ref VARCHAR(64) NOT NULL DEFAULT '',
    data JSON DEFAULT NULL,
    at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_audit_at (at)
  ) ${T}`,

  // SSO chiptasi bir martalik — ishlatilgan jti shu yerda
  `CREATE TABLE IF NOT EXISTS sso_used (
    jti CHAR(32) PRIMARY KEY,
    used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ${T}`,
];

const COST_CENTERS = [
  'Marketing va kontent', 'Sotuv va operator', 'Logistika',
  'Mahsulot va hamkorlar', 'IT va ilova', 'Boshqaruv va ofis',
];

export async function migrate({ quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const base = {
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASS,
  };
  const root = await mysql.createConnection(base);
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await root.end();

  const db = await mysql.createConnection({ ...base, database: DB, timezone: '+05:00' });
  for (const sql of TABLES) await db.query(sql);

  const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM cost_centers');
  if (!n) {
    await db.query('INSERT INTO cost_centers (name, sort) VALUES ?', [COST_CENTERS.map((name, i) => [name, i + 1])]);
    log('  + jamoa bo‘limlari qo‘shildi');
  }
  const [[{ a }]] = await db.query('SELECT COUNT(*) a FROM accounts');
  if (!a) {
    await db.query('INSERT INTO accounts (name, type, note) VALUES ?', [[
      ['Aloqabank — hisob raqam', 'bank', 'Asosiy bank hisobi'],
      ['Kassa (naqd)', 'kassa', 'Ofisdagi naqd pul'],
      ['Biznes karta', 'karta', 'Kompaniya kartasi'],
    ]]);
    log('  + boshlang‘ich pul hisoblari qo‘shildi (nomi va qoldig‘ini Pul hisoblari sahifasida o‘zgartiring)');
  }
  await db.end();
  log('✓ Buxgalteriya jadvallari tayyor');
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  migrate().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
