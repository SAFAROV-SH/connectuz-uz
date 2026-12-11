<?php
declare(strict_types=1);
require __DIR__ . '/inc/db.php';

session_start();
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

// ── Kirish / chiqish ────────────────────────────────────────────
$loginError = '';
if (isset($_GET['logout'])) {
    unset($_SESSION['cf_admin']);
    header('Location: admin.php');
    exit;
}
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['password'])) {
    usleep(400000); // parol terishni sekinlashtirish
    if (password_verify((string)$_POST['password'], cfg()['admin_hash'])) {
        session_regenerate_id(true);
        $_SESSION['cf_admin'] = true;
        header('Location: admin.php');
        exit;
    }
    $loginError = "Parol noto'g'ri";
}
$authed = !empty($_SESSION['cf_admin']);

// ── Filtrlar ────────────────────────────────────────────────────
$fQuality  = isset(QUALITY[$_GET['m'] ?? '']) ? $_GET['m'] : '';
$fTime     = isset(TIMES[$_GET['v'] ?? ''])   ? $_GET['v'] : '';
$fPickup   = isset(PICKUP[$_GET['p'] ?? ''])   ? $_GET['p'] : '';
$fText     = !empty($_GET['t']);
$q         = trim((string)($_GET['q'] ?? ''));
$from      = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'] ?? '') ? $_GET['from'] : '';
$to        = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'] ?? '') ? $_GET['to'] : '';

$where = [];
$args  = [];
if ($fQuality)  { $where[] = 'product_quality = ?';  $args[] = $fQuality; }
if ($fTime)     { $where[] = 'delivery_time = ?';    $args[] = $fTime; }
if ($fPickup)   { $where[] = 'pickup_ease = ?';      $args[] = $fPickup; }
if ($fText)     { $where[] = "suggestion IS NOT NULL AND suggestion <> ''"; }
if ($q !== '')  { $where[] = '(suggestion LIKE ? OR phone LIKE ?)'; $args[] = "%$q%"; $args[] = "%$q%"; }
if ($from)      { $where[] = 'created_at >= ?';      $args[] = "$from 00:00:00"; }
if ($to)        { $where[] = 'created_at <= ?';      $args[] = "$to 23:59:59"; }
$sqlWhere = $where ? 'WHERE ' . implode(' AND ', $where) : '';

if ($authed && isset($_GET['csv'])) {
    $st = db()->prepare("SELECT id, created_at, product_quality, delivery_time, pickup_ease, suggestion, phone FROM feedback $sqlWhere ORDER BY id DESC");
    $st->execute($args);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="mijozlar-fikri-' . date('Y-m-d') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // Excel uchun UTF-8 BOM
    fputcsv($out, ['ID', 'Sana', 'Mahsulot sifati', 'Yetkazish muddati', 'Topshirish punkti', 'Talab va takliflar', 'Telefon'], ';');
    while ($r = $st->fetch()) {
        fputcsv($out, [
            $r['id'], $r['created_at'], QUALITY[$r['product_quality']], TIMES[$r['delivery_time']], PICKUP[$r['pickup_ease']],
            (string)$r['suggestion'], (string)$r['phone'],
        ], ';');
    }
    exit;
}

$rows = [];
$counts = [];
$stats = ['total' => 0];
$page = max(1, (int)($_GET['page'] ?? 1));
$perPage = 30;
$pages = 1;
if ($authed) {
    $st = db()->prepare("SELECT
            COUNT(*) total,
            SUM(suggestion IS NOT NULL AND suggestion <> '') with_text,
            SUM(created_at >= CURDATE()) today
        FROM feedback $sqlWhere");
    $st->execute($args);
    $stats = array_map('intval', $st->fetch());

    // Har bir savol bo'yicha javoblar soni
    foreach (['product_quality' => QUALITY, 'delivery_time' => TIMES, 'pickup_ease' => PICKUP] as $col => $opts) {
        $counts[$col] = array_fill_keys(array_keys($opts), 0);
        $st = db()->prepare("SELECT $col k, COUNT(*) n FROM feedback $sqlWhere GROUP BY $col");
        $st->execute($args);
        foreach ($st->fetchAll() as $r) $counts[$col][$r['k']] = (int)$r['n'];
    }
    $pages = max(1, (int)ceil($stats['total'] / $perPage));
    $page = min($page, $pages);
    $st = db()->prepare("SELECT * FROM feedback $sqlWhere ORDER BY id DESC LIMIT $perPage OFFSET " . (($page - 1) * $perPage));
    $st->execute($args);
    $rows = $st->fetchAll();
}

function pct(int $n, int $t): int { return $t ? (int)round($n / $t * 100) : 0; }
function qs(array $over = []): string
{
    $p = array_merge($_GET, $over);
    unset($p['logout']);
    return '?' . http_build_query(array_filter($p, fn($v) => $v !== '' && $v !== null));
}
$t = max(1, $stats['total']);

const TONE = [
    'alo' => 'good', 'ortacha' => 'mid', 'yomon' => 'bad',
    '1-3' => 'good', '3-5' => 'info', '6-7' => 'mid', 'kech' => 'bad',
    'oson' => 'good', 'qiynaldim' => 'mid',
];
$panels = [
    ['Mahsulot sifati', 'product_quality', QUALITY],
    ['Yetkazish muddati', 'delivery_time', TIMES],
    ['Topshirish punktini topish', 'pickup_ease', PICKUP],
];
?>
<!doctype html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Mijozlar fikri — Admin</title>
<link rel="icon" href="logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root {
    --primary: #00afff; --primary-active: #0088cc; --primary-light: #e0f6ff;
    --accent: #f59e11; --accent-light: #fff4d9; --success: #22c55e; --success-light: #e8f9ee;
    --error: #ef4b4b; --fg: #1a2733; --muted: #8d97a3; --secondary: #4d5a66;
    --border: #e4e8ed; --surface: #eef1f6; --surface-hover: #e0e5ec;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: var(--fg); font-family: Onest, system-ui, sans-serif; font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased; }
  a { color: inherit; }
  .wrap { max-width: 1120px; margin: 0 auto; padding: 20px 16px 48px; }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 20px; border-bottom: 1px solid var(--border); margin-bottom: 24px; }
  .top img { height: 26px; display: block; }
  .top .title { font-weight: 700; font-size: 15px; color: var(--secondary); display: flex; align-items: center; gap: 14px; }
  .top .title span { padding-left: 14px; border-left: 1px solid var(--border); }
  .btn { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 10px; border: 0; font: inherit; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: none; background: var(--surface); color: var(--fg); transition: background .15s; white-space: nowrap; }
  .btn:hover { background: var(--surface-hover); }
  .btn.primary { background: var(--primary); color: #fff; }
  .btn.primary:hover { background: var(--primary-active); }

  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
  .stat { border: 1px solid var(--border); border-radius: 16px; padding: 16px; }
  .stat .lbl { font-size: 13px; color: var(--muted); font-weight: 500; }
  .stat .val { font-size: 28px; font-weight: 800; letter-spacing: -.02em; line-height: 1.2; margin-top: 4px; }
  .stat .sub { font-size: 13px; color: var(--secondary); }

  .bars { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
  .panel { border: 1px solid var(--border); border-radius: 16px; padding: 18px; }
  .panel h3 { margin: 0 0 14px; font-size: 15px; font-weight: 700; }
  .row { display: grid; grid-template-columns: 112px 1fr 68px; align-items: center; gap: 12px; margin-bottom: 10px; font-size: 14px; }
  .row:last-child { margin-bottom: 0; }
  .track { height: 10px; background: var(--surface); border-radius: 99px; overflow: hidden; }
  .track i { display: block; height: 100%; border-radius: 99px; background: var(--primary); }
  .track i.good { background: var(--success); }
  .track i.info { background: var(--primary); }
  .track i.mid { background: var(--accent); }
  .track i.bad { background: var(--error); }
  .row .n { text-align: right; color: var(--secondary); font-variant-numeric: tabular-nums; }

  form.filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 16px; }
  .filters select, .filters input[type=date], .filters input[type=search] { height: 40px; border-radius: 10px; border: 1px solid var(--border); background: #fff; font: inherit; font-size: 14px; padding: 0 10px; color: var(--fg); }
  .filters input[type=search] { flex: 1; min-width: 180px; }
  .filters label.ck { display: inline-flex; gap: 6px; align-items: center; font-size: 14px; color: var(--secondary); padding: 0 6px; }
  .spacer { flex: 1; }

  .list { display: grid; gap: 10px; }
  .item { border: 1px solid var(--border); border-radius: 16px; padding: 16px 18px; }
  .item .meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .tag { display: inline-flex; align-items: center; height: 26px; padding: 0 10px; border-radius: 99px; font-size: 13px; font-weight: 600; }
  .tag.good { background: var(--success-light); color: #15803d; }
  .tag.info { background: var(--primary-light); color: var(--primary-active); }
  .tag.mid { background: var(--accent-light); color: #b45309; }
  .tag.bad { background: #fdecec; color: #c62828; }
  .item .when { margin-left: auto; font-size: 13px; color: var(--muted); }
  .item .id { font-size: 13px; color: var(--muted); font-weight: 600; }
  .item .text { margin-top: 10px; white-space: pre-wrap; word-break: break-word; }
  .item .text.empty { color: var(--muted); font-style: italic; font-size: 14px; }
  .item .phone { margin-top: 8px; font-size: 14px; }
  .item .phone a { color: var(--primary-active); font-weight: 600; text-decoration: none; }
  .empty-state { text-align: center; padding: 56px 16px; color: var(--muted); border: 1px dashed var(--border); border-radius: 16px; }

  .pager { display: flex; justify-content: center; gap: 6px; margin-top: 20px; flex-wrap: wrap; }
  .pager a, .pager span { min-width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; text-decoration: none; font-weight: 600; font-size: 14px; background: var(--surface); padding: 0 10px; }
  .pager span.cur { background: var(--primary); color: #fff; }

  .login { max-width: 360px; margin: 12vh auto 0; text-align: center; }
  .login img { height: 34px; margin-bottom: 28px; }
  .login h1 { font-size: 22px; margin: 0 0 20px; }
  .login input { width: 100%; height: 50px; border-radius: 12px; border: 1.5px solid transparent; background: var(--surface); font: inherit; padding: 0 16px; margin-bottom: 12px; outline: none; }
  .login input:focus { border-color: var(--primary); background: #fff; }
  .login .btn { width: 100%; height: 50px; justify-content: center; font-size: 15px; }
  .err { color: var(--error); font-size: 14px; margin-bottom: 12px; }

  @media (max-width: 980px) { .bars { grid-template-columns: 1fr 1fr; } }
  @media (max-width: 760px) {
    .stats { grid-template-columns: repeat(2, 1fr); }
    .bars { grid-template-columns: 1fr; }
    .row { grid-template-columns: 100px 1fr 64px; }
    .top .title span { display: none; }
  }
</style>
</head>
<body>
<?php if (!$authed): ?>
  <div class="wrap">
    <form class="login" method="post">
      <img src="logo.png" alt="Connect Mobile">
      <h1>Mijozlar fikri</h1>
      <?php if ($loginError): ?><div class="err"><?= e($loginError) ?></div><?php endif; ?>
      <input type="password" name="password" placeholder="Parol" autofocus required>
      <button class="btn primary" type="submit">Kirish</button>
    </form>
  </div>
<?php else: ?>
  <div class="wrap">
    <div class="top">
      <div class="title"><img src="logo.png" alt="Connect Mobile"><span>Mijozlar fikri</span></div>
      <div style="display:flex;gap:8px">
        <a class="btn" href="<?= e(qs(['csv' => 1, 'page' => null])) ?>">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>
          Excel (CSV)
        </a>
        <a class="btn" href="?logout=1">Chiqish</a>
      </div>
    </div>

    <div class="stats">
      <div class="stat"><div class="lbl">Jami fikrlar</div><div class="val"><?= $stats['total'] ?></div><div class="sub">bugun: <?= $stats['today'] ?> · taklif bilan: <?= $stats['with_text'] ?></div></div>
      <div class="stat"><div class="lbl">Mahsulot sifati a'lo</div><div class="val" style="color:#16a34a"><?= pct($counts['product_quality']['alo'], $t) ?>%</div><div class="sub"><?= $counts['product_quality']['alo'] ?> ta mijoz</div></div>
      <?php $fast = $counts['delivery_time']['1-3'] + $counts['delivery_time']['3-5']; ?>
      <div class="stat"><div class="lbl">5 kungacha yetgan</div><div class="val" style="color:var(--primary-active)"><?= pct($fast, $t) ?>%</div><div class="sub">kech qolgan: <?= $counts['delivery_time']['kech'] ?></div></div>
      <div class="stat"><div class="lbl">Punktni oson topgan</div><div class="val" style="color:var(--primary-active)"><?= pct($counts['pickup_ease']['oson'], $t) ?>%</div><div class="sub"><?= $counts['pickup_ease']['oson'] ?> ta mijoz</div></div>
    </div>

    <div class="bars">
      <?php foreach ($panels as [$title, $col, $opts]): ?>
        <div class="panel">
          <h3><?= e($title) ?></h3>
          <?php foreach ($opts as $k => $label): $n = $counts[$col][$k]; ?>
            <div class="row"><span><?= e($label) ?></span><div class="track"><i class="<?= TONE[$k] ?>" style="width:<?= pct($n, $t) ?>%"></i></div><span class="n"><?= $n ?> · <?= pct($n, $t) ?>%</span></div>
          <?php endforeach; ?>
        </div>
      <?php endforeach; ?>
    </div>

    <form class="filters" method="get">
      <input type="search" name="q" value="<?= e($q) ?>" placeholder="Taklif yoki telefon bo'yicha qidirish…">
      <select name="m">
        <option value="">Mahsulot: barchasi</option>
        <?php foreach (QUALITY as $k => $l): ?><option value="<?= e($k) ?>" <?= $fQuality === $k ? 'selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?>
      </select>
      <select name="v">
        <option value="">Muddat: barchasi</option>
        <?php foreach (TIMES as $k => $l): ?><option value="<?= e($k) ?>" <?= $fTime === $k ? 'selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?>
      </select>
      <select name="p">
        <option value="">Punkt: barchasi</option>
        <?php foreach (PICKUP as $k => $l): ?><option value="<?= $k ?>" <?= $fPickup === $k ? 'selected' : '' ?>><?= e($l) ?></option><?php endforeach; ?>
      </select>
      <input type="date" name="from" value="<?= e($from) ?>" title="Dan">
      <input type="date" name="to" value="<?= e($to) ?>" title="Gacha">
      <label class="ck"><input type="checkbox" name="t" value="1" <?= $fText ? 'checked' : '' ?>> Faqat matnlilar</label>
      <button class="btn primary" type="submit">Filtrlash</button>
      <?php if ($where): ?><a class="btn" href="admin.php">Tozalash</a><?php endif; ?>
    </form>

    <?php if (!$rows): ?>
      <div class="empty-state">Hozircha fikrlar yo'q</div>
    <?php else: ?>
      <div class="list">
        <?php foreach ($rows as $r): ?>
          <div class="item">
            <div class="meta">
              <span class="id">#<?= (int)$r['id'] ?></span>
              <span class="tag <?= TONE[$r['product_quality']] ?>">Mahsulot: <?= e(QUALITY[$r['product_quality']]) ?></span>
              <span class="tag <?= TONE[$r['delivery_time']] ?>">Muddat: <?= e(TIMES[$r['delivery_time']]) ?></span>
              <span class="tag <?= TONE[$r['pickup_ease']] ?>">Punkt: <?= e(PICKUP[$r['pickup_ease']]) ?></span>
              <span class="when"><?= e(date('d.m.Y, H:i', strtotime($r['created_at']))) ?></span>
            </div>
            <?php if ($r['suggestion']): ?>
              <div class="text"><?= e($r['suggestion']) ?></div>
            <?php else: ?>
              <div class="text empty">Taklif yozilmagan</div>
            <?php endif; ?>
            <?php if ($r['phone']): ?>
              <div class="phone">📞 <a href="tel:<?= e($r['phone']) ?>"><?= e($r['phone']) ?></a></div>
            <?php endif; ?>
          </div>
        <?php endforeach; ?>
      </div>

      <?php if ($pages > 1): ?>
        <div class="pager">
          <?php for ($i = 1; $i <= $pages; $i++):
            if ($i !== 1 && $i !== $pages && abs($i - $page) > 2) { if (abs($i - $page) === 3) echo '<span>…</span>'; continue; } ?>
            <?php if ($i === $page): ?><span class="cur"><?= $i ?></span>
            <?php else: ?><a href="<?= e(qs(['page' => $i])) ?>"><?= $i ?></a><?php endif; ?>
          <?php endfor; ?>
        </div>
      <?php endif; ?>
    <?php endif; ?>
  </div>
<?php endif; ?>
</body>
</html>
