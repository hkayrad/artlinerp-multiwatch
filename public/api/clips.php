<?php
declare(strict_types=1);

/**
 * Kick Clips endpoint: stores link-based Kick clip records in
 * clips-data/{gallery,pending}.json, mirroring videos.php's moderation flow
 * (visitor -> pending queue, admin auto-approve, PATCH approve/update, DELETE)
 * while enriching clips with Kick's HLS streamUrl and thumbnailUrl via
 * kick.com/api/v2/clips/<clipId>.
 */

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();

if ($method === 'GET') {
    if (isset($_GET['lookup'])) {
        if (!check_rate_limit('kick_clip_lookup', 20, 60)) {
            json_response(['error' => 'Çok sık sorgulama yaptınız. Lütfen biraz bekleyin.'], 429);
        }
        $parsed = parse_kick_clip_link((string)$_GET['lookup']);
        if ($parsed === null) {
            json_response(['error' => 'Geçerli bir Kick klip bağlantısı girin (örn: https://kick.com/kanal/clips/clip_...).'], 400);
        }
        $meta = fetch_kick_clip_metadata($parsed['clipId']);
        json_response([
            'clip' => [
                'clipId' => $parsed['clipId'],
                'linkUrl' => $parsed['linkUrl'],
                'channelSlug' => $meta['channelSlug'] ?? $parsed['channelSlug'],
                'title' => $meta['title'] ?? null,
                'channelName' => $meta['channelName'] ?? null,
                'creatorName' => $meta['creatorName'] ?? null,
                'thumbnailUrl' => $meta['thumbnailUrl'] ?? null,
                'streamUrl' => $meta['streamUrl'] ?? null,
                'duration' => $meta['duration'] ?? null,
            ],
        ]);
    }

    if (($_GET['scope'] ?? '') === 'pending') {
        require_admin($config);
        $pending = backfill_kick_clips('pending.json', 4);
        usort($pending, static function (array $a, array $b): int {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        json_response(['items' => $pending]);
    }

    $items = backfill_kick_clips('gallery.json', 4);
    $village = strtolower(trim((string)($_GET['village'] ?? '')));
    if ($village !== '' && $village !== 'all' && in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $items = array_values(array_filter(
            $items,
            static fn(array $item): bool => ($item['village'] ?? 'genel') === $village
        ));
    }
    usort($items, static function (array $a, array $b): int {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });
    json_response(['items' => $items]);
}

if ($method === 'POST') {
    verify_same_origin();

    if (trim((string)($_POST['website'] ?? '')) !== '') {
        json_response(['error' => 'Gönderim reddedildi.'], 400);
    }

    $adminUser = current_admin_username($config);
    $isAdmin = $adminUser !== null;

    if (!$isAdmin && !check_rate_limit('visitor_kick_clip', 5, 60)) {
        json_response(['error' => 'Çok sık gönderim yaptınız. Lütfen biraz bekleyip tekrar deneyin.'], 429);
    }

    $parsed = parse_kick_clip_link((string)($_POST['link_url'] ?? ''));
    if ($parsed === null) {
        json_response([
            'error' => 'Geçerli bir Kick klip bağlantısı girin (örn: https://kick.com/kanal/clips/clip_...).',
        ], 400);
    }

    $meta = fetch_kick_clip_metadata($parsed['clipId']);
    $title = normalize_text_field((string)($_POST['title'] ?? ($meta['title'] ?? '')), 80);
    $uploader = normalize_text_field(
        (string)($_POST['uploader'] ?? ($meta['creatorName'] ?? $meta['channelName'] ?? '')),
        50
    );
    $village = strtolower(trim((string)($_POST['village'] ?? 'genel')));
    $description = normalize_text_field((string)($_POST['description'] ?? ''), 300);
    $creatorUrl = normalize_http_url((string)($_POST['creator_url'] ?? ''));

    if ($title === '') {
        json_response(['error' => 'Klip başlığı zorunludur.'], 400);
    }
    if ($uploader === '') {
        json_response(['error' => 'Yükleyici adı zorunludur.'], 400);
    }
    if (!in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $village = 'genel';
    }

    ensure_clips_dirs();
    $gallery = clips_read_store('gallery.json');
    $pending = clips_read_store('pending.json');
    if (has_duplicate_clip_record($gallery, $pending, $parsed['clipId'])) {
        json_response(['error' => 'Bu Kick klibi zaten galeride veya onay sırasında mevcut.'], 409);
    }
    $nowIso = gmdate('c');
    $id = 'kc-' . bin2hex(random_bytes(6));

    $channelSlug = $meta['channelSlug'] ?? $parsed['channelSlug'];
    $linkUrl = $channelSlug !== null
        ? 'https://kick.com/' . $channelSlug . '/clips/' . $parsed['clipId']
        : $parsed['linkUrl'];

    $record = [
        'id' => $id,
        'clipId' => $parsed['clipId'],
        'title' => $title,
        'uploader' => $uploader,
        'village' => $village,
        'description' => $description,
        'linkUrl' => $linkUrl,
        'sourceType' => 'direct',
        'createdAt' => $nowIso,
        'uploadedBy' => $isAdmin ? 'admin' : 'visitor',
    ];
    if ($creatorUrl !== '') {
        $record['creatorUrl'] = $creatorUrl;
    }
    if ($isAdmin && !empty($_POST['featured'])) {
        $record['featured'] = true;
    }
    if ($channelSlug !== null) {
        $record['channelSlug'] = $channelSlug;
    }
    if (!empty($meta['streamUrl'])) {
        $record['streamUrl'] = $meta['streamUrl'];
    }
    if (!empty($meta['thumbnailUrl'])) {
        $record['thumbnailUrl'] = $meta['thumbnailUrl'];
    }
    if (!empty($meta['duration'])) {
        $record['duration'] = $meta['duration'];
    }

    if ($isAdmin) {
        $record['approvedAt'] = $nowIso;
        array_unshift($gallery, $record);
        if (!clips_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }
        json_response(['status' => 'approved', 'item' => $record], 201);
    }

    array_unshift($pending, $record);
    if (!clips_write_store('pending.json', $pending)) {
        json_response(['error' => 'Gönderim sıraya kaydedilemedi.'], 500);
    }
    json_response(['status' => 'pending', 'item' => $record], 202);
}

if ($method === 'PATCH') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $action = trim((string)($body['action'] ?? ''));

    if ($action === 'bulk_approve' || $action === 'bulk_reject') {
        $ids = normalize_bulk_ids($body);
        if ($ids === []) {
            json_response(['error' => 'Seçili öğe bulunamadı.'], 400);
        }
        $result = handle_link_bulk_moderation(
            $action,
            $ids,
            'clips_read_store',
            'clips_write_store'
        );
        json_response($result);
    }

    $id = trim((string)($body['id'] ?? ''));

    if ($id === '') {
        json_response(['error' => 'Geçersiz klip kimliği.'], 400);
    }

    $applyUpdates = static function (array &$item, array $body): void {
        apply_video_metadata_updates($item, $body, false);
    };

    if ($action === 'approve') {
        $pending = clips_read_store('pending.json');
        $targetIndex = null;
        foreach ($pending as $idx => $item) {
            if (is_array($item) && ($item['id'] ?? '') === $id) {
                $targetIndex = $idx;
                break;
            }
        }
        if ($targetIndex === null) {
            json_response(['error' => 'Onaylanacak klip bulunamadı.'], 404);
        }

        $item = $pending[$targetIndex];
        $applyUpdates($item, $body);
        $item['approvedAt'] = gmdate('c');

        $gallery = clips_read_store('gallery.json');
        array_unshift($gallery, $item);
        if (!clips_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }

        array_splice($pending, $targetIndex, 1);
        clips_write_store('pending.json', $pending);

        json_response(['item' => $item]);
    }

    if ($action === 'update') {
        $updatedGalleryItem = clips_mutate_store_item(
            'gallery.json',
            $id,
            static function (array $item) use ($applyUpdates, $body): array {
                $applyUpdates($item, $body);
                return $item;
            }
        );
        if ($updatedGalleryItem !== null) {
            json_response(['item' => $updatedGalleryItem]);
        }

        $items = clips_read_store('pending.json');
        $updatedItem = null;
        foreach ($items as &$item) {
            if (!is_array($item) || ($item['id'] ?? '') !== $id) {
                continue;
            }
            $applyUpdates($item, $body);
            $updatedItem = $item;
            break;
        }
        unset($item);

        if ($updatedItem !== null) {
            clips_write_store('pending.json', $items);
            json_response(['item' => $updatedItem]);
        }

        json_response(['error' => 'Güncellenecek klip bulunamadı.'], 404);
    }

    json_response(['error' => 'Bilinmeyen işlem türü.'], 400);
}

if ($method === 'DELETE') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $id = trim((string)($_GET['id'] ?? $body['id'] ?? ''));
    $scope = trim((string)($_GET['scope'] ?? $body['scope'] ?? 'approved'));

    if ($id === '') {
        json_response(['error' => 'Silinecek klip kimliği belirtilmedi.'], 400);
    }

    $storeName = $scope === 'pending' ? 'pending.json' : 'gallery.json';
    $items = clips_read_store($storeName);

    $removed = null;
    $remaining = [];
    foreach ($items as $item) {
        if (is_array($item) && ($item['id'] ?? '') === $id && $removed === null) {
            $removed = $item;
            continue;
        }
        $remaining[] = $item;
    }

    if ($removed === null) {
        json_response(['error' => 'Silinecek klip bulunamadı.'], 404);
    }

    clips_write_store($storeName, $remaining);
    json_response(['deleted' => $id]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
