<?php
declare(strict_types=1);

/**
 * Copy this file to `config.php` in the same directory (`public_html/api/config.php`).
 * Keep `config.php` out of Git!
 */
return [
    'admin_username' => 'admin',

    // Generate a hash with:
    // php -r "echo password_hash('your-strong-password', PASSWORD_DEFAULT) . PHP_EOL;"
    'admin_password_hash' => '',

    // Generate a 64-char hex secret with:
    // php -r "echo bin2hex(random_bytes(32)) . PHP_EOL;"
    'session_secret' => '',

    'max_file_size_bytes' => 8 * 1024 * 1024, // 8 MB
    'session_ttl_seconds' => 60 * 60 * 24 * 7, // 7 days

    // Optional storage overrides (default: dirname(webroot) . '/artline_data')
    // 'storage_dir' => '/home/user/artline_data',
    // 'uploads_dir' => '/home/user/artline_data/uploads',
    // 'fanart_data_dir' => '/home/user/artline_data/fanart-data',

    // Optional Streamable -> YouTube mirror worker (separate cPanel server)
    // 'mirror_worker_url' => 'https://mirror.example.com/webhook',
    // 'mirror_shared_secret' => '', // 64-char hex secret shared with worker/.env
    // 'site_public_url' => 'https://naruto.hkayrad.tr/videolar',

    // Optional Twitch Helix App credentials for batched title/viewer/category parity
    // 'twitch_client_id' => '',
    // 'twitch_client_secret' => '',
];
