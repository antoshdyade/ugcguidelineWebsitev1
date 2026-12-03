<?php
declare(strict_types=1);

$allowedLangs = ['hi', 'mr', 'kn', 'ta'];
try {
    require_once __DIR__ . '/config/db.php';
    if (function_exists('getDB')) {
        $pdoLang = getDB();
        $rawLangs = $pdoLang->query("SELECT val_json FROM cms_kv_store WHERE key_name = 'site_languages' LIMIT 1")->fetchColumn();
        if (is_string($rawLangs) && $rawLangs !== '') {
            $decodedLangs = json_decode($rawLangs, true);
            if (is_array($decodedLangs)) {
                $dynamicCodes = [];
                foreach ($decodedLangs as $c) {
                    if (!is_array($c)) continue;
                    $isActive = !isset($c['isActive']) || !empty($c['isActive']);
                    $code = strtolower(trim((string)($c['code'] ?? '')));
                    if ($isActive && $code !== '' && $code !== 'en' && preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/', $code)) {
                        $dynamicCodes[] = $code;
                    }
                }
                if (!empty($dynamicCodes)) {
                    $allowedLangs = $dynamicCodes;
                }
            }
        }
    }
} catch (Throwable $ignoredDbLang) {
}

if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store, max-age=0');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$rawBody = file_get_contents('php://input');
$payload = is_string($rawBody) && $rawBody !== '' ? json_decode($rawBody, true) : null;
if (!is_array($payload)) {
    echo json_encode(['targetLang' => 'en', 'translations' => new stdClass()]);
    exit;
}

$targetLang = strtolower(trim((string)($payload['targetLang'] ?? 'en')));
$rawTexts = isset($payload['texts']) && is_array($payload['texts']) ? $payload['texts'] : [];

if ($targetLang === 'en' || !in_array($targetLang, $allowedLangs, true) || empty($rawTexts)) {
    echo json_encode(['targetLang' => $targetLang, 'translations' => new stdClass()]);
    exit;
}

$uniqueTexts = [];
foreach (array_slice($rawTexts, 0, 60) as $item) {
    $clean = trim(mb_substr((string)$item, 0, 1200, 'UTF-8'));
    if ($clean !== '' && preg_match('/[A-Za-z]{2,}/', $clean)) {
        $uniqueTexts[$clean] = true;
    }
}
$texts = array_keys($uniqueTexts);

if (empty($texts)) {
    echo json_encode(['targetLang' => $targetLang, 'translations' => new stdClass()]);
    exit;
}

$cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'svcoer_i18n_' . md5(__DIR__) . '.json';
$cache = [];
if (is_file($cacheFile) && is_readable($cacheFile)) {
    $decodedCache = json_decode((string)@file_get_contents($cacheFile), true);
    if (is_array($decodedCache)) {
        $cache = $decodedCache;
    }
}

$translations = [];
$uncached = [];
foreach ($texts as $txt) {
    $key = $targetLang . '|' . $txt;
    if (isset($cache[$key]) && is_string($cache[$key]) && $cache[$key] !== '') {
        $translations[$txt] = $cache[$key];
    } else {
        $uncached[] = $txt;
    }
}

function svcoerHttpGetJson(string $url, int $timeoutSec = 6): ?array
{
    $raw = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT => $timeoutSec,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_USERAGENT => 'Mozilla/5.0',
                CURLOPT_SSL_VERIFYPEER => true,
            ]);
            $res = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if (is_string($res) && $code >= 200 && $code < 300) {
                $raw = $res;
            }
        }
    }
    if ($raw === false && ini_get('allow_url_fopen')) {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => $timeoutSec,
                'header' => "User-Agent: Mozilla/5.0\r\n",
            ],
        ]);
        $res = @file_get_contents($url, false, $ctx);
        if (is_string($res) && $res !== '') {
            $raw = $res;
        }
    }
    if (!is_string($raw) || $raw === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function svcoerParseClients5Batch(array $data, int $expectedCount): ?array
{
    if ($expectedCount === 1 && isset($data[0])) {
        if (is_string($data[0])) {
            return [$data[0]];
        }
        if (is_array($data[0]) && isset($data[0][0]) && is_string($data[0][0])) {
            return [$data[0][0]];
        }
    }
    if (count($data) === $expectedCount) {
        $out = [];
        foreach ($data as $entry) {
            if (is_string($entry)) {
                $out[] = $entry;
            } elseif (is_array($entry) && isset($entry[0]) && is_string($entry[0])) {
                $out[] = $entry[0];
            } else {
                return null;
            }
        }
        return $out;
    }
    return null;
}

if (!empty($uncached)) {
    $chunks = [];
    $curChunk = [];
    $curLen = 0;
    foreach ($uncached as $item) {
        $encLen = strlen(rawurlencode($item)) + 3;
        if (!empty($curChunk) && (count($curChunk) >= 24 || ($curLen + $encLen) > 1400)) {
            $chunks[] = $curChunk;
            $curChunk = [];
            $curLen = 0;
        }
        $curChunk[] = $item;
        $curLen += $encLen;
    }
    if (!empty($curChunk)) {
        $chunks[] = $curChunk;
    }

    $cacheDirty = false;
    foreach ($chunks as $chunk) {
        $qParts = [];
        foreach ($chunk as $c) {
            $qParts[] = 'q=' . rawurlencode($c);
        }
        $batchUrl = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=' . rawurlencode($targetLang) . '&' . implode('&', $qParts);
        $json = svcoerHttpGetJson($batchUrl, 6);
        $parsed = $json !== null ? svcoerParseClients5Batch($json, count($chunk)) : null;

        if ($parsed !== null && count($parsed) === count($chunk)) {
            foreach ($chunk as $idx => $src) {
                $dst = $parsed[$idx] !== '' ? $parsed[$idx] : $src;
                $translations[$src] = $dst;
                if ($dst !== $src) {
                    $cache[$targetLang . '|' . $src] = $dst;
                    $cacheDirty = true;
                }
            }
            continue;
        }

        // Secondary fallback via GTX endpoint
        foreach ($chunk as $src) {
            $gtxUrl = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' . rawurlencode($targetLang) . '&dt=t&q=' . rawurlencode($src);
            $gtx = svcoerHttpGetJson($gtxUrl, 4);
            $translated = null;
            if (is_array($gtx) && isset($gtx[0]) && is_array($gtx[0])) {
                $buf = '';
                foreach ($gtx[0] as $seg) {
                    if (is_array($seg) && isset($seg[0]) && is_string($seg[0])) {
                        $buf .= $seg[0];
                    }
                }
                if ($buf !== '') {
                    $translated = $buf;
                }
            }
            $dst = $translated ?? $src;
            $translations[$src] = $dst;
            if ($dst !== $src) {
                $cache[$targetLang . '|' . $src] = $dst;
                $cacheDirty = true;
            }
        }
    }

    if ($cacheDirty) {
        if (count($cache) > 5000) {
            $cache = array_slice($cache, -4000, null, true);
        }
        @file_put_contents($cacheFile, json_encode($cache, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
    }
}

echo json_encode([
    'targetLang' => $targetLang,
    'translations' => empty($translations) ? new stdClass() : $translations,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
