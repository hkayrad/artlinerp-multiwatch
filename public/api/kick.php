<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/kick.php?channel=<slug>
 * GET /api/kick.php?channels=<slug1,slug2,...> (batched, max 40)
 *
 * Relay of https://kick.com/api/v2/channels/<slug>.
 *
 * Kick sends no CORS headers and rate-limits browser polling (429). A 60s
 * per-channel disk cache collapses all visitors into one upstream hit per
 * channel per TTL, a 600s stale grace window degrades gracefully on upstream
 * failure, and the batched ?channels= mode lets the UI poll all roster Kick
 * channels in a single HTTP request instead of N parallel requests.
 */

const KICK_CACHE_TTL_SECONDS = 60;
const KICK_STALE_MAX_AGE_SECONDS = 600;
const KICK_BATCH_MAX_CHANNELS = 40;
const KICK_MULTI_CONCURRENCY = 6;

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

function kick_cache_path(string $channel): string
{
    return sys_get_temp_dir() . '/artline-kick-cache/' . $channel . '.json';
}

function kick_read_cache_entry(string $channel): array
{
    $cached = read_json_file(kick_cache_path($channel));
    $fetchedAt = (int)($cached['fetchedAt'] ?? 0);
    $payload = $cached['payload'] ?? null;
    $hasPayload = is_array($payload) && $payload !== [];
    return [$hasPayload, $fetchedAt, $hasPayload ? $payload : null];
}

function kick_fetch_single_upstream(string $channel): ?array
{
    $ch = curl_init('https://kick.com/api/v2/channels/' . rawurlencode($channel));
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $body = curl_exec($ch);
    $httpStatus = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    $decoded = is_string($body) ? json_decode($body, true) : null;
    if ($httpStatus === 200 && is_array($decoded) && $decoded !== []) {
        write_json_file(kick_cache_path($channel), ['fetchedAt' => time(), 'payload' => $decoded]);
        return $decoded;
    }
    return null;
}

function kick_fetch_multi_upstream(array $channels): array
{
    $results = [];
    if ($channels === []) {
        return $results;
    }

    if (!function_exists('curl_multi_init')) {
        foreach ($channels as $chName) {
            $results[$chName] = kick_fetch_single_upstream($chName);
        }
        return $results;
    }

    foreach (array_chunk($channels, KICK_MULTI_CONCURRENCY) as $batch) {
        $mh = curl_multi_init();
        $handles = [];
        foreach ($batch as $chName) {
            $ch = curl_init('https://kick.com/api/v2/channels/' . rawurlencode($chName));
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 5,
                CURLOPT_HTTPHEADER => ['Accept: application/json'],
            ]);
            curl_multi_add_handle($mh, $ch);
            $handles[$chName] = $ch;
        }

        do {
            $status = curl_multi_exec($mh, $active);
            if ($active) {
                curl_multi_select($mh, 0.2);
            }
        } while ($active && $status === CURLM_OK);

        $now = time();
        foreach ($handles as $chName => $ch) {
            $body = curl_multi_getcontent($ch);
            $httpStatus = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);

            $decoded = is_string($body) ? json_decode($body, true) : null;
            if ($httpStatus === 200 && is_array($decoded) && $decoded !== []) {
                write_json_file(kick_cache_path($chName), ['fetchedAt' => $now, 'payload' => $decoded]);
                $results[$chName] = $decoded;
            } else {
                $results[$chName] = null;
            }
        }
        curl_multi_close($mh);
    }

    return $results;
}

$channelsParam = trim((string)($_GET['channels'] ?? ''));
if ($channelsParam !== '') {
    $rawList = explode(',', $channelsParam);
    $validChannels = [];
    foreach ($rawList as $raw) {
        $slug = strtolower(trim($raw));
        if ($slug !== '' && preg_match('/^[a-z0-9_-]{2,40}$/', $slug)) {
            $validChannels[$slug] = true;
            if (count($validChannels) >= KICK_BATCH_MAX_CHANNELS) {
                break;
            }
        }
    }
    $slugs = array_keys($validChannels);
    if ($slugs === []) {
        json_response(['error' => 'Geçerli kanal adı belirtilmedi.'], 400);
    }

    $now = time();
    $out = [];
    $staleFallback = [];
    $misses = [];

    foreach ($slugs as $slug) {
        [$hasPayload, $cachedAt, $payload] = kick_read_cache_entry($slug);
        if ($hasPayload && $cachedAt > 0 && ($now - $cachedAt) < KICK_CACHE_TTL_SECONDS) {
            $out[$slug] = ['livestream' => $payload['livestream'] ?? null];
        } else {
            $misses[] = $slug;
            if ($hasPayload && $cachedAt > 0 && ($now - $cachedAt) < KICK_STALE_MAX_AGE_SECONDS) {
                $staleFallback[$slug] = $payload;
            }
        }
    }

    if ($misses !== []) {
        $fetched = kick_fetch_multi_upstream($misses);
        foreach ($misses as $slug) {
            $payload = $fetched[$slug] ?? $staleFallback[$slug] ?? null;
            $out[$slug] = is_array($payload)
                ? ['livestream' => $payload['livestream'] ?? null]
                : null;
        }
    }

    json_response(['channels' => $out], 200, 'public, max-age=30');
}

$channel = strtolower(trim((string)($_GET['channel'] ?? '')));
if (!preg_match('/^[a-z0-9_-]{2,40}$/', $channel)) {
    json_response(['error' => 'Geçersiz kanal adı.'], 400);
}

[$hasCachedPayload, $cachedAt, $cachedPayload] = kick_read_cache_entry($channel);
if ($hasCachedPayload && $cachedAt > 0 && (time() - $cachedAt) < KICK_CACHE_TTL_SECONDS) {
    json_response($cachedPayload, 200, 'public, max-age=30');
}

$decoded = kick_fetch_single_upstream($channel);
if ($decoded !== null) {
    json_response($decoded, 200, 'public, max-age=30');
}

if ($hasCachedPayload && $cachedAt > 0 && (time() - $cachedAt) < KICK_STALE_MAX_AGE_SECONDS) {
    json_response($cachedPayload, 200, 'public, max-age=30');
}

json_response(['error' => 'Kick kanalı bilgisi alınamadı.'], 502);
