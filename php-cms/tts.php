<?php
declare(strict_types=1);

$allowedLangs = ['en', 'hi', 'mr', 'kn', 'ta'];
try {
    require_once __DIR__ . '/config/db.php';
    if (function_exists('getDB')) {
        $pdoLang = getDB();
        $rawLangs = $pdoLang->query("SELECT val_json FROM cms_kv_store WHERE key_name = 'site_languages' LIMIT 1")->fetchColumn();
        if (is_string($rawLangs) && $rawLangs !== '') {
            $decodedLangs = json_decode($rawLangs, true);
            if (is_array($decodedLangs)) {
                $dynamicCodes = ['en'];
                foreach ($decodedLangs as $c) {
                    if (!is_array($c)) continue;
                    $isActive = !isset($c['isActive']) || !empty($c['isActive']);
                    $code = strtolower(trim((string)($c['code'] ?? '')));
                    if ($isActive && $code !== '' && preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/', $code)) {
                        $dynamicCodes[] = $code;
                    }
                }
                $allowedLangs = array_values(array_unique($dynamicCodes));
            }
        }
    }
} catch (Throwable $ignoredDbLang) {
}

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method === 'POST') {
    $rawBody = file_get_contents('php://input');
    $payload = is_string($rawBody) && $rawBody !== '' ? json_decode($rawBody, true) : null;
    if (!is_array($payload)) {
        $payload = $_POST;
    }
    $langInput = strtolower(trim((string)($payload['lang'] ?? 'en')));
    $textInput = trim((string)($payload['text'] ?? ''));
} elseif ($method === 'GET') {
    $langInput = strtolower(trim((string)($_GET['lang'] ?? 'en')));
    $textInput = trim((string)($_GET['text'] ?? ''));
} else {
    http_response_code(405);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$textInput = preg_replace('/\s+/u', ' ', $textInput);
$textInput = trim(mb_substr((string)$textInput, 0, 220, 'UTF-8'));

if ($textInput === '') {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Text is required']);
    exit;
}

if (!in_array($langInput, $allowedLangs, true) && !preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/', $langInput)) {
    $langInput = 'en';
}

function svcoerResolvePhpTtsUpstreamLang(string $code): string
{
    $clean = strtolower(trim($code));
    if ($clean === '' || str_starts_with($clean, 'en')) return 'en';
    if ($clean === 'zh-cn' || $clean === 'zh') return 'zh-CN';
    if ($clean === 'zh-tw') return 'zh-TW';
    if ($clean === 'sa' || str_starts_with($clean, 'sa-')) return 'hi';
    $parts = explode('-', $clean);
    return preg_match('/^[a-z]{2,3}$/', $parts[0]) ? $parts[0] : 'en';
}

$upstreamLang = svcoerResolvePhpTtsUpstreamLang($langInput);
$cacheDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'svcoer_tts_' . md5(__DIR__);
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0755, true);
}
$cacheFile = $cacheDir . DIRECTORY_SEPARATOR . md5($upstreamLang . '|' . $textInput) . '.mp3';

if (is_file($cacheFile) && is_readable($cacheFile) && filesize($cacheFile) > 64) {
    if (!headers_sent()) {
        header('Content-Type: audio/mpeg');
        header('Cache-Control: public, max-age=86400');
        header('X-Content-Type-Options: nosniff');
    }
    readfile($cacheFile);
    exit;
}

function svcoerFetchAudioBytes(string $url, int $timeoutSec = 7): ?string
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT => $timeoutSec,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
                CURLOPT_HTTPHEADER => ['Referer: https://translate.google.com/'],
                CURLOPT_SSL_VERIFYPEER => true,
            ]);
            $res = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $ctype = strtolower((string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE));
            curl_close($ch);
            if (is_string($res) && $code >= 200 && $code < 300 && str_contains($ctype, 'audio') && strlen($res) > 64) {
                return $res;
            }
        }
    }
    if (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => $timeoutSec,
                'header' => "User-Agent: Mozilla/5.0\r\nReferer: https://translate.google.com/\r\n",
            ],
        ]);
        $res = @file_get_contents($url, false, $ctx);
        if (is_string($res) && strlen($res) > 64) {
            return $res;
        }
    }
    return null;
}

$urls = [
    'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' . rawurlencode($upstreamLang) . '&q=' . rawurlencode($textInput),
    'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=' . rawurlencode($upstreamLang) . '&q=' . rawurlencode($textInput),
];

$audioBytes = null;
foreach ($urls as $u) {
    $audioBytes = svcoerFetchAudioBytes($u, 7);
    if ($audioBytes !== null) {
        break;
    }
}

if ($audioBytes === null) {
    http_response_code(502);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Cloud audio synthesis unavailable for selected language.']);
    exit;
}

@file_put_contents($cacheFile, $audioBytes, LOCK_EX);

if (!headers_sent()) {
    header('Content-Type: audio/mpeg');
    header('Cache-Control: public, max-age=86400');
    header('X-Content-Type-Options: nosniff');
}
echo $audioBytes;
