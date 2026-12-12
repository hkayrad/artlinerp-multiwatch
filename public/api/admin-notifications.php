<?php
declare(strict_types=1);

// Admin-only aggregation of every pending upload queue (fanart, screenshots,
// cards, videos, clips) for the global upload-notification poll. Reads the
// pending.json stores directly — no external backfill lookups — so polling
// stays cheap. Pending image URLs are the admin-gated ?pending_image=
// endpoints; unapproved images are never exposed publicly.

require_once __DIR__ . '/bootstrap.php';

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$config = load_fanart_config();
require_admin($config);

$counts = [
    'fanart' => 0,
    'screenshots' => 0,
    'ai' => 0,
    'cards' => 0,
    'videos' => 0,
    'clips' => 0,
];
$items = [];

$base = static function (string $type, array $record, string $creatorField): array {
    $id = (string)($record['id'] ?? '');
    return [
        'key' => $type . ':' . $id,
        'id' => $id,
        'type' => $type,
        'title' => (string)($record['title'] ?? ''),
        'creator' => (string)($record[$creatorField] ?? ''),
        'village' => (string)($record['village'] ?? 'genel'),
        'description' => (string)($record['description'] ?? ''),
        'isAi' => !empty($record['isAi']),
        'aiDetected' => !empty($record['aiDetected']),
        'createdAt' => (string)($record['createdAt'] ?? ''),
    ];
};

foreach (read_json_store('pending.json') as $record) {
    if (!is_array($record) || (string)($record['id'] ?? '') === '') {
        continue;
    }
    $id = (string)$record['id'];
    $item = $base('fanart', $record, 'artist');
    $item['url'] = fanart_pending_image_url($id);
    $thumb = basename((string)($record['thumbFilename'] ?? ''));
    $item['thumbUrl'] = ($thumb !== '' && is_file(fanart_pending_thumbs_dir() . '/' . $thumb))
        ? fanart_pending_image_url($id, true)
        : null;
    $items[] = $item;
    $counts['fanart']++;
}

foreach (screenshots_read_store('pending.json') as $record) {
    if (!is_array($record) || (string)($record['id'] ?? '') === '') {
        continue;
    }
    $id = (string)$record['id'];
    $item = $base('screenshots', $record, 'artist');
    $item['url'] = screenshots_pending_image_url($id);
    $thumb = basename((string)($record['thumbFilename'] ?? ''));
    $item['thumbUrl'] = ($thumb !== '' && is_file(screenshots_pending_thumbs_dir() . '/' . $thumb))
        ? screenshots_pending_image_url($id, true)
        : null;
    $items[] = $item;
    $counts['screenshots']++;
}

foreach (ai_read_store('pending.json') as $record) {
    if (!is_array($record) || (string)($record['id'] ?? '') === '') {
        continue;
    }
    $id = (string)$record['id'];
    $item = $base('ai', $record, 'artist');
    $item['url'] = ai_pending_image_url($id);
    $thumb = basename((string)($record['thumbFilename'] ?? ''));
    $item['thumbUrl'] = ($thumb !== '' && is_file(ai_pending_thumbs_dir() . '/' . $thumb))
        ? ai_pending_image_url($id, true)
        : null;
    $items[] = $item;
    $counts['ai']++;
}

foreach (cards_read_store('pending.json') as $record) {
    if (!is_array($record) || (string)($record['id'] ?? '') === '') {
        continue;
    }
    $id = (string)$record['id'];
    $item = $base('cards', $record, 'artist');
    $item['url'] = cards_pending_image_url($id);
    $thumb = basename((string)($record['thumbFilename'] ?? ''));
    $item['thumbUrl'] = ($thumb !== '' && is_file(cards_pending_thumbs_dir() . '/' . $thumb))
        ? cards_pending_image_url($id, true)
        : null;
    $backName = basename((string)($record['backFilename'] ?? ''));
    if ($backName !== '' && is_file(cards_pending_dir() . '/' . $backName)) {
        $item['backUrl'] = cards_pending_image_url($id, false, 'back');
        $backThumb = basename((string)($record['backThumbFilename'] ?? ''));
        $item['backThumbUrl'] = ($backThumb !== '' && is_file(cards_pending_thumbs_dir() . '/' . $backThumb))
            ? cards_pending_image_url($id, true, 'back')
            : null;
    }
    $item['cardCode'] = (string)($record['cardCode'] ?? '');
    $item['cardLevel'] = (string)($record['cardLevel'] ?? '');
    $item['cardSubtitle'] = (string)($record['cardSubtitle'] ?? '');
    $items[] = $item;
    $counts['cards']++;
}

foreach (['videos' => videos_read_store('pending.json'), 'clips' => clips_read_store('pending.json')] as $type => $records) {
    foreach ($records as $record) {
        if (!is_array($record) || (string)($record['id'] ?? '') === '') {
            continue;
        }
        $item = $base($type, $record, 'uploader');
        $item['thumbUrl'] = isset($record['thumbnailUrl']) && is_string($record['thumbnailUrl']) && $record['thumbnailUrl'] !== ''
            ? $record['thumbnailUrl']
            : null;
        $item['linkUrl'] = (string)($record['linkUrl'] ?? '');
        $items[] = $item;
        $counts[$type]++;
    }
}

usort($items, static function (array $a, array $b): int {
    return strcmp((string)$b['createdAt'], (string)$a['createdAt']);
});

json_response(['items' => $items, 'counts' => $counts, 'serverTime' => gmdate('c')]);
