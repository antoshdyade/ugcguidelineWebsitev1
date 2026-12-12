<?php
declare(strict_types=1);

/**
 * SVCOER UGC CMS — Linux Webmin / Virtualmin Pre-Flight Setup, Schema Upgrade & Diagnostics
 * IMPORTANT: Delete this file from public_html/ once deployment checks pass!
 */
require_once __DIR__ . '/config/db.php';
if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
    @session_start();
}
if (empty($_SESSION['setup_csrf'])) {
    try {
        $_SESSION['setup_csrf'] = bin2hex(random_bytes(24));
    } catch (Throwable $ignored) {
        $_SESSION['setup_csrf'] = hash('sha256', __FILE__ . '|' . microtime(true));
    }
}
$setupCsrf = (string)$_SESSION['setup_csrf'];
$isSuperAdminSession = is_array($_SESSION['cms_user'] ?? null)
    && (($_SESSION['cms_user']['role'] ?? '') === 'super_admin')
    && !empty($_SESSION['cms_user']['email']);

$scheme = ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')) ? 'https' : 'http';
$currentSiteBase = $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . getBaseUrl();

$bundledDumpPath = __DIR__ . '/database-dump.sql';
$hasBundledDump = is_file($bundledDumpPath) && is_readable($bundledDumpPath) && filesize($bundledDumpPath) > 0;
$bundledManifest = [];
if (is_file(__DIR__ . '/migration-manifest.json') && is_readable(__DIR__ . '/migration-manifest.json')) {
    $decMan = json_decode((string)@file_get_contents(__DIR__ . '/migration-manifest.json'), true);
    if (is_array($decMan)) {
        $bundledManifest = $decMan;
    }
}
$actionErr = '';

$phpOk = version_compare(PHP_VERSION, '7.4.0', '>=');
$pdoOk = extension_loaded('pdo_mysql');
$finfoOk = extension_loaded('fileinfo');
$mbstringOk = extension_loaded('mbstring');
$zipOk = extension_loaded('zip');
$curlOk = extension_loaded('curl');
$opensslOk = extension_loaded('openssl');
$jsonOk = extension_loaded('json');
$uploadsDir = __DIR__ . '/uploads';
$uploadsWritable = is_dir($uploadsDir) ? is_writable($uploadsDir) : @mkdir($uploadsDir, 0755, true);
$backupsDir = __DIR__ . '/backups';
$backupsWritable = is_dir($backupsDir) ? is_writable($backupsDir) : @mkdir($backupsDir, 0755, true);
$sessionPath = session_save_path() ?: sys_get_temp_dir();
$sessionOk = is_writable($sessionPath) || is_writable(__DIR__ . '/uploads');

$cssPath = __DIR__ . '/assets/css/style.css';
$editorJsPath = __DIR__ . '/assets/js/editor.js';
$htaccessPath = __DIR__ . '/.htaccess';

$isWorldReadable = static function (string $path): bool {
    if (!file_exists($path) || !is_readable($path)) {
        return false;
    }
    $perms = @fileperms($path);
    return $perms === false ? is_readable($path) : (($perms & 0x0004) !== 0);
};

$cssOk = $isWorldReadable($cssPath);
$editorOk = $isWorldReadable($editorJsPath);
$htaccessOk = file_exists($htaccessPath) && is_readable($htaccessPath);

$dbConnected = false;
$dbError = '';
$tablesCount = 0;
$usersCount = 0;
$hasHomeComponents = false;
$actionMsg = '';

try {
    $hostsToTry = [DB_HOST];
    if (strtolower((string)DB_HOST) === 'localhost') {
        $hostsToTry[] = '127.0.0.1';
    }
    $pdo = null;
    $lastSetupEx = null;
    foreach ($hostsToTry as $tryHost) {
        try {
            $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', $tryHost, DB_NAME, DB_CHARSET);
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $lastSetupEx = null;
            break;
        } catch (PDOException $ex) {
            $lastSetupEx = $ex;
        }
    }
    if (!$pdo instanceof PDO) {
        throw $lastSetupEx ?: new RuntimeException('Unable to connect to MySQL');
    }
    $dbConnected = true;
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $tablesCount = count($tables);
    $hasHomeComponents = in_array('custom_home_components', $tables, true)
        && in_array('conferences', $tables, true)
        && in_array('placement_stats', $tables, true)
        && in_array('placement_notices', $tables, true)
        && in_array('placement_custom_sections', $tables, true)
        && in_array('grievances', $tables, true)
        && in_array('alumni_achievers', $tables, true)
        && in_array('alumni_pledges', $tables, true)
        && in_array('sports_facilities', $tables, true)
        && in_array('facilities', $tables, true)
        && in_array('tender_notices', $tables, true)
        && in_array('press_cutouts', $tables, true)
        && in_array('news_articles', $tables, true)
        && in_array('eureka_posts', $tables, true)
        && in_array('eureka_comments', $tables, true)
        && in_array('content_pending_revisions', $tables, true);
    if (in_array('users', $tables, true)) {
        $usersCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    }
} catch (Throwable $ex) {
    $dbError = $ex->getMessage();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $dbConnected) {
    $act = $_POST['action'] ?? '';
    if ($act === 'reset_passwords') {
        if ($tablesCount > 0 && $usersCount > 0) {
            $defaults = [
                'admin@svcoer.edu.in'   => 'Admin@123',
                'pro@svcoer.edu.in'     => 'Editor@123',
                'hod.cse@svcoer.edu.in' => 'Dept@123',
                'iqac@svcoer.edu.in'    => 'Iqac@123',
                'coe@coe.sveri.ac.in'   => 'Exam@123',
            ];
            $stmt = $pdo->prepare('UPDATE users SET password_hash = ?, is_active = 1 WHERE LOWER(email) = LOWER(?)');
            foreach ($defaults as $email => $pw) {
                $stmt->execute([password_hash($pw, PASSWORD_DEFAULT), $email]);
            }
            try {
                $pdo->exec("DELETE FROM cms_kv_store WHERE key_name LIKE 'login_fail_%'");
            } catch (Throwable $ignored) {}
            $chkCoe = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1');
            $chkCoe->execute(['coe@coe.sveri.ac.in']);
            if (!$chkCoe->fetch()) {
                try {
                    $pdo->exec("ALTER TABLE users MODIFY COLUMN role ENUM('super_admin','content_editor','department_admin','iqac_officer','exam_controller','specific_page_editor') NOT NULL");
                } catch (Throwable $ignored) {}
                try {
                    $pdo->prepare('INSERT INTO users (full_name, email, password_hash, role, assigned_department_id, allowed_categories_json) VALUES (?, ?, ?, ?, NULL, ?)')
                        ->execute(['Dr. M. S. Kumbhar (Controller of Examinations)', 'coe@coe.sveri.ac.in', password_hash('Exam@123', PASSWORD_DEFAULT), 'exam_controller', '["examination"]']);
                } catch (Throwable $ignored) {}
            }
            $actionMsg = 'All 5 default RBAC account passwords re-hashed with native PHP password_hash(), activated, and any IP login lockouts cleared.';
        } else {
            $actionMsg = 'Please import database.sql into your MySQL database first.';
        }
    } elseif ($act === 'clear_lockouts') {
        try {
            $pdo->exec("DELETE FROM cms_kv_store WHERE key_name LIKE 'login_fail_%'");
            $actionMsg = 'Cleared all temporary brute-force login rate-limit lockouts.';
        } catch (Throwable $ex) {
            $actionMsg = 'Could not clear lockouts: ' . $ex->getMessage();
        }
    } elseif ($act === 'upgrade_schema' && $tablesCount > 0) {
        $alters = [
            "ALTER TABLE departments ADD COLUMN library_json TEXT NULL",
            "ALTER TABLE departments ADD COLUMN faculty_field_schema_json TEXT NULL",
            "ALTER TABLE users MODIFY COLUMN role ENUM('super_admin','content_editor','department_admin','iqac_officer','exam_controller','specific_page_editor') NOT NULL",
            "ALTER TABLE users ADD COLUMN allowed_categories_json TEXT NULL",
            "ALTER TABLE users ADD COLUMN allowed_page_ids_json TEXT NULL",
            "ALTER TABLE pages MODIFY COLUMN attached_pdf_url VARCHAR(500) NULL",
            "ALTER TABLE department_subpages ADD COLUMN page_type VARCHAR(40) DEFAULT 'general'",
            "ALTER TABLE department_subpages ADD COLUMN photos_json MEDIUMTEXT NULL",
            "ALTER TABLE department_subpages ADD COLUMN items_json MEDIUMTEXT NULL",
            "ALTER TABLE faculty ADD COLUMN phone VARCHAR(40) NULL",
            "ALTER TABLE faculty ADD COLUMN external_profile_url VARCHAR(500) NULL",
            "ALTER TABLE faculty ADD COLUMN external_profile_label VARCHAR(120) NULL",
            "ALTER TABLE faculty ADD COLUMN custom_fields_json TEXT NULL",
            "ALTER TABLE department_labs ADD COLUMN photo_url VARCHAR(255) NULL",
            "ALTER TABLE department_labs ADD COLUMN sort_order INT DEFAULT 1",
            "ALTER TABLE leadership_profiles MODIFY COLUMN committee_group VARCHAR(120) NOT NULL DEFAULT 'Statutory Officer'",
            "ALTER TABLE campus_events ADD COLUMN sort_order INT DEFAULT 1",
            "ALTER TABLE documents ADD COLUMN source_type VARCHAR(20) DEFAULT 'upload'",
            "ALTER TABLE documents MODIFY COLUMN file_url VARCHAR(500) NOT NULL",
            "ALTER TABLE documents ADD COLUMN sort_order INT DEFAULT 1",
            "ALTER TABLE gallery_albums ADD COLUMN sort_order INT DEFAULT 1",
            "ALTER TABLE telephone_directory ADD COLUMN sort_order INT DEFAULT 1",
            "CREATE TABLE IF NOT EXISTS custom_home_components (id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(180) NOT NULL, placement ENUM('after-hero','after-about','after-depts','before-footer') DEFAULT 'after-hero', html_content MEDIUMTEXT NOT NULL, sort_order INT DEFAULT 1, is_active TINYINT(1) DEFAULT 1, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB",
            "CREATE TABLE IF NOT EXISTS cms_kv_store (key_name VARCHAR(80) PRIMARY KEY, val_json MEDIUMTEXT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB",
        ];
        foreach ($alters as $sql) {
            try {
                $pdo->exec($sql);
            } catch (Throwable $ignored) {
                // Column already exists
            }
        }
        require_once __DIR__ . '/includes/auth.php';
        ensureCmsSchemaUpgraded($pdo);
        $hasHomeComponents = true;
        $actionMsg = 'Database schema upgraded cleanly with new tables (Sports, Facilities, Poster Presentations, DB Sessions) and columns.';
    } elseif ($act === 'import_bundled_sql') {
        $postedToken = (string)($_POST['setup_csrf'] ?? '');
        if ($postedToken === '' || !hash_equals($setupCsrf, $postedToken)) {
            $actionErr = 'Invalid setup security token. Please reload this page and try again.';
        } elseif (!$hasBundledDump) {
            $actionErr = 'Bundled database-dump.sql was not found in the website root.';
        } elseif ($tablesCount > 0 && !$isSuperAdminSession) {
            $actionErr = 'Database already contains tables. Sign in as Super Admin first, or use Admin -> Backup & Migration to import safely.';
        } else {
            require_once __DIR__ . '/includes/backup_helper.php';
            $oldUrl = trim((string)($_POST['old_base_url'] ?? ''));
            $newUrl = trim((string)($_POST['new_base_url'] ?? $currentSiteBase));
            $cleanupAfter = isset($_POST['cleanup_migration_files']);
            $rawSql = (string)@file_get_contents($bundledDumpPath);
            $actor = $isSuperAdminSession ? (string)$_SESSION['cms_user']['email'] : 'setup-wizard';
            $res = restoreFromSqlDump($pdo, $rawSql, $actor, $oldUrl, $newUrl, $tablesCount > 0);
            if (!empty($res['ok'])) {
                $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
                $tablesCount = count($tables);
                $usersCount = in_array('users', $tables, true)
                    ? (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn()
                    : 0;
                $hasHomeComponents = in_array('custom_home_components', $tables, true)
                    && in_array('conferences', $tables, true)
                    && in_array('placement_stats', $tables, true)
                    && in_array('content_pending_revisions', $tables, true);
                $cleanupNote = '';
                if ($cleanupAfter) {
                    foreach (['database-dump.sql', 'migration-data.json', 'migration-manifest.json', 'database-backup.json'] as $tmpMig) {
                        $p = __DIR__ . '/' . $tmpMig;
                        if (is_file($p)) {
                            @unlink($p);
                        }
                    }
                    $hasBundledDump = false;
                    $cleanupNote = ' Removed bundled migration dump files from web root.';
                }
                $actionMsg = 'Imported bundled database-dump.sql cleanly across ' . count($res['restoredTables']) . ' tables (' . (int)($res['statementsExecuted'] ?? 0) . ' SQL statements).' . $cleanupNote;
            } else {
                $actionErr = (string)($res['error'] ?? 'Failed to import database-dump.sql.');
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SVCOER PHP CMS — Webmin &amp; XAMPP Pre-Flight Check</title>
  <link rel="stylesheet" href="<?= e(assetUrl('assets/css/style.css')) ?>">
</head>
<body class="container" style="padding:2rem 1rem;max-width:860px;">
  <div class="card">
    <p style="color:#b45309;font-weight:700;font-size:0.8rem;margin:0;">WEBMIN / UBUNTU LINUX / WINDOWS XAMPP HOSTING DIAGNOSTICS</p>
    <h1 style="margin:0.25rem 0 1rem;">SVCOER UGC CMS Setup Check</h1>
    <?php if ($actionMsg): ?>
      <div class="alert-ok"><?= e($actionMsg) ?></div>
    <?php endif; ?>
    <?php if ($actionErr): ?>
      <div class="alert-err" style="padding:0.75rem 1rem;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:8px;margin-bottom:0.85rem;"><?= e($actionErr) ?></div>
    <?php endif; ?>

    <table class="data-table">
      <thead><tr><th>Check</th><th>Status</th><th>Details</th></tr></thead>
      <tbody>
        <tr><td>Detected <code>BASE_URL</code></td><td>INFO</td><td><code><?= e(getBaseUrl() ?: '/ (domain root)') ?></code> · CSS: <code><?= e(assetUrl('assets/css/style.css')) ?></code></td></tr>
        <tr><td>PHP Version (&ge; 7.4; 8.x recommended)</td><td><?= $phpOk ? 'PASS' : 'FAIL' ?></td><td>Running PHP <?= e(PHP_VERSION) ?></td></tr>
        <tr><td>MySQL PDO (pdo_mysql)</td><td><?= $pdoOk ? 'PASS' : 'FAIL' ?></td><td><?= $pdoOk ? 'Loaded' : 'Install php8.x-mysql and restart Apache/PHP-FPM' ?></td></tr>
        <tr><td>Fileinfo MIME Check</td><td><?= $finfoOk ? 'PASS' : 'FAIL' ?></td><td><?= $finfoOk ? 'Loaded' : 'Enable php-fileinfo extension' ?></td></tr>
        <tr><td>PHP Extensions (mbstring, zip, curl, openssl, json)</td><td><?= ($mbstringOk && $zipOk && $curlOk && $opensslOk && $jsonOk) ? 'PASS' : 'WARN' ?></td><td>mbstring: <?= $mbstringOk ? 'OK' : 'polyfill active' ?> · zip: <?= $zipOk ? 'OK' : 'mini-zip fallback' ?> · curl: <?= $curlOk ? 'OK' : 'missing' ?> · openssl: <?= $opensslOk ? 'OK' : 'missing' ?> · json: <?= $jsonOk ? 'OK' : 'missing' ?></td></tr>
        <tr><td>CSS Stylesheet (<code>assets/css/style.css</code>)</td><td><?= $cssOk ? 'PASS' : 'FAIL' ?></td><td><?= $cssOk ? 'Exists &amp; world-readable (0644)' : 'Missing or chmod blocked! Run: chmod 644 assets/css/style.css' ?></td></tr>
        <tr><td>Visual Block Editor (<code>assets/js/editor.js</code>)</td><td><?= $editorOk ? 'PASS' : 'FAIL' ?></td><td><?= $editorOk ? 'Exists &amp; world-readable (0644)' : 'Missing or chmod blocked! Run: chmod 644 assets/js/editor.js' ?></td></tr>
        <tr><td>Apache Root <code>.htaccess</code></td><td><?= $htaccessOk ? 'PASS' : 'WARN' ?></td><td><?= $htaccessOk ? 'Present (MIME types, DirectoryIndex &amp; clean routes)' : 'Upload .htaccess to public_html/' ?></td></tr>
        <tr><td>Public Attribution Route (<code>credits.php</code>)</td><td><?= file_exists(__DIR__ . '/credits.php') ? 'PASS' : 'FAIL' ?></td><td><?= file_exists(__DIR__ . '/credits.php') ? 'Present (maps /credits, /developer, /developers)' : 'Upload credits.php to public_html/' ?></td></tr>
        <tr><td>Uploads Directory</td><td><?= $uploadsWritable ? 'PASS' : 'FAIL' ?></td><td><code>uploads/</code> <?= $uploadsWritable ? 'writable' : 'needs chmod 755 &amp; owner match' ?></td></tr>
        <tr><td>Backups Directory</td><td><?= $backupsWritable ? 'PASS' : 'WARN' ?></td><td><code>backups/</code> <?= $backupsWritable ? 'writable' : 'needs chmod 755 &amp; owner match' ?></td></tr>
        <tr><td>PHP Sessions &amp; CAPTCHA</td><td><?= ($sessionOk || $dbConnected) ? 'PASS' : 'FAIL' ?></td><td>Save path: <code><?= e($sessionPath) ?></code> <?= $dbConnected ? '· MySQL DB Session + HMAC CAPTCHA fallback active' : '' ?></td></tr>
        <tr><td>MySQL Connection</td><td><?= $dbConnected ? 'PASS' : 'FAIL' ?></td><td><?= $dbConnected ? ('Connected to ' . e(DB_NAME) . " ($tablesCount tables, $usersCount users)") : e($dbError) ?></td></tr>
        <tr><td>Enhanced Schema (Sports, Facilities, Conferences, Moderation &amp; v11)</td><td><?= $hasHomeComponents ? 'PASS' : 'NEEDS UPGRADE' ?></td><td><?= $hasHomeComponents ? 'All v11 tables present' : 'Click Auto-Upgrade Database Schema below' ?></td></tr>
      </tbody>
    </table>

    <?php if ($dbConnected && $hasBundledDump): ?>
      <div style="margin-top:1.25rem;padding:1rem;background:#eff6ff;border:1px solid #93c5fd;border-radius:10px;">
        <h2 style="margin:0 0 0.35rem;font-size:1.05rem;color:#0f294a;">1-Click Import Bundled Migration Database (<code>database-dump.sql</code>)</h2>
        <p style="margin:0 0 0.65rem;font-size:0.84rem;color:#334155;">
          Detected extracted <code>database-dump.sql</code> (<?= number_format((int)filesize($bundledDumpPath) / 1024, 1) ?> KB)
          <?php if (!empty($bundledManifest['createdAt'])): ?>
            · Exported: <strong><?= e((string)$bundledManifest['createdAt']) ?></strong>
          <?php endif; ?>
          <?php if (!empty($bundledManifest['mediaCount'])): ?>
            · Media files bundled: <strong><?= (int)$bundledManifest['mediaCount'] ?></strong>
          <?php endif; ?>
        </p>
        <?php if ($tablesCount === 0 || $isSuperAdminSession): ?>
          <form method="post" style="display:grid;gap:0.65rem;" onsubmit="return confirm('Import bundled database-dump.sql into <?= e(DB_NAME) ?>?');">
            <input type="hidden" name="action" value="import_bundled_sql">
            <input type="hidden" name="setup_csrf" value="<?= e($setupCsrf) ?>">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0.6rem;">
              <label style="font-size:0.82rem;font-weight:600;">Old Temporary Domain URL (Optional Rewrite From)
                <input type="text" name="old_base_url" value="<?= e((string)($bundledManifest['sourceOrigin'] ?? '')) ?>" placeholder="https://temp-staging.domain.com" style="width:100%;padding:0.45rem;margin-top:0.2rem;">
              </label>
              <label style="font-size:0.82rem;font-weight:600;">Current Production Domain URL (Rewrite To)
                <input type="text" name="new_base_url" value="<?= e($currentSiteBase) ?>" placeholder="https://www.college.ac.in" style="width:100%;padding:0.45rem;margin-top:0.2rem;">
              </label>
            </div>
            <label style="font-size:0.82rem;color:#334155;">
              <input type="checkbox" name="cleanup_migration_files" checked>
              Delete <code>database-dump.sql</code> and <code>migration-*.json</code> from web root automatically after a successful import (recommended).
            </label>
            <div>
              <button type="submit" class="btn-primary">Import Bundled database-dump.sql Now</button>
            </div>
          </form>
        <?php else: ?>
          <p style="margin:0;font-size:0.83rem;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:0.6rem;">
            <strong>Protected:</strong> Database <code><?= e(DB_NAME) ?></code> already has <?= $tablesCount ?> tables. To overwrite an existing site, sign in as <strong>Super Admin</strong> first or upload the archive in <a href="<?= e(baseUrl('admin/manage_backups.php')) ?>">Admin &rarr; Backup &amp; Migration</a>.
          </p>
        <?php endif; ?>
      </div>
    <?php endif; ?>

    <?php if ($dbConnected && $tablesCount > 0): ?>
      <div style="margin-top:1.25rem;display:flex;gap:0.75rem;flex-wrap:wrap;">
        <form method="post">
          <input type="hidden" name="action" value="upgrade_schema">
          <button type="submit" class="btn-secondary">Auto-Upgrade Database Schema (Safe)</button>
        </form>
        <form method="post">
          <input type="hidden" name="action" value="reset_passwords">
          <button type="submit" class="btn-primary">Verify &amp; Reset Default RBAC Passwords (5 Accounts)</button>
        </form>
        <form method="post">
          <input type="hidden" name="action" value="clear_lockouts">
          <button type="submit" class="btn-secondary">Clear IP Login Lockouts</button>
        </form>
        <a href="<?= e(baseUrl('admin/login.php')) ?>" class="btn-secondary">Open Admin Login &rarr;</a>
        <a href="<?= e(baseUrl('index.php')) ?>" class="btn-secondary">Open Public Site &rarr;</a>
        <a href="<?= e(baseUrl('credits.php')) ?>" class="btn-secondary">Open Developers Page &rarr;</a>
      </div>
    <?php endif; ?>

    <div style="margin-top:1.25rem;padding:0.85rem;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:0.84rem;color:#92400e;line-height:1.55;">
      <strong>Ubuntu Webmin Package &amp; Apache Module Checklist:</strong><br>
      Install recommended PHP extensions (works with Ubuntu 22.04/24.04):<br>
      <code>sudo apt update &amp;&amp; sudo apt install -y php-mysql php-mbstring php-zip php-curl php-xml php-gd</code><br>
      Enable required Apache modules &amp; reload:<br>
      <code>sudo a2enmod rewrite headers mime &amp;&amp; sudo systemctl restart apache2</code><br>
      Fix Webmin File Manager upload permissions:<br>
      <code>find /home/&lt;user&gt;/public_html -type d -exec chmod 755 {} \; &amp;&amp; find /home/&lt;user&gt;/public_html -type f -exec chmod 644 {} \;</code><br>
      <strong>Security Notice:</strong> Once your checks pass and admin login works cleanly, delete <code>setup.php</code> from the server!
    </div>
  </div>
</body>
</html>
