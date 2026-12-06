<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/streamer_helpers.php';

const SUGGESTIONS_STORE = 'channel_suggestions.json';

function load_suggestions_list(): array
{
    $raw = read_json_store(SUGGESTIONS_STORE);
    $items = [];
    foreach ($raw as $entry) {
        if (is_array($entry) && !empty($entry['id']) && !empty($entry['channel']) && !empty($entry['name'])) {
            $items[] = $entry;
        }
    }
    usort($items, static function (array $a, array $b): int {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });
    return $items;
}

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();

if ($method === 'GET') {
    require_admin($config);
    json_response(['items' => load_suggestions_list()]);
}

if ($method === 'POST') {
    verify_same_origin();

    $body = read_json_body();
    if (trim((string)($body['website'] ?? '')) !== '') {
        json_response(['error' => 'Gönderim reddedildi.'], 400);
    }

    $isAdmin = current_admin_username($config) !== null;
    if (!$isAdmin && !check_rate_limit('channel_suggestion', 5, 900)) {
        json_response(['error' => 'Çok sık öneri gönderdiniz. Lütfen biraz bekleyip tekrar deneyin.'], 429);
    }

    $name = normalize_text_field((string)($body['name'] ?? ''), 60);
    $rawChannel = (string)($body['channel'] ?? '');
    $rawPlatform = strtolower(trim((string)($body['platform'] ?? 'kick')));
    $village = strtolower(trim((string)($body['village'] ?? 'konoha')));
    $roleTag = normalize_text_field((string)($body['roleTag'] ?? ''), 40);
    $note = normalize_text_field((string)($body['note'] ?? ''), 200);

    $parsed = normalize_streamer_channel($rawChannel, $rawPlatform);
    $channel = $parsed['channel'];
    $platform = $parsed['platform'];

    if ($name === '') {
        json_response(['error' => 'Karakter / oyuncu adı zorunludur.'], 400);
    }
    if (!preg_match('/^[a-zA-Z0-9_-]{2,40}$/', $channel)) {
        json_response(['error' => 'Geçerli bir kanal adı veya Twitch/Kick bağlantısı girin.'], 400);
    }
    if (!in_array($village, STREAMER_ALLOWED_VILLAGES, true)) {
        $village = 'diger';
    }

    $streams = load_streamers_list();
    if (has_duplicate_channel($streams, $platform, $channel)) {
        json_response(['error' => 'Bu kanal zaten yayıncı kadrosunda bulunuyor.'], 409);
    }

    $suggestions = load_suggestions_list();
    if (has_duplicate_channel($suggestions, $platform, $channel)) {
        json_response(['error' => 'Bu kanal için zaten onay bekleyen bir öneri var.'], 409);
    }

    $record = [
        'id' => 'cs-' . bin2hex(random_bytes(6)),
        'name' => $name,
        'channel' => $channel,
        'platform' => $platform,
        'village' => $village,
        'createdAt' => gmdate('c'),
    ];
    if ($roleTag !== '') {
        $record['roleTag'] = $roleTag;
    }
    if ($note !== '') {
        $record['note'] = $note;
    }

    array_unshift($suggestions, $record);
    if (!write_json_store(SUGGESTIONS_STORE, $suggestions)) {
        json_response(['error' => 'Öneri kaydedilemedi (artline_data/fanart-data/ yazma izinlerini kontrol edin).'], 500);
    }

    json_response(['status' => 'pending', 'item' => $record], 202);
}

if ($method === 'PATCH') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $id = trim((string)($body['id'] ?? ''));
    if ($id === '') {
        json_response(['error' => 'Onaylanacak öneri kimliği belirtilmedi.'], 400);
    }

    $suggestions = load_suggestions_list();
    $targetIndex = null;
    foreach ($suggestions as $idx => $item) {
        if (($item['id'] ?? '') === $id) {
            $targetIndex = $idx;
            break;
        }
    }

    if ($targetIndex === null) {
        json_response(['error' => 'Onaylanacak kanal önerisi bulunamadı.'], 404);
    }

    $current = $suggestions[$targetIndex];
    $name = isset($body['name'])
        ? normalize_text_field((string)$body['name'], 60)
        : (string)$current['name'];
    $rawChannel = isset($body['channel'])
        ? (string)$body['channel']
        : (string)$current['channel'];
    $rawPlatform = isset($body['platform'])
        ? strtolower(trim((string)$body['platform']))
        : (string)$current['platform'];
    $village = isset($body['village'])
        ? strtolower(trim((string)$body['village']))
        : (string)$current['village'];
    $roleTag = array_key_exists('roleTag', $body)
        ? normalize_text_field((string)$body['roleTag'], 40)
        : (string)($current['roleTag'] ?? '');
    $isDefaultActive = (bool)($body['isDefaultActive'] ?? false);

    $parsed = normalize_streamer_channel($rawChannel, $rawPlatform);
    $channel = $parsed['channel'];
    $platform = $parsed['platform'];

    if ($name === '') {
        json_response(['error' => 'Karakter / görünen ad zorunludur.'], 400);
    }
    if (!preg_match('/^[a-zA-Z0-9_-]{2,40}$/', $channel)) {
        json_response(['error' => 'Geçerli bir kanal adı veya Twitch/Kick bağlantısı girin.'], 400);
    }
    if (!in_array($village, STREAMER_ALLOWED_VILLAGES, true)) {
        json_response(['error' => 'Geçersiz köy seçimi.'], 400);
    }

    $streams = load_streamers_list();
    if (has_duplicate_channel($streams, $platform, $channel)) {
        json_response(['error' => 'Bu platformda bu kanal zaten kayıtlı.'], 409);
    }

    $newStreamer = [
        'id' => generate_unique_streamer_id($channel, $platform, $streams),
        'name' => $name,
        'channel' => $channel,
        'platform' => $platform,
        'village' => $village,
        'isDefaultActive' => $isDefaultActive,
    ];
    if ($roleTag !== '') {
        $newStreamer['roleTag'] = $roleTag;
    }

    $streams[] = $newStreamer;
    $streams = sort_streamers_alphabetically($streams);
    if (!write_json_store('streamers.json', $streams)) {
        json_response(['error' => 'Yayıncı listesi kaydedilemedi.'], 500);
    }

    array_splice($suggestions, $targetIndex, 1);
    write_json_store(SUGGESTIONS_STORE, $suggestions);

    json_response([
        'item' => $newStreamer,
        'streams' => $streams,
        'suggestionId' => $id,
    ]);
}

if ($method === 'DELETE') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $id = trim((string)($_GET['id'] ?? $body['id'] ?? ''));
    if ($id === '') {
        json_response(['error' => 'Silinecek öneri kimliği belirtilmedi.'], 400);
    }

    $suggestions = load_suggestions_list();
    $remaining = [];
    $removed = false;
    foreach ($suggestions as $item) {
        if (($item['id'] ?? '') === $id && !$removed) {
            $removed = true;
            continue;
        }
        $remaining[] = $item;
    }

    if (!$removed) {
        json_response(['error' => 'Silinecek öneri bulunamadı.'], 404);
    }

    if (!write_json_store(SUGGESTIONS_STORE, $remaining)) {
        json_response(['error' => 'Öneri listesi güncellenemedi.'], 500);
    }

    json_response(['deleted' => $id]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
