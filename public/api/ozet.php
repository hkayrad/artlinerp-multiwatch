<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/ozet.php — pure pass-through of https://www.artlinerp.com/api/ozet
 * (game server status: sunucular.{konoha,suna}.{acik,oyuncu}).
 *
 * The upstream API sends no CORS headers, so the browser cannot fetch it
 * directly from this app's origin; this endpoint relays it server-side.
 * No cache by design (user decision 2026-12-09): the client fetches once
 * per page load and community traffic is small.
 */

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$ch = curl_init('https://www.artlinerp.com/api/ozet');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 5,
    CURLOPT_HTTPHEADER => ['Accept: application/json'],
]);
$body = curl_exec($ch);
$httpStatus = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
curl_close($ch);

if (!is_string($body) || $httpStatus !== 200) {
    json_response(['error' => 'Sunucu özeti alınamadı.'], 502);
}

$decoded = json_decode($body, true);
if (!is_array($decoded) || !isset($decoded['sunucular']) || !is_array($decoded['sunucular'])) {
    json_response(['error' => 'Geçersiz sunucu özeti yanıtı.'], 502);
}

json_response($decoded);