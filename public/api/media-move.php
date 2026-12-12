<?php
declare(strict_types=1);

// Admin-only cross-store category move (#35, D2/D3): relocates an approved
// image between the fanart, screenshots and ai stores. fanart.php stays
// byte-identical (D11) — the move touches only the two domain stores involved.
//
// Write order: file first, then source removal, then destination insert.
// A failure in between is recoverable (the destination's next gallery sync
// adopts the relocated file), consistent with the approve flow's
// non-transactional pattern. Pending items are not movable — category =
// queue membership; only the approved galleries are searched.

require_once __DIR__ . '/bootstrap.php';

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method !== 'POST') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

verify_same_origin();
$config = load_fanart_config();
require_admin($config);

$body = read_json_body();
$id = trim((string)($body['id'] ?? ''));
$from = trim((string)($body['from'] ?? ''));
$to = trim((string)($body['to'] ?? ''));
// Bulk mode: move every AI-flagged item of the source gallery in one call.
$onlyAi = !empty($body['onlyAi']);

if ($id === '' && !$onlyAi) {
    json_response(['error' => 'Taşınacak eser kimliği belirtilmedi.'], 400);
}

// Store registry: every approved image gallery the move can read from / write to.
$stores = [
    'fanart' => [
        'publicDir' => static fn(): string => fanart_public_dir(),
        'thumbsDir' => static fn(): string => fanart_thumbs_dir(),
        'sync' => 'sync_gallery_folder',
        'write' => static fn(array $items): bool => write_json_store('gallery.json', $items),
        'imageUrl' => 'fanart_public_image_url',
        'thumbUrl' => 'fanart_public_thumb_url',
    ],
    'screenshots' => [
        'publicDir' => static fn(): string => screenshots_public_dir(),
        'thumbsDir' => static fn(): string => screenshots_thumbs_dir(),
        'sync' => 'sync_screenshots_gallery',
        'write' => static fn(array $items): bool => screenshots_write_store('gallery.json', $items),
        'imageUrl' => 'screenshots_public_image_url',
        'thumbUrl' => 'screenshots_public_thumb_url',
    ],
    'ai' => [
        'publicDir' => static fn(): string => ai_public_dir(),
        'thumbsDir' => static fn(): string => ai_thumbs_dir(),
        'sync' => 'sync_ai_gallery',
        'write' => static fn(array $items): bool => ai_write_store('gallery.json', $items),
        'imageUrl' => 'ai_public_image_url',
        'thumbUrl' => 'ai_public_thumb_url',
    ],
];

if (!isset($stores[$from])) {
    json_response(['error' => 'Geçersiz taşıma kaynağı.'], 400);
}
if (!isset($stores[$to]) || $to === $from) {
    json_response(['error' => 'Geçersiz taşıma hedefi.'], 400);
}

ensure_fanart_dirs();
ensure_screenshots_dirs();
ensure_ai_dirs();

$srcStore = $stores[$from];
$destStore = $stores[$to];
$srcPublicDir = $srcStore['publicDir']();
$srcThumbsDir = $srcStore['thumbsDir']();
// Sync the source before the file move: the destination sync must not adopt
// the not-yet-relocated file as a fresh dir- record.
$srcGallery = $srcStore['sync']();
$srcWrite = $srcStore['write'];
$destPublicDir = $destStore['publicDir']();
$destThumbsDir = $destStore['thumbsDir']();
$destGallery = $destStore['sync']();
$destWrite = $destStore['write'];
$destImageUrl = $destStore['imageUrl'];
$destThumbUrl = $destStore['thumbUrl'];

$ids = [];
if ($onlyAi) {
    foreach ($srcGallery as $item) {
        if (is_array($item) && !empty($item['isAi']) && (string)($item['id'] ?? '') !== '') {
            $ids[] = (string)$item['id'];
        }
    }
} else {
    $ids[] = $id;
}

$moved = [];
$failed = 0;
$lastError = ['Taşınacak eser bulunamadı.', 404];

foreach ($ids as $moveId) {
    $record = null;
    $remaining = [];
    foreach ($srcGallery as $item) {
        if (is_array($item) && ($item['id'] ?? '') === $moveId && $record === null) {
            $record = $item;
            continue;
        }
        $remaining[] = $item;
    }

    if ($record === null) {
        // Covers unknown ids AND pending items — pending is not a move source.
        $failed++;
        $lastError = ['Taşınacak eser bulunamadı.', 404];
        continue;
    }

    $safeName = basename((string)($record['filename'] ?? ''));
    if ($safeName === '' || !is_file($srcPublicDir . '/' . $safeName)) {
        $failed++;
        $lastError = ['Taşınacak görsel dosyası diskte bulunamadı.', 404];
        continue;
    }

    // 1) File first: relocate the image, and the thumb when one is on disk.
    if (!@rename($srcPublicDir . '/' . $safeName, $destPublicDir . '/' . $safeName)) {
        $failed++;
        $lastError = ['Görsel diğer galeriye taşınamadı.', 500];
        continue;
    }

    $thumbName = basename((string)($record['thumbFilename'] ?? ''));
    if ($thumbName !== '') {
        $srcThumbPath = $srcThumbsDir . '/' . $thumbName;
        if (is_file($srcThumbPath)) {
            @rename($srcThumbPath, $destThumbsDir . '/' . $thumbName);
        } else {
            // Declared but missing on disk: self-heal like gallery sync does.
            unset($record['thumbFilename'], $record['thumbUrl']);
            $thumbName = '';
        }
    }

    // 2) Source removal.
    $srcWrite($remaining);
    $srcGallery = $remaining;

    // 3) Destination insert — id, createdAt and uploadedBy are preserved; only
    // the URL fields are rewritten to the destination aliases.
    $record['url'] = $destImageUrl($safeName);
    if ($thumbName !== '') {
        $record['thumbFilename'] = $thumbName;
        $record['thumbUrl'] = $destThumbUrl($thumbName);
    }
    array_unshift($destGallery, $record);
    $destWrite($destGallery);
    $moved[] = $record;
}

if ($onlyAi) {
    json_response(['items' => $moved, 'failed' => $failed]);
}
if ($moved === []) {
    json_response(['error' => $lastError[0]], $lastError[1]);
}
json_response(['item' => $moved[0]]);
