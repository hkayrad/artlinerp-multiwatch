<?php
declare(strict_types=1);

// Screenshots endpoint (#33, D4/D11): a 1:1 clone of fanart.php's contract
// against its own store — uploads/screenshots/{,pending,pending/thumbs} plus
// screenshots-data/{gallery,pending}.json, served through /screenshots-media/.
// fanart.php stays byte-identical; the two domains never share records.
//
// load_fanart_config() is the shared config loader (admin credentials,
// max_file_size_bytes, session secret) despite its fanart-prefixed name —
// renaming it would touch fanart.php's call surface, which D11 forbids.

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();

$isHead = $method === 'HEAD';

if ($method === 'GET' || $isHead) {
    if (isset($_GET['image'])) {
        $safeName = basename(trim((string)$_GET['image']));
        if ($safeName === '' || $safeName === '.' || $safeName === '..') {
            json_response(['error' => 'Görsel bulunamadı.'], 404);
        }
        $wantsThumb = (string)($_GET['thumb'] ?? '') === '1';
        $targetPath = ($wantsThumb ? screenshots_thumbs_dir() : screenshots_public_dir()) . '/' . $safeName;
        serve_image_file($targetPath, 'public, max-age=2592000, immutable', true, 'Görsel bulunamadı.', !$isHead);
    }

    if (isset($_GET['pending_image'])) {
        require_admin($config);
        $targetId = trim((string)$_GET['pending_image']);
        $pending = screenshots_read_store('pending.json');
        foreach ($pending as $item) {
            if (!is_array($item) || ($item['id'] ?? '') !== $targetId) {
                continue;
            }
            $safeName = basename((string)($item['filename'] ?? ''));
            $fullPath = screenshots_pending_dir() . '/' . $safeName;
            $wantsThumb = (string)($_GET['thumb'] ?? '') === '1';
            $thumbName = basename((string)($item['thumbFilename'] ?? ''));
            $thumbPath = $thumbName !== '' ? screenshots_pending_thumbs_dir() . '/' . $thumbName : '';
            $serveThumb = $wantsThumb && $thumbPath !== '' && is_file($thumbPath);
            $targetPath = $serveThumb ? $thumbPath : $fullPath;

            if ($safeName === '') {
                json_response(['error' => 'Bekleyen görsel bulunamadı.'], 404);
            }
            serve_image_file(
                $targetPath,
                $serveThumb ? 'private, max-age=3600' : 'private, no-store',
                $serveThumb,
                'Bekleyen görsel bulunamadı.',
                !$isHead
            );
        }
        json_response(['error' => 'Bekleyen görsel bulunamadı.'], 404);
    }

    if ($isHead) {
        json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
    }

    if (($_GET['scope'] ?? '') === 'pending') {
        require_admin($config);
        $pending = screenshots_read_store('pending.json');
        usort($pending, static function (array $a, array $b): int {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        $mapped = array_map(static function (array $item): array {
            $id = (string)($item['id'] ?? '');
            $item['url'] = screenshots_pending_image_url($id);
            $thumbName = basename((string)($item['thumbFilename'] ?? ''));
            if ($thumbName !== '' && is_file(screenshots_pending_thumbs_dir() . '/' . $thumbName)) {
                $item['thumbUrl'] = screenshots_pending_image_url($id, true);
            } else {
                unset($item['thumbUrl']);
            }
            return $item;
        }, $pending);
        json_response(['items' => $mapped]);
    }

    $items = sync_screenshots_gallery();
    $village = strtolower(trim((string)($_GET['village'] ?? '')));
    if ($village !== '' && $village !== 'all' && in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $items = array_values(array_filter(
            $items,
            static fn(array $item): bool => ($item['village'] ?? 'genel') === $village
        ));
    }

    json_response(['items' => $items]);
}

if ($method === 'POST') {
    verify_same_origin();

    // Anti-spam honeypot field for bots
    if (trim((string)($_POST['website'] ?? '')) !== '') {
        json_response(['error' => 'Gönderim reddedildi.'], 400);
    }

    $adminUser = current_admin_username($config);
    $isAdmin = $adminUser !== null;

    if (!$isAdmin && !check_rate_limit('visitor_upload_screenshots', 5, 60)) {
        json_response(['error' => 'Çok sık gönderim yaptınız. Lütfen biraz bekleyip tekrar deneyin.'], 429);
    }

    $title = normalize_text_field((string)($_POST['title'] ?? ''), 80);
    $artist = normalize_text_field((string)($_POST['artist'] ?? ''), 50);
    $village = strtolower(trim((string)($_POST['village'] ?? 'genel')));
    $description = normalize_text_field((string)($_POST['description'] ?? ''), 300);
    $creatorUrl = normalize_http_url((string)($_POST['creator_url'] ?? ''));

    if ($title === '') {
        json_response(['error' => 'Eser başlığı zorunludur.'], 400);
    }
    if ($artist === '') {
        json_response(['error' => 'Sanatçı / çizer adı zorunludur.'], 400);
    }
    if (!in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $village = 'genel';
    }

    $maxBytes = $config['max_file_size_bytes'] ?? (8 * 1024 * 1024);
    $file = $_FILES['image'] ?? null;
    if (!is_array($file)) {
        json_response(['error' => 'Lütfen bir görsel dosyası seçin.'], 400);
    }

    ensure_screenshots_dirs();
    $gallery = sync_screenshots_gallery();
    $pending = screenshots_read_store('pending.json');
    $fileHash = compute_uploaded_file_hash($file);
    if (has_duplicate_image_hash($gallery, $pending, $fileHash, screenshots_public_dir(), screenshots_pending_dir())) {
        json_response(['error' => 'Bu görsel zaten galeride veya onay sırasında mevcut.'], 409);
    }
    $destDir = $isAdmin ? screenshots_public_dir() : screenshots_pending_dir();
    $thumbDir = $isAdmin ? screenshots_thumbs_dir() : screenshots_pending_thumbs_dir();
    $userMarkedAi = parse_ai_flag($_POST['is_ai'] ?? false);
    $aiDetected = !empty($file['tmp_name']) ? detect_ai_image_metadata((string)$file['tmp_name']) : null;
    $stored = validate_and_store_image($file, $destDir, $title, $maxBytes, $thumbDir);

    $nowIso = gmdate('c');
    $id = 'sc-' . bin2hex(random_bytes(6));

    $record = [
        'id' => $id,
        'filename' => $stored['filename'],
        'url' => $isAdmin
            ? screenshots_public_image_url($stored['filename'])
            : screenshots_pending_image_url($id),
        'title' => $title,
        'artist' => $artist,
        'village' => $village,
        'description' => $description,
        'width' => $stored['width'],
        'height' => $stored['height'],
        'createdAt' => $nowIso,
        'uploadedBy' => $isAdmin ? 'admin' : 'visitor',
    ];
    if ($userMarkedAi || $aiDetected !== null) {
        $record['isAi'] = true;
    }
    if ($aiDetected !== null) {
        $record['aiDetected'] = true;
        $record['aiSource'] = $aiDetected['source'];
    }
    if ($fileHash !== '') {
        $record['fileHash'] = $fileHash;
    }
    if ($creatorUrl !== '') {
        $record['creatorUrl'] = $creatorUrl;
    }
    if (!empty($stored['thumbFilename'])) {
        $record['thumbFilename'] = $stored['thumbFilename'];
        $record['thumbUrl'] = $isAdmin
            ? screenshots_public_thumb_url($stored['thumbFilename'])
            : screenshots_pending_image_url($id, true);
    }

    if ($isAdmin) {
        $record['approvedAt'] = $nowIso;
        array_unshift($gallery, $record);
        if (!screenshots_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }
        json_response(['status' => 'approved', 'item' => $record], 201);
    }

    array_unshift($pending, $record);
    if (!screenshots_write_store('pending.json', $pending)) {
        json_response(['error' => 'Gönderim sıraya kaydedilemedi.'], 500);
    }
    json_response(['status' => 'pending', 'item' => $record], 202);
}

if ($method === 'PATCH') {
    verify_same_origin();
    require_admin($config);

    $body = read_json_body();
    $action = trim((string)($body['action'] ?? 'update'));

    if ($action === 'bulk_approve' || $action === 'bulk_reject') {
        $ids = normalize_bulk_ids($body);
        if ($ids === []) {
            json_response(['error' => 'Seçili öğe bulunamadı.'], 400);
        }
        $result = handle_image_bulk_moderation(
            $action,
            $ids,
            'screenshots_read_store',
            'screenshots_write_store',
            'sync_screenshots_gallery',
            screenshots_pending_dir(),
            screenshots_public_dir(),
            screenshots_pending_thumbs_dir(),
            screenshots_thumbs_dir(),
            'screenshots_public_image_url',
            'screenshots_public_thumb_url'
        );
        json_response($result);
    }

    $id = trim((string)($body['id'] ?? ''));

    if ($id === '') {
        json_response(['error' => 'Geçersiz eser kimliği.'], 400);
    }

    if ($action === 'approve') {
        $pending = screenshots_read_store('pending.json');
        $targetIndex = null;
        foreach ($pending as $idx => $item) {
            if (is_array($item) && ($item['id'] ?? '') === $id) {
                $targetIndex = $idx;
                break;
            }
        }
        if ($targetIndex === null) {
            json_response(['error' => 'Onaylanacak gönderim bulunamadı.'], 404);
        }

        $item = $pending[$targetIndex];
        $safeName = basename((string)($item['filename'] ?? ''));
        $srcPath = screenshots_pending_dir() . '/' . $safeName;
        $destPath = screenshots_public_dir() . '/' . $safeName;

        if ($safeName === '' || !is_file($srcPath)) {
            json_response(['error' => 'Bekleyen görsel dosyası diskte bulunamadı.'], 404);
        }
        $gallery = sync_screenshots_gallery();
        if (!@rename($srcPath, $destPath)) {
            json_response(['error' => 'Görsel onay klasörüne taşınamadı.'], 500);
        }

        apply_image_metadata_updates($item, $body);

        $item['url'] = screenshots_public_image_url($safeName);
        $item['approvedAt'] = gmdate('c');

        $thumbName = basename((string)($item['thumbFilename'] ?? ''));
        $pendingThumbPath = $thumbName !== '' ? screenshots_pending_thumbs_dir() . '/' . $thumbName : '';
        $publicThumbPath = $thumbName !== '' ? screenshots_thumbs_dir() . '/' . $thumbName : '';
        if ($thumbName !== '' && is_file($pendingThumbPath) && @rename($pendingThumbPath, $publicThumbPath)) {
            $item['thumbFilename'] = $thumbName;
            $item['thumbUrl'] = screenshots_public_thumb_url($thumbName);
        } else {
            $generatedThumb = generate_fanart_thumbnail($destPath, screenshots_thumbs_dir(), $safeName);
            if ($generatedThumb !== null) {
                $item['thumbFilename'] = $generatedThumb;
                $item['thumbUrl'] = screenshots_public_thumb_url($generatedThumb);
            } else {
                unset($item['thumbFilename'], $item['thumbUrl']);
            }
        }

        array_splice($pending, $targetIndex, 1);
        screenshots_write_store('pending.json', $pending);

        array_unshift($gallery, $item);
        screenshots_write_store('gallery.json', $gallery);

        json_response(['item' => $item]);
    }

    if ($action === 'update') {
        $gallery = sync_screenshots_gallery();
        $found = false;
        foreach ($gallery as &$item) {
            if (!is_array($item) || ($item['id'] ?? '') !== $id) {
                continue;
            }
            apply_image_metadata_updates($item, $body);
            $updatedItem = $item;
            $found = true;
            break;
        }
        unset($item);

        if (!$found) {
            json_response(['error' => 'Güncellenecek eser bulunamadı.'], 404);
        }

        screenshots_write_store('gallery.json', $gallery);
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
        json_response(['error' => 'Silinecek eser kimliği belirtilmedi.'], 400);
    }

    $storeName = $scope === 'pending' ? 'pending.json' : 'gallery.json';
    $dir = $scope === 'pending' ? screenshots_pending_dir() : screenshots_public_dir();
    $items = $scope === 'pending' ? screenshots_read_store('pending.json') : sync_screenshots_gallery();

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
        json_response(['error' => 'Silinecek eser bulunamadı.'], 404);
    }

    $safeName = basename((string)($removed['filename'] ?? ''));
    if ($safeName !== '') {
        $filePath = $dir . '/' . $safeName;
        if (is_file($filePath)) {
            @unlink($filePath);
        }
    }
    $safeThumb = basename((string)($removed['thumbFilename'] ?? ''));
    if ($safeThumb !== '') {
        $thumbDir = $scope === 'pending' ? screenshots_pending_thumbs_dir() : screenshots_thumbs_dir();
        $thumbPath = $thumbDir . '/' . $safeThumb;
        if (is_file($thumbPath)) {
            @unlink($thumbPath);
        }
    }

    screenshots_write_store($storeName, $remaining);
    json_response(['deleted' => $id]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);