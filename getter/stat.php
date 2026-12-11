<?php
/**
 * Statistika sahifasi — https://connectuz.uz/getter/stat.php
 *
 * `refs` jadvalidagi barcha manbalarni so'rovlar soni bo'yicha
 * kamayish tartibida (eng ko'pi birinchi) ko'rsatadi.
 *
 * Bazadagi vaqtlar server soati (UTC) bo'yicha yoziladi —
 * ekranda Toshkent vaqtiga o'girib ko'rsatiladi.
 */

declare(strict_types=1);

const DB_HOST  = '127.0.0.1';
const DB_PORT  = 3306;
const DB_NAME  = 'getter';
const DB_USER  = 'admin';
const DB_PASS  = 'Shohijahon8@';

const TZ_BAZA  = 'UTC';           // MySQL DATETIME qaysi zonada saqlanadi
const TZ_KORIN = 'Asia/Tashkent'; // ekranda qaysi zonada ko'rsatiladi

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('CDN-Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

/* ── Ma'lumotni olish ────────────────────────────────────────────── */

$qatorlar = [];
$xato     = null;

try {
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    // Eng ko'p so'rov kelgani birinchi; teng bo'lsa — avval kelgani yuqorida.
    $qatorlar = $pdo->query(
        'SELECT `ref`, `soni`, `created_at`, `updated_at`
           FROM `refs`
       ORDER BY `soni` DESC, `created_at` ASC'
    )->fetchAll();
} catch (PDOException $e) {
    error_log('[getter/stat] MySQL xato: ' . $e->getMessage());
    $xato = 'Bazaga ulanib bo\'lmadi.';
}

/* ── Umumiy hisob-kitob ──────────────────────────────────────────── */

$jamiManba = count($qatorlar);
$jamiSorov = 0;
$engKop    = $qatorlar[0] ?? null;
$oxirgiTs  = 0;

foreach ($qatorlar as $q) {
    $jamiSorov += (int) $q['soni'];
    $oxirgiTs   = max($oxirgiTs, strtotime($q['updated_at'] . ' UTC') ?: 0);
}

/* ── Yordamchi funksiyalar ───────────────────────────────────────── */

function h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function son(int $n): string
{
    return number_format($n, 0, '.', ' ');
}

/** Bazadagi UTC vaqtni Toshkent vaqtiga o'giradi: "25.08.2026 11:35". */
function vaqt(?string $utc): string
{
    if (!$utc) {
        return '—';
    }

    try {
        $dt = new DateTimeImmutable($utc, new DateTimeZone(TZ_BAZA));
        return $dt->setTimezone(new DateTimeZone(TZ_KORIN))->format('d.m.Y H:i');
    } catch (Exception) {
        return '—';
    }
}

/** "5 daqiqa oldin" ko'rinishidagi nisbiy vaqt. */
function nisbiy(?string $utc): string
{
    if (!$utc) {
        return '—';
    }

    $ts = strtotime($utc . ' UTC');
    if ($ts === false) {
        return '—';
    }

    $farq = max(0, time() - $ts);

    return match (true) {
        $farq < 60      => 'hozirgina',
        $farq < 3600    => intdiv($farq, 60) . ' daqiqa oldin',
        $farq < 86400   => intdiv($farq, 3600) . ' soat oldin',
        $farq < 2592000 => intdiv($farq, 86400) . ' kun oldin',
        default         => intdiv($farq, 2592000) . ' oy oldin',
    };
}
?>
<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Getter — statistika</title>
<style>
  :root{
    --fon:#f4f5f7; --karta:#fff; --matn:#12141a; --xira:#6b7280;
    --chegara:#e5e7eb; --asos:#2563eb; --asos-yumshoq:#dbeafe;
    --oltin:#f59e0b; --kumush:#94a3b8; --bronza:#c2703b;
    --soya:0 1px 3px rgba(0,0,0,.06), 0 8px 24px rgba(0,0,0,.05);
  }
  @media (prefers-color-scheme: dark){
    :root{
      --fon:#0f1115; --karta:#171a21; --matn:#e8eaed; --xira:#9aa2af;
      --chegara:#262b35; --asos:#5b8cff; --asos-yumshoq:#1e2a45;
      --soya:0 1px 3px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.3);
    }
  }
  *{box-sizing:border-box}
  body{
    margin:0; padding:24px 16px 64px;
    background:var(--fon); color:var(--matn);
    font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    -webkit-font-smoothing:antialiased;
  }
  .idish{max-width:960px; margin:0 auto}

  header{display:flex; flex-wrap:wrap; gap:12px; align-items:baseline; justify-content:space-between; margin-bottom:20px}
  h1{margin:0; font-size:24px; letter-spacing:-.02em}
  .yangilash{
    display:inline-flex; align-items:center; gap:6px; padding:8px 14px;
    background:var(--karta); border:1px solid var(--chegara); border-radius:10px;
    color:var(--matn); text-decoration:none; font-size:14px; font-weight:500;
    box-shadow:var(--soya); transition:transform .12s ease;
  }
  .yangilash:hover{transform:translateY(-1px)}
  .vaqt-belgi{color:var(--xira); font-size:13px}

  .kartalar{display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; margin-bottom:20px}
  .karta{background:var(--karta); border:1px solid var(--chegara); border-radius:14px; padding:16px; box-shadow:var(--soya)}
  .karta .yorliq{font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--xira); margin-bottom:6px}
  .karta .qiymat{font-size:26px; font-weight:700; letter-spacing:-.02em; word-break:break-word}
  .karta .izoh{font-size:12px; color:var(--xira); margin-top:4px}

  .qidiruv{
    width:100%; padding:11px 14px; margin-bottom:14px;
    background:var(--karta); color:var(--matn);
    border:1px solid var(--chegara); border-radius:10px; font-size:15px;
  }
  .qidiruv:focus{outline:2px solid var(--asos); outline-offset:-1px}

  .jadval-idish{background:var(--karta); border:1px solid var(--chegara); border-radius:14px; box-shadow:var(--soya); overflow-x:auto}
  table{width:100%; border-collapse:collapse; min-width:640px}
  th,td{padding:12px 14px; text-align:left; border-bottom:1px solid var(--chegara)}
  th{font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--xira); font-weight:600; white-space:nowrap}
  tr:last-child td{border-bottom:none}
  tbody tr:hover{background:var(--asos-yumshoq)}
  .orin{width:44px; font-variant-numeric:tabular-nums; color:var(--xira); font-weight:600}
  tr[data-orin="1"] .orin{color:var(--oltin)}
  tr[data-orin="2"] .orin{color:var(--kumush)}
  tr[data-orin="3"] .orin{color:var(--bronza)}
  .nom{font-weight:600; word-break:break-word}
  .soni{font-variant-numeric:tabular-nums; font-weight:700; font-size:16px; text-align:right; width:90px}
  .ulush{width:210px}
  .chiziq{height:7px; background:var(--asos-yumshoq); border-radius:99px; overflow:hidden}
  .chiziq span{display:block; height:100%; background:var(--asos); border-radius:99px}
  .foiz{font-size:12px; color:var(--xira); font-variant-numeric:tabular-nums; margin-top:4px}
  .sana{white-space:nowrap; color:var(--xira); font-size:13px}
  .sana b{display:block; color:var(--matn); font-weight:500}

  .bosh{padding:48px 16px; text-align:center; color:var(--xira)}
  .xato{background:#fee2e2; color:#991b1b; border:1px solid #fecaca; border-radius:12px; padding:14px 16px; margin-bottom:20px}
  @media (prefers-color-scheme: dark){ .xato{background:#3b1717; color:#fca5a5; border-color:#5b2020} }

  @media (max-width:600px){
    .ulush,.sana-birinchi{display:none}
    h1{font-size:20px}
  }
</style>
</head>
<body>
<div class="idish">

  <header>
    <div>
      <h1>Getter — statistika</h1>
      <div class="vaqt-belgi">Sahifa yangilandi: <?= h(vaqt(gmdate('Y-m-d H:i:s'))) ?> (Toshkent)</div>
    </div>
    <a class="yangilash" href="?t=<?= time() ?>">↻ Yangilash</a>
  </header>

<?php if ($xato !== null): ?>
  <div class="xato"><?= h($xato) ?></div>
<?php endif; ?>

  <div class="kartalar">
    <div class="karta">
      <div class="yorliq">Jami so'rov</div>
      <div class="qiymat"><?= son($jamiSorov) ?></div>
      <div class="izoh">barcha manbalar bo'yicha</div>
    </div>
    <div class="karta">
      <div class="yorliq">Manbalar</div>
      <div class="qiymat"><?= son($jamiManba) ?></div>
      <div class="izoh">noyob nom soni</div>
    </div>
    <div class="karta">
      <div class="yorliq">Yetakchi</div>
      <div class="qiymat"><?= $engKop ? h($engKop['ref']) : '—' ?></div>
      <div class="izoh"><?= $engKop ? son((int) $engKop['soni']) . ' ta so\'rov' : 'hali ma\'lumot yo\'q' ?></div>
    </div>
    <div class="karta">
      <div class="yorliq">Oxirgi so'rov</div>
      <div class="qiymat" style="font-size:19px"><?= $oxirgiTs ? h(nisbiy(gmdate('Y-m-d H:i:s', $oxirgiTs))) : '—' ?></div>
      <div class="izoh"><?= $oxirgiTs ? h(vaqt(gmdate('Y-m-d H:i:s', $oxirgiTs))) : '' ?></div>
    </div>
  </div>

<?php if ($qatorlar): ?>
  <input class="qidiruv" id="qidiruv" type="search" placeholder="Nom bo'yicha qidirish…" autocomplete="off">

  <div class="jadval-idish">
    <table id="jadval">
      <thead>
        <tr>
          <th class="orin">#</th>
          <th>Nom</th>
          <th class="soni" style="text-align:right">So'rov</th>
          <th class="ulush">Ulush</th>
          <th class="sana sana-birinchi">Birinchi</th>
          <th class="sana">Oxirgi</th>
        </tr>
      </thead>
      <tbody>
      <?php
        $eng = (int) ($engKop['soni'] ?? 1);
        foreach ($qatorlar as $i => $q):
            $soni  = (int) $q['soni'];
            $foiz  = $jamiSorov > 0 ? $soni / $jamiSorov * 100 : 0;
            // Chiziq uzunligi yetakchiga nisbatan — farq ko'zga tashlanadi.
            $kengl = $eng > 0 ? max(2, $soni / $eng * 100) : 0;
      ?>
        <tr data-orin="<?= $i + 1 ?>" data-nom="<?= h(mb_strtolower($q['ref'], 'UTF-8')) ?>">
          <td class="orin"><?= $i + 1 ?></td>
          <td class="nom"><?= h($q['ref']) ?></td>
          <td class="soni"><?= son($soni) ?></td>
          <td class="ulush">
            <div class="chiziq"><span style="width:<?= round($kengl, 2) ?>%"></span></div>
            <div class="foiz"><?= number_format($foiz, 1) ?>%</div>
          </td>
          <td class="sana sana-birinchi"><b><?= h(vaqt($q['created_at'])) ?></b></td>
          <td class="sana"><b><?= h(vaqt($q['updated_at'])) ?></b><?= h(nisbiy($q['updated_at'])) ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  </div>
<?php elseif ($xato === null): ?>
  <div class="jadval-idish"><div class="bosh">Hali birorta so'rov kelmagan.</div></div>
<?php endif; ?>

</div>

<script>
  // Nom bo'yicha jonli filtr (sahifa qayta yuklanmaydi).
  const qidiruv = document.getElementById('qidiruv');
  if (qidiruv) {
    qidiruv.addEventListener('input', () => {
      const s = qidiruv.value.trim().toLowerCase();
      for (const tr of document.querySelectorAll('#jadval tbody tr')) {
        tr.hidden = s !== '' && !tr.dataset.nom.includes(s);
      }
    });
  }
</script>
</body>
</html>
