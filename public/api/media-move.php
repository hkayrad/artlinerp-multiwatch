<?php
declare(strict_types=1);

// Admin-only cross-store category move (#35, D2/D3): relocates an approved
// image between the fanart and screenshots stores. fanart.php stays
// byte-identical (D11) — the move touches only the two domain stores.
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

if ($id === '') {
    json_response(['error' => 'Taşınacak eser kimliği belirtilmedi.'], 400);
}
if (!in_array($from, ['fanart', 'screenshots'], true)) {
    json_response(['error' => 'Geçersiz taşıma kaynağı.'], 400);
}

ensure_fanart_dirs();
ensure_screenshots_dirs();

if ($from === 'fanart') {
    $srcPublicDir = fanart_public_dir();
    $srcThumbsDir = fanart_thumbs_dir();
    // Sync before the file move: the destination sync must not adopt the
    // not-yet-relocated file as a fresh dir- record.
    $srcGallery = sync_gallery_folder();
    $srcWrite = static fn(array $items): bool => write_json_store('gallery.json', $items);
    $srcImageUrl = 'fanart_public_image_url';
    $srcThumbUrl = 'fanart_public_thumb_url';

    $destPublicDir = screenshots_public_dir();
    $destThumbsDir = screenshots_thumbs_dir();
    $destGallery = sync_screenshots_gallery();
    $destWrite = static fn(array $items): bool => screenshots_write_store('gallery.json', $items);
    $destImageUrl = 'screenshots_public_image_url';
    $destThumbUrl = 'screenshots_public_thumb_url';
} else {
    $srcPublicDir = screenshots_public_dir();
    $srcThumbsDir = screenshots_thumbs_dir();
    $srcGallery = sync_screenshots_gallery();
    $srcWrite = static fn(array $items): bool => screenshots_write_store('gallery.json', $items);
    $srcImageUrl = 'screenshots_public_image_url';
    $srcThumbUrl = 'screenshots_public_thumb_url';

    $destPublicDir = fanart_public_dir();
    $destThumbsDir = fanart_thumbs_dir();
    $destGallery = sync_gallery_folder();
    $destWrite = static fn(array $items): bool => write_json_store('gallery.json', $items);
    $destImageUrl = 'fanart_public_image_url';
    $destThumbUrl = 'fanart_public_thumb_url';
}

$record = null;
$remaining = [];
foreach ($srcGallery as $item) {
    if (is_array($item) && ($item['id'] ?? '') === $id && $record === null) {
        $record = $item;
        continue;
    }
    $remaining[] = $item;
}

if ($record === null) {
    // Covers unknown ids AND pending items — pending is not a move source.
    json_response(['error' => 'Taşınacak eser bulunamadı.'], 404);
}

$safeName = basename((string)($record['filename'] ?? ''));
if ($safeName === '' || !is_file($srcPublicDir . '/' . $safeName)) {
    json_response(['error' => 'Taşınacak görsel dosyası diskte bulunamadı.'], 404);
}

// 1) File first: relocate the image, and the thumb when one is on disk.
if (!@rename($srcPublicDir . '/' . $safeName, $destPublicDir . '/' . $safeName)) {
    json_response(['error' => 'Görsel diğer galeriye taşınamadı.'], 500);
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

// 3) Destination insert — id, createdAt and uploadedBy are preserved; only
// the URL fields are rewritten to the destination aliases.
$record['url'] = $destImageUrl($safeName);
if ($thumbName !== '') {
    $record['thumbFilename'] = $thumbName;
    $record['thumbUrl'] = $destThumbUrl($thumbName);
}
array_unshift($destGallery, $record);
$destWrite($destGallery);

json_response(['item' => $record]);