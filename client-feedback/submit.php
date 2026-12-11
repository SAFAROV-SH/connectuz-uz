<?php
declare(strict_types=1);
require __DIR__ . '/inc/db.php';

session_start();
header('Content-Type: application/json; charset=utf-8');

function out(int $code, array $data): never
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    out(405, ['ok' => false, 'error' => 'Method not allowed']);
}

if (!hash_equals($_SESSION['cf_token'] ?? '', (string)($_POST['token'] ?? ''))) {
    out(403, ['ok' => false, 'error' => "Sahifa eskirgan. Iltimos, sahifani yangilang."]);
}

// Honeypot — botlar to'ldiradi, odamlar ko'rmaydi
if (!empty($_POST['website'])) {
    out(200, ['ok' => true]);
}

$quality    = (string)($_POST['quality'] ?? '');
$time       = (string)($_POST['time'] ?? '');
$pickup     = (string)($_POST['pickup'] ?? '');
$suggestion = trim((string)($_POST['suggestion'] ?? ''));
$phone      = preg_replace('/[^\d+]/', '', (string)($_POST['phone'] ?? ''));

if (!isset(QUALITY[$quality]))   out(422, ['ok' => false, 'error' => 'Mahsulot sifatini baholang.']);
if (!isset(TIMES[$time]))        out(422, ['ok' => false, 'error' => 'Yetkazish muddatini tanlang.']);
if (!isset(PICKUP[$pickup]))     out(422, ['ok' => false, 'error' => 'Topshirish punkti haqida javob tanlang.']);
if (mb_strlen($suggestion) > 2000) out(422, ['ok' => false, 'error' => 'Matn 2000 belgidan oshmasin.']);
if ($phone !== '' && (strlen($phone) < 9 || strlen($phone) > 16)) {
    out(422, ['ok' => false, 'error' => "Telefon raqami noto'g'ri."]);
}

$ip = $_SERVER['REMOTE_ADDR'] ?? null;

try {
    $pdo = db();
    $st = $pdo->prepare('SELECT COUNT(*) FROM feedback WHERE ip = ? AND created_at > NOW() - INTERVAL 1 HOUR');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 5) {
        out(429, ['ok' => false, 'error' => "Juda ko'p urinish. Birozdan so'ng qayta yuboring."]);
    }

    $st = $pdo->prepare(
        'INSERT INTO feedback (product_quality, delivery_time, pickup_ease, suggestion, phone, ip, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $st->execute([
        $quality,
        $time,
        $pickup,
        $suggestion === '' ? null : $suggestion,
        $phone === '' ? null : $phone,
        $ip,
        mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
    ]);
} catch (Throwable $ex) {
    error_log('client-feedback: ' . $ex->getMessage());
    out(500, ['ok' => false, 'error' => "Server xatosi. Birozdan so'ng urinib ko'ring."]);
}

unset($_SESSION['cf_token']);
out(200, ['ok' => true]);
