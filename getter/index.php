<?php
/**
 * Ref hisoblagich — https://connectuz.uz/getter/index.php?r=White
 *
 * Har bir noyob `r` qiymati bazada bitta qator bo'lib yashaydi.
 * Birinchi so'rov qator yaratadi (soni = 1), keyingi har bir so'rov
 * o'sha qatorning `soni` ustuniga +1 qiladi.
 *
 * Yuqori yuklama (sekundiga o'nlab so'rov) uchun:
 *   - butun ish BITTA atomar SQL so'rovida bajariladi
 *     (INSERT ... ON DUPLICATE KEY UPDATE) — SELECT qilib, keyin
 *     UPDATE qilinmaydi, shuning uchun race condition umuman yo'q;
 *   - `uniq_ref` UNIQUE indeksi ikkita bir xil qator paydo bo'lishiga
 *     jismonan yo'l qo'ymaydi;
 *   - LAST_INSERT_ID(soni + 1) hiylasi yangi qiymatni qo'shimcha
 *     so'rovsiz qaytaradi — MySQL'ga bittagina murojaat bo'ladi;
 *   - PDO persistent connection: FPM worker ulanishni qayta ishlatadi,
 *     har so'rovda yangi TCP/socket handshake qilinmaydi.
 */

declare(strict_types=1);

const DB_HOST = '127.0.0.1';
const DB_PORT = 3306;
const DB_NAME = 'getter';
const DB_USER = 'admin';
const DB_PASS = 'Shohijahon8@';

/** `r` ning maksimal uzunligi — jadvaldagi VARCHAR(190) bilan bir xil. */
const REF_MAX_LEN = 190;

// Javob hech qayerda (brauzer, Cloudflare, proxy) keshlanmasligi shart —
// aks holda ikkinchi so'rov PHP'ga yetib kelmay, hisob yo'qoladi.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('CDN-Cache-Control: no-store');
header('Pragma: no-cache');

/**
 * JSON javob qaytarib, ishni tugatadi.
 */
function javob(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/* ── 1. Kirish qiymatini olish va tozalash ───────────────────────── */

$ref = $_GET['r'] ?? $_POST['r'] ?? '';

if (!is_string($ref)) {                 // ?r[]=... kabi massiv holati
    javob(400, ['ok' => false, 'error' => 'invalid_ref']);
}

// Ko'rinmas belgilar (\0, \n, tab ...) olib tashlanadi, chetlari qirqiladi.
$ref = trim(preg_replace('/[\x00-\x1F\x7F]/u', '', $ref) ?? '');

if ($ref === '') {
    javob(400, ['ok' => false, 'error' => 'ref_required']);
}

// Juda uzun qiymat kelsa — indeks chegarasida kesiladi (xato emas).
if (mb_strlen($ref, 'UTF-8') > REF_MAX_LEN) {
    $ref = mb_substr($ref, 0, REF_MAX_LEN, 'UTF-8');
}

/* ── 2. Bazaga ulanish ───────────────────────────────────────────── */

function ulanish(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);

    return $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES   => false,  // haqiqiy prepared statement
        PDO::ATTR_PERSISTENT         => true,   // ulanishni qayta ishlatish
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

/* ── 3. Atomar "yarat yoki +1 qil" ───────────────────────────────── */

/**
 * Qator bo'lmasa yaratadi, bo'lsa `soni` ni bittaga oshiradi.
 *
 * LAST_INSERT_ID(soni + 1) — MySQL'ning standart hiylasi: UPDATE
 * bo'lganda yangi `soni` qiymatini shu ulanish uchun lastInsertId()
 * ga yozib qo'yadi, ya'ni qiymatni bilish uchun alohida SELECT kerak
 * emas (va SELECT bo'lmagani uchun boshqa so'rov oralab kirib,
 * noto'g'ri son ko'rsatib yubora olmaydi).
 *
 * @return array{soni:int, yangi:bool}
 */
function refniQaydEt(PDO $pdo, string $ref): array
{
    $sql = 'INSERT INTO `refs` (`ref`, `soni`)
            VALUES (:ref, 1)
            ON DUPLICATE KEY UPDATE `soni` = LAST_INSERT_ID(`soni` + 1)';

    $stmt = $pdo->prepare($sql);
    $stmt->execute([':ref' => $ref]);

    // affected rows: 1 → yangi qator qo'shildi, 2 → mavjud qator yangilandi.
    $yangi = $stmt->rowCount() === 1;

    return [
        'soni'  => $yangi ? 1 : (int) $pdo->lastInsertId(),
        'yangi' => $yangi,
    ];
}

try {
    $natija = refniQaydEt(ulanish(), $ref);
} catch (PDOException $e) {
    // Persistent ulanish uzilib qolgan ("server has gone away") yoki
    // deadlock bo'lgan bo'lishi mumkin — bir marta qayta urinib ko'ramiz.
    error_log('[getter] MySQL xato: ' . $e->getMessage());

    try {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE          => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $natija = refniQaydEt($pdo, $ref);
    } catch (PDOException $e2) {
        error_log('[getter] MySQL xato (2-urinish): ' . $e2->getMessage());
        javob(503, ['ok' => false, 'error' => 'db_unavailable']);
    }
}

/* ── 4. Javob ────────────────────────────────────────────────────── */

javob(200, [
    'ok'    => true,
    'ref'   => $ref,
    'soni'  => $natija['soni'],
    'yangi' => $natija['yangi'],
]);
