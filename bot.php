<?php
require_once __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');

$BOT_TOKEN = getenv("BOT_TOKEN") ?: "CHANGE_ME";
$CHAT_ID   = "1690043054";

$amount = isset($_GET['amount']) ? trim($_GET['amount']) : null;
$card   = isset($_GET['card'])   ? trim($_GET['card'])   : null;

if (!$amount || !$card) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "amount va card majburiy"]);
    exit;
}

if (!ctype_digit($amount) || !ctype_digit($card)) {
    http_response_code(400);
    echo json_encode(["ok" => false, "error" => "faqat raqam bo'lishi kerak"]);
    exit;
}

// String sifatida saqlash — DECIMAL bilan aniq taqqoslash uchun
$amountStr = number_format((float)$amount, 2, '.', '');

$db = getDB();
// Tashkent timezone
date_default_timezone_set('Asia/Tashkent');
$db->query("SET time_zone = '+05:00'");

// exact_amount ni string sifatida taqqoslaymiz (DECIMAL muammosini hal qiladi)
$stmt = $db->prepare("
    SELECT p.id, p.user_id, p.exact_amount, p.expires_at,
           u.first_name, u.last_name, u.telegram_id
    FROM payments p
    JOIN users u ON u.user_id = p.user_id
    WHERE p.exact_amount = CAST(? AS DECIMAL(10,2))
      AND p.status = 'pending'
    LIMIT 1
");
$stmt->bind_param('s', $amountStr);
$stmt->execute();
$payment = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$payment) {
    sendTelegram($BOT_TOKEN, $CHAT_ID,
        "⚠️ Mos chek topilmadi!\n\n" .
        "💰 Summa: " . number_format((float)$amount, 0, '.', ' ') . " UZS\n" .
        "🔢 Karta: " . wordwrap($card, 4, ' ', true)
    );
    echo json_encode(["ok" => false, "error" => "Mos pending chek topilmadi"]);
    exit;
}

$paymentId = (int)$payment['id'];
$userId    = (int)$payment['user_id'];
$userName  = trim($payment['first_name'] . ' ' . $payment['last_name']);
$amountVal = (float)$payment['exact_amount']; // Bazadagi aniq qiymat

// Tranzaksiya
$db->begin_transaction();

try {
    // Chekni bazadan butunlay o'chirish
    $stmt = $db->prepare("DELETE FROM payments WHERE id = ? AND status = 'pending'");
    $stmt->bind_param('i', $paymentId);
    $stmt->execute();
    $affected = $stmt->affected_rows;
    $stmt->close();

    if ($affected === 0) {
        $db->rollback();
        echo json_encode(["ok" => false, "error" => "Chek allaqachon tasdiqlangan"]);
        exit;
    }

    // Balansga qo'shish
    $stmt = $db->prepare("UPDATE users SET balance = balance + ? WHERE user_id = ?");
    $stmt->bind_param('di', $amountVal, $userId);
    $stmt->execute();
    $stmt->close();

    // Yangi balans
    $stmt = $db->prepare("SELECT balance FROM users WHERE user_id = ?");
    $stmt->bind_param('i', $userId);
    $stmt->execute();
    $newBalance = (float)$stmt->get_result()->fetch_assoc()['balance'];
    $stmt->close();

    $db->commit();

} catch (Exception $e) {
    $db->rollback();
    http_response_code(500);
    echo json_encode(["ok" => false, "error" => "DB xatosi: " . $e->getMessage()]);
    exit;
}

sendTelegram($BOT_TOKEN, $CHAT_ID,
    "✅ To'lov tasdiqlandi!\n\n" .
    "👤 Foydalanuvchi: " . $userName . "\n" .
    "🆔 Telegram ID: " . $payment['telegram_id'] . "\n" .
    "💰 Summa: " . number_format($amountVal, 0, '.', ' ') . " UZS\n" .
    "🔢 Karta: " . wordwrap($card, 4, ' ', true) . "\n" .
    "💼 Yangi balans: " . number_format($newBalance, 0, '.', ' ') . " UZS"
);

echo json_encode([
    "ok"          => true,
    "message"     => "To'lov tasdiqlandi",
    "user_id"     => $userId,
    "amount"      => $amountVal,
    "new_balance" => $newBalance,
]);

function sendTelegram(string $token, string $chatId, string $text): void {
    $ch = curl_init("https://api.telegram.org/bot{$token}/sendMessage");
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => json_encode(["chat_id" => $chatId, "text" => $text]),
        CURLOPT_HTTPHEADER     => ["Content-Type: application/json"],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 10,
    ]);
    curl_exec($ch);
    curl_close($ch);
}