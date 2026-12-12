<?php
declare(strict_types=1);

ini_set('display_errors', '0');

const FANART_COOKIE_NAME = 'artline_admin_session';
const FANART_ALLOWED_VILLAGES = ['konoha', 'suna', 'genel'];
const FANART_THUMB_MAX_EDGE = 600;
const FANART_THUMB_BACKFILL_LIMIT = 4;
const CARDS_DISPLAY_MAX_EDGE = 1200;
const CARDS_DISPLAY_QUALITY = 85;
const CARDS_OPTIMIZE_BACKFILL_LIMIT = 4;
const FANART_ALLOWED_MIMES = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
];

function fanart_root_dir(): string
{
    return dirname(__DIR__);
}

function read_raw_fanart_config(): array
{
    static $cached = null;
    if ($cached !== null) {
        return $cached;
    }

    $path = __DIR__ . '/config.php';
    if (!is_file($path)) {
        $cached = [];
        return $cached;
    }

    $cfg = require $path;
    $cached = is_array($cfg) ? $cfg : [];
    return $cached;
}

function fanart_storage_root_dir(): string
{
    $cfg = read_raw_fanart_config();
    $custom = trim((string)($cfg['storage_dir'] ?? ''));
    if ($custom !== '') {
        return rtrim($custom, '/\\');
    }
    return dirname(fanart_root_dir()) . '/artline_data';
}

function fanart_uploads_dir(): string
{
    $cfg = read_raw_fanart_config();
    $custom = trim((string)($cfg['uploads_dir'] ?? ''));
    if ($custom !== '') {
        return rtrim($custom, '/\\');
    }
    return fanart_storage_root_dir() . '/uploads';
}

function fanart_public_dir(): string
{
    return fanart_uploads_dir() . '/fanart';
}

function fanart_thumbs_dir(): string
{
    return fanart_public_dir() . '/thumbs';
}

function fanart_pending_dir(): string
{
    return fanart_public_dir() . '/pending';
}

function fanart_pending_thumbs_dir(): string
{
    return fanart_pending_dir() . '/thumbs';
}

function fanart_data_dir(): string
{
    $cfg = read_raw_fanart_config();
    $custom = trim((string)($cfg['fanart_data_dir'] ?? ''));
    if ($custom !== '') {
        return rtrim($custom, '/\\');
    }
    return fanart_storage_root_dir() . '/fanart-data';
}

function fanart_public_image_url(string $filename): string
{
    return '/fanart-media/' . rawurlencode($filename);
}

function fanart_public_thumb_url(string $thumbFilename): string
{
    return '/fanart-media/thumbs/' . rawurlencode($thumbFilename);
}

function fanart_pending_image_url(string $id, bool $thumb = false): string
{
    $url = '/api/fanart.php?pending_image=' . rawurlencode($id);
    return $thumb ? $url . '&thumb=1' : $url;
}

// ---------------------------------------------------------------------------
// Screenshots domain helpers (#33, D4/D11): the screenshots store mirrors the
// fanart layout — uploads/screenshots/{,thumbs,pending,pending/thumbs} under
// the shared uploads root, screenshots-data/{gallery,pending}.json beside
// fanart-data — with its own public alias (/screenshots-media/) and endpoint.
// ---------------------------------------------------------------------------

function screenshots_public_dir(): string
{
    // fanart_uploads_dir() owns the configured uploads root (config
    // 'uploads_dir' or <storage>/uploads); screenshots images ride the same
    // root so storage_dir/uploads_dir overrides keep both domains together.
    return fanart_uploads_dir() . '/screenshots';
}

function screenshots_thumbs_dir(): string
{
    return screenshots_public_dir() . '/thumbs';
}

function screenshots_pending_dir(): string
{
    return screenshots_public_dir() . '/pending';
}

function screenshots_pending_thumbs_dir(): string
{
    return screenshots_pending_dir() . '/thumbs';
}

function screenshots_data_dir(): string
{
    return fanart_storage_root_dir() . '/screenshots-data';
}

// ---------------------------------------------------------------------------
// AI Görseller domain helpers: a third image store mirroring screenshots —
// uploads/ai/{,thumbs,pending,pending/thumbs}, ai-data/{gallery,pending}.json,
// public alias /ai-media/, endpoint api/ai-images.php.
// ---------------------------------------------------------------------------

function ai_public_dir(): string
{
    // fanart_uploads_dir() owns the configured uploads root (config
    // 'uploads_dir' or <storage>/uploads); screenshots images ride the same
    // root so storage_dir/uploads_dir overrides keep both domains together.
    return fanart_uploads_dir() . '/ai';
}

function ai_thumbs_dir(): string
{
    return ai_public_dir() . '/thumbs';
}

function ai_pending_dir(): string
{
    return ai_public_dir() . '/pending';
}

function ai_pending_thumbs_dir(): string
{
    return ai_pending_dir() . '/thumbs';
}

function ai_data_dir(): string
{
    return fanart_storage_root_dir() . '/ai-data';
}

function videos_data_dir(): string
{
    return fanart_storage_root_dir() . '/videos-data';
}

function clips_data_dir(): string
{
    return fanart_storage_root_dir() . '/clips-data';
}

function cards_public_dir(): string
{
    return fanart_uploads_dir() . '/cards';
}

function cards_thumbs_dir(): string
{
    return cards_public_dir() . '/thumbs';
}

function cards_pending_dir(): string
{
    return cards_public_dir() . '/pending';
}

function cards_pending_thumbs_dir(): string
{
    return cards_pending_dir() . '/thumbs';
}

function cards_data_dir(): string
{
    return fanart_storage_root_dir() . '/cards-data';
}

function cards_public_image_url(string $filename): string
{
    return '/cards-media/' . rawurlencode($filename);
}

function cards_public_thumb_url(string $thumbFilename): string
{
    return '/cards-media/thumbs/' . rawurlencode($thumbFilename);
}

function cards_pending_image_url(string $id, bool $thumb = false, string $side = 'front'): string
{
    $url = '/api/cards.php?pending_image=' . rawurlencode($id);
    if ($side === 'back') {
        $url .= '&side=back';
    }
    return $thumb ? $url . '&thumb=1' : $url;
}

function screenshots_public_image_url(string $filename): string
{
    return '/screenshots-media/' . rawurlencode($filename);
}

function screenshots_public_thumb_url(string $thumbFilename): string
{
    return '/screenshots-media/thumbs/' . rawurlencode($thumbFilename);
}

function screenshots_pending_image_url(string $id, bool $thumb = false): string
{
    $url = '/api/screenshots.php?pending_image=' . rawurlencode($id);
    return $thumb ? $url . '&thumb=1' : $url;
}

function ai_public_image_url(string $filename): string
{
    return '/ai-media/' . rawurlencode($filename);
}

function ai_public_thumb_url(string $thumbFilename): string
{
    return '/ai-media/thumbs/' . rawurlencode($thumbFilename);
}

function ai_pending_image_url(string $id, bool $thumb = false): string
{
    $url = '/api/ai-images.php?pending_image=' . rawurlencode($id);
    return $thumb ? $url . '&thumb=1' : $url;
}

function serve_image_file(string $fullPath, string $cacheControl, bool $supportNotModified = true, string $notFoundMsg = 'Görsel bulunamadı.', bool $sendBody = true): never
{
    if (!is_file($fullPath)) {
        json_response(['error' => $notFoundMsg], 404);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file($fullPath);
    if (!isset(FANART_ALLOWED_MIMES[$mime])) {
        json_response(['error' => 'Geçersiz görsel türü.'], 400);
    }

    $mtime = (int)(@filemtime($fullPath) ?: time());
    $size = (int)(@filesize($fullPath) ?: 0);
    $etag = '"' . sha1($fullPath . '|' . $mtime . '|' . $size) . '"';

    header('Content-Type: ' . $mime);
    header('Cache-Control: ' . $cacheControl);
    header('ETag: ' . $etag);
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai');

    if ($supportNotModified) {
        $ifNoneMatch = trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
        $ifModifiedSince = trim((string)($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? ''));

        $etagMatches = false;
        if ($ifNoneMatch !== '') {
            foreach (explode(',', $ifNoneMatch) as $candidate) {
                if (trim($candidate) === $etag || trim($candidate) === 'W/' . $etag) {
                    $etagMatches = true;
                    break;
                }
            }
        }

        $notModifiedSince = false;
        if ($ifModifiedSince !== '') {
            $sinceTs = strtotime($ifModifiedSince);
            if ($sinceTs !== false && $sinceTs >= $mtime) {
                $notModifiedSince = true;
            }
        }

        if ($etagMatches || ($ifNoneMatch === '' && $notModifiedSince)) {
            http_response_code(304);
            exit;
        }
    }

    header('Content-Length: ' . (string)$size);
    if ($sendBody) {
        readfile($fullPath);
    }
    exit;
}

function ensure_fanart_dirs(): void
{
    foreach ([
        fanart_public_dir(),
        fanart_thumbs_dir(),
        fanart_pending_dir(),
        fanart_pending_thumbs_dir(),
        fanart_data_dir(),
    ] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function ensure_screenshots_dirs(): void
{
    foreach ([
        screenshots_public_dir(),
        screenshots_thumbs_dir(),
        screenshots_pending_dir(),
        screenshots_pending_thumbs_dir(),
        screenshots_data_dir(),
    ] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function ensure_ai_dirs(): void
{
    foreach ([
        ai_public_dir(),
        ai_thumbs_dir(),
        ai_pending_dir(),
        ai_pending_thumbs_dir(),
        ai_data_dir(),
    ] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

/**
 * Videos are metadata-only (revision 1): the single data dir replaces the
 * uploads/{,pending,thumbs} + data layout the image domains need — there is
 * no file storage for videos at all.
 */
function ensure_videos_dirs(): void
{
    if (!is_dir(videos_data_dir())) {
        @mkdir(videos_data_dir(), 0755, true);
    }
}

function ensure_clips_dirs(): void
{
    if (!is_dir(clips_data_dir())) {
        @mkdir(clips_data_dir(), 0755, true);
    }
}

function ensure_cards_dirs(): void
{
    foreach ([
        cards_public_dir(),
        cards_thumbs_dir(),
        cards_pending_dir(),
        cards_pending_thumbs_dir(),
        cards_data_dir(),
    ] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
}

function json_response(array $payload, int $status = 200, string $cacheControl = 'no-store'): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: ' . $cacheControl);
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'HEAD') {
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    exit;
}

function load_fanart_config(): ?array
{
    $cfg = read_raw_fanart_config();
    if ($cfg === []) {
        return null;
    }

    $username = trim((string)($cfg['admin_username'] ?? ''));
    $hash = (string)($cfg['admin_password_hash'] ?? '');
    $secret = (string)($cfg['session_secret'] ?? '');

    if ($username === '' || $hash === '' || strlen($secret) < 16) {
        return null;
    }

    return [
        'admin_username' => $username,
        'admin_password_hash' => $hash,
        'session_secret' => $secret,
        'max_file_size_bytes' => (int)($cfg['max_file_size_bytes'] ?? 8 * 1024 * 1024),
        'session_ttl_seconds' => (int)($cfg['session_ttl_seconds'] ?? 60 * 60 * 24 * 7),
        'mirror_worker_url' => trim((string)($cfg['mirror_worker_url'] ?? '')),
        'mirror_shared_secret' => trim((string)($cfg['mirror_shared_secret'] ?? '')),
        'site_public_url' => trim((string)($cfg['site_public_url'] ?? '')),
        'twitch_client_id' => trim((string)($cfg['twitch_client_id'] ?? '')),
        'twitch_client_secret' => trim((string)($cfg['twitch_client_secret'] ?? '')),
    ];
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function verify_same_origin(): void
{
    $hostHeader = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    if ($hostHeader === '') {
        return;
    }
    $expectedHost = explode(':', $hostHeader)[0];

    foreach (['HTTP_ORIGIN', 'HTTP_REFERER'] as $header) {
        $val = (string)($_SERVER[$header] ?? '');
        if ($val === '') {
            continue;
        }
        $parsedHost = strtolower((string)parse_url($val, PHP_URL_HOST));
        if ($parsedHost !== '' && !hash_equals($expectedHost, $parsedHost)) {
            json_response(['error' => 'Geçersiz istek kaynağı.'], 403);
        }
    }
}

function base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string|false
{
    $remainder = strlen($data) % 4;
    if ($remainder !== 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    return base64_decode(strtr($data, '-_', '+/'), true);
}

function is_https_request(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    return strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

function issue_admin_cookie(array $config, string $username): void
{
    $exp = time() + $config['session_ttl_seconds'];
    $payload = base64url_encode((string)json_encode([
        'u' => $username,
        'exp' => $exp,
    ], JSON_UNESCAPED_UNICODE));

    $sig = hash_hmac('sha256', $payload, $config['session_secret']);
    $token = $payload . '.' . $sig;

    setcookie(FANART_COOKIE_NAME, $token, [
        'expires' => $exp,
        'path' => '/',
        'secure' => is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clear_admin_cookie(): void
{
    setcookie(FANART_COOKIE_NAME, '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function current_admin_username(?array $config): ?string
{
    if ($config === null) {
        return null;
    }
    $token = (string)($_COOKIE[FANART_COOKIE_NAME] ?? '');
    if ($token === '' || !str_contains($token, '.')) {
        return null;
    }

    [$payload, $sig] = explode('.', $token, 2);
    $expectedSig = hash_hmac('sha256', $payload, $config['session_secret']);
    if (!hash_equals($expectedSig, $sig)) {
        return null;
    }

    $decodedRaw = base64url_decode($payload);
    if ($decodedRaw === false) {
        return null;
    }
    $data = json_decode($decodedRaw, true);
    if (!is_array($data)) {
        return null;
    }

    $exp = (int)($data['exp'] ?? 0);
    $user = (string)($data['u'] ?? '');
    if ($exp < time() || $user === '' || !hash_equals($config['admin_username'], $user)) {
        return null;
    }

    return $user;
}

function require_admin(?array $config): string
{
    if ($config === null) {
        json_response(['error' => 'Yönetici yapılandırması (api/config.php) tamamlanmamış.'], 503);
    }
    $user = current_admin_username($config);
    if ($user === null) {
        json_response(['error' => 'Bu işlem için yönetici girişi gereklidir.'], 401);
    }
    return $user;
}

function read_json_file(string $path): array
{
    if (!is_file($path)) {
        return [];
    }

    $fp = @fopen($path, 'rb');
    if ($fp === false) {
        return [];
    }

    flock($fp, LOCK_SH);
    $content = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    if ($content === false || trim($content) === '') {
        return [];
    }

    $content = preg_replace('/^\xEF\xBB\xBF/', '', $content) ?? $content;
    $decoded = json_decode($content, true);
    return is_array($decoded) ? $decoded : [];
}

function write_json_file(string $path, array $data): bool
{
    $dir = dirname($path);
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }

    $fp = @fopen($path, 'c+b');
    if ($fp === false) {
        return false;
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return false;
    }

    ftruncate($fp, 0);
    rewind($fp);
    $encoded = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $ok = $encoded !== false && fwrite($fp, $encoded) !== false;
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $ok;
}

function read_json_store(string $filename): array
{
    ensure_fanart_dirs();
    return read_json_file(fanart_data_dir() . '/' . $filename);
}

function write_json_store(string $filename, array $data): bool
{
    ensure_fanart_dirs();
    return write_json_file(fanart_data_dir() . '/' . $filename, $data);
}

function screenshots_read_store(string $filename): array
{
    ensure_screenshots_dirs();
    return read_json_file(screenshots_data_dir() . '/' . $filename);
}

function screenshots_write_store(string $filename, array $data): bool
{
    ensure_screenshots_dirs();
    return write_json_file(screenshots_data_dir() . '/' . $filename, $data);
}

function ai_read_store(string $filename): array
{
    ensure_ai_dirs();
    return read_json_file(ai_data_dir() . '/' . $filename);
}

function ai_write_store(string $filename, array $data): bool
{
    ensure_ai_dirs();
    return write_json_file(ai_data_dir() . '/' . $filename, $data);
}

function videos_read_store(string $filename): array
{
    ensure_videos_dirs();
    return read_json_file(videos_data_dir() . '/' . $filename);
}

function videos_write_store(string $filename, array $data): bool
{
    ensure_videos_dirs();
    return write_json_file(videos_data_dir() . '/' . $filename, $data);
}

function json_store_mutate_item(string $path, string $id, callable $mutator): ?array
{
    $fp = @fopen($path, 'c+b');
    if ($fp === false) {
        return null;
    }

    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return null;
    }

    $content = stream_get_contents($fp);
    $items = [];
    if ($content !== false && trim($content) !== '') {
        $content = preg_replace('/^\xEF\xBB\xBF/', '', $content) ?? $content;
        $decoded = json_decode($content, true);
        if (is_array($decoded)) {
            $items = $decoded;
        }
    }

    $updatedItem = null;
    $foundIndex = null;
    foreach ($items as $idx => $item) {
        if (is_array($item) && ($item['id'] ?? '') === $id) {
            $foundIndex = $idx;
            $result = $mutator($item);
            if (is_array($result)) {
                $updatedItem = $result;
            }
            break;
        }
    }

    if ($foundIndex !== null && $updatedItem !== null) {
        $items[$foundIndex] = $updatedItem;
        $encoded = json_encode($items, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded !== false) {
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, $encoded);
            fflush($fp);
        } else {
            $updatedItem = null;
        }
    }

    flock($fp, LOCK_UN);
    fclose($fp);
    return $updatedItem;
}

function videos_mutate_store_item(string $storeFilename, string $id, callable $mutator): ?array
{
    ensure_videos_dirs();
    return json_store_mutate_item(videos_data_dir() . '/' . $storeFilename, $id, $mutator);
}

function clips_read_store(string $filename): array
{
    ensure_clips_dirs();
    return read_json_file(clips_data_dir() . '/' . $filename);
}

function clips_write_store(string $filename, array $data): bool
{
    ensure_clips_dirs();
    return write_json_file(clips_data_dir() . '/' . $filename, $data);
}

function cards_read_store(string $filename): array
{
    ensure_cards_dirs();
    return read_json_file(cards_data_dir() . '/' . $filename);
}

function cards_write_store(string $filename, array $data): bool
{
    ensure_cards_dirs();
    return write_json_file(cards_data_dir() . '/' . $filename, $data);
}

function clips_mutate_store_item(string $storeFilename, string $id, callable $mutator): ?array
{
    ensure_clips_dirs();
    return json_store_mutate_item(clips_data_dir() . '/' . $storeFilename, $id, $mutator);
}

/**
 * Validates and normalizes a Kick clip URL:
 *   kick.com/<channel>/clips/<clip_id>
 *   kick.com/clips/<clip_id>
 *   kick.com/<channel>?clip=<clip_id>
 */
function parse_kick_clip_link(string $rawUrl): ?array
{
    $url = trim($rawUrl);
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || !isset($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $host = strtolower((string)$parts['host']);
    if (str_starts_with($host, 'www.')) {
        $host = substr($host, 4);
    }
    if ($host !== 'kick.com') {
        return null;
    }
    $path = (string)($parts['path'] ?? '');
    $query = [];
    if (isset($parts['query'])) {
        parse_str((string)$parts['query'], $query);
    }

    $channelSlug = null;
    $clipId = null;
    if (preg_match('#^/([A-Za-z0-9_-]{2,40})/clips/([A-Za-z0-9_-]{6,64})/?$#', $path, $m)) {
        $channelSlug = strtolower($m[1]);
        $clipId = $m[2];
    } elseif (preg_match('#^/clips/([A-Za-z0-9_-]{6,64})/?$#', $path, $m)) {
        $clipId = $m[1];
    } elseif (preg_match('#^/([A-Za-z0-9_-]{2,40})/?$#', $path, $m) && !empty($query['clip'])) {
        $candidate = trim((string)$query['clip']);
        if (preg_match('/^[A-Za-z0-9_-]{6,64}$/', $candidate)) {
            $channelSlug = strtolower($m[1]);
            $clipId = $candidate;
        }
    }

    if ($clipId === null) {
        return null;
    }

    $normalizedUrl = $channelSlug !== null
        ? 'https://kick.com/' . $channelSlug . '/clips/' . $clipId
        : 'https://kick.com/clips/' . $clipId;

    return [
        'clipId' => $clipId,
        'channelSlug' => $channelSlug,
        'linkUrl' => $normalizedUrl,
    ];
}

/**
 * Queries Kick's clip metadata endpoint for a validated clip ID (hardcoded host,
 * no SSRF) and extracts playable HLS streamUrl, thumbnailUrl, title, and credits.
 */
function fetch_kick_clip_metadata(string $clipId): ?array
{
    if (!preg_match('/^[A-Za-z0-9_-]{6,64}$/', $clipId)) {
        return null;
    }
    $data = fetch_json_url_short('https://kick.com/api/v2/clips/' . rawurlencode($clipId));
    if (!is_array($data)) {
        return null;
    }
    $clip = is_array($data['clip'] ?? null) ? $data['clip'] : $data;
    if (!is_array($clip) || empty($clip['id'])) {
        return null;
    }

    $streamUrl = normalize_thumbnail_url((string)($clip['video_url'] ?? $clip['clip_url'] ?? ''));
    $thumbnailUrl = normalize_thumbnail_url((string)($clip['thumbnail_url'] ?? ''));
    $title = normalize_text_field((string)($clip['title'] ?? ''), 80);
    $channelArr = is_array($clip['channel'] ?? null) ? $clip['channel'] : [];
    $creatorArr = is_array($clip['creator'] ?? null) ? $clip['creator'] : [];
    $channelSlug = strtolower(trim((string)($channelArr['slug'] ?? '')));
    $channelName = normalize_text_field((string)($channelArr['username'] ?? $channelSlug), 50);
    $creatorName = normalize_text_field((string)($creatorArr['username'] ?? ''), 50);
    $duration = (int)($clip['duration'] ?? 0);

    return [
        'clipId' => (string)$clip['id'],
        'streamUrl' => $streamUrl,
        'thumbnailUrl' => $thumbnailUrl,
        'title' => $title !== '' ? $title : null,
        'channelSlug' => $channelSlug !== '' ? $channelSlug : null,
        'channelName' => $channelName !== '' ? $channelName : null,
        'creatorName' => $creatorName !== '' ? $creatorName : null,
        'duration' => $duration > 0 ? $duration : null,
    ];
}

function backfill_kick_clips(string $storeFilename, int $limit = 4): array
{
    $items = array_values(array_filter(clips_read_store($storeFilename), 'is_array'));
    $fetches = 0;

    foreach ($items as &$item) {
        $id = (string)($item['id'] ?? '');
        $clipId = (string)($item['clipId'] ?? '');
        if ($id === '' || $clipId === '') {
            continue;
        }
        $needsStream = empty($item['streamUrl']);
        $needsThumb = empty($item['thumbnailUrl']);
        if ((!$needsStream && !$needsThumb) || !empty($item['clipCheckedAt']) || $fetches >= $limit) {
            continue;
        }

        $fetches++;
        $meta = fetch_kick_clip_metadata($clipId);
        $checkedAt = gmdate('c');
        if ($meta !== null) {
            if ($needsStream && !empty($meta['streamUrl'])) {
                $item['streamUrl'] = $meta['streamUrl'];
            }
            if ($needsThumb && !empty($meta['thumbnailUrl'])) {
                $item['thumbnailUrl'] = $meta['thumbnailUrl'];
            }
            if (empty($item['channelSlug']) && !empty($meta['channelSlug'])) {
                $item['channelSlug'] = $meta['channelSlug'];
            }
            if (empty($item['duration']) && !empty($meta['duration'])) {
                $item['duration'] = $meta['duration'];
            }
        } else {
            $item['clipCheckedAt'] = $checkedAt;
        }

        clips_mutate_store_item(
            $storeFilename,
            $id,
            static function (array $fresh) use ($meta, $checkedAt): array {
                if ($meta !== null) {
                    if (empty($fresh['streamUrl']) && !empty($meta['streamUrl'])) {
                        $fresh['streamUrl'] = $meta['streamUrl'];
                    }
                    if (empty($fresh['thumbnailUrl']) && !empty($meta['thumbnailUrl'])) {
                        $fresh['thumbnailUrl'] = $meta['thumbnailUrl'];
                    }
                    if (empty($fresh['channelSlug']) && !empty($meta['channelSlug'])) {
                        $fresh['channelSlug'] = $meta['channelSlug'];
                    }
                    if (empty($fresh['duration']) && !empty($meta['duration'])) {
                        $fresh['duration'] = $meta['duration'];
                    }
                } elseif (empty($fresh['clipCheckedAt'])) {
                    $fresh['clipCheckedAt'] = $checkedAt;
                }
                return $fresh;
            }
        );
    }
    unset($item);

    return $items;
}

/**
 * Atomically reads, mutates, and writes a single item in videos-data/gallery.json
 * under a single exclusive file lock so concurrent worker callbacks and admin
 * edits cannot clobber one another.
 */
function videos_mutate_gallery_item(string $id, callable $mutator): ?array
{
    return videos_mutate_store_item('gallery.json', $id, $mutator);
}

/**
 * Extracts a Streamable shortcode from a watch or embed URL (or null if not Streamable).
 */
function extract_streamable_code(string $rawUrl): ?string
{
    $url = trim($rawUrl);
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || !isset($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $host = strtolower((string)$parts['host']);
    if (str_starts_with($host, 'www.')) {
        $host = substr($host, 4);
    }
    if ($host !== 'streamable.com') {
        return null;
    }
    $path = (string)($parts['path'] ?? '');
    if (preg_match('#^/(?:e/)?([A-Za-z0-9_-]{4,16})$#', $path, $m)) {
        return $m[1];
    }
    return null;
}

function extract_youtube_id(string $rawUrl): ?string
{
    $url = trim($rawUrl);
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || !isset($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $host = strtolower((string)$parts['host']);
    if (str_starts_with($host, 'www.')) {
        $host = substr($host, 4);
    }
    $path = (string)($parts['path'] ?? '');

    if ($host === 'youtube.com' || $host === 'm.youtube.com') {
        $ytId = '';
        if ($path === '/watch') {
            $query = [];
            if (isset($parts['query'])) {
                parse_str((string)$parts['query'], $query);
            }
            $ytId = (string)($query['v'] ?? '');
        } elseif (preg_match('#^/(?:shorts|embed)/([A-Za-z0-9_-]{11})$#', $path, $m)) {
            $ytId = $m[1];
        }
        return preg_match('/^[A-Za-z0-9_-]{11}$/', $ytId) ? $ytId : null;
    }

    if ($host === 'youtube-nocookie.com' && preg_match('#^/embed/([A-Za-z0-9_-]{11})$#', $path, $m)) {
        return $m[1];
    }

    if ($host === 'youtu.be' && preg_match('#^/([A-Za-z0-9_-]{11})$#', $path, $m)) {
        return $m[1];
    }

    return null;
}

function extract_vimeo_id(string $rawUrl): ?string
{
    $url = trim($rawUrl);
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || !isset($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $host = strtolower((string)$parts['host']);
    if (str_starts_with($host, 'www.')) {
        $host = substr($host, 4);
    }
    $path = (string)($parts['path'] ?? '');

    if ($host === 'vimeo.com' && preg_match('#^/(\d+)$#', $path, $m)) {
        return $m[1];
    }
    if ($host === 'player.vimeo.com' && preg_match('#^/video/(\d+)$#', $path, $m)) {
        return $m[1];
    }
    return null;
}

function fetch_json_url_short(string $url): ?array
{
    $raw = false;
    if (function_exists('curl_init')) {
        $ch = @curl_init($url);
        if ($ch !== false) {
            @curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS => 2,
                CURLOPT_CONNECTTIMEOUT_MS => 1500,
                CURLOPT_TIMEOUT_MS => 2500,
                CURLOPT_HTTPHEADER => ['Accept: application/json', 'User-Agent: ArtlineMedya/1.0'],
            ]);
            $res = @curl_exec($ch);
            $code = (int)@curl_getinfo($ch, CURLINFO_HTTP_CODE);
            @curl_close($ch);
            if ($code >= 200 && $code < 300 && is_string($res)) {
                $raw = $res;
            }
        }
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'header' => "Accept: application/json\r\nUser-Agent: ArtlineMedya/1.0\r\n",
                'timeout' => 2.5,
                'ignore_errors' => false,
            ],
        ]);
        $raw = @file_get_contents($url, false, $ctx);
    }

    if (!is_string($raw) || trim($raw) === '') {
        return null;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function normalize_thumbnail_url(string $candidate): ?string
{
    $url = trim($candidate);
    if ($url === '') {
        return null;
    }
    if (str_starts_with($url, '//')) {
        $url = 'https:' . $url;
    }
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || empty($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    return $url;
}

/**
 * Resolves a thumbnail URL for an allowlisted video record without SSRF
 * (only deterministic YouTube URLs or hardcoded oEmbed endpoints using
 * strictly validated IDs are queried).
 */
function resolve_video_thumbnail_url(array $record, bool $allowNetwork = true): ?string
{
    $ytId = trim((string)($record['youtubeVideoId'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9_-]{11}$/', $ytId)) {
        $ytId = extract_youtube_id((string)($record['embedUrl'] ?? ''))
            ?? extract_youtube_id((string)($record['linkUrl'] ?? ''))
            ?? '';
    }
    if ($ytId !== '') {
        return 'https://i.ytimg.com/vi/' . $ytId . '/hqdefault.jpg';
    }

    if (!$allowNetwork) {
        return null;
    }

    $streamableCode = extract_streamable_code((string)($record['embedUrl'] ?? ''))
        ?? extract_streamable_code((string)($record['linkUrl'] ?? ''));
    if ($streamableCode !== null) {
        $oembed = fetch_json_url_short(
            'https://api.streamable.com/oembed.json?url=' . rawurlencode('https://streamable.com/' . $streamableCode)
        );
        if (is_array($oembed) && !empty($oembed['thumbnail_url'])) {
            $thumb = normalize_thumbnail_url((string)$oembed['thumbnail_url']);
            if ($thumb !== null) {
                return $thumb;
            }
        }
        $videoMeta = fetch_json_url_short('https://api.streamable.com/videos/' . rawurlencode($streamableCode));
        if (is_array($videoMeta) && !empty($videoMeta['thumbnail_url'])) {
            return normalize_thumbnail_url((string)$videoMeta['thumbnail_url']);
        }
        return null;
    }

    $vimeoId = extract_vimeo_id((string)($record['embedUrl'] ?? ''))
        ?? extract_vimeo_id((string)($record['linkUrl'] ?? ''));
    if ($vimeoId !== null) {
        $oembed = fetch_json_url_short(
            'https://vimeo.com/api/oembed.json?url=' . rawurlencode('https://vimeo.com/' . $vimeoId)
        );
        if (is_array($oembed) && !empty($oembed['thumbnail_url'])) {
            return normalize_thumbnail_url((string)$oembed['thumbnail_url']);
        }
    }

    return null;
}

/**
 * Lazily backfills missing thumbnailUrl entries for existing video records
 * (YouTube deterministic URLs instantaneously; up to $limit oEmbed lookups
 * per request, persisted atomically per item).
 */
function backfill_video_thumbnails(string $storeFilename, int $limit = 4): array
{
    $items = array_values(array_filter(videos_read_store($storeFilename), 'is_array'));
    $oembedFetches = 0;

    foreach ($items as &$item) {
        $id = (string)($item['id'] ?? '');
        if ($id === '' || !empty($item['thumbnailUrl'])) {
            continue;
        }
        // Deterministic YouTube thumbnail needs no network call.
        $ytThumb = resolve_video_thumbnail_url($item, false);
        if ($ytThumb !== null) {
            $item['thumbnailUrl'] = $ytThumb;
            videos_mutate_store_item($storeFilename, $id, static function (array $fresh) use ($ytThumb): array {
                if (empty($fresh['thumbnailUrl'])) {
                    $fresh['thumbnailUrl'] = $ytThumb;
                }
                return $fresh;
            });
            continue;
        }

        if (!empty($item['thumbnailCheckedAt']) || $oembedFetches >= $limit) {
            continue;
        }
        $oembedFetches++;
        $resolved = resolve_video_thumbnail_url($item, true);
        $checkedAt = gmdate('c');
        if ($resolved !== null) {
            $item['thumbnailUrl'] = $resolved;
        } else {
            $item['thumbnailCheckedAt'] = $checkedAt;
        }
        videos_mutate_store_item(
            $storeFilename,
            $id,
            static function (array $fresh) use ($resolved, $checkedAt): array {
                if (empty($fresh['thumbnailUrl'])) {
                    if ($resolved !== null) {
                        $fresh['thumbnailUrl'] = $resolved;
                    } else {
                        $fresh['thumbnailCheckedAt'] = $checkedAt;
                    }
                }
                return $fresh;
            }
        );
    }
    unset($item);

    return $items;
}

/**
 * Fires an HMAC-signed webhook to the external Python mirror worker with a short
 * timeout so admin actions stay responsive. Missed deliveries are recovered by cron.
 */
function notify_mirror_worker(?array $config, array $record, string $event = 'video.approved'): void
{
    if ($config === null) {
        return;
    }
    $workerUrl = trim((string)($config['mirror_worker_url'] ?? ''));
    $secret = trim((string)($config['mirror_shared_secret'] ?? ''));
    if ($workerUrl === '' || $secret === '') {
        return;
    }
    $scheme = strtolower((string)parse_url($workerUrl, PHP_URL_SCHEME));
    if ($scheme !== 'http' && $scheme !== 'https') {
        return;
    }

    $body = json_encode([
        'event' => $event,
        'video' => $record,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($body === false) {
        return;
    }

    $timestamp = (string)time();
    $signature = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . $body, $secret);
    $headers = [
        'Content-Type: application/json',
        'X-Mirror-Timestamp: ' . $timestamp,
        'X-Mirror-Signature: ' . $signature,
    ];

    if (function_exists('curl_init')) {
        $ch = @curl_init($workerUrl);
        if ($ch !== false) {
            @curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT_MS => 1500,
                CURLOPT_TIMEOUT_MS => 2000,
            ]);
            @curl_exec($ch);
            @curl_close($ch);
            return;
        }
    }

    $ctx = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => implode("\r\n", $headers),
            'content' => $body,
            'timeout' => 2.0,
            'ignore_errors' => true,
        ],
    ]);
    @file_get_contents($workerUrl, false, $ctx);
}

/**
 * Verifies the shared bearer secret for worker -> website machine API calls.
 */
function verify_mirror_bearer(?array $config): void
{
    if ($config === null) {
        json_response(['error' => 'Yönetici yapılandırması (api/config.php) tamamlanmamış.'], 503);
    }
    $secret = trim((string)($config['mirror_shared_secret'] ?? ''));
    if (strlen($secret) < 16) {
        json_response(['error' => 'Mirror worker gizli anahtarı (mirror_shared_secret) yapılandırılmamış.'], 503);
    }

    $authHeader = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($authHeader === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strcasecmp((string)$name, 'Authorization') === 0) {
                $authHeader = (string)$value;
                break;
            }
        }
    }

    $token = '';
    if (preg_match('/^Bearer\s+(.+)$/i', trim($authHeader), $m)) {
        $token = trim($m[1]);
    } elseif (!empty($_SERVER['HTTP_X_MIRROR_SECRET'])) {
        $token = trim((string)$_SERVER['HTTP_X_MIRROR_SECRET']);
    }

    if ($token === '' || !hash_equals($secret, $token)) {
        json_response(['error' => 'Yetkisiz mirror isteği.'], 401);
    }
}

/**
 * Video link validation + normalization (#36, D5/D6 — revision 1: links
 * only, no video files on the server). Returns the normalized record
 * fragment (sourceType, linkUrl, embedUrl) or null when the URL is neither
 * a direct video URL nor an allowlisted platform embed. The server never
 * fetches the linked URL — validation is string-shape only, so there is no
 * SSRF surface.
 *
 * Direct: .mp4/.webm/.ogg suffix → sourceType 'direct', URL stored as-is.
 * Embeds (normalized to privacy-friendly embed URLs):
 *   YouTube watch?v= / youtu.be/ / shorts/ → youtube-nocookie.com/embed/<id>
 *   Vimeo vimeo.com/<numeric-id>           → player.vimeo.com/video/<id>
 *   Streamable streamable.com/<id>         → streamable.com/e/<id>
 */
function parse_video_link(string $rawUrl): ?array
{
    $url = trim($rawUrl);
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host']) || !isset($parts['scheme'])) {
        return null;
    }
    $scheme = strtolower((string)$parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return null;
    }
    $host = strtolower((string)$parts['host']);
    if (str_starts_with($host, 'www.')) {
        $host = substr($host, 4);
    }
    $path = (string)($parts['path'] ?? '');

    // Direct video URL: stored as-is, no embed normalization.
    $ext = strtolower((string)pathinfo($path, PATHINFO_EXTENSION));
    if (in_array($ext, ['mp4', 'webm', 'ogg'], true)) {
        return ['sourceType' => 'direct', 'linkUrl' => $url, 'embedUrl' => null];
    }

    $query = [];
    if (isset($parts['query'])) {
        parse_str((string)$parts['query'], $query);
    }

    // YouTube: watch?v=<id> and shorts/<id> → nocookie embed.
    if ($host === 'youtube.com' || $host === 'm.youtube.com') {
        $ytId = '';
        if ($path === '/watch') {
            $ytId = (string)($query['v'] ?? '');
        } elseif (preg_match('#^/shorts/([A-Za-z0-9_-]{11})$#', $path, $m)) {
            $ytId = $m[1];
        }
        if (!preg_match('/^[A-Za-z0-9_-]{11}$/', $ytId)) {
            return null;
        }
        return [
            'sourceType' => 'embed',
            'linkUrl' => $url,
            'embedUrl' => 'https://www.youtube-nocookie.com/embed/' . $ytId,
        ];
    }

    // YouTube short link: youtu.be/<id>.
    if ($host === 'youtu.be' && preg_match('#^/([A-Za-z0-9_-]{11})$#', $path, $m)) {
        return [
            'sourceType' => 'embed',
            'linkUrl' => $url,
            'embedUrl' => 'https://www.youtube-nocookie.com/embed/' . $m[1],
        ];
    }

    // Vimeo: vimeo.com/<numeric-id>.
    if ($host === 'vimeo.com' && preg_match('#^/(\d+)$#', $path, $m)) {
        return [
            'sourceType' => 'embed',
            'linkUrl' => $url,
            'embedUrl' => 'https://player.vimeo.com/video/' . $m[1],
        ];
    }

    // Streamable: streamable.com/<id>.
    if ($host === 'streamable.com' && preg_match('#^/([A-Za-z0-9_-]{4,16})$#', $path, $m)) {
        return [
            'sourceType' => 'embed',
            'linkUrl' => $url,
            // Streamable's iframe embed path is /e/<id> (support docs);
            // /embed/<id> 404s — the lightbox iframe would show a dead page.
            'embedUrl' => 'https://streamable.com/e/' . $m[1],
        ];
    }

    return null;
}

function check_rate_limit(string $bucket, int $maxAttempts, int $windowSeconds): bool
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $key = $bucket . ':' . hash('sha256', $ip);
    $now = time();

    $limits = read_json_store('ratelimit.json');
    $otherCutoff = max($windowSeconds, 86400);
    $cleaned = [];
    foreach ($limits as $entryKey => $timestamps) {
        if (!is_array($timestamps)) {
            continue;
        }
        // Only prune the active key against its own window so shorter windows (e.g. 60s)
        // don't evict timestamps from longer-lived buckets (e.g. admin_login at 900s).
        $ttl = ($entryKey === $key) ? $windowSeconds : $otherCutoff;
        $recent = array_values(array_filter(
            $timestamps,
            static fn($ts): bool => is_int($ts) && ($now - $ts) < $ttl
        ));
        if ($recent !== []) {
            $cleaned[$entryKey] = $recent;
        }
    }

    $current = $cleaned[$key] ?? [];
    if (count($current) >= $maxAttempts) {
        write_json_store('ratelimit.json', $cleaned);
        return false;
    }

    $current[] = $now;
    $cleaned[$key] = $current;
    write_json_store('ratelimit.json', $cleaned);
    return true;
}

function normalize_text_field(string $value, int $maxLength): string
{
    $collapsed = trim((string)preg_replace('/\s+/u', ' ', $value));
    if (function_exists('mb_substr')) {
        return mb_substr($collapsed, 0, $maxLength, 'UTF-8');
    }
    return substr($collapsed, 0, $maxLength);
}

function normalize_multiline_text_field(string $value, int $maxLength): string
{
    $normalized = str_replace(["\r\n", "\r"], "\n", $value);
    $lines = explode("\n", $normalized);
    $cleaned = [];
    foreach ($lines as $line) {
        $trimmed = trim((string)preg_replace('/[^\S\n]+/u', ' ', $line));
        if ($trimmed !== '') {
            $cleaned[] = $trimmed;
        }
    }
    $joined = implode("\n", $cleaned);
    if (function_exists('mb_substr')) {
        return mb_substr($joined, 0, $maxLength, 'UTF-8');
    }
    return substr($joined, 0, $maxLength);
}

function normalize_http_url(string $raw, int $maxLength = 300): string
{
    $trimmed = trim($raw);
    if ($trimmed === '') {
        return '';
    }
    if (strlen($trimmed) > $maxLength) {
        return '';
    }
    $parts = @parse_url($trimmed);
    if (!is_array($parts)) {
        return '';
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    $host = (string)($parts['host'] ?? '');
    if (($scheme !== 'http' && $scheme !== 'https') || $host === '') {
        return '';
    }
    return $trimmed;
}

function sanitize_slug(string $input): string
{
    $ascii = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $input);
    if ($ascii === false || $ascii === '') {
        $ascii = $input;
    }
    $slug = strtolower((string)preg_replace('/[^a-zA-Z0-9]+/', '-', $ascii));
    $slug = trim($slug, '-');
    return $slug !== '' ? substr($slug, 0, 40) : 'fanart';
}

function parse_php_memory_limit_bytes(): int
{
    $raw = trim((string)ini_get('memory_limit'));
    if ($raw === '' || $raw === '-1') {
        return PHP_INT_MAX;
    }
    $unit = strtolower(substr($raw, -1));
    $value = (int)$raw;
    return match ($unit) {
        'g' => $value * 1024 * 1024 * 1024,
        'm' => $value * 1024 * 1024,
        'k' => $value * 1024,
        default => $value,
    };
}

function can_generate_thumbnails(): bool
{
    return class_exists('Imagick') || function_exists('imagecreatetruecolor');
}

function is_animated_gif(string $path): bool
{
    $fp = @fopen($path, 'rb');
    if ($fp === false) {
        return false;
    }
    $frames = 0;
    $tail = '';
    while (!feof($fp) && $frames < 2) {
        $chunk = fread($fp, 1024 * 100);
        if ($chunk === false || $chunk === '') {
            break;
        }
        $buffer = $tail . $chunk;
        $frames += substr_count($buffer, "\x00\x21\xF9\x04");
        $tail = substr($buffer, -3);
    }
    fclose($fp);
    return $frames > 1;
}

function compute_thumb_dimensions(int $width, int $height, int $maxEdge): array
{
    if ($width <= 0 || $height <= 0) {
        return [$maxEdge, $maxEdge];
    }
    if ($width <= $maxEdge && $height <= $maxEdge) {
        return [$width, $height];
    }
    if ($width >= $height) {
        return [$maxEdge, max(1, (int)round(($height / $width) * $maxEdge))];
    }
    return [max(1, (int)round(($width / $height) * $maxEdge)), $maxEdge];
}

function create_thumbnail_imagick(
    string $srcPath,
    string $destBasePath,
    int $maxEdge,
    int $quality = 82
): ?string {
    if (!class_exists('Imagick')) {
        return null;
    }

    try {
        $img = new Imagick();
        $img->readImage($srcPath . '[0]');
        if (method_exists($img, 'autoOrient')) {
            $img->autoOrient();
        }
        $img->stripImage();
        $w = $img->getImageWidth();
        $h = $img->getImageHeight();
        if ($w > $maxEdge || $h > $maxEdge) {
            $img->thumbnailImage($maxEdge, $maxEdge, true);
        }

        $webpPath = $destBasePath . '.webp';
        try {
            $img->setImageFormat('webp');
            $img->setImageCompressionQuality($quality);
            if ($img->writeImage($webpPath)) {
                $img->clear();
                $img->destroy();
                return basename($webpPath);
            }
        } catch (Throwable) {
            // Fall through to JPEG if WebP delegate is unavailable
        }

        $jpgPath = $destBasePath . '.jpg';
        $img->setImageBackgroundColor('black');
        $img->setImageAlphaChannel(Imagick::ALPHACHANNEL_REMOVE);
        $img->setImageFormat('jpeg');
        $img->setImageCompressionQuality($quality);
        if ($img->writeImage($jpgPath)) {
            $img->clear();
            $img->destroy();
            return basename($jpgPath);
        }

        $img->clear();
        $img->destroy();
    } catch (Throwable) {
        return null;
    }

    return null;
}

function apply_gd_exif_orientation(\GdImage $image, string $srcPath, string $mime): \GdImage
{
    if ($mime !== 'image/jpeg' || !function_exists('exif_read_data') || !function_exists('imagerotate')) {
        return $image;
    }
    $exif = @exif_read_data($srcPath);
    $orientation = is_array($exif) ? (int)($exif['Orientation'] ?? 1) : 1;
    $angle = match ($orientation) {
        3 => 180,
        6 => -90,
        8 => 90,
        default => 0,
    };
    if ($angle === 0) {
        return $image;
    }
    $rotated = @imagerotate($image, $angle, 0);
    if ($rotated instanceof \GdImage) {
        imagedestroy($image);
        return $rotated;
    }
    return $image;
}

function create_thumbnail_gd(
    string $srcPath,
    string $mime,
    int $width,
    int $height,
    string $destBasePath,
    int $maxEdge,
    int $quality = 82
): ?string {
    if (!function_exists('imagecreatetruecolor')) {
        return null;
    }

    // Guard against OOM on huge images under shared-hosting memory limits
    $limit = parse_php_memory_limit_bytes();
    if ($limit !== PHP_INT_MAX) {
        $estimatedBytes = $width * $height * 6;
        $available = max(0, $limit - memory_get_usage(true));
        if ($estimatedBytes > (int)($available * 0.75)) {
            return null;
        }
    }

    $src = match ($mime) {
        'image/jpeg' => function_exists('imagecreatefromjpeg') ? @imagecreatefromjpeg($srcPath) : false,
        'image/png' => function_exists('imagecreatefrompng') ? @imagecreatefrompng($srcPath) : false,
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($srcPath) : false,
        'image/gif' => function_exists('imagecreatefromgif') ? @imagecreatefromgif($srcPath) : false,
        default => false,
    };
    if (!$src instanceof \GdImage) {
        return null;
    }

    $src = apply_gd_exif_orientation($src, $srcPath, $mime);
    $srcW = imagesx($src);
    $srcH = imagesy($src);
    [$dstW, $dstH] = compute_thumb_dimensions($srcW, $srcH, $maxEdge);

    $dst = @imagecreatetruecolor($dstW, $dstH);
    if (!$dst instanceof \GdImage) {
        imagedestroy($src);
        return null;
    }

    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
    imagefilledrectangle($dst, 0, 0, $dstW, $dstH, $transparent);

    if (!@imagecopyresampled($dst, $src, 0, 0, 0, 0, $dstW, $dstH, $srcW, $srcH)) {
        imagedestroy($dst);
        imagedestroy($src);
        return null;
    }
    imagedestroy($src);

    if (function_exists('imagewebp')) {
        if (function_exists('imagepalettetotruecolor')) {
            @imagepalettetotruecolor($dst);
        }
        $webpPath = $destBasePath . '.webp';
        if (@imagewebp($dst, $webpPath, $quality)) {
            imagedestroy($dst);
            return basename($webpPath);
        }
    }

    if (function_exists('imagejpeg')) {
        $jpgPath = $destBasePath . '.jpg';
        if (@imagejpeg($dst, $jpgPath, $quality)) {
            imagedestroy($dst);
            return basename($jpgPath);
        }
    }

    imagedestroy($dst);
    return null;
}

function generate_fanart_thumbnail(
    string $srcPath,
    string $thumbDir,
    string $sourceFilename,
    int $maxEdge = FANART_THUMB_MAX_EDGE,
    int $quality = 82
): ?string {
    if (!is_file($srcPath) || !can_generate_thumbnails()) {
        return null;
    }
    if (!is_dir($thumbDir)) {
        @mkdir($thumbDir, 0755, true);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file($srcPath);
    if (!isset(FANART_ALLOWED_MIMES[$mime])) {
        return null;
    }
    if ($mime === 'image/gif' && is_animated_gif($srcPath)) {
        return null;
    }

    $dims = @getimagesize($srcPath);
    if (!is_array($dims) || $dims[0] < 1 || $dims[1] < 1) {
        return null;
    }

    $stem = pathinfo($sourceFilename, PATHINFO_FILENAME);
    if ($stem === '') {
        return null;
    }
    $destBasePath = $thumbDir . '/' . $stem;

    $thumb = create_thumbnail_imagick($srcPath, $destBasePath, $maxEdge, $quality);
    if ($thumb !== null) {
        return $thumb;
    }

    return create_thumbnail_gd($srcPath, $mime, (int)$dims[0], (int)$dims[1], $destBasePath, $maxEdge, $quality);
}

/**
 * Optimizes a stored collector card image in-place (resize to maxEdge + WebP
 * re-encode with EXIF strip, keeping animated GIFs and already-compact WebPs
 * untouched). Returns null when image processing is unavailable, ['skipped' => true]
 * for animated GIFs, or metadata for the resulting file on disk.
 */
function optimize_card_image_in_place(
    string $dir,
    string $filename,
    int $maxEdge = CARDS_DISPLAY_MAX_EDGE,
    int $quality = CARDS_DISPLAY_QUALITY
): ?array {
    $safeName = basename($filename);
    if ($safeName === '') {
        return null;
    }
    $fullPath = $dir . '/' . $safeName;
    if (!is_file($fullPath) || !can_generate_thumbnails()) {
        return null;
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file($fullPath);
    if (!isset(FANART_ALLOWED_MIMES[$mime])) {
        return null;
    }
    if ($mime === 'image/gif' && is_animated_gif($fullPath)) {
        return ['skipped' => true];
    }

    $dims = @getimagesize($fullPath);
    if (!is_array($dims) || $dims[0] < 1 || $dims[1] < 1) {
        return null;
    }
    $origW = (int)$dims[0];
    $origH = (int)$dims[1];
    $origSize = (int)(@filesize($fullPath) ?: 0);

    // Already a compact WebP within the showcase dimension cap — avoid re-encoding loss.
    if ($mime === 'image/webp' && $origW <= $maxEdge && $origH <= $maxEdge && $origSize > 0 && $origSize <= 450 * 1024) {
        return [
            'filename' => $safeName,
            'width' => $origW,
            'height' => $origH,
            'changed' => false,
        ];
    }

    $stem = pathinfo($safeName, PATHINFO_FILENAME);
    if ($stem === '') {
        return null;
    }

    $tmpPrefix = '.opt-' . $stem . '-' . bin2hex(random_bytes(3));
    $tmpBasePath = $dir . '/' . $tmpPrefix;
    $optGenerated = create_thumbnail_imagick($fullPath, $tmpBasePath, $maxEdge, $quality);
    if ($optGenerated === null) {
        $optGenerated = create_thumbnail_gd($fullPath, $mime, $origW, $origH, $tmpBasePath, $maxEdge, $quality);
    }
    if ($optGenerated === null) {
        return null;
    }

    $optPath = $dir . '/' . $optGenerated;
    if (!is_file($optPath)) {
        return null;
    }
    $optSize = (int)(@filesize($optPath) ?: 0);
    $needsResize = $origW > $maxEdge || $origH > $maxEdge;

    // Never replace a small original with a larger re-encode unless we downscaled oversized dimensions.
    if (!$needsResize && $origSize > 0 && $optSize >= $origSize) {
        @unlink($optPath);
        return [
            'filename' => $safeName,
            'width' => $origW,
            'height' => $origH,
            'changed' => false,
        ];
    }

    $optExt = strtolower((string)pathinfo($optGenerated, PATHINFO_EXTENSION));
    $targetFilename = $stem . '.' . $optExt;
    $targetPath = $dir . '/' . $targetFilename;

    if (!@rename($optPath, $targetPath)) {
        @unlink($optPath);
        return null;
    }
    if ($targetFilename !== $safeName && is_file($fullPath)) {
        @unlink($fullPath);
    }

    $newDims = @getimagesize($targetPath);
    return [
        'filename' => $targetFilename,
        'width' => is_array($newDims) ? (int)$newDims[0] : $origW,
        'height' => is_array($newDims) ? (int)$newDims[1] : $origH,
        'changed' => true,
    ];
}

function validate_image_upload_candidate(array $file, int $maxBytes): array
{
    $error = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error !== UPLOAD_ERR_OK) {
        $message = match ($error) {
            UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Dosya boyutu sunucu sınırını aşıyor.',
            UPLOAD_ERR_NO_FILE => 'Lütfen bir görsel dosyası seçin.',
            default => 'Dosya yüklenirken bir hata oluştu.',
        };
        json_response(['error' => $message], 400);
    }

    $size = (int)($file['size'] ?? 0);
    if ($size <= 0 || $size > $maxBytes) {
        $maxMb = (int)round($maxBytes / (1024 * 1024));
        json_response(['error' => "Görsel boyutu en fazla {$maxMb} MB olabilir."], 400);
    }

    $tmpPath = (string)($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        json_response(['error' => 'Geçersiz yükleme dosyası.'], 400);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file($tmpPath);
    if (!isset(FANART_ALLOWED_MIMES[$mime])) {
        json_response(['error' => 'Yalnızca JPG, PNG, WEBP veya GIF görselleri desteklenir.'], 400);
    }

    $imageInfo = @getimagesize($tmpPath);
    if ($imageInfo === false || $imageInfo[0] < 16 || $imageInfo[1] < 16) {
        json_response(['error' => 'Geçerli bir görsel dosyası okunamadı.'], 400);
    }

    return [
        'tmpPath' => $tmpPath,
        'ext' => FANART_ALLOWED_MIMES[$mime],
        'width' => (int)$imageInfo[0],
        'height' => (int)$imageInfo[1],
    ];
}

function validate_and_store_image(
    array $file,
    string $destDir,
    string $title,
    int $maxBytes,
    ?string $thumbDir = null
): array
{
    $meta = validate_image_upload_candidate($file, $maxBytes);
    $filename = sprintf('%s-%d-%s.%s', sanitize_slug($title), time(), bin2hex(random_bytes(3)), $meta['ext']);
    $targetPath = $destDir . '/' . $filename;

    if (!@move_uploaded_file($meta['tmpPath'], $targetPath)) {
        json_response(['error' => 'Görsel klasöre kaydedilemedi (klasör yazma izinlerini kontrol edin).'], 500);
    }

    $thumbFilename = $thumbDir !== null
        ? generate_fanart_thumbnail($targetPath, $thumbDir, $filename)
        : null;

    return [
        'filename' => $filename,
        'thumbFilename' => $thumbFilename,
        'width' => $meta['width'],
        'height' => $meta['height'],
    ];
}

function title_from_filename(string $filename, string $fallback = 'Fanart'): string
{
    $stem = pathinfo($filename, PATHINFO_FILENAME);
    $readable = trim((string)preg_replace('/[-_]+/', ' ', $stem));
    return $readable !== '' ? ucwords($readable) : $fallback;
}

/**
 * Gallery sync shared by the image domains (fanart, screenshots): keeps the
 * domain's gallery.json synchronized with the files in its public dir —
 * prunes records whose file vanished, normalizes stored URLs against the
 * domain's public aliases, backfills missing thumbs (bounded), and adopts
 * image files dropped directly into the public dir. Per-domain inputs:
 *
 * - $publicDir / $thumbsDir — image and thumb storage dirs;
 * - $galleryJsonPath — the domain's gallery.json;
 * - $imageUrl / $thumbUrl — the domain's public URL builders (the same
 *   helpers its endpoints store, so sync and write never disagree);
 * - $titleFallback — adopted-file title fallback.
 *
 * Callers ensure the domain's dirs first (the fanart wrapper keeps the
 * original ensure_fanart_dirs-on-every-call behavior).
 */
function sync_domain_gallery(
    string $publicDir,
    string $thumbsDir,
    string $galleryJsonPath,
    callable $imageUrl,
    callable $thumbUrl,
    string $titleFallback
): array
{
    $dir = $publicDir;
    $items = read_json_file($galleryJsonPath);

    $validItems = [];
    $seenFilenames = [];
    $changed = false;
    $backfilled = 0;

    foreach ($items as $item) {
        if (!is_array($item) || empty($item['filename'])) {
            $changed = true;
            continue;
        }
        $safeName = basename((string)$item['filename']);
        $fullPath = $dir . '/' . $safeName;
        if (!is_file($fullPath) || isset($seenFilenames[$safeName])) {
            $changed = true;
            continue;
        }
        $item['filename'] = $safeName;
        $expectedUrl = $imageUrl($safeName);
        if (($item['url'] ?? '') !== $expectedUrl) {
            $item['url'] = $expectedUrl;
            $changed = true;
        }

        $thumbName = basename((string)($item['thumbFilename'] ?? ''));
        if ($thumbName !== '' && is_file($thumbsDir . '/' . $thumbName)) {
            $item['thumbFilename'] = $thumbName;
            $expectedThumbUrl = $thumbUrl($thumbName);
            if (($item['thumbUrl'] ?? '') !== $expectedThumbUrl) {
                $item['thumbUrl'] = $expectedThumbUrl;
                $changed = true;
            }
        } else {
            if (isset($item['thumbFilename']) || isset($item['thumbUrl'])) {
                unset($item['thumbFilename'], $item['thumbUrl']);
                $changed = true;
            }
            if (empty($item['thumbSkipped']) && $backfilled < FANART_THUMB_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $backfilled++;
                $generated = generate_fanart_thumbnail($fullPath, $thumbsDir, $safeName);
                if ($generated !== null) {
                    $item['thumbFilename'] = $generated;
                    $item['thumbUrl'] = $thumbUrl($generated);
                    $changed = true;
                } elseif (is_animated_gif($fullPath)) {
                    $item['thumbSkipped'] = true;
                    $changed = true;
                }
            }
        }

        $validItems[] = $item;
        $seenFilenames[$safeName] = true;
    }

    $allowedExts = array_values(FANART_ALLOWED_MIMES);
    $entries = @scandir($dir);
    if (is_array($entries)) {
        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..' || $entry === '.htaccess' || $entry === 'pending' || $entry === 'thumbs') {
                continue;
            }
            $fullPath = $dir . '/' . $entry;
            if (!is_file($fullPath) || isset($seenFilenames[$entry])) {
                continue;
            }
            $ext = strtolower((string)pathinfo($entry, PATHINFO_EXTENSION));
            if (!in_array($ext, $allowedExts, true)) {
                continue;
            }
            $dims = @getimagesize($fullPath);
            $mtime = @filemtime($fullPath) ?: time();
            $thumbName = null;
            if ($backfilled < FANART_THUMB_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $backfilled++;
                $thumbName = generate_fanart_thumbnail($fullPath, $thumbsDir, $entry);
            }
            $newItem = [
                'id' => 'dir-' . substr(hash('sha256', $entry), 0, 12),
                'filename' => $entry,
                'url' => $imageUrl($entry),
                'title' => title_from_filename($entry, $titleFallback),
                'artist' => 'Topluluk',
                'village' => 'genel',
                'description' => '',
                'width' => is_array($dims) ? (int)$dims[0] : null,
                'height' => is_array($dims) ? (int)$dims[1] : null,
                'createdAt' => gmdate('c', $mtime),
                'approvedAt' => gmdate('c', $mtime),
                'uploadedBy' => 'admin',
            ];
            if ($thumbName !== null) {
                $newItem['thumbFilename'] = $thumbName;
                $newItem['thumbUrl'] = $thumbUrl($thumbName);
            } elseif (is_animated_gif($fullPath)) {
                $newItem['thumbSkipped'] = true;
            }
            $validItems[] = $newItem;
            $changed = true;
        }
    }

    usort($validItems, static function (array $a, array $b): int {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });

    if ($changed) {
        write_json_file($galleryJsonPath, $validItems);
    }

    return $validItems;
}

/**
 * Keeps the fanart gallery.json synchronized with files placed directly into
 * uploads/fanart/ (fanart.php contract surface — unchanged by #33).
 */
function sync_gallery_folder(): array
{
    ensure_fanart_dirs();
    return sync_domain_gallery(
        fanart_public_dir(),
        fanart_thumbs_dir(),
        fanart_data_dir() . '/gallery.json',
        'fanart_public_image_url',
        'fanart_public_thumb_url',
        'Fanart'
    );
}

/**
 * Screenshots counterpart of sync_gallery_folder (#33): same invariants
 * against the screenshots store and its /screenshots-media/ aliases.
 */
function sync_screenshots_gallery(): array
{
    ensure_screenshots_dirs();
    return sync_domain_gallery(
        screenshots_public_dir(),
        screenshots_thumbs_dir(),
        screenshots_data_dir() . '/gallery.json',
        'screenshots_public_image_url',
        'screenshots_public_thumb_url',
        'Ekran Görüntüsü'
    );
}

/**
 * AI Görseller counterpart of sync_gallery_folder: same invariants
 * against the ai store and its /ai-media/ aliases.
 */
function sync_ai_gallery(): array
{
    ensure_ai_dirs();
    return sync_domain_gallery(
        ai_public_dir(),
        ai_thumbs_dir(),
        ai_data_dir() . '/gallery.json',
        'ai_public_image_url',
        'ai_public_thumb_url',
        'AI Görsel'
    );
}

/**
 * Synchronizes collector card gallery.json with uploads/cards/ while keeping
 * optional custom back-face files bound to their parent card record instead of
 * adopting them as standalone cards.
 */
function sync_cards_gallery(): array
{
    ensure_cards_dirs();
    $dir = cards_public_dir();
    $thumbsDir = cards_thumbs_dir();
    $galleryJsonPath = cards_data_dir() . '/gallery.json';
    $items = read_json_file($galleryJsonPath);

    $validItems = [];
    $seenFilenames = [];
    $changed = false;
    $backfilled = 0;
    $optimizedCount = 0;

    foreach ($items as $item) {
        if (!is_array($item) || empty($item['filename'])) {
            $changed = true;
            continue;
        }
        $safeName = basename((string)$item['filename']);
        $fullPath = $dir . '/' . $safeName;
        if (!is_file($fullPath) || isset($seenFilenames[$safeName])) {
            $changed = true;
            continue;
        }

        if (empty($item['fileHash'])) {
            $computedHash = resolve_item_file_hash($item, $dir);
            if ($computedHash !== '') {
                $item['fileHash'] = $computedHash;
                $changed = true;
            }
        }

        if (empty($item['optimizedAt']) && empty($item['optimizeSkipped']) && $optimizedCount < CARDS_OPTIMIZE_BACKFILL_LIMIT && can_generate_thumbnails()) {
            $opt = optimize_card_image_in_place($dir, $safeName);
            if (is_array($opt)) {
                if (!empty($opt['skipped'])) {
                    $item['optimizeSkipped'] = true;
                    $changed = true;
                } else {
                    $optimizedCount++;
                    $item['optimizedAt'] = gmdate('c');
                    $item['width'] = $opt['width'];
                    $item['height'] = $opt['height'];
                    if (!empty($opt['changed'])) {
                        $safeName = $opt['filename'];
                        $fullPath = $dir . '/' . $safeName;
                        $item['filename'] = $safeName;
                        $oldThumb = basename((string)($item['thumbFilename'] ?? ''));
                        if ($oldThumb !== '' && is_file($thumbsDir . '/' . $oldThumb)) {
                            @unlink($thumbsDir . '/' . $oldThumb);
                        }
                        unset($item['thumbFilename'], $item['thumbUrl']);
                    }
                    $changed = true;
                }
            }
        }

        $item['filename'] = $safeName;
        $expectedUrl = cards_public_image_url($safeName);
        if (($item['url'] ?? '') !== $expectedUrl) {
            $item['url'] = $expectedUrl;
            $changed = true;
        }

        $thumbName = basename((string)($item['thumbFilename'] ?? ''));
        if ($thumbName !== '' && is_file($thumbsDir . '/' . $thumbName)) {
            $item['thumbFilename'] = $thumbName;
            $expectedThumbUrl = cards_public_thumb_url($thumbName);
            if (($item['thumbUrl'] ?? '') !== $expectedThumbUrl) {
                $item['thumbUrl'] = $expectedThumbUrl;
                $changed = true;
            }
        } else {
            if (isset($item['thumbFilename']) || isset($item['thumbUrl'])) {
                unset($item['thumbFilename'], $item['thumbUrl']);
                $changed = true;
            }
            if (empty($item['thumbSkipped']) && $backfilled < FANART_THUMB_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $backfilled++;
                $generated = generate_fanart_thumbnail($fullPath, $thumbsDir, $safeName);
                if ($generated !== null) {
                    $item['thumbFilename'] = $generated;
                    $item['thumbUrl'] = cards_public_thumb_url($generated);
                    $changed = true;
                } elseif (is_animated_gif($fullPath)) {
                    $item['thumbSkipped'] = true;
                    $changed = true;
                }
            }
        }

        $backName = basename((string)($item['backFilename'] ?? ''));
        if ($backName !== '' && is_file($dir . '/' . $backName)) {
            if (empty($item['backOptimizedAt']) && empty($item['backOptimizeSkipped']) && $optimizedCount < CARDS_OPTIMIZE_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $backOpt = optimize_card_image_in_place($dir, $backName);
                if (is_array($backOpt)) {
                    if (!empty($backOpt['skipped'])) {
                        $item['backOptimizeSkipped'] = true;
                        $changed = true;
                    } else {
                        $optimizedCount++;
                        $item['backOptimizedAt'] = gmdate('c');
                        if (!empty($backOpt['changed'])) {
                            $backName = $backOpt['filename'];
                            $item['backFilename'] = $backName;
                            $oldBackThumb = basename((string)($item['backThumbFilename'] ?? ''));
                            if ($oldBackThumb !== '' && is_file($thumbsDir . '/' . $oldBackThumb)) {
                                @unlink($thumbsDir . '/' . $oldBackThumb);
                            }
                            unset($item['backThumbFilename'], $item['backThumbUrl']);
                        }
                        $changed = true;
                    }
                }
            }

            $item['backFilename'] = $backName;
            $seenFilenames[$backName] = true;
            $expectedBackUrl = cards_public_image_url($backName);
            if (($item['backUrl'] ?? '') !== $expectedBackUrl) {
                $item['backUrl'] = $expectedBackUrl;
                $changed = true;
            }
            $backThumbName = basename((string)($item['backThumbFilename'] ?? ''));
            if ($backThumbName !== '' && is_file($thumbsDir . '/' . $backThumbName)) {
                $item['backThumbFilename'] = $backThumbName;
                $expectedBackThumbUrl = cards_public_thumb_url($backThumbName);
                if (($item['backThumbUrl'] ?? '') !== $expectedBackThumbUrl) {
                    $item['backThumbUrl'] = $expectedBackThumbUrl;
                    $changed = true;
                }
            } else {
                if (isset($item['backThumbFilename']) || isset($item['backThumbUrl'])) {
                    unset($item['backThumbFilename'], $item['backThumbUrl']);
                    $changed = true;
                }
                if ($backfilled < FANART_THUMB_BACKFILL_LIMIT && can_generate_thumbnails()) {
                    $backfilled++;
                    $generatedBackThumb = generate_fanart_thumbnail($dir . '/' . $backName, $thumbsDir, $backName);
                    if ($generatedBackThumb !== null) {
                        $item['backThumbFilename'] = $generatedBackThumb;
                        $item['backThumbUrl'] = cards_public_thumb_url($generatedBackThumb);
                        $changed = true;
                    }
                }
            }
        } elseif (isset($item['backFilename']) || isset($item['backUrl']) || isset($item['backThumbFilename']) || isset($item['backThumbUrl'])) {
            unset($item['backFilename'], $item['backUrl'], $item['backThumbFilename'], $item['backThumbUrl']);
            $changed = true;
        }

        $validItems[] = $item;
        $seenFilenames[$safeName] = true;
    }

    $allowedExts = array_values(FANART_ALLOWED_MIMES);
    $entries = @scandir($dir);
    if (is_array($entries)) {
        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..' || str_starts_with($entry, '.') || $entry === 'pending' || $entry === 'thumbs') {
                continue;
            }
            $fullPath = $dir . '/' . $entry;
            if (!is_file($fullPath) || isset($seenFilenames[$entry])) {
                continue;
            }
            $ext = strtolower((string)pathinfo($entry, PATHINFO_EXTENSION));
            if (!in_array($ext, $allowedExts, true)) {
                continue;
            }
            $fileHash = @hash_file('sha256', $fullPath) ?: '';
            $mtime = @filemtime($fullPath) ?: time();
            $adoptedName = $entry;
            $adoptedPath = $fullPath;
            $optimizedAt = null;
            $optimizeSkipped = false;
            if ($optimizedCount < CARDS_OPTIMIZE_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $opt = optimize_card_image_in_place($dir, $adoptedName);
                if (is_array($opt)) {
                    if (!empty($opt['skipped'])) {
                        $optimizeSkipped = true;
                    } else {
                        $optimizedCount++;
                        $optimizedAt = gmdate('c');
                        $adoptedName = $opt['filename'];
                        $adoptedPath = $dir . '/' . $adoptedName;
                    }
                }
            }
            $dims = @getimagesize($adoptedPath);
            $thumbName = null;
            if ($backfilled < FANART_THUMB_BACKFILL_LIMIT && can_generate_thumbnails()) {
                $backfilled++;
                $thumbName = generate_fanart_thumbnail($adoptedPath, $thumbsDir, $adoptedName);
            }
            $newItem = [
                'id' => 'dir-' . substr(hash('sha256', $entry), 0, 12),
                'filename' => $adoptedName,
                'url' => cards_public_image_url($adoptedName),
                'title' => title_from_filename($entry, 'Kart'),
                'artist' => 'Topluluk',
                'village' => 'genel',
                'description' => '',
                'width' => is_array($dims) ? (int)$dims[0] : null,
                'height' => is_array($dims) ? (int)$dims[1] : null,
                'createdAt' => gmdate('c', $mtime),
                'approvedAt' => gmdate('c', $mtime),
                'uploadedBy' => 'admin',
            ];
            if ($fileHash !== '') {
                $newItem['fileHash'] = $fileHash;
            }
            if ($optimizedAt !== null) {
                $newItem['optimizedAt'] = $optimizedAt;
            } elseif ($optimizeSkipped) {
                $newItem['optimizeSkipped'] = true;
            }
            if ($thumbName !== null) {
                $newItem['thumbFilename'] = $thumbName;
                $newItem['thumbUrl'] = cards_public_thumb_url($thumbName);
            } elseif (is_animated_gif($adoptedPath)) {
                $newItem['thumbSkipped'] = true;
            }
            $validItems[] = $newItem;
            $seenFilenames[$adoptedName] = true;
            $changed = true;
        }
    }

    usort($validItems, static function (array $a, array $b): int {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });

    if ($changed) {
        write_json_file($galleryJsonPath, $validItems);
    }

    return $validItems;
}

function compute_uploaded_file_hash(array $file): string
{
    $tmpPath = (string)($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        return '';
    }
    $hash = @hash_file('sha256', $tmpPath);
    return is_string($hash) ? $hash : '';
}

function resolve_item_file_hash(array $item, string $dir): string
{
    $stored = (string)($item['fileHash'] ?? '');
    if ($stored !== '') {
        return $stored;
    }
    $safeName = basename((string)($item['filename'] ?? ''));
    if ($safeName === '') {
        return '';
    }
    $path = $dir . '/' . $safeName;
    if (!is_file($path)) {
        return '';
    }
    $hash = @hash_file('sha256', $path);
    return is_string($hash) ? $hash : '';
}

function has_duplicate_image_hash(
    array $gallery,
    array $pending,
    string $hash,
    string $publicDir,
    string $pendingDir
): bool {
    if ($hash === '') {
        return false;
    }
    foreach ($gallery as $item) {
        if (is_array($item) && resolve_item_file_hash($item, $publicDir) === $hash) {
            return true;
        }
    }
    foreach ($pending as $item) {
        if (is_array($item) && resolve_item_file_hash($item, $pendingDir) === $hash) {
            return true;
        }
    }
    return false;
}

function video_identity_key(string $rawUrl): string
{
    $yt = extract_youtube_id($rawUrl);
    if ($yt !== null) {
        return 'yt:' . $yt;
    }
    $st = extract_streamable_code($rawUrl);
    if ($st !== null) {
        return 'st:' . strtolower($st);
    }
    $vm = extract_vimeo_id($rawUrl);
    if ($vm !== null) {
        return 'vm:' . $vm;
    }
    return 'url:' . strtolower(trim($rawUrl));
}

function has_duplicate_video_record(array $gallery, array $pending, array $parsedLink): bool
{
    $targetKey = video_identity_key((string)($parsedLink['linkUrl'] ?? ''));
    foreach (array_merge($gallery, $pending) as $item) {
        if (!is_array($item)) {
            continue;
        }
        $linkUrl = (string)($item['linkUrl'] ?? '');
        if ($linkUrl !== '' && video_identity_key($linkUrl) === $targetKey) {
            return true;
        }
        $origUrl = (string)($item['originalLinkUrl'] ?? '');
        if ($origUrl !== '' && video_identity_key($origUrl) === $targetKey) {
            return true;
        }
    }
    return false;
}

function has_duplicate_clip_record(array $gallery, array $pending, string $clipId): bool
{
    $needle = strtolower(trim($clipId));
    if ($needle === '') {
        return false;
    }
    foreach (array_merge($gallery, $pending) as $item) {
        if (!is_array($item)) {
            continue;
        }
        if (strtolower((string)($item['clipId'] ?? '')) === $needle) {
            return true;
        }
    }
    return false;
}

function detect_ai_text_markers(string $keyword, string $text): ?string
{
    $kw = strtolower(trim($keyword));
    $lower = strtolower($text);

    if (
        str_contains($lower, 'trainedalgorithmicmedia') ||
        str_contains($lower, 'compositewithtrainedalgorithmicmedia')
    ) {
        if (str_contains($lower, 'openai') || str_contains($lower, 'dall-e') || str_contains($lower, 'chatgpt')) {
            return 'OpenAI / IPTC';
        }
        if (str_contains($lower, 'google') || str_contains($lower, 'imagen') || str_contains($lower, 'gemini')) {
            return 'Google / IPTC';
        }
        if (str_contains($lower, 'firefly') || str_contains($lower, 'adobe')) {
            return 'Adobe Firefly';
        }
        return 'IPTC / C2PA';
    }

    if ($kw === 'parameters' && str_contains($text, 'Steps:') && (str_contains($text, 'Sampler:') || str_contains($text, 'CFG scale:') || str_contains($text, 'Negative prompt:'))) {
        return 'Stable Diffusion';
    }

    if (($kw === 'prompt' || $kw === 'workflow') && str_contains($text, '"class_type"') && str_contains($text, '"inputs"')) {
        return 'ComfyUI';
    }

    if (str_contains($lower, 'novelai') && ($kw === 'software' || $kw === 'source' || str_contains($lower, '"sampler"') || str_contains($lower, '"steps"'))) {
        return 'NovelAI';
    }

    if (str_contains($lower, 'midjourney') || (str_contains($text, 'Job ID:') && (str_contains($text, '--v ') || str_contains($text, '--ar ')))) {
        return 'Midjourney';
    }

    foreach ([
        'automatic1111' => 'Automatic1111',
        'comfyui' => 'ComfyUI',
        'invokeai' => 'InvokeAI',
        'fooocus' => 'Fooocus',
        'swarmui' => 'SwarmUI',
        'adobe firefly' => 'Adobe Firefly',
    ] as $needle => $label) {
        if (str_contains($lower, $needle)) {
            return $label;
        }
    }

    if (str_contains($lower, 'c2pa') && (str_contains($lower, 'c2pa.created') || str_contains($lower, 'openai') || str_contains($lower, 'dall-e') || str_contains($lower, 'imagen') || str_contains($lower, 'firefly'))) {
        return 'C2PA';
    }

    return null;
}

function detect_ai_png_chunks(string $path): ?string
{
    $fp = @fopen($path, 'rb');
    if ($fp === false) {
        return null;
    }

    try {
        $sig = fread($fp, 8);
        if ($sig !== "\x89PNG\r\n\x1a\n") {
            return null;
        }

        $chunksSeen = 0;
        while (!feof($fp) && $chunksSeen < 256) {
            $header = fread($fp, 8);
            if ($header === false || strlen($header) < 8) {
                break;
            }
            $chunksSeen++;
            $unpacked = unpack('Nlen', substr($header, 0, 4));
            $length = is_array($unpacked) ? (int)$unpacked['len'] : 0;
            $type = substr($header, 4, 4);

            if ($type === 'IEND') {
                break;
            }

            if ($type === 'tEXt' || $type === 'zTXt' || $type === 'iTXt') {
                $readLen = min($length, 512 * 1024);
                $data = $readLen > 0 ? fread($fp, $readLen) : '';
                if ($length > $readLen) {
                    fseek($fp, $length - $readLen, SEEK_CUR);
                }
                fseek($fp, 4, SEEK_CUR); // skip CRC

                if (is_string($data) && $data !== '') {
                    $nullPos = strpos($data, "\0");
                    if ($nullPos !== false) {
                        $keyword = substr($data, 0, $nullPos);
                        $rest = substr($data, $nullPos + 1);
                        $text = '';
                        if ($type === 'tEXt') {
                            $text = $rest;
                        } elseif ($type === 'zTXt' && strlen($rest) > 2) {
                            $inflated = @zlib_decode(substr($rest, 1));
                            $text = is_string($inflated) ? $inflated : '';
                        } elseif ($type === 'iTXt' && strlen($rest) >= 2) {
                            $compFlag = ord($rest[0]);
                            $afterFlags = substr($rest, 2);
                            $langEnd = strpos($afterFlags, "\0");
                            if ($langEnd !== false) {
                                $afterLang = substr($afterFlags, $langEnd + 1);
                                $transEnd = strpos($afterLang, "\0");
                                if ($transEnd !== false) {
                                    $payload = substr($afterLang, $transEnd + 1);
                                    if ($compFlag === 1) {
                                        $inflated = @zlib_decode($payload);
                                        $text = is_string($inflated) ? $inflated : '';
                                    } else {
                                        $text = $payload;
                                    }
                                }
                            }
                        }
                        if ($text !== '') {
                            $detected = detect_ai_text_markers($keyword, $text);
                            if ($detected !== null) {
                                return $detected;
                            }
                        }
                    }
                }
                continue;
            }

            if ($length > 0) {
                fseek($fp, $length + 4, SEEK_CUR);
            } else {
                fseek($fp, 4, SEEK_CUR);
            }
        }
    } finally {
        fclose($fp);
    }

    return null;
}

/**
 * Inspects raw uploaded image metadata (PNG tEXt/iTXt/zTXt chunks, JPEG EXIF,
 * XMP/IPTC DigitalSourceType, and C2PA markers) BEFORE resizing/re-encoding.
 */
function detect_ai_image_metadata(string $path): ?array
{
    if (!is_file($path)) {
        return null;
    }

    $pngHit = detect_ai_png_chunks($path);
    if ($pngHit !== null) {
        return ['source' => $pngHit];
    }

    if (function_exists('exif_read_data')) {
        $exif = @exif_read_data($path, 'IFD0,EXIF,COMMENT', true);
        if (is_array($exif)) {
            $candidates = [
                'Software' => (string)($exif['IFD0']['Software'] ?? $exif['Software'] ?? ''),
                'Description' => (string)($exif['IFD0']['ImageDescription'] ?? $exif['ImageDescription'] ?? ''),
                'Artist' => (string)($exif['IFD0']['Artist'] ?? ''),
                'UserComment' => (string)($exif['EXIF']['UserComment'] ?? $exif['COMPUTED']['UserComment'] ?? ''),
            ];
            foreach ($candidates as $kw => $val) {
                if ($val !== '') {
                    $hit = detect_ai_text_markers($kw, $val);
                    if ($hit !== null) {
                        return ['source' => $hit];
                    }
                }
            }
        }
    }

    $fp = @fopen($path, 'rb');
    if ($fp !== false) {
        $head = fread($fp, 512 * 1024);
        $size = (int)(@filesize($path) ?: 0);
        $tail = '';
        if ($size > 512 * 1024) {
            $tailOffset = max(512 * 1024, $size - 256 * 1024);
            fseek($fp, $tailOffset, SEEK_SET);
            $tail = (string)fread($fp, 256 * 1024);
        }
        fclose($fp);

        $chunk = (is_string($head) ? $head : '') . $tail;
        if ($chunk !== '') {
            $hit = detect_ai_text_markers('xmp', $chunk);
            if ($hit !== null) {
                return ['source' => $hit];
            }
        }
    }

    return null;
}

function parse_ai_flag(mixed $value): bool
{
    if (is_bool($value)) {
        return $value;
    }
    if (is_int($value)) {
        return $value === 1;
    }
    return in_array(strtolower(trim((string)$value)), ['1', 'true', 'yes', 'on'], true);
}

function apply_image_metadata_updates(array &$item, array $body): void
{
    if (isset($body['title'])) {
        $t = normalize_text_field((string)$body['title'], 80);
        if ($t !== '') {
            $item['title'] = $t;
        }
    }
    if (isset($body['artist'])) {
        $a = normalize_text_field((string)$body['artist'], 50);
        if ($a !== '') {
            $item['artist'] = $a;
        }
    }
    if (isset($body['village'])) {
        $v = strtolower(trim((string)$body['village']));
        if (in_array($v, FANART_ALLOWED_VILLAGES, true)) {
            $item['village'] = $v;
        }
    }
    if (isset($body['description'])) {
        $item['description'] = normalize_text_field((string)$body['description'], 300);
    }
    if (array_key_exists('creatorUrl', $body)) {
        $url = normalize_http_url((string)$body['creatorUrl']);
        if ($url !== '') {
            $item['creatorUrl'] = $url;
        } else {
            unset($item['creatorUrl']);
        }
    }
    if (array_key_exists('isAi', $body)) {
        if (parse_ai_flag($body['isAi'])) {
            $item['isAi'] = true;
        } else {
            unset($item['isAi']);
        }
    }
}

function apply_card_metadata_updates(array &$item, array $body): void
{
    apply_image_metadata_updates($item, $body);
    if (isset($body['description'])) {
        $item['description'] = normalize_multiline_text_field((string)$body['description'], 600);
    }
    $optionalFields = [
        'cardCode' => 24,
        'cardLevel' => 16,
        'cardSubtitle' => 60,
    ];
    foreach ($optionalFields as $field => $maxLen) {
        if (array_key_exists($field, $body)) {
            $val = normalize_text_field((string)$body[$field], $maxLen);
            if ($val !== '') {
                $item[$field] = $val;
            } else {
                unset($item[$field]);
            }
        }
    }
}

function apply_video_metadata_updates(array &$item, array $body, bool $allowSubmittedBy = false): void
{
    if (isset($body['title'])) {
        $t = normalize_text_field((string)$body['title'], 80);
        if ($t !== '') {
            $item['title'] = $t;
        }
    }
    if (isset($body['uploader'])) {
        $u = normalize_text_field((string)$body['uploader'], 50);
        if ($u !== '') {
            $item['uploader'] = $u;
        }
    }
    if (isset($body['village'])) {
        $v = strtolower(trim((string)$body['village']));
        if (in_array($v, FANART_ALLOWED_VILLAGES, true)) {
            $item['village'] = $v;
        }
    }
    if (isset($body['description'])) {
        $item['description'] = normalize_text_field((string)$body['description'], 300);
    }
    if (array_key_exists('creatorUrl', $body)) {
        $url = normalize_http_url((string)$body['creatorUrl']);
        if ($url !== '') {
            $item['creatorUrl'] = $url;
        } else {
            unset($item['creatorUrl']);
        }
    }
    if ($allowSubmittedBy && array_key_exists('submittedBy', $body)) {
        $sub = normalize_text_field((string)$body['submittedBy'], 50);
        if ($sub !== '') {
            $item['submittedBy'] = $sub;
        } else {
            unset($item['submittedBy']);
        }
    }
}

function normalize_bulk_ids(array $body): array
{
    $raw = $body['ids'] ?? [];
    if (!is_array($raw)) {
        return [];
    }
    $seen = [];
    foreach ($raw as $val) {
        $id = trim((string)$val);
        if ($id !== '') {
            $seen[$id] = true;
        }
    }
    return array_keys($seen);
}

function handle_image_bulk_moderation(
    string $action,
    array $ids,
    callable $readStore,
    callable $writeStore,
    callable $syncGallery,
    string $pendingDir,
    string $publicDir,
    string $pendingThumbsDir,
    string $publicThumbsDir,
    callable $publicUrlFn,
    callable $thumbUrlFn
): array {
    $pending = $readStore('pending.json');
    $idSet = array_flip($ids);
    $remainingPending = [];

    if ($action === 'bulk_reject') {
        $deleted = [];
        foreach ($pending as $item) {
            $itemId = is_array($item) ? (string)($item['id'] ?? '') : '';
            if ($itemId !== '' && isset($idSet[$itemId])) {
                foreach (['filename', 'backFilename'] as $fileKey) {
                    $safeName = basename((string)($item[$fileKey] ?? ''));
                    if ($safeName !== '' && is_file($pendingDir . '/' . $safeName)) {
                        @unlink($pendingDir . '/' . $safeName);
                    }
                }
                foreach (['thumbFilename', 'backThumbFilename'] as $thumbKey) {
                    $safeThumb = basename((string)($item[$thumbKey] ?? ''));
                    if ($safeThumb !== '' && is_file($pendingThumbsDir . '/' . $safeThumb)) {
                        @unlink($pendingThumbsDir . '/' . $safeThumb);
                    }
                }
                $deleted[] = $itemId;
            } else {
                $remainingPending[] = $item;
            }
        }
        $writeStore('pending.json', $remainingPending);
        return ['deleted' => $deleted];
    }

    $gallery = $syncGallery();
    $approved = [];
    $failed = [];
    foreach ($pending as $item) {
        $itemId = is_array($item) ? (string)($item['id'] ?? '') : '';
        if ($itemId === '' || !isset($idSet[$itemId])) {
            $remainingPending[] = $item;
            continue;
        }
        $safeName = basename((string)($item['filename'] ?? ''));
        $srcPath = $pendingDir . '/' . $safeName;
        $destPath = $publicDir . '/' . $safeName;
        if ($safeName === '' || !is_file($srcPath) || !@rename($srcPath, $destPath)) {
            $failed[] = ['id' => $itemId, 'error' => 'Görsel taşınamadı.'];
            $remainingPending[] = $item;
            continue;
        }
        $item['url'] = $publicUrlFn($safeName);
        $item['approvedAt'] = gmdate('c');
        $thumbName = basename((string)($item['thumbFilename'] ?? ''));
        $pendingThumbPath = $thumbName !== '' ? $pendingThumbsDir . '/' . $thumbName : '';
        $publicThumbPath = $thumbName !== '' ? $publicThumbsDir . '/' . $thumbName : '';
        if ($thumbName !== '' && is_file($pendingThumbPath) && @rename($pendingThumbPath, $publicThumbPath)) {
            $item['thumbFilename'] = $thumbName;
            $item['thumbUrl'] = $thumbUrlFn($thumbName);
        } else {
            $generatedThumb = generate_fanart_thumbnail($destPath, $publicThumbsDir, $safeName);
            if ($generatedThumb !== null) {
                $item['thumbFilename'] = $generatedThumb;
                $item['thumbUrl'] = $thumbUrlFn($generatedThumb);
            } else {
                unset($item['thumbFilename'], $item['thumbUrl']);
            }
        }

        $backName = basename((string)($item['backFilename'] ?? ''));
        if ($backName !== '' && is_file($pendingDir . '/' . $backName) && @rename($pendingDir . '/' . $backName, $publicDir . '/' . $backName)) {
            $item['backUrl'] = $publicUrlFn($backName);
            $backThumbName = basename((string)($item['backThumbFilename'] ?? ''));
            $pendingBackThumb = $backThumbName !== '' ? $pendingThumbsDir . '/' . $backThumbName : '';
            $publicBackThumb = $backThumbName !== '' ? $publicThumbsDir . '/' . $backThumbName : '';
            if ($backThumbName !== '' && is_file($pendingBackThumb) && @rename($pendingBackThumb, $publicBackThumb)) {
                $item['backThumbFilename'] = $backThumbName;
                $item['backThumbUrl'] = $thumbUrlFn($backThumbName);
            } else {
                $generatedBackThumb = generate_fanart_thumbnail($publicDir . '/' . $backName, $publicThumbsDir, $backName);
                if ($generatedBackThumb !== null) {
                    $item['backThumbFilename'] = $generatedBackThumb;
                    $item['backThumbUrl'] = $thumbUrlFn($generatedBackThumb);
                } else {
                    unset($item['backThumbFilename'], $item['backThumbUrl']);
                }
            }
        } else {
            unset($item['backFilename'], $item['backUrl'], $item['backThumbFilename'], $item['backThumbUrl']);
        }

        array_unshift($gallery, $item);
        $approved[] = $item;
    }

    $writeStore('pending.json', $remainingPending);
    $writeStore('gallery.json', $gallery);
    return ['approved' => $approved, 'failed' => $failed];
}

function handle_link_bulk_moderation(
    string $action,
    array $ids,
    callable $readStore,
    callable $writeStore,
    ?callable $onApprove = null
): array {
    $pending = $readStore('pending.json');
    $idSet = array_flip($ids);
    $remainingPending = [];

    if ($action === 'bulk_reject') {
        $deleted = [];
        foreach ($pending as $item) {
            $itemId = is_array($item) ? (string)($item['id'] ?? '') : '';
            if ($itemId !== '' && isset($idSet[$itemId])) {
                $deleted[] = $itemId;
            } else {
                $remainingPending[] = $item;
            }
        }
        $writeStore('pending.json', $remainingPending);
        return ['deleted' => $deleted];
    }

    $gallery = $readStore('gallery.json');
    $approved = [];
    foreach ($pending as $item) {
        $itemId = is_array($item) ? (string)($item['id'] ?? '') : '';
        if ($itemId === '' || !isset($idSet[$itemId])) {
            $remainingPending[] = $item;
            continue;
        }
        $item['approvedAt'] = gmdate('c');
        if ($onApprove !== null) {
            $item = $onApprove($item);
        }
        array_unshift($gallery, $item);
        $approved[] = $item;
    }

    $writeStore('pending.json', $remainingPending);
    $writeStore('gallery.json', $gallery);
    return ['approved' => $approved, 'failed' => []];
}
