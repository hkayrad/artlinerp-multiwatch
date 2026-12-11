<?php
declare(strict_types=1);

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
        $targetPath = ($wantsThumb ? cards_thumbs_dir() : cards_public_dir()) . '/' . $safeName;
        serve_image_file($targetPath, 'public, max-age=2592000, immutable', true, 'Görsel bulunamadı.', !$isHead);
    }

    if (isset($_GET['pending_image'])) {
        require_admin($config);
        $targetId = trim((string)$_GET['pending_image']);
        $side = (string)($_GET['side'] ?? 'front') === 'back' ? 'back' : 'front';
        $pending = cards_read_store('pending.json');
        foreach ($pending as $item) {
            if (!is_array($item) || ($item['id'] ?? '') !== $targetId) {
                continue;
            }
            $fileField = $side === 'back' ? 'backFilename' : 'filename';
            $thumbField = $side === 'back' ? 'backThumbFilename' : 'thumbFilename';
            $safeName = basename((string)($item[$fileField] ?? ''));
            $fullPath = cards_pending_dir() . '/' . $safeName;
            $wantsThumb = (string)($_GET['thumb'] ?? '') === '1';
            $thumbName = basename((string)($item[$thumbField] ?? ''));
            $thumbPath = $thumbName !== '' ? cards_pending_thumbs_dir() . '/' . $thumbName : '';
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
        $pending = cards_read_store('pending.json');
        usort($pending, static function (array $a, array $b): int {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        $mapped = array_map(static function (array $item): array {
            $id = (string)($item['id'] ?? '');
            $item['url'] = cards_pending_image_url($id);
            $thumbName = basename((string)($item['thumbFilename'] ?? ''));
            if ($thumbName !== '' && is_file(cards_pending_thumbs_dir() . '/' . $thumbName)) {
                $item['thumbUrl'] = cards_pending_image_url($id, true);
            } else {
                unset($item['thumbUrl']);
            }
            $backName = basename((string)($item['backFilename'] ?? ''));
            if ($backName !== '' && is_file(cards_pending_dir() . '/' . $backName)) {
                $item['backUrl'] = cards_pending_image_url($id, false, 'back');
                $backThumbName = basename((string)($item['backThumbFilename'] ?? ''));
                if ($backThumbName !== '' && is_file(cards_pending_thumbs_dir() . '/' . $backThumbName)) {
                    $item['backThumbUrl'] = cards_pending_image_url($id, true, 'back');
                } else {
                    unset($item['backThumbUrl']);
                }
            } else {
                unset($item['backFilename'], $item['backUrl'], $item['backThumbFilename'], $item['backThumbUrl']);
            }
            return $item;
        }, $pending);
        json_response(['items' => $mapped]);
    }

    $items = sync_cards_gallery();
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

    if (!$isAdmin && !check_rate_limit('visitor_upload_cards', 5, 60)) {
        json_response(['error' => 'Çok sık gönderim yaptınız. Lütfen biraz bekleyip tekrar deneyin.'], 429);
    }

    $title = normalize_text_field((string)($_POST['title'] ?? ''), 80);
    $artist = normalize_text_field((string)($_POST['artist'] ?? ''), 50);
    $village = strtolower(trim((string)($_POST['village'] ?? 'genel')));
    $description = normalize_multiline_text_field((string)($_POST['description'] ?? ''), 600);
    $creatorUrl = normalize_http_url((string)($_POST['creator_url'] ?? ''));
    $cardCode = normalize_text_field((string)($_POST['card_code'] ?? ''), 24);
    $cardLevel = normalize_text_field((string)($_POST['card_level'] ?? ''), 16);
    $cardSubtitle = normalize_text_field((string)($_POST['card_subtitle'] ?? ''), 60);

    if ($title === '') {
        json_response(['error' => 'Kart başlığı zorunludur.'], 400);
    }
    if ($artist === '') {
        json_response(['error' => 'Çizer / kart sahibi adı zorunludur.'], 400);
    }
    if (!in_array($village, FANART_ALLOWED_VILLAGES, true)) {
        $village = 'genel';
    }

    $maxBytes = $config['max_file_size_bytes'] ?? (8 * 1024 * 1024);
    $file = $_FILES['image'] ?? null;
    if (!is_array($file)) {
        json_response(['error' => 'Lütfen bir ön yüz görseli seçin.'], 400);
    }

    $backFile = $_FILES['back_image'] ?? null;
    $hasBackFile = is_array($backFile) && (int)($backFile['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
    if ($hasBackFile) {
        // Validate both images up front so an invalid back image never leaves an orphaned front image on disk.
        validate_image_upload_candidate($file, $maxBytes);
        validate_image_upload_candidate($backFile, $maxBytes);
    }

    ensure_cards_dirs();
    $gallery = sync_cards_gallery();
    $pending = cards_read_store('pending.json');
    $fileHash = compute_uploaded_file_hash($file);
    if (has_duplicate_image_hash($gallery, $pending, $fileHash, cards_public_dir(), cards_pending_dir())) {
        json_response(['error' => 'Bu kart görseli zaten galeride veya onay sırasında mevcut.'], 409);
    }

    $destDir = $isAdmin ? cards_public_dir() : cards_pending_dir();
    $thumbDir = $isAdmin ? cards_thumbs_dir() : cards_pending_thumbs_dir();
    $userMarkedAi = parse_ai_flag($_POST['is_ai'] ?? false);
    $aiDetected = !empty($file['tmp_name']) ? detect_ai_image_metadata((string)$file['tmp_name']) : null;
    if ($aiDetected === null && $hasBackFile && !empty($backFile['tmp_name'])) {
        $aiDetected = detect_ai_image_metadata((string)$backFile['tmp_name']);
    }
    $stored = validate_and_store_image($file, $destDir, $title, $maxBytes, null);
    $frontOpt = optimize_card_image_in_place($destDir, $stored['filename']);
    if (is_array($frontOpt) && empty($frontOpt['skipped'])) {
        $stored['filename'] = $frontOpt['filename'];
        $stored['width'] = $frontOpt['width'];
        $stored['height'] = $frontOpt['height'];
        $stored['optimizedAt'] = gmdate('c');
    } elseif (is_array($frontOpt) && !empty($frontOpt['skipped'])) {
        $stored['optimizeSkipped'] = true;
    }
    $stored['thumbFilename'] = generate_fanart_thumbnail($destDir . '/' . $stored['filename'], $thumbDir, $stored['filename']);

    $storedBack = $hasBackFile
        ? validate_and_store_image($backFile, $destDir, $title . '-arka', $maxBytes, null)
        : null;
    if ($storedBack !== null) {
        $backOpt = optimize_card_image_in_place($destDir, $storedBack['filename']);
        if (is_array($backOpt) && empty($backOpt['skipped'])) {
            $storedBack['filename'] = $backOpt['filename'];
            $storedBack['optimizedAt'] = gmdate('c');
        } elseif (is_array($backOpt) && !empty($backOpt['skipped'])) {
            $storedBack['optimizeSkipped'] = true;
        }
        $storedBack['thumbFilename'] = generate_fanart_thumbnail($destDir . '/' . $storedBack['filename'], $thumbDir, $storedBack['filename']);
    }

    $nowIso = gmdate('c');
    $id = 'cd-' . bin2hex(random_bytes(6));

    $record = [
        'id' => $id,
        'filename' => $stored['filename'],
        'url' => $isAdmin
            ? cards_public_image_url($stored['filename'])
            : cards_pending_image_url($id),
        'title' => $title,
        'artist' => $artist,
        'village' => $village,
        'description' => $description,
        'width' => $stored['width'],
        'height' => $stored['height'],
        'createdAt' => $nowIso,
        'uploadedBy' => $isAdmin ? 'admin' : 'visitor',
    ];
    if (!empty($stored['optimizedAt'])) {
        $record['optimizedAt'] = $stored['optimizedAt'];
    } elseif (!empty($stored['optimizeSkipped'])) {
        $record['optimizeSkipped'] = true;
    }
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
    if ($cardCode !== '') {
        $record['cardCode'] = $cardCode;
    }
    if ($cardLevel !== '') {
        $record['cardLevel'] = $cardLevel;
    }
    if ($cardSubtitle !== '') {
        $record['cardSubtitle'] = $cardSubtitle;
    }
    if (!empty($stored['thumbFilename'])) {
        $record['thumbFilename'] = $stored['thumbFilename'];
        $record['thumbUrl'] = $isAdmin
            ? cards_public_thumb_url($stored['thumbFilename'])
            : cards_pending_image_url($id, true);
    }
    if ($storedBack !== null) {
        $record['backFilename'] = $storedBack['filename'];
        $record['backUrl'] = $isAdmin
            ? cards_public_image_url($storedBack['filename'])
            : cards_pending_image_url($id, false, 'back');
        if (!empty($storedBack['optimizedAt'])) {
            $record['backOptimizedAt'] = $storedBack['optimizedAt'];
        } elseif (!empty($storedBack['optimizeSkipped'])) {
            $record['backOptimizeSkipped'] = true;
        }
        if (!empty($storedBack['thumbFilename'])) {
            $record['backThumbFilename'] = $storedBack['thumbFilename'];
            $record['backThumbUrl'] = $isAdmin
                ? cards_public_thumb_url($storedBack['thumbFilename'])
                : cards_pending_image_url($id, true, 'back');
        }
    }

    if ($isAdmin) {
        $record['approvedAt'] = $nowIso;
        array_unshift($gallery, $record);
        if (!cards_write_store('gallery.json', $gallery)) {
            json_response(['error' => 'Galeri verisi kaydedilemedi.'], 500);
        }
        json_response(['status' => 'approved', 'item' => $record], 201);
    }

    array_unshift($pending, $record);
    if (!cards_write_store('pending.json', $pending)) {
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
            'cards_read_store',
            'cards_write_store',
            'sync_cards_gallery',
            cards_pending_dir(),
            cards_public_dir(),
            cards_pending_thumbs_dir(),
            cards_thumbs_dir(),
            'cards_public_image_url',
            'cards_public_thumb_url'
        );
        json_response($result);
    }

    $id = trim((string)($body['id'] ?? ''));
    if ($id === '') {
        json_response(['error' => 'Geçersiz kart kimliği.'], 400);
    }

    if ($action === 'approve') {
        $pending = cards_read_store('pending.json');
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
        $srcPath = cards_pending_dir() . '/' . $safeName;
        $destPath = cards_public_dir() . '/' . $safeName;

        if ($safeName === '' || !is_file($srcPath)) {
            json_response(['error' => 'Bekleyen kart görseli diskte bulunamadı.'], 404);
        }
        $gallery = sync_cards_gallery();
        if (!@rename($srcPath, $destPath)) {
            json_response(['error' => 'Görsel onay klasörüne taşınamadı.'], 500);
        }

        if (empty($item['fileHash'])) {
            $computedHash = @hash_file('sha256', $destPath);
            if (is_string($computedHash) && $computedHash !== '') {
                $item['fileHash'] = $computedHash;
            }
        }

        $frontChangedOnOptimize = false;
        if (empty($item['optimizedAt']) && empty($item['optimizeSkipped'])) {
            $frontOpt = optimize_card_image_in_place(cards_public_dir(), $safeName);
            if (is_array($frontOpt)) {
                if (!empty($frontOpt['skipped'])) {
                    $item['optimizeSkipped'] = true;
                } else {
                    $item['optimizedAt'] = gmdate('c');
                    $item['width'] = $frontOpt['width'];
                    $item['height'] = $frontOpt['height'];
                    if (!empty($frontOpt['changed'])) {
                        $safeName = $frontOpt['filename'];
                        $destPath = cards_public_dir() . '/' . $safeName;
                        $item['filename'] = $safeName;
                        $frontChangedOnOptimize = true;
                    }
                }
            }
        }

        apply_card_metadata_updates($item, $body);

        $item['url'] = cards_public_image_url($safeName);
        $item['approvedAt'] = gmdate('c');

        $thumbName = basename((string)($item['thumbFilename'] ?? ''));
        $pendingThumbPath = $thumbName !== '' ? cards_pending_thumbs_dir() . '/' . $thumbName : '';
        $publicThumbPath = $thumbName !== '' ? cards_thumbs_dir() . '/' . $thumbName : '';
        if (!$frontChangedOnOptimize && $thumbName !== '' && is_file($pendingThumbPath) && @rename($pendingThumbPath, $publicThumbPath)) {
            $item['thumbFilename'] = $thumbName;
            $item['thumbUrl'] = cards_public_thumb_url($thumbName);
        } else {
            if ($pendingThumbPath !== '' && is_file($pendingThumbPath)) {
                @unlink($pendingThumbPath);
            }
            $generatedThumb = generate_fanart_thumbnail($destPath, cards_thumbs_dir(), $safeName);
            if ($generatedThumb !== null) {
                $item['thumbFilename'] = $generatedThumb;
                $item['thumbUrl'] = cards_public_thumb_url($generatedThumb);
            } else {
                unset($item['thumbFilename'], $item['thumbUrl']);
            }
        }

        $backName = basename((string)($item['backFilename'] ?? ''));
        if ($backName !== '' && is_file(cards_pending_dir() . '/' . $backName) && @rename(cards_pending_dir() . '/' . $backName, cards_public_dir() . '/' . $backName)) {
            $backChangedOnOptimize = false;
            if (empty($item['backOptimizedAt']) && empty($item['backOptimizeSkipped'])) {
                $backOpt = optimize_card_image_in_place(cards_public_dir(), $backName);
                if (is_array($backOpt)) {
                    if (!empty($backOpt['skipped'])) {
                        $item['backOptimizeSkipped'] = true;
                    } else {
                        $item['backOptimizedAt'] = gmdate('c');
                        if (!empty($backOpt['changed'])) {
                            $backName = $backOpt['filename'];
                            $item['backFilename'] = $backName;
                            $backChangedOnOptimize = true;
                        }
                    }
                }
            }
            $item['backUrl'] = cards_public_image_url($backName);
            $backThumbName = basename((string)($item['backThumbFilename'] ?? ''));
            $pendingBackThumb = $backThumbName !== '' ? cards_pending_thumbs_dir() . '/' . $backThumbName : '';
            $publicBackThumb = $backThumbName !== '' ? cards_thumbs_dir() . '/' . $backThumbName : '';
            if (!$backChangedOnOptimize && $backThumbName !== '' && is_file($pendingBackThumb) && @rename($pendingBackThumb, $publicBackThumb)) {
                $item['backThumbFilename'] = $backThumbName;
                $item['backThumbUrl'] = cards_public_thumb_url($backThumbName);
            } else {
                if ($pendingBackThumb !== '' && is_file($pendingBackThumb)) {
                    @unlink($pendingBackThumb);
                }
                $generatedBackThumb = generate_fanart_thumbnail(cards_public_dir() . '/' . $backName, cards_thumbs_dir(), $backName);
                if ($generatedBackThumb !== null) {
                    $item['backThumbFilename'] = $generatedBackThumb;
                    $item['backThumbUrl'] = cards_public_thumb_url($generatedBackThumb);
                } else {
                    unset($item['backThumbFilename'], $item['backThumbUrl']);
                }
            }
        } else {
            unset($item['backFilename'], $item['backUrl'], $item['backThumbFilename'], $item['backThumbUrl']);
        }

        array_splice($pending, $targetIndex, 1);
        cards_write_store('pending.json', $pending);

        array_unshift($gallery, $item);
        cards_write_store('gallery.json', $gallery);

        json_response(['item' => $item]);
    }

    if ($action === 'update') {
        $gallery = sync_cards_gallery();
        $found = false;
        foreach ($gallery as &$item) {
            if (!is_array($item) || ($item['id'] ?? '') !== $id) {
                continue;
            }
            apply_card_metadata_updates($item, $body);
            $updatedItem = $item;
            $found = true;
            break;
        }
        unset($item);

        if (!$found) {
            json_response(['error' => 'Güncellenecek kart bulunamadı.'], 404);
        }

        cards_write_store('gallery.json', $gallery);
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
        json_response(['error' => 'Silinecek kart kimliği belirtilmedi.'], 400);
    }

    $storeName = $scope === 'pending' ? 'pending.json' : 'gallery.json';
    $dir = $scope === 'pending' ? cards_pending_dir() : cards_public_dir();
    $thumbDir = $scope === 'pending' ? cards_pending_thumbs_dir() : cards_thumbs_dir();
    $items = $scope === 'pending' ? cards_read_store('pending.json') : sync_cards_gallery();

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
        json_response(['error' => 'Silinecek kart bulunamadı.'], 404);
    }

    foreach (['filename', 'backFilename'] as $fileKey) {
        $safeName = basename((string)($removed[$fileKey] ?? ''));
        if ($safeName !== '') {
            $filePath = $dir . '/' . $safeName;
            if (is_file($filePath)) {
                @unlink($filePath);
            }
        }
    }
    foreach (['thumbFilename', 'backThumbFilename'] as $thumbKey) {
        $safeThumb = basename((string)($removed[$thumbKey] ?? ''));
        if ($safeThumb !== '') {
            $thumbPath = $thumbDir . '/' . $safeThumb;
            if (is_file($thumbPath)) {
                @unlink($thumbPath);
            }
        }
    }

    cards_write_store($storeName, $remaining);
    json_response(['deleted' => $id]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
