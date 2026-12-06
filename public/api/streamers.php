<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/streamer_helpers.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();

if ($method === 'GET') {
    json_response(['streams' => load_streamers_list()]);
}

if ($method === 'POST') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $name = normalize_text_field((string)($body['name'] ?? ''), 60);
    $rawChannel = (string)($body['channel'] ?? '');
    $rawPlatform = strtolower(trim((string)($body['platform'] ?? 'kick')));
    $village = strtolower(trim((string)($body['village'] ?? 'konoha')));
    $roleTag = normalize_text_field((string)($body['roleTag'] ?? ''), 40);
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

    $newItem = [
        'id' => generate_unique_streamer_id($channel, $platform, $streams),
        'name' => $name,
        'channel' => $channel,
        'platform' => $platform,
        'village' => $village,
        'isDefaultActive' => $isDefaultActive,
    ];
    if ($roleTag !== '') {
        $newItem['roleTag'] = $roleTag;
    }

    $streams[] = $newItem;
    $streams = sort_streamers_alphabetically($streams);
    if (!write_json_store('streamers.json', $streams)) {
        json_response(['error' => 'Yayıncı listesi kaydedilemedi (artline_data/fanart-data/ yazma izinlerini kontrol edin).'], 500);
    }

    json_response(['item' => $newItem, 'streams' => $streams], 201);
}

if ($method === 'PATCH') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $id = trim((string)($body['id'] ?? ''));
    if ($id === '') {
        json_response(['error' => 'Düzenlenecek yayıncı kimliği belirtilmedi.'], 400);
    }

    $streams = load_streamers_list();
    $foundIndex = null;
    foreach ($streams as $idx => $item) {
        if (($item['id'] ?? '') === $id) {
            $foundIndex = $idx;
            break;
        }
    }

    if ($foundIndex === null) {
        json_response(['error' => 'Güncellenecek yayıncı bulunamadı.'], 404);
    }

    $current = $streams[$foundIndex];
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
    $isDefaultActive = array_key_exists('isDefaultActive', $body)
        ? (bool)$body['isDefaultActive']
        : (bool)($current['isDefaultActive'] ?? false);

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
    if (has_duplicate_channel($streams, $platform, $channel, $id)) {
        json_response(['error' => 'Bu platformda bu kanal zaten kayıtlı.'], 409);
    }

    $updated = [
        'id' => $id,
        'name' => $name,
        'channel' => $channel,
        'platform' => $platform,
        'village' => $village,
        'isDefaultActive' => $isDefaultActive,
    ];
    if ($roleTag !== '') {
        $updated['roleTag'] = $roleTag;
    }

    $streams[$foundIndex] = $updated;
    $streams = sort_streamers_alphabetically($streams);
    if (!write_json_store('streamers.json', $streams)) {
        json_response(['error' => 'Yayıncı listesi kaydedilemedi.'], 500);
    }

    json_response(['item' => $updated, 'streams' => $streams]);
}

if ($method === 'DELETE') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $id = trim((string)($_GET['id'] ?? $body['id'] ?? ''));
    if ($id === '') {
        json_response(['error' => 'Silinecek yayıncı kimliği belirtilmedi.'], 400);
    }

    $streams = load_streamers_list();
    $remaining = [];
    $removed = false;
    foreach ($streams as $item) {
        if (($item['id'] ?? '') === $id && !$removed) {
            $removed = true;
            continue;
        }
        $remaining[] = $item;
    }

    if (!$removed) {
        json_response(['error' => 'Silinecek yayıncı bulunamadı.'], 404);
    }

    if (!write_json_store('streamers.json', $remaining)) {
        json_response(['error' => 'Yayıncı listesi kaydedilemedi.'], 500);
    }

    json_response(['deleted' => $id, 'streams' => $remaining]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
