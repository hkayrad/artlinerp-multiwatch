# 0001. Medya: separate stores, cross-store move, link-only videos

- **Status:** Accepted (2026-12-10, feature #32, revision 1)
- **Deciders:** hkayrad (user), agent implementation sessions
- **Related:** `MEDYA-PLAN.md` (decision register D1–D11), issues #32–#40

## Context

The app shipped with a single fanart gallery: `api/fanart.php` over
`uploads/fanart/` + `fanart-data/`, visitor submissions gated through a
pending queue, admin approval, `/fanart-media/` URL aliases. The Medya
feature (#32) adds two media domains — game screenshots and community
videos — under one `/medya` page with three tabs (Eserler / Ekran
Görüntüleri / Videolar).

Constraints that shaped the design:

- **Shared cPanel hosting, zero-dependency PHP 8.** No database, no upload
  chunking, no transcoding; JSON stores + file storage beside the webroot.
- **`fanart.php` is live with existing data and URLs.** Its contract is
  production surface and cannot change shape (D11: byte-identical).
- **Revision 1 removed direct video uploads.** Videos are links only —
  streaming-platform embeds or direct video URLs. No video files ever
  reach the server, so there is no `uploads/videos/`, no Range-capable
  streaming, no `/videos-media/` alias, and no cPanel upload-limit concern.
- **Category choice ("Artwork" vs "Screenshots") was decided as separate
  stores, not a unified pool with a category field** (D2, user override).

## Decision

1. **One endpoint and store per domain, mirroring the fanart contract.**
   `screenshots.php` and `videos.php` replicate `fanart.php`'s shape —
   GET/POST/PATCH/DELETE, `?scope=pending`, admin session, honeypot,
   per-domain rate buckets — against their own stores
   (`uploads/screenshots/` + `screenshots-data/`, `videos-data/`).
   Screenshot items reuse the `FanartItem` shape 1:1 (D4); video items
   carry `linkUrl`/`sourceType`/`embedUrl` instead of files.

2. **Cross-store move is a dedicated admin endpoint.** Because the two
   image domains are separate stores (D2), moving an item between Eserler
   and Ekran Görüntüleri is a migration — file relocation plus a record
   rewrite in two JSON stores plus a URL alias change — not a field flip.
   That migration is isolated in `media-move.php` (admin-only; pending
   items and videos are not movable, D3).

3. **Videos are link-only (revision 1).** Submissions store the link and
   metadata (title, uploader, village, description — D8). The server
   classifies the link at submit time: allowlisted platform embeds
   (YouTube / Streamable / Vimeo) are normalized to an `embedUrl` for iframe
   playback; direct `.mp4/.webm/.ogg` URLs play through HTML5 `<video>`.
   Everything else is rejected at submit. No video file storage, no
   server-side playback path of any kind.

4. **Mechanics changes are additive.** New endpoints (`screenshots.php`,
   `videos.php`, `media-move.php`), new URL aliases (`/screenshots-media/`),
   new stores (`screenshots-data/`, `videos-data/`), and a 301 from the
   legacy `/fanart` URL to `/medya`. `fanart.php`, its store layout, and
   its image URLs are untouched (D11).

## Consequences

- **Deploy preservation grows:** `scripts/deploy-cpanel.mjs` must preserve
  `screenshots-data/` and `videos-data/` alongside `fanart-data/` — losing
  either on deploy would wipe an approved gallery. `dist/api/` is synced
  manually (vite does not copy `public/api`), so the deploy preflight now
  checks every endpoint file the site needs.
- **Screenshot moderation reuses fanart logic by re-export:** the file
  validation and filter helpers are shared single-source from
  `fanartService`; if the rules ever diverge, unwrap them in
  `screenshotService` (one place).
- **Video tiles are placeholders** (D7): with no uploads there are no
  posters to capture; oEmbed-derived thumbnails are a possible future
  enhancement, not part of revision 1.
- **Admin panel consolidates:** the old 'Fanart' tab becomes one 'Medya'
  tab with a type filter over the three pending queues (D10).
- **Rate limiting stays per domain:** fanart and screenshots keep 5/15 min
  visitor buckets; video links get their own 5/15 min bucket (D9).