<?php
/**
 * Khanza Bed API Bridge (Read-Only)
 *
 * Pasang file ini di server SIMRS Khanza (Apache/Nginx + PHP).
 * Mengambil ringkasan ketersediaan tempat tidur dari tabel `kamar` & `bangsal`
 * dan mengembalikannya dalam format JSON untuk dikonsumsi oleh server antreanrs.
 */

date_default_timezone_set('Asia/Jakarta');
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

function loadEnv($path) {
    $cfg = array(
        'DB_HOST' => '127.0.0.1',
        'DB_PORT' => '3306',
        'DB_USER' => 'root',
        'DB_PASSWORD' => '',
        'DB_NAME' => 'sik',
        'API_KEY' => '',
    );
    if (file_exists($path) && is_readable($path)) {
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines !== false) {
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || strpos($line, '#') === 0) continue;
                $eq = strpos($line, '=');
                if ($eq !== false) {
                    $k = trim(substr($line, 0, $eq));
                    $v = trim(substr($line, $eq + 1));
                    if (strlen($v) >= 2 && (($v[0] === '"' && $v[strlen($v) - 1] === '"') || ($v[0] === "'" && $v[strlen($v) - 1] === "'"))) {
                        $v = substr($v, 1, -1);
                    }
                    $cfg[$k] = $v;
                }
            }
        }
    }
    return $cfg;
}

$env = loadEnv(__DIR__ . '/.env');

// Validasi API Key opsional (disarankan jika server dapat diakses dari jaringan luar)
if (!empty($env['API_KEY'])) {
    $providedKey = '';
    if (!empty($_SERVER['HTTP_X_API_KEY'])) {
        $providedKey = trim($_SERVER['HTTP_X_API_KEY']);
    } elseif (!empty($_SERVER['HTTP_AUTHORIZATION']) && preg_match('/^Bearer\s+(.+)$/i', $_SERVER['HTTP_AUTHORIZATION'], $m)) {
        $providedKey = trim($m[1]);
    } elseif (!empty($_GET['api_key'])) {
        $providedKey = trim($_GET['api_key']);
    }

    if (!hash_equals($env['API_KEY'], $providedKey)) {
        http_response_code(401);
        echo json_encode(array(
            'success' => false,
            'error' => 'Unauthorized: API Key tidak valid.',
        ));
        exit;
    }
}

try {
    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $env['DB_HOST'],
        $env['DB_PORT'],
        $env['DB_NAME']
    );
    $pdo = new PDO($dsn, $env['DB_USER'], $env['DB_PASSWORD'], array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ));

    // Query standar SIMRS Khanza: tabel `kamar` join `bangsal` (hanya kamar aktif statusdata = '1')
    $sql = "
        SELECT
            CONCAT(k.kd_bangsal, '::', k.kelas) AS id,
            k.kd_bangsal AS kdBangsal,
            b.nm_bangsal AS roomName,
            k.kelas AS bedClass,
            COUNT(*) AS total,
            SUM(CASE WHEN UPPER(k.status) = 'ISI' THEN 1 ELSE 0 END) AS occupied,
            SUM(CASE WHEN UPPER(k.status) = 'KOSONG' THEN 1 ELSE 0 END) AS available
        FROM kamar k
        INNER JOIN bangsal b ON b.kd_bangsal = k.kd_bangsal
        WHERE k.statusdata = '1'
        GROUP BY k.kd_bangsal, b.nm_bangsal, k.kelas
        ORDER BY b.nm_bangsal ASC, k.kelas ASC
    ";

    $stmt = $pdo->query($sql);
    $rows = $stmt->fetchAll();

    $beds = array();
    $idx = 1;
    foreach ($rows as $row) {
        $total = (int)$row['total'];
        $occupied = (int)$row['occupied'];
        $available = (int)$row['available'];

        // Status lain di Khanza (misal DIBERSIHKAN/DIBOOKING) tidak dihitung sebagai kosong
        if ($available < 0) $available = 0;

        $beds[] = array(
            'id' => (string)$row['id'],
            'kdBangsal' => (string)$row['kdBangsal'],
            'roomName' => (string)$row['roomName'],
            'bedClass' => (string)$row['bedClass'],
            'total' => $total,
            'occupied' => $occupied,
            'available' => $available,
            'gender' => 'Semua',
            'sortOrder' => $idx++,
            'updatedAt' => date('c'),
        );
    }

    echo json_encode(array(
        'success' => true,
        'source' => 'khanza',
        'updatedAt' => date('c'),
        'count' => count($beds),
        'beds' => $beds,
    ), JSON_UNESCAPED_UNICODE);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(array(
        'success' => false,
        'error' => 'Gagal mengambil data kamar Khanza: ' . $e->getMessage(),
    ));
}
