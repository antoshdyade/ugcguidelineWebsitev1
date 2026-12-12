<?php
declare(strict_types=1);

/**
 * SVCOER PHP CMS — Backup, Complete Site Migration (.zip + live .sql DDL/DML),
 * Incremental Diff, Cross-Domain URL Rewriting, SCP/Google Drive Export & Restore Helper
 */

function backupTablesList(): array
{
    return [
        'site_settings',
        'users',
        'categories',
        'pages',
        'departments',
        'department_subpages',
        'faculty',
        'department_labs',
        'leadership_profiles',
        'sliders',
        'ticker_items',
        'campus_events',
        'documents',
        'gallery_albums',
        'gallery_photos',
        'telephone_directory',
        'audit_logs',
        'custom_home_components',
        'alumni_profiles',
        'alumni_jobs',
        'alumni_events',
        'alumni_discussion_topics',
        'alumni_discussion_posts',
        'alumni_discussion_comments',
        'alumni_achievers',
        'alumni_pledges',
        'conferences',
        'conference_submissions',
        'conference_registrations',
        'placement_stats',
        'placement_stories',
        'placement_notices',
        'placement_custom_sections',
        'grievances',
        'sports_facilities',
        'sports_events',
        'sports_achievements',
        'sports_gallery',
        'sports_notices',
        'facilities',
        'tender_notices',
        'press_cutouts',
        'news_articles',
        'eureka_posts',
        'eureka_comments',
        'research_projects',
        'research_patents',
        'social_media_links',
        'feedback_sections',
        'feedback_entries',
        'email_dispatch_logs',
        'content_pending_revisions',
        'visitor_logs',
        'security_blocked_ips',
        'cms_kv_store',
    ];
}

function preservedLocalKvKeys(): array
{
    return [
        'backup_index',
        'backup_schedule',
        'backup_baseline_snapshot',
    ];
}

function ensureBackupsStorage(): string
{
    $dir = dirname(__DIR__) . '/backups';
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    $htaccess = $dir . '/.htaccess';
    if (!file_exists($htaccess)) {
        @file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
    }
    return $dir;
}

function kvGet(PDO $pdo, string $key, $default = null)
{
    try {
        $stmt = $pdo->prepare('SELECT val_json FROM cms_kv_store WHERE key_name = ? LIMIT 1');
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        if ($row && $row['val_json'] !== null) {
            $decoded = json_decode((string)$row['val_json'], true);
            return json_last_error() === JSON_ERROR_NONE ? $decoded : $default;
        }
    } catch (Throwable $ignored) {
    }
    return $default;
}

function kvSet(PDO $pdo, string $key, $value): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS cms_kv_store (
            key_name VARCHAR(80) PRIMARY KEY,
            val_json MEDIUMTEXT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB'
    );
    $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $stmt = $pdo->prepare(
        'INSERT INTO cms_kv_store (key_name, val_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE val_json = VALUES(val_json)'
    );
    $stmt->execute([$key, $json]);
}

function defaultBackupSchedule(): array
{
    return [
        'enabled'          => false,
        'frequency'        => 'daily',
        'mode'             => 'incremental',
        'destination'      => 'local',
        'retentionCount'   => 10,
        'lastRunAt'        => null,
        'nextRunAt'        => null,
        'gdriveWebhookUrl' => '',
        'scp'              => [
            'enabled'         => false,
            'host'            => '',
            'port'            => 22,
            'username'        => '',
            'remotePath'      => '/var/backups/svcoer-cms',
            'privateKeyPath'  => '',
        ],
    ];
}

function getBackupSchedule(PDO $pdo): array
{
    $stored = kvGet($pdo, 'backup_schedule', []);
    $def = defaultBackupSchedule();
    if (!is_array($stored)) {
        return $def;
    }
    $merged = array_merge($def, $stored);
    $merged['scp'] = array_merge($def['scp'], is_array($stored['scp'] ?? null) ? $stored['scp'] : []);
    return $merged;
}

function computeNextRunIso(string $frequency, int $fromTs): ?string
{
    switch ($frequency) {
        case 'hourly':
            return gmdate('Y-m-d\TH:i:s\Z', $fromTs + 3600);
        case 'daily':
            return gmdate('Y-m-d\TH:i:s\Z', $fromTs + 86400);
        case 'weekly':
            return gmdate('Y-m-d\TH:i:s\Z', $fromTs + 604800);
        default:
            return null;
    }
}

function isValidHttpOriginUrl(string $url): bool
{
    $trimmed = trim($url);
    if ($trimmed === '') {
        return false;
    }
    $parts = @parse_url($trimmed);
    if (!is_array($parts)) {
        return false;
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    $host = (string)($parts['host'] ?? '');
    return ($scheme === 'http' || $scheme === 'https') && $host !== '';
}

function captureUploadsManifest(): array
{
    $uploadsDir = realpath(dirname(__DIR__) . '/uploads');
    $list = [];
    if (!$uploadsDir || !is_dir($uploadsDir)) {
        return $list;
    }
    $baseNorm = rtrim(str_replace('\\', '/', $uploadsDir), '/');
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($uploadsDir, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($it as $file) {
            if (!$file->isFile()) {
                continue;
            }
            $full = str_replace('\\', '/', $file->getPathname());
            $rel = ltrim(substr($full, strlen($baseNorm)), '/');
            if ($rel === '' || str_starts_with($rel, '.sessions/') || $rel === '.sessions') {
                continue;
            }
            $segments = explode('/', $rel);
            $hasDotSeg = false;
            foreach ($segments as $seg) {
                if ($seg === '' || str_starts_with($seg, '.')) {
                    $hasDotSeg = true;
                    break;
                }
            }
            if ($hasDotSeg) {
                continue;
            }
            $list[] = [
                'fileName' => basename($rel),
                'path'     => 'uploads/' . $rel,
                'size'     => (int)$file->getSize(),
                'sha256'   => (string)@hash_file('sha256', $file->getPathname()),
            ];
        }
    } catch (Throwable $ignored) {
    }
    usort($list, static fn($a, $b) => strcmp((string)$a['path'], (string)$b['path']));
    return $list;
}

function discoverAllLiveTables(PDO $pdo): array
{
    $ordered = backupTablesList();
    $live = [];
    try {
        $live = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) ?: [];
    } catch (Throwable $ignored) {
        return $ordered;
    }
    $liveSet = [];
    foreach ($live as $t) {
        $name = (string)$t;
        if (preg_match('/^[a-zA-Z0-9_]+$/', $name) === 1) {
            $liveSet[$name] = true;
        }
    }
    $result = [];
    foreach ($ordered as $t) {
        if (isset($liveSet[$t])) {
            $result[] = $t;
            unset($liveSet[$t]);
        }
    }
    foreach (array_keys($liveSet) as $extra) {
        $result[] = $extra;
    }
    return $result;
}

function captureCmsSnapshot(PDO $pdo, bool $excludeLocalBackupKv = false): array
{
    $data = [];
    $skipKv = $excludeLocalBackupKv ? preservedLocalKvKeys() : [];
    foreach (backupTablesList() as $tbl) {
        try {
            $rows = $pdo->query("SELECT * FROM `$tbl`")->fetchAll();
            if ($tbl === 'cms_kv_store' && !empty($skipKv)) {
                $rows = array_values(array_filter(
                    $rows,
                    static fn($r) => !in_array((string)($r['key_name'] ?? ''), $skipKv, true)
                ));
            }
            $data[$tbl] = $rows;
        } catch (Throwable $ignored) {
            $data[$tbl] = [];
        }
    }
    $data['uploads_manifest'] = captureUploadsManifest();
    return $data;
}

function countSnapshotEntities(array $snapshot): array
{
    $counts = [];
    foreach ($snapshot as $k => $v) {
        if (is_array($v)) {
            $counts[$k] = count($v);
        }
    }
    return $counts;
}

function pushBackupToDestination(string $localPath, string $fileName, string $destination, array $schedule, array $meta): array
{
    if ($destination === 'scp') {
        $scp = $schedule['scp'] ?? [];
        if (empty($scp['enabled']) || empty($scp['host']) || empty($scp['username']) || empty($scp['remotePath'])) {
            return ['ok' => false, 'status' => 'SCP target not configured or disabled'];
        }
        $port = max(1, min(65535, (int)($scp['port'] ?? 22)));
        $remoteTarget = $scp['username'] . '@' . $scp['host'] . ':' . rtrim((string)$scp['remotePath'], '/') . '/' . $fileName;
        $cmdParts = ['scp', '-P', escapeshellarg((string)$port), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15'];
        if (!empty($scp['privateKeyPath']) && file_exists((string)$scp['privateKeyPath'])) {
            $cmdParts[] = '-i';
            $cmdParts[] = escapeshellarg((string)$scp['privateKeyPath']);
        }
        $cmdParts[] = escapeshellarg($localPath);
        $cmdParts[] = escapeshellarg($remoteTarget);
        $cmd = implode(' ', $cmdParts) . ' 2>&1';
        $output = [];
        $code = 1;
        @exec($cmd, $output, $code);
        if ($code === 0) {
            return ['ok' => true, 'status' => 'Uploaded via SCP to ' . $remoteTarget];
        }
        return ['ok' => false, 'status' => 'SCP transfer failed: ' . implode(' | ', $output)];
    }

    if ($destination === 'gdrive_webhook') {
        $hookUrl = trim((string)($schedule['gdriveWebhookUrl'] ?? ''));
        if ($hookUrl === '' || !preg_match('#^https://#i', $hookUrl)) {
            return ['ok' => false, 'status' => 'HTTPS Google Apps Script / Drive Webhook URL is required'];
        }
        $rawContent = (string)@file_get_contents($localPath);
        $lowerName = strtolower($fileName);
        $mimeType = str_ends_with($lowerName, '.zip')
            ? 'application/zip'
            : (str_ends_with($lowerName, '.sql') ? 'application/sql' : 'application/json');
        $payload = json_encode([
            'filename'      => $fileName,
            'mimeType'      => $mimeType,
            'mode'          => $meta['mode'] ?? 'full',
            'createdAt'     => $meta['createdAt'] ?? gmdate('c'),
            'checksum'      => $meta['checksum'] ?? '',
            'contentBase64' => base64_encode($rawContent),
        ], JSON_UNESCAPED_SLASHES);

        if (function_exists('curl_init')) {
            $ch = curl_init($hookUrl);
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_POSTFIELDS     => $payload,
                CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT        => 25,
                CURLOPT_FOLLOWLOCATION => true,
            ]);
            $resp = curl_exec($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($resp !== false && $httpCode >= 200 && $httpCode < 400) {
                return ['ok' => true, 'status' => 'Uploaded to Google Drive Webhook (HTTP ' . $httpCode . ')'];
            }
            return ['ok' => false, 'status' => 'Google Drive webhook failed: ' . ($err ?: 'HTTP ' . $httpCode)];
        }
        $ctx = stream_context_create([
            'http' => [
                'method'  => 'POST',
                'header'  => "Content-Type: application/json\r\n",
                'content' => $payload,
                'timeout' => 25,
            ],
        ]);
        $resp = @file_get_contents($hookUrl, false, $ctx);
        if ($resp !== false) {
            return ['ok' => true, 'status' => 'Uploaded to Google Drive Webhook'];
        }
        return ['ok' => false, 'status' => 'Google Drive webhook HTTP request failed'];
    }

    return ['ok' => true, 'status' => 'Saved to local server storage'];
}

function createBackupArchive(PDO $pdo, string $mode, string $destination, string $actorEmail, ?array $scheduleOverride = null): array
{
    $mode = $mode === 'incremental' ? 'incremental' : 'full';
    $dir = ensureBackupsStorage();
    $schedule = $scheduleOverride ?? getBackupSchedule($pdo);
    $snapshot = captureCmsSnapshot($pdo, true);
    $baseline = kvGet($pdo, 'backup_baseline_snapshot', null);

    $changedSections = [];
    $payloadData = $snapshot;
    $actualMode = $mode;
    $baseBackupId = null;

    if ($mode === 'incremental' && is_array($baseline) && !empty($baseline['data']) && is_array($baseline['data'])) {
        $baseBackupId = $baseline['id'] ?? null;
        $diff = [];
        foreach ($snapshot as $section => $rows) {
            $prevJson = json_encode($baseline['data'][$section] ?? null, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $currJson = json_encode($rows, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($prevJson !== $currJson) {
                $diff[$section] = $rows;
                $changedSections[] = $section;
            }
        }
        $payloadData = $diff;
    } else {
        $actualMode = 'full';
        $changedSections = array_keys($snapshot);
    }

    $id = 'bkp-' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(3));
    $fileName = 'svcoer-' . $actualMode . '-' . gmdate('Ymd-His') . '.json';
    $checksum = hash('sha256', (string)json_encode($payloadData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

    $package = [
        'format'          => 'svcoer-cms-backup',
        'version'         => 2,
        'id'              => $id,
        'mode'            => $actualMode,
        'baseBackupId'    => $baseBackupId,
        'createdAt'       => gmdate('Y-m-d\TH:i:s\Z'),
        'createdBy'       => $actorEmail,
        'checksum'        => $checksum,
        'changedSections' => $changedSections,
        'entityCounts'    => countSnapshotEntities($payloadData),
        'data'            => $payloadData,
    ];

    $jsonOut = json_encode($package, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $filePath = $dir . '/' . $fileName;
    file_put_contents($filePath, $jsonOut);

    if ($actualMode === 'full') {
        kvSet($pdo, 'backup_baseline_snapshot', ['id' => $id, 'data' => $snapshot]);
    }

    $pushResult = pushBackupToDestination($filePath, $fileName, $destination, $schedule, $package);

    $record = [
        'id'              => $id,
        'fileName'        => $fileName,
        'mode'            => $actualMode,
        'archiveType'     => 'json',
        'baseBackupId'    => $baseBackupId,
        'destination'     => $destination,
        'createdAt'       => $package['createdAt'],
        'createdBy'       => $actorEmail,
        'sizeBytes'       => (int)filesize($filePath),
        'checksum'        => $checksum,
        'changedSections' => $changedSections,
        'entityCounts'    => $package['entityCounts'],
        'transferStatus'  => $pushResult['status'],
        'transferOk'      => $pushResult['ok'],
    ];

    $index = kvGet($pdo, 'backup_index', []);
    if (!is_array($index)) {
        $index = [];
    }
    array_unshift($index, $record);

    $retention = max(3, (int)($schedule['retentionCount'] ?? 10));
    if (count($index) > $retention) {
        $removed = array_slice($index, $retention);
        $index = array_slice($index, 0, $retention);
        foreach ($removed as $old) {
            $oldFile = $dir . '/' . basename((string)($old['fileName'] ?? ''));
            if (is_file($oldFile)) {
                @unlink($oldFile);
            }
        }
    }
    kvSet($pdo, 'backup_index', $index);

    return $record;
}

function validateBackupPackage($decoded): array
{
    if (!is_array($decoded) || ($decoded['format'] ?? '') !== 'svcoer-cms-backup' || !is_array($decoded['data'] ?? null)) {
        return ['valid' => false, 'error' => 'Invalid backup file: expected svcoer-cms-backup JSON format.'];
    }
    $counts = [];
    foreach ($decoded['data'] as $k => $rows) {
        if (is_array($rows)) {
            $counts[$k] = count($rows);
        }
    }
    return [
        'valid'     => true,
        'mode'      => ($decoded['mode'] ?? 'full') === 'incremental' ? 'incremental' : 'full',
        'createdAt' => (string)($decoded['createdAt'] ?? ''),
        'checksum'  => (string)($decoded['checksum'] ?? ''),
        'counts'    => $counts,
    ];
}

function isPhpTableSnapshotPackage(array $decoded): bool
{
    if (!isset($decoded['data']) || !is_array($decoded['data'])) {
        return false;
    }
    $data = $decoded['data'];
    // Express snapshots use camelCase `siteSettings` (object); PHP snapshots use snake_case table arrays.
    foreach (['site_settings', 'pages', 'departments', 'users', 'cms_kv_store'] as $tbl) {
        if (array_key_exists($tbl, $data) && is_array($data[$tbl])) {
            return true;
        }
    }
    return false;
}

function getLiveTableColumnsMap(PDO $pdo, string $table): array
{
    $cols = [];
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM `$table`");
        if ($stmt) {
            foreach ($stmt->fetchAll() as $row) {
                if (!empty($row['Field'])) {
                    $cols[(string)$row['Field']] = true;
                }
            }
        }
    } catch (Throwable $ignored) {
    }
    return $cols;
}

function restoreFromBackupPackage(PDO $pdo, array $pkg, string $actorEmail): array
{
    $validation = validateBackupPackage($pkg);
    if (!$validation['valid']) {
        return ['ok' => false, 'error' => $validation['error']];
    }

    if (function_exists('ensureCmsSchemaUpgraded')) {
        try {
            ensureCmsSchemaUpgraded($pdo);
        } catch (Throwable $ignored) {
        }
    }

    // Create pre-restore safety snapshot first
    $safety = createBackupArchive($pdo, 'full', 'local', $actorEmail . ' (pre-restore)');

    // Preserve target server's local backup index, schedule & baseline snapshot
    $preservedKv = [];
    foreach (preservedLocalKvKeys() as $pk) {
        $val = kvGet($pdo, $pk, null);
        if ($val !== null) {
            $preservedKv[$pk] = $val;
        }
    }
    $skipKvKeys = preservedLocalKvKeys();

    $allowedTables = backupTablesList();
    $data = $pkg['data'];
    $restoredTables = [];

    // Pre-fetch live column lists before opening transaction
    $tableColsCache = [];
    foreach ($allowedTables as $tbl) {
        if (array_key_exists($tbl, $data) && is_array($data[$tbl])) {
            $colsMap = getLiveTableColumnsMap($pdo, $tbl);
            if (!empty($colsMap)) {
                $tableColsCache[$tbl] = $colsMap;
            }
        }
    }

    $pdo->beginTransaction();
    try {
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($allowedTables as $tbl) {
            if (!isset($tableColsCache[$tbl])) {
                continue;
            }
            $liveCols = $tableColsCache[$tbl];
            $rows = $data[$tbl];

            if ($tbl === 'cms_kv_store') {
                $pdo->exec("DELETE FROM `cms_kv_store` WHERE `key_name` NOT IN ('backup_index','backup_schedule','backup_baseline_snapshot')");
            } else {
                $pdo->exec("DELETE FROM `$tbl`");
            }

            foreach ($rows as $row) {
                if (!is_array($row) || empty($row)) {
                    continue;
                }
                if ($tbl === 'cms_kv_store' && in_array((string)($row['key_name'] ?? ''), $skipKvKeys, true)) {
                    continue;
                }
                $safeCols = [];
                $placeholders = [];
                $vals = [];
                foreach ($row as $c => $val) {
                    $colName = (string)$c;
                    if (preg_match('/^[a-zA-Z0-9_]+$/', $colName) === 1 && isset($liveCols[$colName])) {
                        $safeCols[] = "`$colName`";
                        $placeholders[] = '?';
                        $vals[] = is_array($val) ? json_encode($val, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : $val;
                    }
                }
                if (!empty($safeCols)) {
                    $sql = sprintf(
                        'INSERT INTO `%s` (%s) VALUES (%s)',
                        $tbl,
                        implode(', ', $safeCols),
                        implode(', ', $placeholders)
                    );
                    $pdo->prepare($sql)->execute($vals);
                }
            }
            $restoredTables[] = $tbl;
        }
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        $pdo->commit();
    } catch (Throwable $ex) {
        try {
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
        } catch (Throwable $ignored) {
        }
        return ['ok' => false, 'error' => 'Restore failed cleanly (rolled back): ' . $ex->getMessage()];
    }

    // Re-assert preserved local backup KV records
    foreach ($preservedKv as $pk => $pv) {
        try {
            kvSet($pdo, $pk, $pv);
        } catch (Throwable $ignored) {
        }
    }

    return [
        'ok'             => true,
        'safetyBackup'   => $safety['fileName'],
        'restoredTables' => $restoredTables,
    ];
}

function runScheduledBackupIfDue(PDO $pdo, string $actorEmail = 'scheduler@svcoer.edu.in', bool $force = false): array
{
    $schedule = getBackupSchedule($pdo);
    if (!$force && (empty($schedule['enabled']) || ($schedule['frequency'] ?? 'disabled') === 'disabled')) {
        return ['ran' => false, 'reason' => 'Scheduled backups are disabled'];
    }
    $now = time();
    if (!$force && !empty($schedule['nextRunAt'])) {
        $nextTs = strtotime((string)$schedule['nextRunAt']);
        if ($nextTs !== false && $now < $nextTs) {
            return ['ran' => false, 'reason' => 'Not due until ' . $schedule['nextRunAt']];
        }
    }

    $rec = createBackupArchive(
        $pdo,
        (string)($schedule['mode'] ?? 'incremental'),
        (string)($schedule['destination'] ?? 'local'),
        $actorEmail,
        $schedule
    );
    $schedule['lastRunAt'] = gmdate('Y-m-d\TH:i:s\Z', $now);
    $schedule['nextRunAt'] = computeNextRunIso((string)($schedule['frequency'] ?? 'daily'), $now);
    kvSet($pdo, 'backup_schedule', $schedule);
    return ['ran' => true, 'record' => $rec, 'schedule' => $schedule];
}

/**
 * Pure-PHP ZIP Writer/Reader fallback when ext-zip (ZipArchive) is not enabled on Webmin.
 * Supports low-RAM streaming writes from disk file paths and Zip Bomb extraction caps.
 */
final class SvcoerMiniZip
{
    private static function appendEntry($fh, string &$centralDir, int &$offset, int &$count, string $name, string $data): void
    {
        $name = ltrim(str_replace('\\', '/', $name), '/');
        if ($name === '' || str_contains($name, '..') || str_contains($name, "\0")) {
            return;
        }
        $uncompressedLen = strlen($data);
        $crc = crc32($data);
        $method = 0;
        $compressed = $data;
        if ($uncompressedLen > 64 && function_exists('gzdeflate')) {
            $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
            // Skip re-compressing already-compressed binaries to save CPU & RAM
            $skipDeflate = in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'zip', 'mp4', 'webm', 'mp3'], true);
            if (!$skipDeflate) {
                $def = @gzdeflate($data, 6);
                if ($def !== false && strlen($def) < $uncompressedLen) {
                    $method = 8;
                    $compressed = $def;
                }
            }
        }
        $compLen = strlen($compressed);
        $nameLen = strlen($name);
        $dosTime = 0x0000;
        $dosDate = 0x5421;

        $localHeader = pack(
            'VvvvvvVVVvv',
            0x04034b50,
            20,
            0x0800,
            $method,
            $dosTime,
            $dosDate,
            $crc,
            $compLen,
            $uncompressedLen,
            $nameLen,
            0
        ) . $name;

        fwrite($fh, $localHeader);
        fwrite($fh, $compressed);

        $centralHeader = pack(
            'VvvvvvvVVVvvvvvVV',
            0x02014b50,
            20,
            20,
            0x0800,
            $method,
            $dosTime,
            $dosDate,
            $crc,
            $compLen,
            $uncompressedLen,
            $nameLen,
            0,
            0,
            0,
            0,
            0,
            $offset
        ) . $name;

        $centralDir .= $centralHeader;
        $offset += strlen($localHeader) + $compLen;
        $count++;
    }

    public static function writeFromPaths(string $destPath, array $stringEntries, array $fileEntries): bool
    {
        $fh = @fopen($destPath, 'wb');
        if (!$fh) {
            return false;
        }
        $centralDir = '';
        $offset = 0;
        $count = 0;

        foreach ($fileEntries as $name => $absPath) {
            if (!is_string($absPath) || !is_file($absPath) || !is_readable($absPath)) {
                continue;
            }
            $raw = @file_get_contents($absPath);
            if ($raw === false) {
                continue;
            }
            self::appendEntry($fh, $centralDir, $offset, $count, (string)$name, $raw);
            unset($raw);
        }

        foreach ($stringEntries as $name => $rawData) {
            self::appendEntry($fh, $centralDir, $offset, $count, (string)$name, (string)$rawData);
        }

        $eocd = pack(
            'VvvvvVVv',
            0x06054b50,
            0,
            0,
            $count,
            $count,
            strlen($centralDir),
            $offset,
            0
        );
        fwrite($fh, $centralDir . $eocd);
        fclose($fh);
        return true;
    }

    public static function writeFile(string $destPath, array $entries): bool
    {
        return self::writeFromPaths($destPath, $entries, []);
    }

    public static function readEntries(string $zipPath, int $maxEntries = 15000, int $maxTotalBytes = 629145600, ?string &$error = null): array
    {
        $bin = @file_get_contents($zipPath);
        if ($bin === false || strlen($bin) < 22) {
            $error = 'Unable to read ZIP file or file is truncated.';
            return [];
        }
        $eocdPos = strrpos($bin, "\x50\x4b\x05\x06");
        if ($eocdPos === false || $eocdPos + 22 > strlen($bin)) {
            $error = 'Invalid ZIP archive (missing end-of-central-directory record).';
            return [];
        }
        $eocd = unpack('Vsig/vdisk/vcdDisk/vdiskEntries/vtotalEntries/VcdSize/VcdOffset/vcommentLen', substr($bin, $eocdPos, 22));
        if (!$eocd) {
            $error = 'Invalid ZIP archive header.';
            return [];
        }
        $pos = (int)$eocd['cdOffset'];
        $total = (int)$eocd['totalEntries'];
        if ($total > $maxEntries) {
            $error = 'ZIP archive exceeds maximum allowed entry limit (' . $maxEntries . ').';
            return [];
        }
        $out = [];
        $totalUncomp = 0;
        for ($i = 0; $i < $total; $i++) {
            if ($pos + 46 > strlen($bin)) {
                break;
            }
            $hdr = unpack(
                'Vsig/vverMade/vverNeed/vflags/vmethod/vmtime/vmdate/Vcrc/VcompSize/VuncompSize/vnameLen/vextraLen/vcommentLen/vdiskStart/vintAttr/VextAttr/VlocalOffset',
                substr($bin, $pos, 46)
            );
            if (!$hdr || $hdr['sig'] !== 0x02014b50) {
                break;
            }
            $name = substr($bin, $pos + 46, (int)$hdr['nameLen']);
            $pos += 46 + (int)$hdr['nameLen'] + (int)$hdr['extraLen'] + (int)$hdr['commentLen'];

            if (str_ends_with($name, '/')) {
                continue;
            }
            $declaredUncomp = (int)$hdr['uncompSize'];
            if ($totalUncomp + $declaredUncomp > $maxTotalBytes) {
                $error = 'ZIP archive exceeds maximum allowed uncompressed size limit.';
                return [];
            }

            $lOffset = (int)$hdr['localOffset'];
            if ($lOffset + 30 > strlen($bin)) {
                continue;
            }
            $lh = unpack('Vsig/vver/vflags/vmethod/vmtime/vmdate/Vcrc/VcompSize/VuncompSize/vnameLen/vextraLen', substr($bin, $lOffset, 30));
            if (!$lh || $lh['sig'] !== 0x04034b50) {
                continue;
            }
            $dataOffset = $lOffset + 30 + (int)$lh['nameLen'] + (int)$lh['extraLen'];
            $compSize = (int)$hdr['compSize'];
            if ($dataOffset + $compSize > strlen($bin)) {
                continue;
            }
            $payload = substr($bin, $dataOffset, $compSize);
            if ((int)$hdr['method'] === 8 && function_exists('gzinflate')) {
                $remaining = max(1, $maxTotalBytes - $totalUncomp);
                $dec = @gzinflate($payload, $remaining);
                if ($dec === false) {
                    $error = 'ZIP entry failed decompression or exceeded size limit: ' . $name;
                    return [];
                }
                $totalUncomp += strlen($dec);
                if ($totalUncomp > $maxTotalBytes) {
                    $error = 'ZIP archive exceeds maximum allowed uncompressed size limit.';
                    return [];
                }
                $out[$name] = $dec;
            } elseif ((int)$hdr['method'] === 0) {
                $totalUncomp += strlen($payload);
                if ($totalUncomp > $maxTotalBytes) {
                    $error = 'ZIP archive exceeds maximum allowed uncompressed size limit.';
                    return [];
                }
                $out[$name] = $payload;
            }
        }
        return $out;
    }
}

function isSafeMigrationRestoreAsset(string $entryName): ?string
{
    $norm = ltrim(str_replace('\\', '/', $entryName), '/');
    if ($norm === '' || str_contains($norm, "\0") || preg_match('/[\x00-\x1f\x7f]/', $norm) === 1 || str_ends_with($norm, '/')) {
        return null;
    }

    $mapped = null;
    $prefixMap = [
        'media/uploads/'                 => 'uploads/',
        'code/php-cms/uploads/'          => 'uploads/',
        'code/public/uploads/'           => 'uploads/',
        'public/uploads/'                => 'uploads/',
        'code/uploads/'                  => 'uploads/',
        'uploads/'                       => 'uploads/',
        'media/public-assets/aistudio/'  => 'uploads/',
        'code/public/assets/aistudio/'   => 'uploads/',
        'public/assets/aistudio/'        => 'uploads/',
        'media/public-assets/'           => 'uploads/',
        'media/assets/images/'           => 'assets/images/',
        'media/assets/'                  => 'assets/images/',
        'code/php-cms/assets/images/'    => 'assets/images/',
        'code/src/assets/images/'        => 'assets/images/',
        'src/assets/images/'             => 'assets/images/',
        'code/assets/images/'            => 'assets/images/',
        'assets/images/'                 => 'assets/images/',
    ];

    foreach ($prefixMap as $srcPrefix => $destPrefix) {
        if (str_starts_with($norm, $srcPrefix)) {
            $rest = substr($norm, strlen($srcPrefix));
            if ($rest !== '') {
                $mapped = $destPrefix . $rest;
            }
            break;
        }
    }

    if ($mapped === null) {
        return null;
    }

    $segments = explode('/', $mapped);
    foreach ($segments as $seg) {
        if ($seg === '' || $seg === '.' || $seg === '..' || str_starts_with($seg, '.')) {
            return null;
        }
    }

    $base = end($segments);
    if (!is_string($base) || $base === '') {
        return null;
    }

    $parts = explode('.', strtolower($base));
    if (count($parts) < 2) {
        return null;
    }

    $blocked = [
        'php', 'phtml', 'php3', 'php4', 'php5', 'php7', 'php8', 'phar',
        'exe', 'sh', 'bash', 'bat', 'cmd', 'com', 'msi', 'dll',
        'js', 'mjs', 'cjs', 'html', 'htm', 'xhtml', 'svg', 'svgz',
        'cgi', 'pl', 'py', 'rb', 'jsp', 'asp', 'aspx',
        'htaccess', 'htpasswd', 'ini', 'sql', 'env',
    ];
    foreach (array_slice($parts, 1) as $seg) {
        if (in_array($seg, $blocked, true)) {
            return null;
        }
    }

    $allowedExts = [
        'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'ico',
        'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'rtf', 'odt', 'ods', 'odp',
        'zip', 'mp4', 'webm', 'mp3',
    ];
    $ext = end($parts);
    if (!in_array($ext, $allowedExts, true)) {
        return null;
    }

    return $mapped;
}

function migrationAssetPriority(string $entryName): int
{
    $norm = ltrim(str_replace('\\', '/', $entryName), '/');
    if (str_starts_with($norm, 'uploads/') || str_starts_with($norm, 'assets/images/')) {
        return 3;
    }
    if (str_starts_with($norm, 'media/')) {
        return 2;
    }
    return 1;
}

function rewriteDomainUrlsInString(string $input, string $oldUrl, string $newUrl): string
{
    $oldNorm = rtrim(trim($oldUrl), '/');
    $newNorm = rtrim(trim($newUrl), '/');
    if ($input === '' || $oldNorm === '' || $newNorm === '' || $oldNorm === $newNorm) {
        return $input;
    }

    $oldParts = @parse_url($oldNorm);
    $newParts = @parse_url($newNorm);
    if (!is_array($oldParts) || empty($oldParts['host']) || !is_array($newParts) || empty($newParts['host'])) {
        return str_replace($oldNorm, $newNorm, $input);
    }

    $oldHost = (string)$oldParts['host'];
    $oldPort = isset($oldParts['port']) ? ':' . (int)$oldParts['port'] : '';
    $oldHostPort = $oldHost . $oldPort;
    $oldPath = rtrim((string)($oldParts['path'] ?? ''), '/');

    $newEscaped = str_replace('/', '\\/', $newNorm);
    $newProtoRel = '//' . (string)$newParts['host'] . (isset($newParts['port']) ? ':' . (int)$newParts['port'] : '') . rtrim((string)($newParts['path'] ?? ''), '/');
    $newProtoRelEsc = str_replace('/', '\\/', $newProtoRel);

    $candidates = [];
    $addPair = static function (string $from, string $to, bool $protoRel = false) use (&$candidates): void {
        if ($from === '' || $from === $to) {
            return;
        }
        $candidates[$from] = ['to' => $to, 'protoRel' => $protoRel];
    };

    $fullBase = $oldHostPort . $oldPath;
    $addPair($oldNorm, $newNorm);
    $addPair(str_replace('/', '\\/', $oldNorm), $newEscaped);
    $addPair('https://' . $fullBase, $newNorm);
    $addPair('http://' . $fullBase, $newNorm);
    $addPair('https:\\/\\/' . str_replace('/', '\\/', $fullBase), $newEscaped);
    $addPair('http:\\/\\/' . str_replace('/', '\\/', $fullBase), $newEscaped);
    $addPair('//' . $fullBase, $newProtoRel, true);
    $addPair('\\/\\/' . str_replace('/', '\\/', $fullBase), $newProtoRelEsc, true);

    if ($oldPort !== '') {
        // Also replace exact scheme+host+path without port only if the old URL matched default port
        $oldScheme = strtolower((string)($oldParts['scheme'] ?? ''));
        if (($oldScheme === 'https' && (int)$oldParts['port'] === 443) || ($oldScheme === 'http' && (int)$oldParts['port'] === 80)) {
            $noPortBase = $oldHost . $oldPath;
            $addPair('https://' . $noPortBase, $newNorm);
            $addPair('http://' . $noPortBase, $newNorm);
            $addPair('https:\\/\\/' . str_replace('/', '\\/', $noPortBase), $newEscaped);
            $addPair('http:\\/\\/' . str_replace('/', '\\/', $noPortBase), $newEscaped);
        }
    }

    // Sort longest key first so subfolder URLs are matched before shorter prefixes
    uksort($candidates, static fn(string $a, string $b): int => strlen($b) <=> strlen($a));

    $res = $input;
    foreach ($candidates as $from => $cfg) {
        $quoted = preg_quote($from, '#');
        $prefixGuard = $cfg['protoRel'] ? '(?<![A-Za-z0-9_:@\\\\/])' : '';
        $pattern = '#' . $prefixGuard . $quoted . '(?=$|[/\\\\?"\'\s<>)&;,`\#])#i';
        $replaced = preg_replace_callback(
            $pattern,
            static fn(): string => $cfg['to'],
            $res
        );
        if (is_string($replaced)) {
            $res = $replaced;
        }
    }
    return $res;
}

function makeSelfHostedUrlsRelativeInString(string $input, string $sourceUrl): string
{
    $srcNorm = rtrim(trim($sourceUrl), '/');
    if ($input === '' || $srcNorm === '') {
        return $input;
    }
    $parts = @parse_url($srcNorm);
    if (!is_array($parts) || empty($parts['host'])) {
        return $input;
    }
    $hostPort = (string)$parts['host'] . (isset($parts['port']) ? ':' . (int)$parts['port'] : '');
    $basePath = rtrim((string)($parts['path'] ?? ''), '/');
    $fullBase = $hostPort . $basePath;

    $qPlain = preg_quote($fullBase, '#');
    $qEsc = preg_quote(str_replace('/', '\\/', $fullBase), '#');

    $res = preg_replace(
        '#(?:https?:)?//' . $qPlain . '/(uploads|assets)/#i',
        '/$1/',
        $input
    );
    if (!is_string($res)) {
        $res = $input;
    }
    $res2 = preg_replace(
        '#(?:https?:)?\\\\/\\\\/' . $qEsc . '\\\\/(uploads|assets)\\\\/#i',
        '\\/$1\\/',
        $res
    );
    return is_string($res2) ? $res2 : $res;
}

function makeSelfHostedUrlsRelativeRecursive($value, string $sourceUrl)
{
    if (is_string($value)) {
        return makeSelfHostedUrlsRelativeInString($value, $sourceUrl);
    }
    if (is_array($value)) {
        $out = [];
        foreach ($value as $k => $v) {
            if ($k === 'password_hash' || $k === 'passwordHash' || $k === 'canonicalBaseUrl') {
                $out[$k] = $v;
                continue;
            }
            $out[$k] = makeSelfHostedUrlsRelativeRecursive($v, $sourceUrl);
        }
        return $out;
    }
    return $value;
}

function rewriteDomainUrlsRecursive($value, string $oldUrl, string $newUrl)
{
    $oldNorm = rtrim(trim($oldUrl), '/');
    $newNorm = rtrim(trim($newUrl), '/');
    if ($oldNorm === '' || $newNorm === '' || $oldNorm === $newNorm) {
        return $value;
    }
    if (is_string($value)) {
        return rewriteDomainUrlsInString($value, $oldNorm, $newNorm);
    }
    if (is_array($value)) {
        $out = [];
        foreach ($value as $k => $v) {
            if ($k === 'password_hash' || $k === 'passwordHash') {
                $out[$k] = $v;
                continue;
            }
            $out[$k] = rewriteDomainUrlsRecursive($v, $oldNorm, $newNorm);
        }
        return $out;
    }
    return $value;
}

function updateSeoCanonicalInKvRows(array $rows, string $targetDomain): array
{
    $normTarget = rtrim(trim($targetDomain), '/');
    if (!isValidHttpOriginUrl($normTarget)) {
        return $rows;
    }
    foreach ($rows as &$row) {
        if (is_array($row) && ($row['key_name'] ?? '') === 'seo_settings' && !empty($row['val_json'])) {
            $seo = json_decode((string)$row['val_json'], true);
            if (is_array($seo)) {
                $seo['canonicalBaseUrl'] = $normTarget;
                $row['val_json'] = json_encode($seo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            }
        }
    }
    unset($row);
    return $rows;
}

function buildMigrationSqlDump(
    PDO $pdo,
    ?array $snapshot = null,
    string $sourceOrigin = '',
    string $targetDomain = '',
    bool $portableRelative = false
): string {
    $srcNorm = isValidHttpOriginUrl($sourceOrigin) ? rtrim(trim($sourceOrigin), '/') : '';
    $tgtNorm = isValidHttpOriginUrl($targetDomain) ? rtrim(trim($targetDomain), '/') : '';

    $lines = [
        '-- ============================================================================',
        '-- SVCOER CMS Complete Live Website Migration SQL Dump (Schema DDL + Live Data)',
        '-- Generated (UTC): ' . gmdate('Y-m-d\TH:i:s\Z'),
        '-- Source Domain:   ' . ($srcNorm !== '' ? $srcNorm : 'relative / unspecified'),
        '-- Target Domain:   ' . ($tgtNorm !== '' ? $tgtNorm : ($portableRelative ? 'portable relative URLs (zero-change deploy)' : 'unchanged')),
        '-- Safe to import directly into a brand-new empty MySQL/MariaDB database via',
        '-- Webmin, cPanel/phpMyAdmin, mysql CLI, setup.php, or Admin -> Backup & Restore.',
        '-- ============================================================================',
        '',
        'SET NAMES utf8mb4;',
        'SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";',
        'SET time_zone = "+00:00";',
        'SET FOREIGN_KEY_CHECKS = 0;',
        '',
    ];

    $tables = discoverAllLiveTables($pdo);
    $skipKv = preservedLocalKvKeys();

    foreach ($tables as $tbl) {
        if (preg_match('/^[a-zA-Z0-9_]+$/', $tbl) !== 1) {
            continue;
        }
        $lines[] = "-- --------------------------------------------------------";
        $lines[] = "-- Table structure & data for `$tbl`";
        $lines[] = "-- --------------------------------------------------------";

        try {
            $ddlRow = $pdo->query("SHOW CREATE TABLE `$tbl`")->fetch(PDO::FETCH_NUM);
            if (is_array($ddlRow) && !empty($ddlRow[1])) {
                $createSql = (string)$ddlRow[1];
                if ($tbl === 'cms_kv_store') {
                    $createSql = preg_replace('/^CREATE TABLE\s+/i', 'CREATE TABLE IF NOT EXISTS ', $createSql, 1) ?? $createSql;
                    $lines[] = $createSql . ';';
                    $lines[] = "DELETE FROM `cms_kv_store` WHERE `key_name` NOT IN ('backup_index','backup_schedule','backup_baseline_snapshot');";
                } else {
                    $lines[] = "DROP TABLE IF EXISTS `$tbl`;";
                    $lines[] = $createSql . ';';
                }
            }
        } catch (Throwable $ignored) {
            // Skip tables that cannot be described
            continue;
        }

        // Never export ephemeral session tokens
        if ($tbl === 'php_sessions') {
            $lines[] = '';
            continue;
        }

        $rows = [];
        if (is_array($snapshot) && isset($snapshot[$tbl]) && is_array($snapshot[$tbl])) {
            $rows = $snapshot[$tbl];
        } else {
            try {
                $rows = $pdo->query("SELECT * FROM `$tbl`")->fetchAll(PDO::FETCH_ASSOC) ?: [];
            } catch (Throwable $ignored) {
                $rows = [];
            }
        }

        if ($tbl === 'cms_kv_store' && $tgtNorm !== '') {
            $rows = updateSeoCanonicalInKvRows($rows, $tgtNorm);
        }

        foreach ($rows as $row) {
            if (!is_array($row) || empty($row)) {
                continue;
            }
            if ($tbl === 'cms_kv_store' && in_array((string)($row['key_name'] ?? ''), $skipKv, true)) {
                continue;
            }
            $cols = [];
            $vals = [];
            foreach ($row as $k => $v) {
                $colName = (string)$k;
                if (preg_match('/^[a-zA-Z0-9_]+$/', $colName) !== 1) {
                    continue;
                }
                $cols[] = "`$colName`";
                if ($v === null) {
                    $vals[] = 'NULL';
                } else {
                    $strVal = is_array($v)
                        ? (string)json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
                        : (string)$v;
                    if ($colName !== 'password_hash') {
                        if ($srcNorm !== '' && $tgtNorm !== '' && $srcNorm !== $tgtNorm) {
                            $strVal = rewriteDomainUrlsInString($strVal, $srcNorm, $tgtNorm);
                        } elseif ($portableRelative && $srcNorm !== '') {
                            $strVal = makeSelfHostedUrlsRelativeInString($strVal, $srcNorm);
                        }
                    }
                    $vals[] = $pdo->quote($strVal);
                }
            }
            if (!empty($cols)) {
                $lines[] = sprintf('INSERT INTO `%s` (%s) VALUES (%s);', $tbl, implode(', ', $cols), implode(', ', $vals));
            }
        }
        $lines[] = '';
    }

    $lines[] = 'SET FOREIGN_KEY_CHECKS = 1;';
    $lines[] = '';
    return implode("\n", $lines);
}

/**
 * Quote- and comment-aware SQL script splitter for safe PDO execution.
 */
function splitSqlStatements(string $sql): array
{
    // Strip UTF-8 BOM if present
    if (str_starts_with($sql, "\xEF\xBB\xBF")) {
        $sql = substr($sql, 3);
    }

    $statements = [];
    $buf = '';
    $len = strlen($sql);
    $inSingle = false;
    $inDouble = false;
    $inBacktick = false;
    $inLineComment = false;
    $inBlockComment = false;

    for ($i = 0; $i < $len; $i++) {
        $ch = $sql[$i];
        $next = ($i + 1 < $len) ? $sql[$i + 1] : '';

        if ($inLineComment) {
            if ($ch === "\n") {
                $inLineComment = false;
                $buf .= "\n";
            }
            continue;
        }

        if ($inBlockComment) {
            if ($ch === '*' && $next === '/') {
                $inBlockComment = false;
                $i++;
            }
            continue;
        }

        if ($inSingle) {
            $buf .= $ch;
            if ($ch === '\\' && $next !== '') {
                $buf .= $next;
                $i++;
            } elseif ($ch === "'") {
                if ($next === "'") {
                    $buf .= $next;
                    $i++;
                } else {
                    $inSingle = false;
                }
            }
            continue;
        }

        if ($inDouble) {
            $buf .= $ch;
            if ($ch === '\\' && $next !== '') {
                $buf .= $next;
                $i++;
            } elseif ($ch === '"') {
                if ($next === '"') {
                    $buf .= $next;
                    $i++;
                } else {
                    $inDouble = false;
                }
            }
            continue;
        }

        if ($inBacktick) {
            $buf .= $ch;
            if ($ch === '`') {
                if ($next === '`') {
                    $buf .= $next;
                    $i++;
                } else {
                    $inBacktick = false;
                }
            }
            continue;
        }

        // Check for comment starts outside quotes
        if ($ch === '-' && $next === '-') {
            $third = ($i + 2 < $len) ? $sql[$i + 2] : '';
            if ($third === ' ' || $third === "\t" || $third === "\r" || $third === "\n" || $third === '') {
                $inLineComment = true;
                $i++;
                continue;
            }
        }
        if ($ch === '#') {
            $inLineComment = true;
            continue;
        }
        if ($ch === '/' && $next === '*') {
            // Preserve MySQL conditional comments /*!40101 ... */
            $third = ($i + 2 < $len) ? $sql[$i + 2] : '';
            if ($third !== '!') {
                $inBlockComment = true;
                $i++;
                continue;
            }
        }

        if ($ch === "'") {
            $inSingle = true;
            $buf .= $ch;
            continue;
        }
        if ($ch === '"') {
            $inDouble = true;
            $buf .= $ch;
            continue;
        }
        if ($ch === '`') {
            $inBacktick = true;
            $buf .= $ch;
            continue;
        }

        if ($ch === ';') {
            $trimmed = trim($buf);
            if ($trimmed !== '') {
                $statements[] = $trimmed;
            }
            $buf = '';
            continue;
        }

        $buf .= $ch;
    }

    $tail = trim($buf);
    if ($tail !== '') {
        $statements[] = $tail;
    }
    return $statements;
}

function inspectSqlDumpContent(string $sql): array
{
    $stmts = splitSqlStatements($sql);
    if (empty($stmts)) {
        return ['valid' => false, 'error' => 'SQL file is empty or contains no executable SQL statements.'];
    }
    $createTables = [];
    $insertCounts = [];
    foreach ($stmts as $st) {
        if (preg_match('/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/i', $st, $m) === 1) {
            $createTables[$m[1]] = true;
            if (!isset($insertCounts[$m[1]])) {
                $insertCounts[$m[1]] = 0;
            }
        } elseif (preg_match('/^(?:INSERT|REPLACE)\s+(?:IGNORE\s+)?INTO\s+`?([a-zA-Z0-9_]+)`?/i', $st, $m) === 1) {
            $insertCounts[$m[1]] = ($insertCounts[$m[1]] ?? 0) + 1;
        }
    }
    if (empty($createTables) && empty($insertCounts)) {
        return ['valid' => false, 'error' => 'SQL file does not contain any CREATE TABLE or INSERT INTO statements.'];
    }
    $sourceOrigin = '';
    if (preg_match('/^--\s*Source Domain:\s*(https?:\/\/\S+)/mi', $sql, $sm) === 1) {
        $sourceOrigin = trim($sm[1]);
    }
    $createdAt = '';
    if (preg_match('/^--\s*Generated(?:\s*\(UTC\))?:\s*(\S+)/mi', $sql, $gm) === 1) {
        $createdAt = trim($gm[1]);
    }
    return [
        'valid'            => true,
        'mode'             => 'sql-full',
        'createdAt'        => $createdAt !== '' ? $createdAt : gmdate('Y-m-d\TH:i:s\Z'),
        'checksum'         => hash('sha256', $sql),
        'counts'           => $insertCounts,
        'createTableCount' => count($createTables),
        'statementCount'   => count($stmts),
        'sourceOrigin'     => $sourceOrigin,
        'hasSqlDump'       => true,
    ];
}

function isDisallowedSqlStatement(string $stmt): bool
{
    // Defense-in-depth: block server-filesystem or privilege-escalation SQL directives
    if (preg_match('/\bINTO\s+(?:OUTFILE|DUMPFILE)\b/i', $stmt) === 1) {
        return true;
    }
    if (preg_match('/^\s*(?:LOAD\s+DATA|CREATE\s+USER|ALTER\s+USER|DROP\s+USER|GRANT\s+|REVOKE\s+|CREATE\s+DATABASE|DROP\s+DATABASE|SHUTDOWN|RESET\s+MASTER|FLUSH\s+PRIVILEGES)\b/i', $stmt) === 1) {
        return true;
    }
    if (preg_match('/\bLOAD_FILE\s*\(/i', $stmt) === 1) {
        return true;
    }
    return false;
}

function restoreFromSqlDump(
    PDO $pdo,
    string $sql,
    string $actorEmail,
    string $oldUrl = '',
    string $newUrl = '',
    bool $createSafety = true
): array {
    $stmts = splitSqlStatements($sql);
    if (empty($stmts)) {
        return ['ok' => false, 'error' => 'SQL dump is empty or could not be parsed.'];
    }

    foreach ($stmts as $st) {
        if (isDisallowedSqlStatement($st)) {
            return ['ok' => false, 'error' => 'SQL dump contains a restricted server-level directive and was rejected for security.'];
        }
    }

    $existingTables = [];
    try {
        $existingTables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) ?: [];
    } catch (Throwable $ignored) {
    }

    $safetyFile = 'none (fresh empty database)';
    if ($createSafety && !empty($existingTables) && in_array('cms_kv_store', $existingTables, true)) {
        try {
            $safety = createBackupArchive($pdo, 'full', 'local', $actorEmail . ' (pre-sql-restore)');
            $safetyFile = (string)($safety['fileName'] ?? 'safety-saved');
        } catch (Throwable $ignored) {
        }
    }

    // Preserve target server's local backup index, schedule & baseline snapshot
    $preservedKv = [];
    if (in_array('cms_kv_store', $existingTables, true)) {
        foreach (preservedLocalKvKeys() as $pk) {
            $val = kvGet($pdo, $pk, null);
            if ($val !== null) {
                $preservedKv[$pk] = $val;
            }
        }
    }

    $doRewrite = isValidHttpOriginUrl($oldUrl) && isValidHttpOriginUrl($newUrl) && rtrim(trim($oldUrl), '/') !== rtrim(trim($newUrl), '/');
    $touchedTables = [];
    $executed = 0;

    try {
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($stmts as $st) {
            $trimmed = trim($st);
            if ($trimmed === '' || preg_match('/^DELIMITER\s+/i', $trimmed) === 1 || preg_match('/^USE\s+/i', $trimmed) === 1) {
                continue;
            }
            if ($doRewrite && preg_match('/^(?:INSERT|REPLACE|UPDATE)\b/i', $trimmed) === 1) {
                $trimmed = rewriteDomainUrlsInString($trimmed, $oldUrl, $newUrl);
            }
            if (preg_match('/^(?:CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?|(?:INSERT|REPLACE)\s+(?:IGNORE\s+)?INTO\s+)`?([a-zA-Z0-9_]+)`?/i', $trimmed, $m) === 1) {
                $touchedTables[$m[1]] = true;
            }
            $pdo->exec($trimmed);
            $executed++;
        }
    } catch (Throwable $ex) {
        try {
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        } catch (Throwable $ignored) {
        }
        return ['ok' => false, 'error' => 'SQL import failed at statement #' . ($executed + 1) . ': ' . $ex->getMessage()];
    } finally {
        try {
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        } catch (Throwable $ignored) {
        }
    }

    // Update seo_settings.canonicalBaseUrl when target domain was provided
    if (isValidHttpOriginUrl($newUrl)) {
        try {
            $seo = kvGet($pdo, 'seo_settings', null);
            if (is_array($seo)) {
                $seo['canonicalBaseUrl'] = rtrim(trim($newUrl), '/');
                kvSet($pdo, 'seo_settings', $seo);
            }
        } catch (Throwable $ignored) {
        }
    }

    // Re-assert preserved target server local backup KV entries
    foreach ($preservedKv as $pk => $pv) {
        try {
            kvSet($pdo, $pk, $pv);
        } catch (Throwable $ignored) {
        }
    }

    if (function_exists('ensureCmsSchemaUpgraded')) {
        try {
            ensureCmsSchemaUpgraded($pdo);
        } catch (Throwable $ignored) {
        }
    }

    return [
        'ok'                 => true,
        'safetyBackup'       => $safetyFile,
        'restoredTables'     => array_keys($touchedTables),
        'statementsExecuted' => $executed,
    ];
}

function buildPhpMigrationDeployReadme(string $sourceOrigin, string $targetDomain, string $createdAt): string
{
    $lines = [
        '# SVCOER Complete Website Export & Zero-Change Migration Guide',
        '',
        '- **Exported (UTC):** ' . $createdAt,
        '- **Source Site:** ' . ($sourceOrigin !== '' ? $sourceOrigin : 'Portable'),
        '- **Target Production Domain:** ' . ($targetDomain !== '' ? $targetDomain : 'Auto-portable (relative self-hosted URLs)'),
        '',
        '## What Is Inside This Archive',
        '1. **Complete PHP Website Source Code** — placed flat at archive root (`.htaccess`, `index.php`, `admin/`, `includes/`, `config/`, etc.). Private environment secrets (`config/config.local.php`, `.env*`) are excluded.',
        '2. **All Uploaded Content & Images** — `uploads/**` (all PDFs, documents, notices, exam papers, tenders, gallery photos, nested folders) and `assets/images/**`.',
        '3. **`database-dump.sql`** — full live MySQL/MariaDB backup containing `CREATE TABLE` schema DDL + all live `INSERT INTO` records (safe to import into a brand-new empty database).',
        '4. **`migration-data.json`** — lossless JSON database snapshot for 1-click Admin Portal restore.',
        '5. **`migration-manifest.json`** — archive metadata, source domain, entity counts, and SHA-256 checksums.',
        '',
        '## Option A — Fresh Domain / Subdomain Deployment (Webmin, cPanel, VPS, XAMPP)',
        '1. Upload and extract this `.zip` directly into your target `public_html/` (or subdomain web root).',
        '2. Create a MySQL/MariaDB database and user, then set credentials in `config/config.local.php` (never overwritten by updates).',
        '3. Import the database using **either**:',
        '   - **1-Click Setup Wizard:** Open `https://your-new-domain.com/setup.php` and click **Import Bundled `database-dump.sql`**. Optionally enter the old temporary domain to auto-rewrite any hardcoded links.',
        '   - **CLI / phpMyAdmin / Webmin:** `mysql -u DB_USER -p DB_NAME < database-dump.sql`.',
        '4. Set folder permissions on Linux: `chmod -R 755 uploads backups`.',
        '5. Delete `setup.php`, `database-dump.sql`, `migration-data.json`, and `migration-manifest.json` from the web root once verified (`.htaccess` already blocks direct HTTP access to them as a safeguard).',
        '',
        '## Option B — 1-Click Migration Into an Already-Running CMS',
        '1. Log in as **Super Admin** on the destination domain -> **Admin -> Website Backup & Migration**.',
        '2. Upload this `.zip` (or standalone `.sql` / `.json`) under **Cross-Domain Migration Import & Restore**.',
        '3. Click **Inspect & Preview Archive**, confirm the detected Old Domain -> New Target Domain URL rewrite, keep **Restore uploaded photographs & documents** checked, and click **Confirm Atomic Migration Restore**.',
        '4. An automatic pre-restore safety snapshot is saved before any change is applied.',
        '',
    ];
    return implode("\n", $lines);
}

/**
 * Returns path maps (`['entryName' => 'absPath']`) without loading files into RAM.
 * Code files are placed FLAT at ZIP root alongside `uploads/` and `assets/images/`.
 */
function collectPhpCmsFilesForMigration(): array
{
    $root = realpath(dirname(__DIR__));
    if (!$root) {
        return ['code' => [], 'media' => []];
    }
    $rootNorm = rtrim(str_replace('\\', '/', $root), '/');
    $codePaths = [];
    $mediaPaths = [];

    $excludedRootFiles = [
        'database-dump.sql',
        'migration-data.json',
        'migration-manifest.json',
        'database-backup.json',
        'DEPLOY_MIGRATION.md',
        'config/config.local.php',
        '.env',
    ];

    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($it as $file) {
        if (!$file->isFile() || !$file->isReadable()) {
            continue;
        }
        $fullPath = $file->getPathname();
        $fullNorm = str_replace('\\', '/', $fullPath);
        $rel = ltrim(substr($fullNorm, strlen($rootNorm)), '/');
        $base = basename($rel);

        if (
            $rel === ''
            || str_starts_with($rel, 'backups/')
            || str_starts_with($rel, 'uploads/.sessions/')
            || $rel === 'uploads/.sessions'
            || str_starts_with($rel, '.git/')
            || str_starts_with($rel, 'node_modules/')
            || in_array($rel, $excludedRootFiles, true)
            || str_starts_with($base, '.env')
            || (str_ends_with(strtolower($base), '.zip') && !str_starts_with($rel, 'uploads/'))
        ) {
            continue;
        }

        if (str_starts_with($rel, 'uploads/') || str_starts_with($rel, 'assets/images/')) {
            if ($base !== '.htaccess' && str_starts_with($base, '.')) {
                continue;
            }
            $mediaPaths[$rel] = $fullPath;
        } else {
            $codePaths[$rel] = $fullPath;
        }
    }

    ksort($codePaths);
    ksort($mediaPaths);
    return ['code' => $codePaths, 'media' => $mediaPaths];
}

function createFullSiteMigrationZip(
    PDO $pdo,
    string $actorEmail,
    string $sourceOrigin = '',
    bool $includeData = true,
    bool $includeMedia = true,
    bool $includeCode = true,
    string $destination = 'local',
    string $targetDomainUrl = '',
    bool $portableRelativeUrls = true
): array {
    $dir = ensureBackupsStorage();
    $schedule = getBackupSchedule($pdo);

    $srcNorm = isValidHttpOriginUrl($sourceOrigin) ? rtrim(trim($sourceOrigin), '/') : '';
    $tgtNorm = isValidHttpOriginUrl($targetDomainUrl) ? rtrim(trim($targetDomainUrl), '/') : '';

    $snapshot = $includeData ? captureCmsSnapshot($pdo, true) : [];
    $kvExtras = $includeData
        ? [
            'alumni_settings' => kvGet($pdo, 'alumni_settings', function_exists('defaultAlumniSettings') ? defaultAlumniSettings() : []),
            'upload_policy'   => kvGet($pdo, 'upload_policy', null),
        ]
        : [];

    $exportSnapshot = $snapshot;
    $exportKvExtras = $kvExtras;
    if ($includeData) {
        if ($srcNorm !== '' && $tgtNorm !== '' && $srcNorm !== $tgtNorm) {
            $exportSnapshot = rewriteDomainUrlsRecursive($exportSnapshot, $srcNorm, $tgtNorm);
            $exportKvExtras = rewriteDomainUrlsRecursive($exportKvExtras, $srcNorm, $tgtNorm);
        } elseif ($portableRelativeUrls && $srcNorm !== '') {
            $exportSnapshot = makeSelfHostedUrlsRelativeRecursive($exportSnapshot, $srcNorm);
            $exportKvExtras = makeSelfHostedUrlsRelativeRecursive($exportKvExtras, $srcNorm);
        }
        if ($tgtNorm !== '' && isset($exportSnapshot['cms_kv_store']) && is_array($exportSnapshot['cms_kv_store'])) {
            $exportSnapshot['cms_kv_store'] = updateSeoCanonicalInKvRows($exportSnapshot['cms_kv_store'], $tgtNorm);
        }
    }

    $id = 'mig-' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(3));
    $fileName = 'svcoer-site-migration-' . gmdate('Ymd-His') . '.zip';
    $createdAt = gmdate('Y-m-d\TH:i:s\Z');
    $dataPayload = [
        'format'                => 'svcoer-cms-backup',
        'version'               => 2,
        'id'                    => $id,
        'mode'                  => 'full',
        'archiveType'           => 'full_site_migration',
        'includesHashedSecrets' => $includeData,
        'createdAt'             => $createdAt,
        'createdBy'             => $actorEmail,
        'sourceOrigin'          => $srcNorm,
        'targetDomainUrl'       => $tgtNorm !== '' ? $tgtNorm : null,
        'portableRelativeUrls'  => $portableRelativeUrls,
        'entityCounts'          => $includeData ? countSnapshotEntities($exportSnapshot) : [],
        'kvSettings'            => $exportKvExtras,
        'data'                  => $exportSnapshot,
    ];
    $dataJson = (string)json_encode($dataPayload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $checksum = hash('sha256', $dataJson);

    $files = collectPhpCmsFilesForMigration();
    $selectedCode = $includeCode ? $files['code'] : [];
    $selectedMedia = $includeMedia ? $files['media'] : [];

    $mediaChecksums = [];
    foreach ($selectedMedia as $entryName => $absPath) {
        $mediaChecksums[$entryName] = (string)@hash_file('sha256', $absPath);
    }

    $sqlDump = '';
    if ($includeData) {
        $sqlDump = buildMigrationSqlDump($pdo, $snapshot, $srcNorm, $tgtNorm, $portableRelativeUrls);
    }

    $manifest = [
        'format'               => 'svcoer-site-migration',
        'version'              => 2,
        'layout'               => 'flat-root',
        'platform'             => 'php-mysql',
        'createdAt'            => $createdAt,
        'createdBy'            => $actorEmail,
        'sourceOrigin'         => $srcNorm,
        'sourceBaseUrl'        => getBaseUrl(),
        'targetDomainUrl'      => $tgtNorm !== '' ? $tgtNorm : null,
        'portableRelativeUrls' => $portableRelativeUrls,
        'hasSqlDump'           => $includeData && $sqlDump !== '',
        'sqlDumpFile'          => $includeData ? 'database-dump.sql' : null,
        'sqlDumpChecksum'      => $includeData ? hash('sha256', $sqlDump) : null,
        'dataChecksum'         => $checksum,
        'includeData'          => $includeData,
        'includeMedia'         => $includeMedia,
        'includeCode'          => $includeCode,
        'mediaCount'           => count($selectedMedia),
        'codeCount'            => count($selectedCode),
        'mediaChecksums'       => $mediaChecksums,
        'entityCounts'         => $dataPayload['entityCounts'],
    ];

    $stringEntries = [
        'migration-manifest.json' => (string)json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        'DEPLOY_MIGRATION.md'     => buildPhpMigrationDeployReadme($srcNorm, $tgtNorm, $createdAt),
    ];
    if ($includeData) {
        $stringEntries['migration-data.json'] = $dataJson;
        $stringEntries['database-dump.sql'] = $sqlDump;
    }

    $fileEntries = array_merge($selectedCode, $selectedMedia);
    $filePath = $dir . '/' . $fileName;

    $zipped = false;
    if (class_exists('ZipArchive')) {
        $zip = new ZipArchive();
        if ($zip->open($filePath, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true) {
            foreach ($fileEntries as $entryName => $absPath) {
                $zip->addFile($absPath, (string)$entryName);
            }
            foreach ($stringEntries as $entryName => $entryContent) {
                $zip->addFromString((string)$entryName, (string)$entryContent);
            }
            $zipped = $zip->close();
        }
    }
    if (!$zipped) {
        SvcoerMiniZip::writeFromPaths($filePath, $stringEntries, $fileEntries);
    }

    $destNormalized = in_array($destination, ['local', 'download', 'scp', 'gdrive_webhook'], true) ? $destination : 'local';
    if ($destNormalized === 'scp' || $destNormalized === 'gdrive_webhook') {
        $pushResult = pushBackupToDestination($filePath, $fileName, $destNormalized, $schedule, [
            'mode'      => 'full_site_migration',
            'createdAt' => $createdAt,
            'checksum'  => $checksum,
        ]);
    } else {
        $pushResult = [
            'ok'     => true,
            'status' => $destNormalized === 'download'
                ? 'Generated & downloaded (.zip with SQL + code + ' . count($selectedMedia) . ' uploads)'
                : 'Saved to server disk (' . count($selectedCode) . ' code, ' . count($selectedMedia) . ' media' . ($includeData ? ', SQL + JSON' : '') . ')',
        ];
    }

    $record = [
        'id'              => $id,
        'fileName'        => $fileName,
        'mode'            => 'full',
        'archiveType'     => 'full_site_migration',
        'hasSqlDump'      => $includeData && $sqlDump !== '',
        'targetDomainUrl' => $tgtNorm !== '' ? $tgtNorm : null,
        'destination'     => $destNormalized,
        'createdAt'       => $createdAt,
        'createdBy'       => $actorEmail,
        'sizeBytes'       => (int)@filesize($filePath),
        'checksum'        => $checksum,
        'mediaCount'      => count($selectedMedia),
        'codeCount'       => count($selectedCode),
        'entityCounts'    => $dataPayload['entityCounts'],
        'transferStatus'  => $pushResult['status'],
        'transferOk'      => $pushResult['ok'],
    ];

    $index = kvGet($pdo, 'backup_index', []);
    if (!is_array($index)) {
        $index = [];
    }
    array_unshift($index, $record);
    kvSet($pdo, 'backup_index', $index);

    return $record;
}

function readZipMigrationEntries(string $zipPath, int $maxEntries = 15000, int $maxTotalBytes = 629145600, ?string &$error = null): array
{
    if (class_exists('ZipArchive')) {
        $zip = new ZipArchive();
        if ($zip->open($zipPath) === true) {
            if ($zip->numFiles > $maxEntries) {
                $zip->close();
                $error = 'ZIP archive exceeds maximum allowed entry limit (' . $maxEntries . ').';
                return [];
            }
            $entries = [];
            $totalBytes = 0;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = $zip->getNameIndex($i);
                if ($name === false || str_ends_with($name, '/')) {
                    continue;
                }
                $stat = $zip->statIndex($i);
                $declaredSize = is_array($stat) ? (int)($stat['size'] ?? 0) : 0;
                if ($totalBytes + $declaredSize > $maxTotalBytes) {
                    $zip->close();
                    $error = 'ZIP archive exceeds maximum allowed uncompressed size limit.';
                    return [];
                }
                $content = $zip->getFromIndex($i);
                if ($content !== false) {
                    $totalBytes += strlen($content);
                    if ($totalBytes > $maxTotalBytes) {
                        $zip->close();
                        $error = 'ZIP archive exceeds maximum allowed uncompressed size limit.';
                        return [];
                    }
                    $entries[ltrim(str_replace('\\', '/', $name), '/')] = $content;
                }
            }
            $zip->close();
            return $entries;
        }
    }
    return SvcoerMiniZip::readEntries($zipPath, $maxEntries, $maxTotalBytes, $error);
}

function extractSqlEntryFromZip(array $entries): ?array
{
    foreach (['database-dump.sql', 'code/php-cms/database-dump.sql', 'php-cms/database-dump.sql'] as $candidate) {
        if (isset($entries[$candidate]) && is_string($entries[$candidate]) && trim($entries[$candidate]) !== '') {
            return ['name' => $candidate, 'sql' => $entries[$candidate]];
        }
    }
    return null;
}

function inspectSiteMigrationZip(string $zipPath): array
{
    $readErr = null;
    $entries = readZipMigrationEntries($zipPath, 15000, 629145600, $readErr);
    if ($readErr !== null) {
        return ['valid' => false, 'error' => $readErr];
    }
    if (empty($entries)) {
        return ['valid' => false, 'error' => 'Unable to read .zip archive or archive is empty.'];
    }

    $manifest = [];
    foreach (['migration-manifest.json', 'code/php-cms/migration-manifest.json'] as $mKey) {
        if (!empty($entries[$mKey])) {
            $decMan = json_decode((string)$entries[$mKey], true);
            if (is_array($decMan)) {
                $manifest = $decMan;
                break;
            }
        }
    }

    $sqlEntry = extractSqlEntryFromZip($entries);
    $hasSqlDump = $sqlEntry !== null;

    $uniqueMedia = [];
    $codeFiles = 0;
    foreach ($entries as $name => $_content) {
        $safeRel = isSafeMigrationRestoreAsset($name);
        if ($safeRel !== null) {
            $uniqueMedia[$safeRel] = true;
        } elseif (!in_array($name, ['migration-manifest.json', 'migration-data.json', 'database-backup.json', 'database-dump.sql', 'DEPLOY_MIGRATION.md'], true)) {
            $codeFiles++;
        }
    }

    $phpJsonRaw = $entries['migration-data.json'] ?? null;
    $fallbackJsonRaw = $entries['database-backup.json'] ?? null;
    $val = null;
    $restoreSource = 'none';

    if ($phpJsonRaw !== null) {
        $pkg = json_decode((string)$phpJsonRaw, true);
        if (is_array($pkg) && isPhpTableSnapshotPackage($pkg)) {
            $v = validateBackupPackage($pkg);
            if ($v['valid']) {
                $val = $v;
                $restoreSource = 'json';
            }
        }
    }

    if ($val === null && $fallbackJsonRaw !== null) {
        $pkg = json_decode((string)$fallbackJsonRaw, true);
        if (is_array($pkg) && isPhpTableSnapshotPackage($pkg)) {
            $v = validateBackupPackage($pkg);
            if ($v['valid']) {
                $val = $v;
                $restoreSource = 'json';
            }
        }
    }

    if ($val === null && $sqlEntry !== null) {
        $sqlVal = inspectSqlDumpContent($sqlEntry['sql']);
        if (!$sqlVal['valid']) {
            return $sqlVal;
        }
        $val = $sqlVal;
        $restoreSource = 'sql';
    }

    if ($val === null) {
        if (!empty($uniqueMedia)) {
            return [
                'valid'            => true,
                'mode'             => 'media-only',
                'restoreSource'    => 'media-only',
                'createdAt'        => (string)($manifest['createdAt'] ?? ''),
                'checksum'         => (string)($manifest['dataChecksum'] ?? ''),
                'counts'           => [],
                'sourceOrigin'     => (string)($manifest['sourceOrigin'] ?? ''),
                'sourceBaseUrl'    => (string)($manifest['sourceBaseUrl'] ?? ''),
                'targetDomainUrl'  => (string)($manifest['targetDomainUrl'] ?? ''),
                'hasSqlDump'       => false,
                'sqlDumpFile'      => null,
                'sqlDumpSizeBytes' => 0,
                'mediaCount'       => count($uniqueMedia),
                'codeCount'        => $codeFiles,
            ];
        }
        return ['valid' => false, 'error' => 'Archive does not contain migration-data.json, database-dump.sql, or restorable media files.'];
    }

    return [
        'valid'            => true,
        'mode'             => $val['mode'],
        'restoreSource'    => $restoreSource,
        'createdAt'        => (string)($val['createdAt'] ?: ($manifest['createdAt'] ?? '')),
        'checksum'         => (string)$val['checksum'],
        'counts'           => $val['counts'],
        'sourceOrigin'     => (string)($manifest['sourceOrigin'] ?? ($val['sourceOrigin'] ?? '')),
        'sourceBaseUrl'    => (string)($manifest['sourceBaseUrl'] ?? ''),
        'targetDomainUrl'  => (string)($manifest['targetDomainUrl'] ?? ''),
        'hasSqlDump'       => $hasSqlDump,
        'sqlDumpFile'      => $hasSqlDump ? $sqlEntry['name'] : null,
        'sqlDumpSizeBytes' => $hasSqlDump ? strlen($sqlEntry['sql']) : 0,
        'mediaCount'       => count($uniqueMedia),
        'codeCount'        => $codeFiles,
    ];
}

function restoreFromSiteMigrationZip(
    PDO $pdo,
    string $zipPath,
    string $actorEmail,
    string $oldBaseUrl = '',
    string $newBaseUrl = '',
    bool $restoreMedia = true
): array {
    $readErr = null;
    $entries = readZipMigrationEntries($zipPath, 15000, 629145600, $readErr);
    if ($readErr !== null) {
        return ['ok' => false, 'error' => $readErr];
    }
    if (empty($entries)) {
        return ['ok' => false, 'error' => 'Migration ZIP is empty or unreadable.'];
    }

    $pkg = null;
    foreach (['migration-data.json', 'database-backup.json'] as $jsonKey) {
        if (isset($entries[$jsonKey])) {
            $dec = json_decode((string)$entries[$jsonKey], true);
            if (is_array($dec) && isPhpTableSnapshotPackage($dec)) {
                $pkg = $dec;
                break;
            }
        }
    }

    $sqlEntry = extractSqlEntryFromZip($entries);
    $oldNorm = trim($oldBaseUrl);
    $newNorm = trim($newBaseUrl);

    if ($pkg !== null) {
        if ($oldNorm !== '' && $newNorm !== '') {
            $pkg['data'] = rewriteDomainUrlsRecursive($pkg['data'] ?? [], $oldNorm, $newNorm);
            if (!empty($pkg['kvSettings']) && is_array($pkg['kvSettings'])) {
                $pkg['kvSettings'] = rewriteDomainUrlsRecursive($pkg['kvSettings'], $oldNorm, $newNorm);
            }
        }
        if (isValidHttpOriginUrl($newNorm) && isset($pkg['data']['cms_kv_store']) && is_array($pkg['data']['cms_kv_store'])) {
            $pkg['data']['cms_kv_store'] = updateSeoCanonicalInKvRows($pkg['data']['cms_kv_store'], $newNorm);
        }

        $res = restoreFromBackupPackage($pdo, $pkg, $actorEmail);
        if (!$res['ok']) {
            return $res;
        }

        if (!empty($pkg['kvSettings']) && is_array($pkg['kvSettings'])) {
            if (!empty($pkg['kvSettings']['alumni_settings']) && is_array($pkg['kvSettings']['alumni_settings'])) {
                kvSet($pdo, 'alumni_settings', $pkg['kvSettings']['alumni_settings']);
            }
            if (!empty($pkg['kvSettings']['upload_policy']) && is_array($pkg['kvSettings']['upload_policy'])) {
                kvSet($pdo, 'upload_policy', $pkg['kvSettings']['upload_policy']);
            }
        }
    } elseif ($sqlEntry !== null) {
        $res = restoreFromSqlDump($pdo, $sqlEntry['sql'], $actorEmail, $oldNorm, $newNorm, true);
        if (!$res['ok']) {
            return $res;
        }
    } elseif ($restoreMedia) {
        $safety = createBackupArchive($pdo, 'full', 'local', $actorEmail . ' (pre-media-restore)');
        $res = [
            'ok'             => true,
            'safetyBackup'   => $safety['fileName'],
            'restoredTables' => [],
        ];
    } else {
        return ['ok' => false, 'error' => 'Migration ZIP does not contain migration-data.json or database-dump.sql.'];
    }

    $restoredFilesCount = 0;
    if ($restoreMedia) {
        $root = realpath(dirname(__DIR__));
        if ($root) {
            $uploadsBase = $root . DIRECTORY_SEPARATOR . 'uploads';
            $assetsImgBase = $root . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'images';
            if (!is_dir($uploadsBase)) {
                @mkdir($uploadsBase, 0755, true);
            }
            if (!is_dir($assetsImgBase)) {
                @mkdir($assetsImgBase, 0755, true);
            }
            $realUploadsBase = realpath($uploadsBase);
            $realAssetsImgBase = realpath($assetsImgBase);

            // Deduplicate: prefer root `uploads/` & `assets/images/` over `media/` over `code/`
            $chosen = [];
            foreach ($entries as $entryName => $rawBytes) {
                $safeRel = isSafeMigrationRestoreAsset($entryName);
                if ($safeRel === null) {
                    continue;
                }
                $prio = migrationAssetPriority($entryName);
                if (!isset($chosen[$safeRel]) || $prio > $chosen[$safeRel]['prio']) {
                    $chosen[$safeRel] = ['prio' => $prio, 'name' => $entryName];
                }
            }

            foreach ($chosen as $safeRel => $meta) {
                $allowedBase = str_starts_with($safeRel, 'uploads/') ? $realUploadsBase : $realAssetsImgBase;
                if (!$allowedBase) {
                    continue;
                }
                $dest = $root . '/' . $safeRel;
                $destDir = dirname($dest);
                if (!is_dir($destDir)) {
                    @mkdir($destDir, 0755, true);
                }
                $realDestDir = realpath($destDir);
                if (!$realDestDir) {
                    continue;
                }
                $allowedNorm = rtrim(str_replace('\\', '/', $allowedBase), '/');
                $destDirNorm = rtrim(str_replace('\\', '/', $realDestDir), '/');
                if ($destDirNorm !== $allowedNorm && !str_starts_with($destDirNorm . '/', $allowedNorm . '/')) {
                    continue;
                }
                $finalPath = $realDestDir . DIRECTORY_SEPARATOR . basename($safeRel);
                if (is_link($finalPath)) {
                    continue;
                }
                if (@file_put_contents($finalPath, $entries[$meta['name']]) !== false) {
                    $restoredFilesCount++;
                }
            }
        }
    }

    $res['restoredMediaCount'] = $restoredFilesCount;
    return $res;
}
