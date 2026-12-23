<?php
/**
 * Display Ketersediaan Tempat Tidur - Versi PHP (Smart TV Lawas Edition)
 *
 * UI & animasi disamakan dengan versi Node (BedDisplayView.jsx), namun dibangun
 * dengan HTML/CSS/ES5 JS yang kompatibel dengan browser Smart TV lawas.
 *
 * Parameter URL opsional:
 * - ?interval=30  : Detik auto-refresh data dari server (default: 30, 0 = nonaktif)
 * - ?favicon=1    : Mengembalikan logo RS dalam bentuk PNG 64x64 untuk favicon
 */

date_default_timezone_set('Asia/Jakarta');

// ---------------------------------------------------------------------------
// 1. Load konfigurasi dari .env (jika ada)
// ---------------------------------------------------------------------------
function loadEnvConfig($envPath) {
    $config = array(
        'DB_HOST' => 'localhost',
        'DB_USER' => 'root',
        'DB_PASSWORD' => '',
        'DB_NAME' => 'antrean_rs',
        'PORT' => '3000',
    );
    if (file_exists($envPath) && is_readable($envPath)) {
        $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines !== false) {
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || strpos($line, '#') === 0) {
                    continue;
                }
                $eqPos = strpos($line, '=');
                if ($eqPos !== false) {
                    $key = trim(substr($line, 0, $eqPos));
                    $val = trim(substr($line, $eqPos + 1));
                    if (strlen($val) >= 2) {
                        $first = $val[0];
                        $last = $val[strlen($val) - 1];
                        if (($first === '"' && $last === '"') || ($first === "'" && $last === "'")) {
                            $val = substr($val, 1, -1);
                        }
                    }
                    $config[$key] = $val;
                }
            }
        }
    }
    return $config;
}

$env = loadEnvConfig(__DIR__ . '/.env');

// ---------------------------------------------------------------------------
// 2. Ambil data Hospital & Beds (MySQL langsung, fallback ke REST API Node)
// ---------------------------------------------------------------------------
$hospital = array(
    'name' => 'RSU PKU MUHAMMADIYAH SRAGEN',
    'tagline' => 'Layanan Paripurna dan Islami Untuk Kesehatan Ummat',
    'runningText' => 'Data ketersediaan tempat tidur diperbarui secara berkala oleh staf admisi rumah sakit.',
    'logo' => '',
    'phone' => '(0271) 644370',
    'address' => 'Jl. Raya Sragen - Solo No.Km. 8, Masaran, Sragen, Jawa Tengah',
    'website' => 'rsupkumuhsragen.com',
);
$beds = array();
$dataError = '';

try {
    $dsn = 'mysql:host=' . $env['DB_HOST'] . ';dbname=' . $env['DB_NAME'] . ';charset=utf8mb4';
    $pdo = new PDO($dsn, $env['DB_USER'], $env['DB_PASSWORD'], array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 3,
    ));

    $bedSource = 'local';
    try {
        $stmtHosp = $pdo->query('SELECT name, tagline, running_text, logo, print_settings, bed_settings FROM hospitals LIMIT 1');
    } catch (Exception $colErr) {
        $stmtHosp = $pdo->query('SELECT name, tagline, running_text, logo, print_settings FROM hospitals LIMIT 1');
    }
    $hospRow = $stmtHosp ? $stmtHosp->fetch() : false;
    if ($hospRow) {
        if (!empty($hospRow['bed_settings'])) {
            $bs = json_decode($hospRow['bed_settings'], true);
            if (is_array($bs) && isset($bs['source']) && $bs['source'] === 'khanza') {
                $bedSource = 'khanza';
            }
        }
        if (!empty($hospRow['name'])) $hospital['name'] = $hospRow['name'];
        if (!empty($hospRow['tagline'])) $hospital['tagline'] = $hospRow['tagline'];
        if (!empty($hospRow['running_text'])) $hospital['runningText'] = $hospRow['running_text'];
        if (!empty($hospRow['logo'])) $hospital['logo'] = $hospRow['logo'];
        if (!empty($hospRow['print_settings'])) {
            $ps = json_decode($hospRow['print_settings'], true);
            if (is_array($ps)) {
                if (!empty($ps['hospitalPhone'])) $hospital['phone'] = $ps['hospitalPhone'];
                if (!empty($ps['hospitalAddress'])) $hospital['address'] = $ps['hospitalAddress'];
                if (!empty($ps['qrCodeLabel'])) $hospital['website'] = $ps['qrCodeLabel'];
            }
        }
    }

    if (isset($_GET['favicon'])) {
        if (!empty($hospital['logo']) && preg_match('/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/', $hospital['logo'], $m)) {
            $rawImg = base64_decode($m[2]);
            if ($rawImg !== false) {
                if (function_exists('imagecreatefromstring') && function_exists('imagepng')) {
                    $src = @imagecreatefromstring($rawImg);
                    if ($src !== false) {
                        $w = imagesx($src);
                        $h = imagesy($src);
                        $size = 64;
                        $dst = imagecreatetruecolor($size, $size);
                        imagealphablending($dst, false);
                        imagesavealpha($dst, true);
                        $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
                        imagefilledrectangle($dst, 0, 0, $size, $size, $transparent);
                        imagecopyresampled($dst, $src, 0, 0, 0, 0, $size, $size, $w, $h);
                        header('Content-Type: image/png');
                        header('Cache-Control: public, max-age=86400');
                        imagepng($dst);
                        imagedestroy($src);
                        imagedestroy($dst);
                        exit;
                    }
                }
                header('Content-Type: image/' . strtolower($m[1]));
                header('Cache-Control: public, max-age=86400');
                echo $rawImg;
                exit;
            }
        }
        http_response_code(404);
        exit;
    }

    if ($bedSource === 'khanza') {
        $apiPort = !empty($env['PORT']) ? $env['PORT'] : '3000';
        $ctx = stream_context_create(array('http' => array('timeout' => 5)));
        $apiResp = @file_get_contents('http://127.0.0.1:' . $apiPort . '/api/beds', false, $ctx);
        if ($apiResp !== false) {
            $decoded = json_decode($apiResp, true);
            if (is_array($decoded) && !empty($decoded['success']) && isset($decoded['beds'])) {
                $beds = $decoded['beds'];
            } else {
                $dataError = 'Gagal memuat data tempat tidur Khanza dari API.';
            }
        } else {
            $dataError = 'Server API AntreanRS (port ' . $apiPort . ') tidak dapat dihubungi untuk mode Khanza.';
        }
    } else {
        $stmtBeds = $pdo->query(
            'SELECT id, room_name AS roomName, bed_class AS bedClass, total, occupied, available, gender, sort_order AS sortOrder, updated_at AS updatedAt
             FROM beds
             ORDER BY sort_order ASC, room_name ASC'
        );
        if ($stmtBeds) {
            $beds = $stmtBeds->fetchAll();
        }
    }
} catch (Exception $e) {
    if (isset($_GET['favicon'])) {
        http_response_code(404);
        exit;
    }
    $apiPort = !empty($env['PORT']) ? $env['PORT'] : '3000';
    $ctx = stream_context_create(array('http' => array('timeout' => 3)));
    $apiResp = @file_get_contents('http://127.0.0.1:' . $apiPort . '/api/beds', false, $ctx);
    if ($apiResp !== false) {
        $decoded = json_decode($apiResp, true);
        if (is_array($decoded) && !empty($decoded['success']) && isset($decoded['beds'])) {
            $beds = $decoded['beds'];
        } else {
            $dataError = 'Gagal memuat data tempat tidur dari database maupun API.';
        }
    } else {
        $dataError = 'Koneksi database gagal: ' . $e->getMessage();
    }
}

header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

// ---------------------------------------------------------------------------
// 3. Hitung KPI Total & Durasi Animasi (sama persis dengan BedDisplayView.jsx)
// ---------------------------------------------------------------------------
$totalBeds = 0;
$totalOccupied = 0;
$totalAvailable = 0;
foreach ($beds as $b) {
    $totalBeds += isset($b['total']) ? (int)$b['total'] : 0;
    $totalOccupied += isset($b['occupied']) ? (int)$b['occupied'] : 0;
    $totalAvailable += isset($b['available']) ? (int)$b['available'] : 0;
}
$bor = $totalBeds > 0 ? number_format(($totalOccupied / $totalBeds) * 100, 1) : '0';

$bedCount = count($beds);
$shouldScroll = ($bedCount > 5);
$scrollDuration = max(25, $bedCount * 5.5);
$interval = isset($_GET['interval']) ? max(0, min(300, (int)$_GET['interval'])) : 30;

function formatTanggalIndo($timestamp) {
    $hari = array('Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu');
    $bulan = array(1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des');
    $w = (int)date('w', $timestamp);
    $d = date('j', $timestamp);
    $m = (int)date('n', $timestamp);
    $y = date('Y', $timestamp);
    return $hari[$w] . ', ' . $d . ' ' . $bulan[$m] . ' ' . $y;
}

function getClassBadgeStyle($cls) {
    $c = strtoupper((string)$cls);
    if (strpos($c, 'VVIP') !== false) {
        return array('bg' => '#faf5ff', 'border' => '#e9d5ff', 'text' => '#7e22ce', 'dot' => '#9333ea');
    }
    if (strpos($c, 'VIP') !== false) {
        return array('bg' => '#eff6ff', 'border' => '#bfdbfe', 'text' => '#1d4ed8', 'dot' => '#2563eb');
    }
    if (strpos($c, '1') !== false || strpos($c, 'SATU') !== false) {
        return array('bg' => '#f0f9ff', 'border' => '#bae6fd', 'text' => '#0369a1', 'dot' => '#0284c7');
    }
    if (strpos($c, '2') !== false || strpos($c, 'DUA') !== false) {
        return array('bg' => '#f0fdfa', 'border' => '#99f6e4', 'text' => '#0f766e', 'dot' => '#0d9488');
    }
    if (strpos($c, '3') !== false || strpos($c, 'TIGA') !== false) {
        return array('bg' => '#f0fdf4', 'border' => '#bbf7d0', 'text' => '#15803d', 'dot' => '#16a34a');
    }
    if (strpos($c, 'ICU') !== false || strpos($c, 'NICU') !== false || strpos($c, 'PICU') !== false) {
        return array('bg' => '#fff1f2', 'border' => '#fecdd3', 'text' => '#be123c', 'dot' => '#e11d48');
    }
    if (strpos($c, 'ISOLASI') !== false) {
        return array('bg' => '#fff7ed', 'border' => '#fed7aa', 'text' => '#c2410c', 'dot' => '#ea580c');
    }
    return array('bg' => '#f8fafc', 'border' => '#e2e8f0', 'text' => '#475569', 'dot' => '#64748b');
}

function h($str) {
    return htmlspecialchars((string)$str, ENT_QUOTES, 'UTF-8');
}

function renderBedCardHtml($bed) {
    $total = isset($bed['total']) ? (int)$bed['total'] : 0;
    $occ = isset($bed['occupied']) ? (int)$bed['occupied'] : 0;
    $avail = isset($bed['available']) ? (int)$bed['available'] : 0;
    $occPct = $total > 0 ? (int)round(($occ / $total) * 100) : 0;
    $isFull = ($avail <= 0);
    $badge = getClassBadgeStyle(isset($bed['bedClass']) ? $bed['bedClass'] : '');

    $roomName = isset($bed['roomName']) ? $bed['roomName'] : '';
    $pctClamp = max(0, min(100, $occPct));
    $barBg = $isFull
        ? '#ef4444'
        : ($occPct > 75
            ? 'linear-gradient(90deg, #f59e0b, #ef4444)'
            : 'linear-gradient(90deg, #10b981, #059669)');
    $barFallback = $isFull ? '#ef4444' : ($occPct > 75 ? '#f59e0b' : '#10b981');

    ob_start();
    ?>
    <div class="bed-card <?php echo $isFull ? 'bed-card-full' : ''; ?>">
      <div class="bed-card-inner">
        <div>
          <div class="card-badges">
            <span class="class-badge" style="background-color: <?php echo $badge['bg']; ?>; border: 1.5px solid <?php echo $badge['border']; ?>; color: <?php echo $badge['text']; ?>;">
              <span class="class-dot" style="background-color: <?php echo $badge['dot']; ?>;"></span>
              <?php echo h(isset($bed['bedClass']) ? $bed['bedClass'] : ''); ?>
            </span>
            <?php if (!empty($bed['gender']) && $bed['gender'] !== 'Semua'): ?>
              <?php
                $isPria = ($bed['gender'] === 'Pria');
                $gBg = $isPria ? '#eff6ff' : '#fdf2f8';
                $gCol = $isPria ? '#2563eb' : '#db2777';
                $gBor = $isPria ? '#bfdbfe' : '#fbcfe8';
              ?>
              <span class="gender-badge" style="background-color: <?php echo $gBg; ?>; color: <?php echo $gCol; ?>; border: 1px solid <?php echo $gBor; ?>;">
                <?php echo $isPria ? 'Khusus Pria' : 'Khusus Wanita'; ?>
              </span>
            <?php endif; ?>
            <div style="clear: both;"></div>
          </div>

          <h3 class="room-name" title="<?php echo h($roomName); ?>">
            <?php echo h($roomName); ?>
          </h3>

          <div style="margin-bottom: 10px;">
            <div class="room-bor-row">
              <span>Tingkat Keterisian (BOR)</span>
              <span style="float: right;"><strong style="color: <?php echo $isFull ? '#dc2626' : ($occPct > 75 ? '#d97706' : '#059669'); ?>; font-size: 14px;"><?php echo $occPct; ?>%</strong></span>
              <div style="clear: both;"></div>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: <?php echo $pctClamp; ?>%; background-color: <?php echo $barFallback; ?>; background: <?php echo $barBg; ?>;"></div>
            </div>
          </div>

          <div class="metric-box" style="background-color: #f0f9ff; border: 1.5px solid #bae6fd;">
            <div class="metric-title" style="color: #0369a1;">KAPASITAS</div>
            <div class="metric-val-row">
              <span class="metric-num" style="color: #0284c7;"><?php echo $total; ?></span>
              <span class="metric-unit" style="color: #0369a1;">Tempat Tidur</span>
            </div>
            <div class="metric-sub" style="color: #0284c7;">Total kapasitas ruangan</div>
          </div>

          <div class="metric-box" style="background-color: #fffbeb; border: 1.5px solid #fde68a;">
            <div class="metric-title" style="color: #b45309;">TERPAKAI</div>
            <div class="metric-val-row">
              <span class="metric-num" style="color: #d97706;"><?php echo $occ; ?></span>
              <span class="metric-unit" style="color: #92400e;">Pasien</span>
            </div>
            <div class="metric-sub" style="color: #b45309;">Sedang dalam perawatan medis</div>
          </div>

          <div class="metric-box" style="background-color: <?php echo $isFull ? '#fef2f2' : '#ecfdf5'; ?>; border: <?php echo $isFull ? '1.5px solid #fecaca' : '2px solid #6ee7b7'; ?>; <?php echo $isFull ? '' : 'box-shadow: 0 3px 10px rgba(16, 185, 129, 0.12);'; ?>">
            <div class="metric-title" style="color: <?php echo $isFull ? '#b91c1c' : '#047857'; ?>;">SISA (KOSONG)</div>
            <div class="metric-val-row">
              <span class="metric-num" style="color: <?php echo $isFull ? '#dc2626' : '#059669'; ?>; font-size: 36px;"><?php echo $avail; ?></span>
              <span class="metric-unit" style="color: <?php echo $isFull ? '#b91c1c' : '#047857'; ?>;">Tempat Tidur</span>
            </div>
            <div class="metric-sub" style="color: <?php echo $isFull ? '#991b1b' : '#065f46'; ?>; font-weight: bold;">
              <?php echo $isFull ? 'Kamar Rawat Inap Penuh' : 'Siap Ditempati Pasien Baru'; ?>
            </div>
          </div>
        </div>

        <div class="status-strip" style="background-color: <?php echo $isFull ? '#fef2f2' : '#f0fdf4'; ?>; border: 1.5px solid <?php echo $isFull ? '#fecaca' : '#bbf7d0'; ?>; color: <?php echo $isFull ? '#b91c1c' : '#15803d'; ?>;">
          <?php if ($isFull): ?>
            &#9888; KAMAR PENUH (0 TT)
          <?php else: ?>
            &#10003; TERSEDIA <?php echo $avail; ?> TEMPAT TIDUR
          <?php endif; ?>
        </div>
      </div>
    </div>
    <?php
    return ob_get_clean();
}

$nowTs = time();
?><!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<?php if ($interval > 0): ?>
<meta http-equiv="refresh" content="<?php echo (int)$interval; ?>">
<?php endif; ?>
<?php if (!empty($hospital['logo'])): ?>
<link rel="icon" type="image/png" href="beds.php?favicon=1&amp;v=<?php echo substr(md5($hospital['logo']), 0, 8); ?>">
<link rel="shortcut icon" type="image/png" href="beds.php?favicon=1&amp;v=<?php echo substr(md5($hospital['logo']), 0, 8); ?>">
<?php endif; ?>
<title>Ketersediaan Tempat Tidur - <?php echo h($hospital['name']); ?></title>
<style type="text/css">
  * {
    -webkit-box-sizing: border-box;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  html, body {
    width: 100%;
    height: 100%;
    background-color: #f1f5f9;
    background: -webkit-linear-gradient(top, #f0fdf4 0%, #f8fafc 180px, #f1f5f9 100%);
    background: linear-gradient(180deg, #f0fdf4 0%, #f8fafc 180px, #f1f5f9 100%);
    color: #0f172a;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    overflow: hidden;
    -webkit-user-select: none;
    user-select: none;
  }
  table { border-collapse: separate; }
  a { text-decoration: none; }

  .app-shell {
    width: 100%;
    max-width: 1920px;
    height: 100%;
    max-height: 1080px;
    margin: 0 auto;
    position: relative;
  }

  .header-bar {
    width: 100%;
    background-color: #ffffff;
    border-bottom: 1px solid #e2e8f0;
    padding: 10px 26px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
    position: relative;
    z-index: 50;
  }
  .header-table { width: 100%; border-collapse: collapse; }
  .logo-box {
    width: 52px;
    height: 52px;
    background-color: #ffffff;
    border-radius: 14px;
    padding: 4px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
    text-align: center;
    vertical-align: middle;
    overflow: hidden;
  }
  .logo-box-fallback {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background-color: #0d9488;
    background: -webkit-linear-gradient(135deg, #0d9488 0%, #10b981 100%);
    background: linear-gradient(135deg, #0d9488 0%, #10b981 100%);
    color: #ffffff;
    font-size: 20px;
    font-weight: 900;
    line-height: 52px;
    text-align: center;
    box-shadow: 0 4px 14px rgba(13, 148, 136, 0.25);
  }
  .hosp-title {
    font-size: 21px;
    font-weight: 900;
    color: #0f172a;
    letter-spacing: -0.02em;
    vertical-align: middle;
  }
  .live-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 800;
    padding: 3px 9px;
    border-radius: 999px;
    background-color: #ecfdf5;
    color: #047857;
    border: 1px solid #a7f3d0;
    vertical-align: middle;
    margin-left: 8px;
  }
  .live-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background-color: #10b981;
    box-shadow: 0 0 8px #10b981;
    margin-right: 4px;
    vertical-align: middle;
  }
  .hosp-sub { font-size: 13px; color: #64748b; margin-top: 3px; font-weight: 500; }

  .igd-pill {
    display: inline-block;
    background-color: #fff1f2;
    border: 1px solid #fecdd3;
    padding: 7px 12px;
    border-radius: 10px;
    color: #be123c;
    font-size: 12.5px;
    font-weight: 700;
    vertical-align: middle;
  }
  .pulse-icon {
    display: inline-block;
    color: #e11d48;
    margin-right: 4px;
    -webkit-animation: pulse 1.8s infinite;
    animation: pulse 1.8s infinite;
  }
  .clock-box {
    display: inline-block;
    background-color: #ffffff;
    border: 1px solid #e2e8f0;
    padding: 5px 14px;
    border-radius: 10px;
    text-align: right;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.03);
    vertical-align: middle;
    margin-left: 8px;
  }
  .clock-time {
    font-size: 18px;
    font-weight: 900;
    color: #0d9488;
    letter-spacing: 0.03em;
    font-family: 'Courier New', Courier, monospace;
  }
  .clock-date { font-size: 11px; color: #64748b; font-weight: 600; }
  .ctrl-btn {
    display: inline-block;
    background-color: #ffffff;
    border: 1px solid #e2e8f0;
    color: #475569;
    padding: 8px 12px;
    border-radius: 10px;
    cursor: pointer;
    font-size: 12.5px;
    font-weight: 700;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.03);
    vertical-align: middle;
    margin-left: 6px;
  }
  .ctrl-btn-info {
    background-color: #f0fdfa;
    border: 1px solid #99f6e4;
    color: #0f766e;
    box-shadow: 0 2px 4px rgba(15, 118, 110, 0.08);
  }
  .ctrl-btn-paused {
    background-color: #fffbeb;
    border: 1.5px solid #f59e0b;
    color: #b45309;
  }

  .kpi-section { padding: 10px 20px 6px 20px; }
  .kpi-table { width: 100%; table-layout: fixed; border-spacing: 12px 0; }
  .kpi-card { border-radius: 16px; padding: 16px 18px; vertical-align: top; }
  .kpi-label { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 6px; }
  .kpi-value { font-size: 36px; font-weight: 900; line-height: 1; }
  .kpi-unit { font-size: 13px; font-weight: 700; margin-left: 4px; }
  .kpi-desc { font-size: 11.5px; margin-top: 6px; font-weight: 600; }
  .bor-track { width: 100%; height: 7px; background-color: #e2e8f0; border-radius: 999px; margin-top: 8px; overflow: hidden; }
  .bor-fill { height: 7px; border-radius: 999px; }

  .beds-viewport { padding: 4px 28px 12px 28px; overflow: hidden; position: relative; width: 100%; }
  .marquee-track {
    white-space: nowrap;
    width: max-content;
    width: -webkit-max-content;
    font-size: 0;
    -webkit-backface-visibility: hidden;
    backface-visibility: hidden;
  }
  .marquee-track-animated {
    -webkit-animation: bedMarqueeScroll <?php echo (float)$scrollDuration; ?>s linear infinite;
    animation: bedMarqueeScroll <?php echo (float)$scrollDuration; ?>s linear infinite;
  }
  .marquee-set { display: inline-block; vertical-align: top; white-space: nowrap; font-size: 0; }
  .bed-card {
    display: inline-block;
    vertical-align: top;
    white-space: normal;
    font-size: 14px;
    width: 348px;
    margin-right: 20px;
    background-color: #ffffff;
    border: 1.5px solid #e2e8f0;
    border-radius: 24px;
    padding: 20px 18px;
    box-shadow: 0 10px 25px -4px rgba(15, 23, 42, 0.06), 0 2px 6px -1px rgba(15, 23, 42, 0.02);
    -webkit-transition: -webkit-transform 0.2s ease, box-shadow 0.2s ease;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }
  .bed-card:hover {
    -webkit-transform: translateY(-4px);
    transform: translateY(-4px);
    box-shadow: 0 14px 30px -4px rgba(13, 148, 136, 0.14), 0 4px 10px -2px rgba(15, 23, 42, 0.06);
  }
  .bed-card-full { border: 2px solid #fecaca; box-shadow: 0 6px 20px rgba(239, 68, 68, 0.08); }
  .bed-card-full:hover { box-shadow: 0 12px 28px rgba(239, 68, 68, 0.16); }
  .card-badges { margin-bottom: 10px; }
  .class-badge { display: inline-block; padding: 5px 12px; border-radius: 10px; font-size: 13px; font-weight: 800; letter-spacing: 0.04em; vertical-align: middle; }
  .class-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
  .gender-badge { float: right; font-size: 11.5px; font-weight: 800; padding: 4px 10px; border-radius: 8px; }
  .room-name {
    font-size: 26px;
    font-weight: 900;
    color: #0f172a;
    margin-bottom: 12px;
    line-height: 1.22;
    letter-spacing: -0.025em;
    min-height: 64px;
    max-height: 64px;
    overflow: hidden;
  }
  .room-bor-row { font-size: 12px; color: #64748b; margin-bottom: 4px; font-weight: 700; }
  .progress-track { width: 100%; height: 8px; background-color: #e2e8f0; border-radius: 999px; overflow: hidden; }
  .progress-fill { height: 100%; border-radius: 999px; }
  .metric-box { border-radius: 14px; padding: 7px 12px; text-align: center; margin-bottom: 8px; }
  .metric-title { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; }
  .metric-val-row { margin: 1px 0; }
  .metric-num { font-size: 32px; font-weight: 900; line-height: 1; }
  .metric-unit { font-size: 13px; font-weight: 800; margin-left: 4px; }
  .metric-sub { font-size: 10.5px; font-weight: 600; }
  .status-strip {
    padding: 11px 12px;
    border-radius: 12px;
    font-size: 13.5px;
    font-weight: 900;
    text-align: center;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    margin-top: 4px;
  }

  .footer-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background-color: #ffffff;
    border-top: 1px solid #e2e8f0;
    padding: 10px 26px;
    box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.03);
    z-index: 40;
  }
  .footer-table { width: 100%; border-collapse: collapse; }
  .info-tag {
    display: inline-block;
    background-color: #0d9488;
    background: -webkit-linear-gradient(135deg, #0d9488 0%, #10b981 100%);
    background: linear-gradient(135deg, #0d9488 0%, #10b981 100%);
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 900;
    padding: 5px 12px;
    border-radius: 8px;
    letter-spacing: 0.04em;
    box-shadow: 0 2px 6px rgba(13, 148, 136, 0.25);
    white-space: nowrap;
  }
  .footer-marquee-cell { overflow: hidden; white-space: nowrap; padding-left: 14px; }
  .footer-marquee-text {
    display: inline-block;
    font-size: 13.5px;
    color: #334155;
    font-weight: 600;
    -webkit-animation: marquee 75s linear infinite;
    animation: marquee 75s linear infinite;
  }

  .modal-backdrop {
    display: none;
    position: fixed;
    top: 0; left: 0; right: 0; bottom: 0;
    background-color: rgba(15, 23, 42, 0.72);
    z-index: 100;
    padding: 24px;
  }
  .modal-box {
    background-color: #ffffff;
    border-radius: 20px;
    max-width: 680px;
    width: 100%;
    max-height: 88%;
    margin: 24px auto;
    border: 1px solid #e2e8f0;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
    overflow: hidden;
  }
  .modal-header { padding: 18px 24px; border-bottom: 1px solid #f1f5f9; background-color: #ffffff; }
  .modal-body { padding: 20px 24px; max-height: 520px; overflow-y: auto; font-size: 13px; color: #475569; }
  .modal-grid { width: 100%; border-spacing: 8px; }
  .modal-cell { width: 50%; padding: 12px; border-radius: 12px; vertical-align: top; }

  .error-box {
    margin: 12px 28px;
    padding: 14px 18px;
    background-color: #fef2f2;
    border: 1.5px solid #fecaca;
    border-radius: 12px;
    color: #991b1b;
    font-size: 13.5px;
    font-weight: 700;
  }

  @-webkit-keyframes bedMarqueeScroll {
    0% { -webkit-transform: translate3d(0, 0, 0); transform: translate3d(0, 0, 0); }
    100% { -webkit-transform: translate3d(-50%, 0, 0); transform: translate3d(-50%, 0, 0); }
  }
  @keyframes bedMarqueeScroll {
    0% { -webkit-transform: translate3d(0, 0, 0); transform: translate3d(0, 0, 0); }
    100% { -webkit-transform: translate3d(-50%, 0, 0); transform: translate3d(-50%, 0, 0); }
  }
  @-webkit-keyframes marquee {
    0% { -webkit-transform: translateX(100%); transform: translateX(100%); }
    100% { -webkit-transform: translateX(-100%); transform: translateX(-100%); }
  }
  @keyframes marquee {
    0% { -webkit-transform: translateX(100%); transform: translateX(100%); }
    100% { -webkit-transform: translateX(-100%); transform: translateX(-100%); }
  }
  @-webkit-keyframes pulse {
    0%, 100% { opacity: 1; -webkit-transform: scale(1); transform: scale(1); }
    50% { opacity: 0.75; -webkit-transform: scale(1.1); transform: scale(1.1); }
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.75; transform: scale(1.1); }
  }
</style>
</head>
<body>
<div class="app-shell">

  <header class="header-bar">
    <table class="header-table">
      <tr>
        <td style="width: 66px; vertical-align: middle;">
          <?php if (!empty($hospital['logo'])): ?>
            <div class="logo-box">
              <img src="<?php echo h($hospital['logo']); ?>" alt="Logo RS" style="max-width: 44px; max-height: 44px; vertical-align: middle;">
            </div>
          <?php else: ?>
            <div class="logo-box-fallback">RS</div>
          <?php endif; ?>
        </td>
        <td style="vertical-align: middle;">
          <div>
            <span class="hosp-title"><?php echo h($hospital['name']); ?></span>
            <span class="live-badge"><span class="live-dot"></span>LIVE REAL-TIME</span>
          </div>
          <div class="hosp-sub">
            <?php echo h($hospital['tagline']); ?>
            <span style="color: #cbd5e1;">&bull;</span>
            <span style="color: #0d9488; font-weight: 700;">Ketersediaan Kamar Rawat Inap</span>
          </div>
        </td>
        <td style="text-align: right; vertical-align: middle; white-space: nowrap;">
          <div class="igd-pill">
            <span class="pulse-icon">&#9829;</span>
            IGD 24 Jam: <strong><?php echo h($hospital['phone']); ?></strong>
          </div>

          <div class="clock-box">
            <div class="clock-time" id="tvClock"><?php echo date('H:i:s', $nowTs); ?> WIB</div>
            <div class="clock-date" id="tvDate"><?php echo h(formatTanggalIndo($nowTs)); ?></div>
          </div>

          <button type="button" class="ctrl-btn ctrl-btn-info" onclick="toggleInfoModal(true)" title="Lihat Profil &amp; Layanan Rumah Sakit">
            &#9432; Informasi RS
          </button>

          <?php if ($shouldScroll): ?>
          <button type="button" id="btnPauseScroll" class="ctrl-btn" onclick="toggleScrollPause()" title="Jeda / Lanjutkan Bergulir Otomatis">
            &#10074;&#10074; Jeda Gulir
          </button>
          <?php endif; ?>

          <a class="ctrl-btn" href="beds.php<?php echo $interval !== 30 ? '?interval=' . (int)$interval : ''; ?>" title="Perbarui Data Tempat Tidur">
            &#8635; Refresh
          </a>

          <button type="button" class="ctrl-btn" onclick="toggleFullscreen()" title="Mode Layar Penuh (TV Monitor)">
            &#9974; Layar Penuh
          </button>
        </td>
      </tr>
    </table>
  </header>

  <?php if ($dataError !== ''): ?>
    <div class="error-box"><?php echo h($dataError); ?></div>
  <?php endif; ?>

  <section class="kpi-section">
    <table class="kpi-table">
      <tr>
        <td class="kpi-card" style="background-color: #f0f9ff; background: -webkit-linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%); background: linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%); border: 1px solid #bae6fd; box-shadow: 0 4px 14px rgba(2, 132, 199, 0.05);">
          <div class="kpi-label" style="color: #0369a1;">Kapasitas Total</div>
          <div>
            <span class="kpi-value" style="color: #0369a1;"><?php echo (int)$totalBeds; ?></span>
            <span class="kpi-unit" style="color: #64748b;">Tempat Tidur</span>
          </div>
          <div class="kpi-desc" style="color: #0284c7;">Total seluruh ruang rawat inap RS</div>
        </td>

        <td class="kpi-card" style="background-color: #fffbeb; background: -webkit-linear-gradient(135deg, #fffbeb 0%, #ffffff 100%); background: linear-gradient(135deg, #fffbeb 0%, #ffffff 100%); border: 1px solid #fde68a; box-shadow: 0 4px 14px rgba(217, 119, 6, 0.05);">
          <div class="kpi-label" style="color: #b45309;">Jumlah Terpakai</div>
          <div>
            <span class="kpi-value" style="color: #d97706;"><?php echo (int)$totalOccupied; ?></span>
            <span class="kpi-unit" style="color: #92400e;">Pasien Dirawat</span>
          </div>
          <div class="kpi-desc" style="color: #b45309;">Sedang dalam perawatan medis</div>
        </td>

        <td class="kpi-card" style="background-color: #ecfdf5; background: -webkit-linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%); background: linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%); border: 1.5px solid #6ee7b7; box-shadow: 0 6px 18px rgba(16, 185, 129, 0.1);">
          <div class="kpi-label" style="color: #047857;">Sisa / Siap Pakai</div>
          <div>
            <span class="kpi-value" style="color: #059669;"><?php echo (int)$totalAvailable; ?></span>
            <span class="kpi-unit" style="color: #065f46;">TT Kosong</span>
          </div>
          <div class="kpi-desc" style="color: #047857; font-weight: 700;">&#10003; Siap ditempati pasien baru</div>
        </td>

        <td class="kpi-card" style="background-color: #eef2ff; background: -webkit-linear-gradient(135deg, #eef2ff 0%, #ffffff 100%); background: linear-gradient(135deg, #eef2ff 0%, #ffffff 100%); border: 1px solid #c7d2fe; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.05);">
          <div class="kpi-label" style="color: #4338ca;">Tingkat Keterisian (BOR)</div>
          <div>
            <span class="kpi-value" style="color: #4338ca;"><?php echo h($bor); ?>%</span>
            <span class="kpi-unit" style="color: #6366f1;">Okupansi</span>
          </div>
          <div class="bor-track">
            <?php
              $borNum = (float)$bor;
              $borColor = $borNum > 85 ? '#ef4444' : ($borNum > 70 ? '#f59e0b' : '#10b981');
              $borPctClamp = max(0, min(100, $borNum));
            ?>
            <div class="bor-fill" style="width: <?php echo $borPctClamp; ?>%; background-color: <?php echo $borColor; ?>;"></div>
          </div>
        </td>
      </tr>
    </table>
  </section>

  <main id="bedsViewport" class="beds-viewport" onmouseenter="setHoverPause(true)" onmouseleave="setHoverPause(false)">
    <?php if ($bedCount === 0): ?>
      <div style="width: 100%; background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 20px; padding: 48px 32px; text-align: center; color: #64748b;">
        <h3 style="font-size: 20px; color: #1e293b; font-weight: 800; margin-bottom: 6px;">Belum Ada Data Tempat Tidur</h3>
        <p style="font-size: 14px;">Data ketersediaan kamar rawat inap belum diisi atau sedang dalam proses pembaruan oleh petugas admisi.</p>
      </div>
    <?php else: ?>
      <div id="marqueeTrack" class="marquee-track <?php echo $shouldScroll ? 'marquee-track-animated' : ''; ?>">
        <div class="marquee-set">
          <?php foreach ($beds as $bed): ?>
            <?php echo renderBedCardHtml($bed); ?>
          <?php endforeach; ?>
        </div>
        <?php if ($shouldScroll): ?>
        <div class="marquee-set">
          <?php foreach ($beds as $bed): ?>
            <?php echo renderBedCardHtml($bed); ?>
          <?php endforeach; ?>
        </div>
        <?php endif; ?>
      </div>
    <?php endif; ?>
  </main>

  <footer class="footer-bar">
    <table class="footer-table">
      <tr>
        <td style="width: 120px; vertical-align: middle;">
          <span class="info-tag">INFORMASI RS</span>
        </td>
        <td class="footer-marquee-cell" style="vertical-align: middle;">
          <div class="footer-marquee-text">
            <?php echo h($hospital['runningText']); ?>
            &nbsp;&bull;&nbsp;
            <strong><?php echo h($hospital['name']); ?></strong>
            &nbsp;&bull;&nbsp;
            IGD &amp; Ambulans 24 Jam: <strong><?php echo h($hospital['phone']); ?></strong>
            &nbsp;&bull;&nbsp;
            Alamat: <?php echo h($hospital['address']); ?>
            &nbsp;&bull;&nbsp;
            Pendaftaran &amp; Informasi Online: <strong><?php echo h($hospital['website']); ?></strong>
            &nbsp;&bull;&nbsp;
            Jam Besuk Pasien: Siang 11.00 - 13.00 WIB &bull; Sore 17.00 - 19.00 WIB
          </div>
        </td>
      </tr>
    </table>
  </footer>

</div>

<div id="infoModal" class="modal-backdrop" onclick="if (event.target === this) toggleInfoModal(false);">
  <div class="modal-box">
    <div class="modal-header">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="vertical-align: middle;">
            <h3 style="font-size: 18px; font-weight: 800; color: #0f172a; margin: 0;">Informasi &amp; Profil Rumah Sakit</h3>
            <p style="font-size: 12px; color: #64748b; margin-top: 2px;"><?php echo h($hospital['name']); ?></p>
          </td>
          <td style="text-align: right; vertical-align: middle;">
            <button type="button" onclick="toggleInfoModal(false)" style="background: #f1f5f9; border: none; border-radius: 8px; padding: 6px 12px; cursor: pointer; color: #475569; font-weight: bold;">
              &#10005; Tutup
            </button>
          </td>
        </tr>
      </table>
    </div>
    <div class="modal-body">
      <div style="background: #f8fafc; padding: 14px; border-radius: 12px; border: 1px solid #e2e8f0; margin-bottom: 14px;">
        <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">Tentang Rumah Sakit</div>
        <p style="line-height: 1.55;">
          <strong><?php echo h($hospital['name']); ?></strong> merupakan rumah sakit rujukan dengan komitmen pelayanan kesehatan paripurna, profesionalisme medis, serta fasilitas teknologi terpadu untuk masyarakat.
        </p>
      </div>

      <div style="font-size: 14px; font-weight: 800; color: #0f172a; margin-bottom: 6px;">Jadwal Layanan Utama</div>
      <table class="modal-grid">
        <tr>
          <td class="modal-cell" style="border: 1px solid #fecdd3; background: #fff1f2;">
            <div style="font-weight: 800; color: #be123c; margin-bottom: 3px;">IGD &amp; Ambulans Siaga</div>
            <div>Buka <strong>24 Jam Nonstop</strong> setiap hari termasuk hari libur.</div>
          </td>
          <td class="modal-cell" style="border: 1px solid #a7f3d0; background: #ecfdf5;">
            <div style="font-weight: 800; color: #065f46; margin-bottom: 3px;">Admisi &amp; Rawat Inap</div>
            <div>Pendaftaran kamar rawat inap buka <strong>24 Jam</strong> di loket admisi.</div>
          </td>
        </tr>
        <tr>
          <td class="modal-cell" style="border: 1px solid #bae6fd; background: #f0f9ff;">
            <div style="font-weight: 800; color: #0369a1; margin-bottom: 3px;">Poliklinik Rawat Jalan</div>
            <div>Senin s.d. Sabtu: <strong>08.00 - 20.00 WIB</strong>.</div>
          </td>
          <td class="modal-cell" style="border: 1px solid #c7d2fe; background: #eef2ff;">
            <div style="font-weight: 800; color: #3730a3; margin-bottom: 3px;">Jam Besuk Pasien</div>
            <div>Siang: <strong>11.00 - 13.00 WIB</strong> | Sore: <strong>17.00 - 19.00 WIB</strong>.</div>
          </td>
        </tr>
      </table>

      <div style="margin-top: 12px; padding: 12px; background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 10px; color: #0f766e;">
        <strong>Alamat:</strong> <?php echo h($hospital['address']); ?><br>
        <strong>Telepon / IGD:</strong> <?php echo h($hospital['phone']); ?> &bull; <strong>Web:</strong> <?php echo h($hospital['website']); ?>
      </div>
    </div>
  </div>
</div>

<script type="text/javascript">
(function() {
  var isPaused = false;
  var isHovered = false;
  var serverNowMs = <?php echo ($nowTs * 1000); ?>;
  var clientLoadMs = (new Date()).getTime();
  var offsetMs = serverNowMs - clientLoadMs;

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function updateClock() {
    var el = document.getElementById('tvClock');
    if (!el) return;
    var now = new Date((new Date()).getTime() + offsetMs);
    el.innerHTML = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds()) + ' WIB';
  }

  function resizeCards() {
    var vp = document.getElementById('bedsViewport');
    if (!vp) return;
    var availableWidth = vp.clientWidth - 56;
    if (availableWidth < 300) return;
    var gap = 20;
    var cardWidth = Math.max(240, Math.floor((availableWidth - (4 * gap)) / 5));
    var cards = vp.getElementsByClassName ? vp.getElementsByClassName('bed-card') : [];
    for (var i = 0; i < cards.length; i++) {
      cards[i].style.width = cardWidth + 'px';
      cards[i].style.minWidth = cardWidth + 'px';
      cards[i].style.maxWidth = cardWidth + 'px';
    }
  }

  function applyPlayState() {
    var track = document.getElementById('marqueeTrack');
    if (!track) return;
    var state = (isPaused || isHovered) ? 'paused' : 'running';
    track.style.webkitAnimationPlayState = state;
    track.style.animationPlayState = state;
  }

  window.toggleScrollPause = function() {
    isPaused = !isPaused;
    var btn = document.getElementById('btnPauseScroll');
    if (btn) {
      if (isPaused) {
        btn.className = 'ctrl-btn ctrl-btn-paused';
        btn.innerHTML = '&#9658; Lanjutkan Gulir';
      } else {
        btn.className = 'ctrl-btn';
        btn.innerHTML = '&#10074;&#10074; Jeda Gulir';
      }
    }
    applyPlayState();
  };

  window.setHoverPause = function(hovered) {
    isHovered = !!hovered;
    applyPlayState();
  };

  window.toggleInfoModal = function(show) {
    var modal = document.getElementById('infoModal');
    if (!modal) return;
    modal.style.display = show ? 'block' : 'none';
  };

  window.toggleFullscreen = function() {
    var doc = document;
    var docEl = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    } else {
      if (doc.exitFullscreen) {
        doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    }
  };

  resizeCards();
  if (window.addEventListener) {
    window.addEventListener('resize', resizeCards, false);
  } else if (window.attachEvent) {
    window.attachEvent('onresize', resizeCards);
  }

  if (window.setInterval) {
    window.setInterval(updateClock, 1000);
  }
})();
</script>
</body>
</html>
