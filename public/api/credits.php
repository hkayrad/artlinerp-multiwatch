<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * GET /api/credits.php — public list of everyone with at least one approved
 * upload, aggregated across the six media stores' gallery.json (pending items
 * are never counted). Names group case-insensitively; the first spelling seen
 * is displayed. Images/cards use `artist`, videos/clips use `uploader`.
 */

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'GET') {
    json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
}

$sources = [
    'eserler' => ['items' => read_json_store('gallery.json'), 'field' => 'artist'],
    'ekran-goruntuleri' => ['items' => screenshots_read_store('gallery.json'), 'field' => 'artist'],
    'ai-gorseller' => ['items' => ai_read_store('gallery.json'), 'field' => 'artist'],
    'videolar' => ['items' => videos_read_store('gallery.json'), 'field' => 'uploader'],
    'klipler' => ['items' => clips_read_store('gallery.json'), 'field' => 'uploader'],
    'kartlar' => ['items' => cards_read_store('gallery.json'), 'field' => 'artist'],
];

$people = [];
foreach ($sources as $route => $source) {
    foreach ($source['items'] as $item) {
        if (!is_array($item)) {
            continue;
        }
        $name = trim((string)($item[$source['field']] ?? ''));
        if ($name === '') {
            continue;
        }
        $key = function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name);
        if (!isset($people[$key])) {
            $people[$key] = ['name' => $name, 'total' => 0, 'counts' => []];
        }
        $people[$key]['total']++;
        $people[$key]['counts'][$route] = ($people[$key]['counts'][$route] ?? 0) + 1;
    }
}

$list = array_values($people);
usort($list, static function (array $a, array $b): int {
    return $b['total'] <=> $a['total'] ?: strcasecmp($a['name'], $b['name']);
});

json_response(['credits' => $list], 200, 'public, max-age=60');
