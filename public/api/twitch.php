<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/twitch.php?channels=<login1,login2,...> (batched live streams, max 100)
 * GET /api/twitch.php?users=<login1,login2,...>    (batched channel existence check for admin)
 *
 * Relay of Twitch Helix API using optional App Access credentials in config.php
 * (`twitch_client_id`, `twitch_client_secret`). When credentials are absent,
 * returns `{ configured: false, channels: {} }` with HTTP 200 so the frontend
 * falls back to DecAPI uptime checks without noisy errors.
 */

const TWITCH_CACHE_TTL_SECONDS = 60;
const TWITCH_BATCH_MAX_CHANNELS = 100;

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$config = load_fanart_config() ?? read_raw_fanart_config();
$clientId = trim((string)($config['twitch_client_id'] ?? ''));
if ($clientId === '') {
    $clientId = trim((string)(getenv('TWITCH_CLIENT_ID') ?: ''));
}
$clientSecret = trim((string)($config['twitch_client_secret'] ?? ''));
if ($clientSecret === '') {
    $clientSecret = trim((string)(getenv('TWITCH_CLIENT_SECRET') ?: ''));
}

if ($clientId === '' || $clientSecret === '') {
    json_response(['configured' => false, 'channels' => new stdClass()], 200, 'no-store');
}

function twitch_cache_dir(): string
{
    return sys_get_temp_dir() . '/artline-twitch-cache';
}

function twitch_stream_cache_path(string $login): string
{
    return twitch_cache_dir() . '/stream_' . $login . '.json';
}

function twitch_get_app_token(string $clientId, string $clientSecret): ?string
{
    $tokenPath = twitch_cache_dir() . '/app_token_' . substr(sha1($clientId), 0, 12) . '.json';
    $cached = read_json_file($tokenPath);
    $now = time();
    if (
        is_array($cached) &&
        !empty($cached['access_token']) &&
        (int)($cached['expires_at'] ?? 0) > ($now + 300)
    ) {
        return (string)$cached['access_token'];
    }

    $ch = curl_init('https://id.twitch.tv/oauth2/token');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'grant_type' => 'client_credentials',
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $body = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    $decoded = is_string($body) ? json_decode($body, true) : null;
    if ($status !== 200 || !is_array($decoded) || empty($decoded['access_token'])) {
        return null;
    }

    $expiresIn = max(600, (int)($decoded['expires_in'] ?? 3600));
    write_json_file($tokenPath, [
        'access_token' => (string)$decoded['access_token'],
        'expires_at' => $now + $expiresIn,
    ]);
    return (string)$decoded['access_token'];
}

function twitch_parse_logins(string $rawParam): array
{
    $valid = [];
    foreach (explode(',', $rawParam) as $raw) {
        $login = strtolower(trim($raw));
        if ($login !== '' && preg_match('/^[a-z0-9_]{2,40}$/', $login)) {
            $valid[$login] = true;
            if (count($valid) >= TWITCH_BATCH_MAX_CHANNELS) {
                break;
            }
        }
    }
    return array_keys($valid);
}

function twitch_helix_get(string $url, string $clientId, string $token): ?array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_HTTPHEADER => [
            'Accept: application/json',
            'Client-Id: ' . $clientId,
            'Authorization: Bearer ' . $token,
        ],
    ]);
    $body = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    $decoded = is_string($body) ? json_decode($body, true) : null;
    if ($status !== 200 || !is_array($decoded) || !isset($decoded['data']) || !is_array($decoded['data'])) {
        return null;
    }
    return $decoded['data'];
}

$usersParam = trim((string)($_GET['users'] ?? ''));
if ($usersParam !== '') {
    $logins = twitch_parse_logins($usersParam);
    if ($logins === []) {
        json_response(['error' => 'Geçerli Twitch kanalı belirtilmedi.'], 400);
    }

    $token = twitch_get_app_token($clientId, $clientSecret);
    if ($token === null) {
        json_response(['error' => 'Twitch API erişim belirteci alınamadı.'], 502);
    }

    $query = implode('&', array_map(static fn(string $l): string => 'login=' . rawurlencode($l), $logins));
    $rows = twitch_helix_get('https://api.twitch.tv/helix/users?' . $query, $clientId, $token);
    if ($rows === null) {
        json_response(['error' => 'Twitch kullanıcı bilgisi alınamadı.'], 502);
    }

    $found = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $login = strtolower((string)($row['login'] ?? ''));
        if ($login !== '') {
            $found[$login] = [
                'exists' => true,
                'displayName' => (string)($row['display_name'] ?? $login),
                'id' => (string)($row['id'] ?? ''),
            ];
        }
    }

    $out = [];
    foreach ($logins as $login) {
        $out[$login] = $found[$login] ?? ['exists' => false];
    }
    json_response(['configured' => true, 'users' => $out], 200, 'no-store');
}

$channelsParam = trim((string)($_GET['channels'] ?? $_GET['channel'] ?? ''));
$logins = twitch_parse_logins($channelsParam);
if ($logins === []) {
    json_response(['error' => 'Geçerli Twitch kanalı belirtilmedi.'], 400);
}

$now = time();
$out = [];
$misses = [];

foreach ($logins as $login) {
    $cached = read_json_file(twitch_stream_cache_path($login));
    $fetchedAt = (int)($cached['fetchedAt'] ?? 0);
    $payload = $cached['payload'] ?? null;
    if ($fetchedAt > 0 && ($now - $fetchedAt) < TWITCH_CACHE_TTL_SECONDS && is_array($payload)) {
        $out[$login] = $payload;
    } else {
        $misses[] = $login;
    }
}

if ($misses !== []) {
    $token = twitch_get_app_token($clientId, $clientSecret);
    if ($token === null) {
        json_response(['error' => 'Twitch API erişim belirteci alınamadı.'], 502);
    }

    $query = implode('&', array_map(static fn(string $l): string => 'user_login=' . rawurlencode($l), $misses));
    $rows = twitch_helix_get('https://api.twitch.tv/helix/streams?' . $query, $clientId, $token);
    if ($rows === null) {
        json_response(['error' => 'Twitch yayın bilgisi alınamadı.'], 502);
    }

    $liveByLogin = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $login = strtolower((string)($row['user_login'] ?? ''));
        if ($login === '') {
            continue;
        }
        $thumbRaw = (string)($row['thumbnail_url'] ?? '');
        $thumbUrl = $thumbRaw !== ''
            ? str_replace(['{width}', '{height}'], ['640', '360'], $thumbRaw)
            : null;
        $liveByLogin[$login] = [
            'isLive' => true,
            'title' => (string)($row['title'] ?? ''),
            'viewers' => isset($row['viewer_count']) ? (int)$row['viewer_count'] : null,
            'thumbnail' => $thumbUrl,
            'category' => (string)($row['game_name'] ?? ''),
        ];
    }

    foreach ($misses as $login) {
        $entry = $liveByLogin[$login] ?? ['isLive' => false];
        write_json_file(twitch_stream_cache_path($login), [
            'fetchedAt' => $now,
            'payload' => $entry,
        ]);
        $out[$login] = $entry;
    }
}

json_response(['configured' => true, 'channels' => $out], 200, 'public, max-age=30');
