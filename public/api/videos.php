<?php
declare(strict_types=1);

// Videos endpoint (#36, D5/D6 — revision 1: links only): video submissions
// are metadata-only link records — no video files on the server, no uploads
// dir, no file-serving alias (there is nothing to serve). Mirrors fanart.php
// 's contract shape (visitor→pending queue, admin auto-approve, PATCH
// approve/update, DELETE ?id=&scope=) against videos-data/{gallery,pending}.json.
// fanart.php stays byte-identical (D11).
//
// load_fanart_config() is the shared config loader despite its fanart-prefixed
// name — renaming it would touch fanart.php's call surface, which D11 forbids.

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();

if ($method === 'GET') {
    if (($_GET['scope'] ?? '') === 'pending') {
        require_admin($config);
        $pending = backfill_video_thumbnails('pending.json', 4);
        usort($pending, static function (array $a, array $b): int {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        json_response(['items' => $pending]);
    }

    // Gallery: metadata-only records, so the read-time sort stands in for
    // fanart's sync sort — newest createdAt first, village filter identical.
    $items = backfill_video_thumbnails('gallery.json', 4);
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

    // Anti-spam honeypot field for bots (mirrors fanart.php).
    if (trim((string)($_POST['website'] ?? '')) !== '') {
        json_response(['error' => 'Gönderim reddedildi.'], 400);
    }

    $adminUser = current_admin_username($config);
    $isAdmin = $adminUser !== null;

    if (!$isAdmin && !check_rate_limit('visitor_video_link', 5, 60)) {
        json_response(['error' => 'Çok sık gönderim yaptınız. Lütfen biraz bekleyip tekrar deneyin.'], 429);
    }

    $title = normalize_text_field((string)($_POST['title'] ?? ''), 80);
    $uploader = normalize_text_field((string)($_POST['uploader'] ?? ''), 50);
    $village = strtolower(trim((string)($_POST['village'] ?? 'genel')));
    $description = normalize_text_field((string)($_POST['description'] ?? ''), 300);
    $creatorUrl = normalize_http_url((string)($_POST['creator_url'] ?? ''));
    $submittedBy = normalize_text_field((string)($_POST['submitted_by'] ?? ''), 50);

    if ($title === '') {
        json_response(['error' => 'Video başlığı zorunludur.'], 400);
    }
    if ($uploader === '') {
        json_response(['error' => 'İçerik sahibi adı zorunludur.'], 400);
    }
    if (!in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $village = 'genel';
    }

    $link = parse_video_link((string)($_POST['link_url'] ?? ''));
    if ($link === null) {
        json_response([
            'error' => 'Geçerli bir video bağlantısı girin. YouTube, Vimeo veya Streamable bağlantısı ya da doğrudan .mp4/.webm/.ogg video adresi paylaşabilirsiniz.',
        ], 400);
    }

    ensure_videos_dirs();
    $gallery = videos_read_store('gallery.json');
    $pending = videos_read_store('pending.json');
    if (has_duplicate_video_record($gallery, $pending, $link)) {
        json_response(['error' => 'Bu video bağlantısı zaten galeride veya onay sırasında mevcut.'], 409);
    }
    $nowIso = gmdate('c');
    $id = 'vd-' . bin2hex(random_bytes(6));

    $record = [
        'id' => $id,
        'title' => $title,
        'uploader' => $uploader,
        'village' => $village,
        'description' => $description,
        'linkUrl' => $link['linkUrl'],
        'sourceType' => $link['sourceType'],
        'createdAt' => $nowIso,
        'uploadedBy' => $isAdmin ? 'admin' : 'visitor',
    ];
    if ($creatorUrl !== '') {
        $record['creatorUrl'] = $creatorUrl;
    }
    if ($submittedBy !== '') {
        $record['submittedBy'] = $submittedBy;
    }
    if ($link['sourceType'] === 'embed') {
        $record['embedUrl'] = $link['embedUrl'];
    }
    $thumbUrl = resolve_video_thumbnail_url($record, true);
    if ($thumbUrl !== null) {
        $record['thumbnailUrl'] = $thumbUrl;
    }

    if ($isAdmin) {
        $record['approvedAt'] = $nowIso;
        if (extract_streamable_code($record['linkUrl']) !== null) {
            $record['originalLinkUrl'] = $record['linkUrl'];
            $record['mirrorStatus'] = 'pending';
        }
        array_unshift($gallery, $record);
        if (!videos_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }
        if (($record['mirrorStatus'] ?? '') === 'pending') {
            notify_mirror_worker($config, $record);
        }
        json_response(['status' => 'approved', 'item' => $record], 201);
    }

    array_unshift($pending, $record);
    if (!videos_write_store('pending.json', $pending)) {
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
            'videos_read_store',
            'videos_write_store',
            static function (array $item): array {
                if (extract_streamable_code((string)($item['linkUrl'] ?? '')) !== null) {
                    $item['originalLinkUrl'] = $item['linkUrl'];
                    $item['mirrorStatus'] = 'pending';
                }
                return $item;
            }
        );
        if ($action === 'bulk_approve' && !empty($result['approved'])) {
            foreach ($result['approved'] as $approvedItem) {
                if (($approvedItem['mirrorStatus'] ?? '') === 'pending') {
                    notify_mirror_worker($config, $approvedItem);
                }
            }
        }
        json_response($result);
    }

    $id = trim((string)($body['id'] ?? ''));

    if ($id === '') {
        json_response(['error' => 'Geçersiz video kimliği.'], 400);
    }

    // Shared metadata edits (mirror fanart's approve/update field rules;
    // "artist" becomes "uploader" per D8).
    $applyUpdates = static function (array &$item, array $body): void {
        apply_video_metadata_updates($item, $body, true);
    };

    if ($action === 'approve') {
        $pending = videos_read_store('pending.json');
        $targetIndex = null;
        foreach ($pending as $idx => $item) {
            if (is_array($item) && ($item['id'] ?? '') === $id) {
                $targetIndex = $idx;
                break;
            }
        }
        if ($targetIndex === null) {
            json_response(['error' => 'Onaylanacak video bulunamadı.'], 404);
        }

        $item = $pending[$targetIndex];
        $applyUpdates($item, $body);
        $item['approvedAt'] = gmdate('c');
        if (extract_streamable_code((string)($item['linkUrl'] ?? '')) !== null) {
            $item['originalLinkUrl'] = $item['linkUrl'];
            $item['mirrorStatus'] = 'pending';
        }

        $gallery = videos_read_store('gallery.json');
        array_unshift($gallery, $item);
        if (!videos_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }

        array_splice($pending, $targetIndex, 1);
        videos_write_store('pending.json', $pending);

        if (($item['mirrorStatus'] ?? '') === 'pending') {
            notify_mirror_worker($config, $item);
        }

        json_response(['item' => $item]);
    }

    if ($action === 'update') {
        // Metadata edit — atomic gallery mutation first, then pending (#36).
        $updatedGalleryItem = videos_mutate_gallery_item(
            $id,
            static function (array $item) use ($applyUpdates, $body): array {
                $beforeTitle = (string)($item['title'] ?? '');
                $beforeUploader = (string)($item['uploader'] ?? '');
                $beforeVillage = (string)($item['village'] ?? '');
                $beforeDescription = (string)($item['description'] ?? '');

                $applyUpdates($item, $body);

                $youtubeFieldsChanged =
                    $beforeTitle !== (string)($item['title'] ?? '') ||
                    $beforeUploader !== (string)($item['uploader'] ?? '') ||
                    $beforeVillage !== (string)($item['village'] ?? '') ||
                    $beforeDescription !== (string)($item['description'] ?? '');

                $syncFailed = ($item['youtubeSyncStatus'] ?? '') === 'failed';

                if (
                    ($youtubeFieldsChanged || $syncFailed) &&
                    ($item['mirrorStatus'] ?? '') === 'completed' &&
                    !empty($item['youtubeVideoId'])
                ) {
                    $item['youtubeSyncStatus'] = 'pending';
                    $item['youtubeSyncRequestedAt'] = gmdate('c');
                    unset(
                        $item['youtubeSyncError'],
                        $item['youtubeSyncPermanent'],
                        $item['youtubeSyncAttempts'],
                        $item['youtubeSyncLastAttemptAt']
                    );
                }

                return $item;
            }
        );
        if ($updatedGalleryItem !== null) {
            if (($updatedGalleryItem['youtubeSyncStatus'] ?? '') === 'pending') {
                notify_mirror_worker($config, $updatedGalleryItem, 'video.updated');
            }
            json_response(['item' => $updatedGalleryItem]);
        }

        $items = videos_read_store('pending.json');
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
            videos_write_store('pending.json', $items);
            json_response(['item' => $updatedItem]);
        }

        json_response(['error' => 'Güncellenecek video bulunamadı.'], 404);
    }

    if ($action === 'retry_mirror') {
        $errorMsg = null;
        $errorCode = 404;
        $updatedItem = videos_mutate_gallery_item(
            $id,
            static function (array $item) use (&$errorMsg, &$errorCode): ?array {
                if (($item['mirrorStatus'] ?? '') === 'completed' && !empty($item['youtubeVideoId'])) {
                    $errorMsg = 'Bu video zaten YouTube\'a aktarılmış.';
                    $errorCode = 409;
                    return null;
                }
                $sourceUrl = (string)($item['originalLinkUrl'] ?? $item['linkUrl'] ?? '');
                if (extract_streamable_code($sourceUrl) === null) {
                    $errorMsg = 'Yalnızca Streamable videoları YouTube\'a aktarılabilir.';
                    $errorCode = 400;
                    return null;
                }
                $item['originalLinkUrl'] = $sourceUrl;
                $item['mirrorStatus'] = 'pending';
                unset($item['mirrorError'], $item['mirrorPermanent'], $item['mirrorStartedAt']);
                return $item;
            }
        );

        if ($errorMsg !== null) {
            json_response(['error' => $errorMsg], $errorCode);
        }
        if ($updatedItem === null) {
            json_response(['error' => 'Video bulunamadı.'], 404);
        }

        notify_mirror_worker($config, $updatedItem);
        json_response(['item' => $updatedItem]);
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
        json_response(['error' => 'Silinecek video kimliği belirtilmedi.'], 400);
    }

    $storeName = $scope === 'pending' ? 'pending.json' : 'gallery.json';
    $items = videos_read_store($storeName);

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
        json_response(['error' => 'Silinecek video bulunamadı.'], 404);
    }

    // Metadata-only records: there is no file to delete (revision 1).
    videos_write_store($storeName, $remaining);
    json_response(['deleted' => $id]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
