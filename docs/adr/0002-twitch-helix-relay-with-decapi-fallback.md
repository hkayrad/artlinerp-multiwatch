# 0002. Twitch live metadata via PHP Helix relay with decapi fallback

- **Status:** Accepted (2026-12-10, grilling session)
- **Deciders:** hkayrad (user)

## Context

Kick stream polling (`public/api/kick.php`) already returns batched live status, stream `title`, `viewer_count`, `thumbnail`, and `category` to the client. Twitch polling (`src/services/streamStatus.ts`) currently calls `https://decapi.me/twitch/uptime/<channel>` directly from the browser, which only yields `isLive` and a preview thumbnail URL — leaving Twitch rows, empty-state cards, and active stream tiles without stream titles or viewer counts.

## Decision

Add a batched server-side PHP relay (`public/api/twitch.php`, mirroring `public/api/kick.php`) that obtains an app access token via Twitch Helix using optional `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` credentials in `config.php` and returns normalized live status, title, viewer count, and category in one request per poll cycle. When Twitch Helix credentials are not configured (or during local/unconfigured dev), the client gracefully falls back to the existing `decapi.me` uptime check.

## Considered Options

- **Browser-side `decapi.me` multi-endpoint calls (`uptime` + `title` + `viewercount`):** Rejected as the primary path because it triples per-channel requests from every viewer's browser and increases third-party rate-limit risk.
- **Keep Twitch uptime-only:** Rejected because it leaves Kick and Twitch roster/tile metadata asymmetric.

## Consequences

- Operators must configure `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` in cPanel `config.php` (documented in `config.example.php`) to enable Twitch title/viewer parity, while missing credentials never break uptime polling.
- `dist/api/twitch.php` and `scripts/deploy-cpanel.mjs` preflight checks must include the new endpoint alongside `kick.php`.
