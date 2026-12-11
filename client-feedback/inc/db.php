<?php
declare(strict_types=1);

function cfg(): array
{
    static $cfg = null;
    return $cfg ??= require __DIR__ . '/config.php';
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = cfg();
        $pdo = new PDO(
            "mysql:host={$c['db_host']};dbname={$c['db_name']};charset=utf8mb4",
            $c['db_user'],
            $c['db_pass'],
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
            ]
        );
    }
    return $pdo;
}

function e(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

const QUALITY  = ['alo' => "A'lo", 'ortacha' => "O'rtacha", 'yomon' => 'Yomon'];
const TIMES    = ['1-3' => '1–3 kunda', '3-5' => '3–5 kunda', '6-7' => '6–7 kunda', 'kech' => 'Kech qoldi'];
const PICKUP   = ['oson' => 'Oson va qulay', 'qiynaldim' => 'Biroz qiynaldim'];
