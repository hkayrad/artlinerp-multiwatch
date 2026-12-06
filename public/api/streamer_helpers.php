<?php
declare(strict_types=1);

const STREAMER_ALLOWED_PLATFORMS = ['kick', 'twitch'];
const STREAMER_ALLOWED_VILLAGES = ['konoha', 'suna', 'diger'];

function normalize_streamer_channel(string $rawInput, string $defaultPlatform): array
{
    $trimmed = ltrim(trim($rawInput), '@');
    $platform = in_array($defaultPlatform, STREAMER_ALLOWED_PLATFORMS, true) ? $defaultPlatform : 'kick';

    if (preg_match('/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([a-zA-Z0-9_-]{2,40})/i', $trimmed, $matches)) {
        return ['channel' => $matches[1], 'platform' => 'twitch'];
    }

    if (preg_match('/(?:https?:\/\/)?(?:www\.)?kick\.com\/([a-zA-Z0-9_-]{2,40})/i', $trimmed, $matches)) {
        return ['channel' => $matches[1], 'platform' => 'kick'];
    }

    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $trimmed) ?? '';
    return ['channel' => $clean, 'platform' => $platform];
}

function normalize_streamer_item(mixed $raw): ?array
{
    if (!is_array($raw)) {
        return null;
    }

    $id = trim((string)($raw['id'] ?? ''));
    $name = normalize_text_field((string)($raw['name'] ?? ''), 60);
    $channel = trim((string)($raw['channel'] ?? ''));
    $platform = strtolower(trim((string)($raw['platform'] ?? 'kick')));
    $village = strtolower(trim((string)($raw['village'] ?? 'diger')));
    $roleTag = normalize_text_field((string)($raw['roleTag'] ?? ''), 40);
    $isDefaultActive = (bool)($raw['isDefaultActive'] ?? false);

    if ($channel === '' || $name === '') {
        return null;
    }
    if (!in_array($platform, STREAMER_ALLOWED_PLATFORMS, true)) {
        $platform = 'kick';
    }
    if (!in_array($village, STREAMER_ALLOWED_VILLAGES, true)) {
        $village = 'diger';
    }
    if ($id === '') {
        $id = strtolower($platform . '-' . $channel);
    }

    $item = [
        'id' => $id,
        'name' => $name,
        'channel' => $channel,
        'platform' => $platform,
        'village' => $village,
        'isDefaultActive' => $isDefaultActive,
    ];
    if ($roleTag !== '') {
        $item['roleTag'] = $roleTag;
    }

    return $item;
}

function sort_streamers_alphabetically(array $streams): array
{
    $collator = class_exists('Collator') ? new Collator('tr_TR') : null;
    if ($collator instanceof Collator) {
        $collator->setStrength(Collator::SECONDARY);
    }

    usort($streams, static function (array $a, array $b) use ($collator): int {
        $nameA = (string)($a['name'] ?? '');
        $nameB = (string)($b['name'] ?? '');
        if ($collator instanceof Collator) {
            $cmp = $collator->compare($nameA, $nameB);
            if ($cmp !== false) {
                return $cmp;
            }
        }
        return strcasecmp($nameA, $nameB);
    });

    return $streams;
}

function streamers_storage_path(): string
{
    return fanart_data_dir() . '/streamers.json';
}

function streamers_alt_storage_path(): string
{
    return fanart_storage_root_dir() . '/streamers.json';
}

function extract_streamers_array(array $decoded): array
{
    return isset($decoded['streams']) && is_array($decoded['streams'])
        ? $decoded['streams']
        : $decoded;
}

function load_streamers_list(): array
{
    $rawList = [];
    $primaryPath = streamers_storage_path();
    $altPath = streamers_alt_storage_path();
    $seedPath = fanart_root_dir() . '/streamers.json';

    if (is_file($primaryPath)) {
        $rawList = extract_streamers_array(read_json_store('streamers.json'));
    } elseif (is_file($altPath)) {
        $rawList = extract_streamers_array(read_json_file($altPath));
    } elseif (is_file($seedPath)) {
        $rawList = extract_streamers_array(read_json_file($seedPath));
    }

    $items = [];
    foreach ($rawList as $entry) {
        $normalized = normalize_streamer_item($entry);
        if ($normalized !== null) {
            $items[] = $normalized;
        }
    }

    return sort_streamers_alphabetically($items);
}

function save_streamers_list(array $streams): bool
{
    ensure_fanart_dirs();
    $ok = write_json_store('streamers.json', $streams);
    if ($ok && is_file(streamers_alt_storage_path())) {
        write_json_file(streamers_alt_storage_path(), ['streams' => $streams]);
    }
    return $ok;
}

function generate_unique_streamer_id(string $channel, string $platform, array $existing): string
{
    $base = sanitize_slug($channel);
    if ($base === 'fanart' && strtolower($channel) !== 'fanart') {
        $base = strtolower(preg_replace('/[^a-zA-Z0-9-]+/', '-', $channel) ?? 'streamer');
        $base = trim($base, '-') ?: 'streamer';
    }

    $used = [];
    foreach ($existing as $item) {
        $used[(string)($item['id'] ?? '')] = true;
    }

    if (!isset($used[$base])) {
        return $base;
    }

    $withPlatform = $platform . '-' . $base;
    if (!isset($used[$withPlatform])) {
        return $withPlatform;
    }

    $counter = 2;
    while (isset($used[$base . '-' . $counter])) {
        $counter++;
    }
    return $base . '-' . $counter;
}

function has_duplicate_channel(array $streams, string $platform, string $channel, ?string $ignoreId = null): bool
{
    $targetKey = $platform . ':' . strtolower($channel);
    foreach ($streams as $item) {
        if ($ignoreId !== null && ($item['id'] ?? '') === $ignoreId) {
            continue;
        }
        $key = ($item['platform'] ?? '') . ':' . strtolower((string)($item['channel'] ?? ''));
        if ($key === $targetKey) {
            return true;
        }
    }
    return false;
}
