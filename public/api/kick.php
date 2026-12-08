<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/kick.php?channel=<slug> — pure pass-through of
 * https://kick.com/api/v2/channels/<slug>.
 *
 * Kick's API sends no CORS headers and rate-limits browser polling (429),
 * so the browser cannot fetch it directly from this app's origin; this
 * endpoint relays it server-side (same pattern as ozet.php).
 */

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$channel = strtolower(trim((string)($_GET['channel'] ?? '')));
if (!preg_match('/^[a-z0-9_-]{2,40}$/', $channel)) {
    json_response(['error' => 'Geçersiz kanal adı.'], 400);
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

if (!is_string($body) || $httpStatus !== 200) {
    json_response(['error' => 'Kick kanalı bilgisi alınamadı.'], 502);
}

$decoded = json_decode($body, true);
if (!is_array($decoded)) {
    json_response(['error' => 'Geçersiz Kick yanıtı.'], 502);
}

json_response($decoded);