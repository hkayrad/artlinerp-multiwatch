<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/kick.php?channel=<slug> — pass-through of
 * https://kick.com/api/v2/channels/<slug>.
 *
 * Kick's API sends no CORS headers and rate-limits browser polling (429),
 * so the browser cannot fetch it directly from this app's origin; this
 * endpoint relays it server-side (same pattern as ozet.php).
 *
 * Unlike ozet.php (fetched once per page load, no cache by design), this
 * endpoint is polled every 45s by every open tab, so each poll burst hits
 * kick.com from this one hosting IP and trips its rate limiter — the relay
 * then 502s and the UI blanks every online channel (2026-12-09 incident).
 * Two guards: a short per-channel server cache collapses all visitors into
 * one upstream hit per channel per TTL, and on upstream failure the last
 * cached payload is served stale for a grace window, so a brief rate-limit
 * episode degrades to slightly old data instead of "everyone offline".
 */

const KICK_CACHE_TTL_SECONDS = 60;
const KICK_STALE_MAX_AGE_SECONDS = 600;

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$channel = strtolower(trim((string)($_GET['channel'] ?? '')));
if (!preg_match('/^[a-z0-9_-]{2,40}$/', $channel)) {
    json_response(['error' => 'Geçersiz kanal adı.'], 400);
}

// $channel matches ^[a-z0-9_-]{2,40}$, so it is safe as a filename.
$cachePath = sys_get_temp_dir() . '/artline-kick-cache/' . $channel . '.json';
$cached = read_json_file($cachePath);
$cachedAt = (int)($cached['fetchedAt'] ?? 0);
$cachedPayload = $cached['payload'] ?? null;
$hasCachedPayload = is_array($cachedPayload) && $cachedPayload !== [];

if ($hasCachedPayload && $cachedAt > 0 && (time() - $cachedAt) < KICK_CACHE_TTL_SECONDS) {
    json_response($cachedPayload);
}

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
    write_json_file($cachePath, ['fetchedAt' => time(), 'payload' => $decoded]);
    json_response($decoded);
}

if ($hasCachedPayload && $cachedAt > 0 && (time() - $cachedAt) < KICK_STALE_MAX_AGE_SECONDS) {
    json_response($cachedPayload);
}

json_response(['error' => 'Kick kanalı bilgisi alınamadı.'], 502);