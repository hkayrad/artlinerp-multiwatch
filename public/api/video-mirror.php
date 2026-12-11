<?php
declare(strict_types=1);

/**
 * Machine-to-machine Streamable -> YouTube mirror API.
 *
 * Authenticated via Authorization: Bearer <mirror_shared_secret> (or
 * X-Mirror-Secret header fallback on Apache setups that strip Authorization).
 *
 * GET  /api/video-mirror.php -> lists approved Streamable videos needing mirroring
 * POST /api/video-mirror.php -> updates mirror status / swaps URLs to YouTube
 */

require_once __DIR__ . '/bootstrap.php';

const MIRROR_MAX_ATTEMPTS = 5;
const MIRROR_STALE_PROCESSING_SECONDS = 1800; // 30 minutes

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$config = load_fanart_config();
verify_mirror_bearer($config);

if ($method === 'GET') {
    $gallery = videos_read_store('gallery.json');
    $now = time();
    $eligible = [];

    foreach ($gallery as $item) {
        if (!is_array($item)) {
            continue;
        }
        $status = (string)($item['mirrorStatus'] ?? '');
        if ($status === 'completed' && !empty($item['youtubeVideoId'])) {
            $syncStatus = (string)($item['youtubeSyncStatus'] ?? '');
            if ($syncStatus === 'pending') {
                $eligible[] = $item;
            } elseif ($syncStatus === 'failed' && empty($item['youtubeSyncPermanent'])) {
                $attempts = (int)($item['youtubeSyncAttempts'] ?? 0);
                if ($attempts < MIRROR_MAX_ATTEMPTS) {
                    $lastTs = strtotime((string)($item['youtubeSyncLastAttemptAt'] ?? ''));
                    $backoffSeconds = min(3600, 300 * (2 ** max(0, $attempts - 1)));
                    if ($lastTs === false || ($now - $lastTs) >= $backoffSeconds) {
                        $eligible[] = $item;
                    }
                }
            }
            continue;
        }
        if ($status === 'completed' || !empty($item['mirrorPermanent'])) {
            continue;
        }
        $sourceUrl = (string)($item['originalLinkUrl'] ?? $item['linkUrl'] ?? '');
        if (extract_streamable_code($sourceUrl) === null) {
            continue;
        }

        if ($status === 'processing') {
            $startedTs = strtotime((string)($item['mirrorStartedAt'] ?? ''));
            if ($startedTs !== false && ($now - $startedTs) < MIRROR_STALE_PROCESSING_SECONDS) {
                continue;
            }
        }

        if ($status === 'failed') {
            $attempts = (int)($item['mirrorAttempts'] ?? 0);
            if ($attempts >= MIRROR_MAX_ATTEMPTS) {
                continue;
            }
            $lastTs = strtotime((string)($item['mirrorLastAttemptAt'] ?? ''));
            $backoffSeconds = min(3600, 300 * (2 ** max(0, $attempts - 1)));
            if ($lastTs !== false && ($now - $lastTs) < $backoffSeconds) {
                continue;
            }
        }

        $eligible[] = $item;
    }

    // Process oldest approved/edited videos first so earlier uploads are preserved before expiry.
    usort($eligible, static function (array $a, array $b): int {
        return strcmp(
            (string)($a['youtubeSyncRequestedAt'] ?? $a['approvedAt'] ?? $a['createdAt'] ?? ''),
            (string)($b['youtubeSyncRequestedAt'] ?? $b['approvedAt'] ?? $b['createdAt'] ?? '')
        );
    });

    json_response(['items' => $eligible]);
}

if ($method === 'POST') {
    $body = read_json_body();
    $id = trim((string)($body['id'] ?? ''));
    $status = trim((string)($body['status'] ?? ''));

    if (
        $id === '' ||
        !in_array(
            $status,
            ['processing', 'completed', 'failed', 'requeue', 'sync_completed', 'sync_failed', 'sync_requeue'],
            true
        )
    ) {
        json_response(['error' => 'Geçersiz mirror güncelleme isteği.'], 400);
    }

    $ytId = trim((string)($body['youtubeVideoId'] ?? ''));
    if ($status === 'completed' && !preg_match('/^[A-Za-z0-9_-]{11}$/', $ytId)) {
        json_response(['error' => 'Geçersiz YouTube video kimliği.'], 400);
    }

    $errorMsg = normalize_text_field((string)($body['error'] ?? ''), 300);
    $permanent = !empty($body['permanent']);
    $expectedRequestedAt = trim((string)($body['expectedRequestedAt'] ?? ''));
    $nowIso = gmdate('c');

    $updated = videos_mutate_gallery_item(
        $id,
        static function (array $item) use (
            $status,
            $ytId,
            $errorMsg,
            $permanent,
            $expectedRequestedAt,
            $nowIso
        ): array {
            if (empty($item['originalLinkUrl'])) {
                $existingLink = (string)($item['linkUrl'] ?? '');
                if (extract_streamable_code($existingLink) !== null) {
                    $item['originalLinkUrl'] = $existingLink;
                }
            }

            if ($status === 'sync_completed') {
                $currentRequestedAt = (string)($item['youtubeSyncRequestedAt'] ?? '');
                if (
                    $expectedRequestedAt !== '' &&
                    $currentRequestedAt !== '' &&
                    $currentRequestedAt !== $expectedRequestedAt
                ) {
                    $item['youtubeSyncStatus'] = 'pending';
                    return $item;
                }
                $item['youtubeSyncStatus'] = 'synced';
                $item['youtubeSyncedAt'] = $nowIso;
                unset(
                    $item['youtubeSyncError'],
                    $item['youtubeSyncPermanent'],
                    $item['youtubeSyncAttempts'],
                    $item['youtubeSyncLastAttemptAt'],
                    $item['youtubeSyncRequestedAt']
                );
                return $item;
            }

            if ($status === 'sync_requeue') {
                $item['youtubeSyncStatus'] = 'pending';
                if ($errorMsg !== '') {
                    $item['youtubeSyncError'] = $errorMsg;
                }
                return $item;
            }

            if ($status === 'sync_failed') {
                $item['youtubeSyncStatus'] = 'failed';
                $item['youtubeSyncAttempts'] = ((int)($item['youtubeSyncAttempts'] ?? 0)) + 1;
                $item['youtubeSyncLastAttemptAt'] = $nowIso;
                $item['youtubeSyncError'] =
                    $errorMsg !== '' ? $errorMsg : 'YouTube meta veri güncellemesi başarısız oldu.';
                if ($permanent) {
                    $item['youtubeSyncPermanent'] = true;
                }
                return $item;
            }

            if ($status === 'processing') {
                $item['mirrorStatus'] = 'processing';
                $item['mirrorStartedAt'] = $nowIso;
                return $item;
            }

            if ($status === 'completed') {
                $item['linkUrl'] = 'https://www.youtube.com/watch?v=' . $ytId;
                $item['embedUrl'] = 'https://www.youtube-nocookie.com/embed/' . $ytId;
                $item['sourceType'] = 'embed';
                $item['youtubeVideoId'] = $ytId;
                $item['thumbnailUrl'] = 'https://i.ytimg.com/vi/' . $ytId . '/hqdefault.jpg';
                $item['mirrorStatus'] = 'completed';
                $item['mirroredAt'] = $nowIso;
                unset($item['mirrorError'], $item['mirrorPermanent'], $item['mirrorStartedAt'], $item['thumbnailCheckedAt']);
                return $item;
            }

            if ($status === 'requeue') {
                $item['mirrorStatus'] = 'pending';
                if ($errorMsg !== '') {
                    $item['mirrorError'] = $errorMsg;
                }
                unset($item['mirrorStartedAt']);
                return $item;
            }

            // status === 'failed'
            $item['mirrorStatus'] = 'failed';
            $item['mirrorAttempts'] = ((int)($item['mirrorAttempts'] ?? 0)) + 1;
            $item['mirrorLastAttemptAt'] = $nowIso;
            $item['mirrorError'] = $errorMsg !== '' ? $errorMsg : 'YouTube aktarımı başarısız oldu.';
            if ($permanent) {
                $item['mirrorPermanent'] = true;
            }
            unset($item['mirrorStartedAt']);
            return $item;
        }
    );

    if ($updated === null) {
        json_response(['error' => 'Video galeri kaydı bulunamadı.'], 404);
    }

    json_response(['item' => $updated]);
}

json_response(['error' => 'Desteklenmeyen HTTP metodu.'], 405);
