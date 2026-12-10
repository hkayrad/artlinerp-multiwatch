# Artline Multiwatch — Medya sayfası: Ekran Görüntüleri, düzenlenmiş Videolar, kategori taşıma

- **Date:** 2026-12-10 (grilled session, all decisions user-confirmed; **revision 1** same day — video submissions are link-only)
- **Repo:** `hkayrad/artlinerp-multiwatch` (master @ friction-pass merged, `49fefcb`+)
- **Status:** ready for implementation — filed as GitHub **#32** (parent) + **#40, #33–#39** (steps 1–8), all `ready-for-agent`. Original plan copy: `~/.opencode/plan/artline-multiwatch-medya-page.md` (historical snapshot, pre-revision-1).

## Goal

1. A **Medya** page (single route, tabbed) that absorbs the existing fanart gallery and adds:
   - **Eserler** tab — existing fanart, unchanged behavior.
   - **Ekran Görüntüleri** tab — new screenshots gallery, mirroring fanart exactly.
   - **Videolar** tab — new edited-video gallery: submissions are **links only** (revision 1):
     streaming-platform embeds or direct video URLs; no file uploads.
2. **Admin-only move buttons** on artworks and screenshots to migrate an item between the two
   categories ("Artwork" ↔ "Screenshots" = store membership).
3. Admin panel: the 'Fanart' tab becomes one **'Medya'** tab covering all three pending queues.

## Current state (grounding facts)

- Routing: `useAppRoute` — `/` (multiwatch), `/fanart`, `/admin` (hidden). `NavRail` ROUTES: Yayınlar, Fanart.
- Fanart: `FanartPage` (gallery grid, village pills Konoha/Suna/Genel + counts, search, upload modal,
  `FanartLightbox`; `FanartGallery` is an exported presentational seam). `FanartUploadModal`
  (title/artist/village/description + `website` honeypot). `isAdmin` is hardcoded `false` on the public page.
- Backend: `public/api/fanart.php` (GET/POST/PATCH/DELETE), stores `.artline_data/fanart-data/`
  (gallery.json, pending.json, ratelimit.json), files `.artline_data/uploads/fanart/{,pending,thumbs}`.
  Visitor → pending queue (rate limit 5/15 min) → admin approve; admin uploads auto-approve.
- Invariants: `sync_gallery_folder()` prunes gallery.json records whose file is missing from
  `uploads/fanart/`; image URLs go through `.htaccess` rewrites `/fanart-media/[thumbs/]<file>` →
  `api/fanart.php?image=…` (served from outside the webroot by `serve_image_file`, no Range support).
- Deploy: `scripts/deploy-cpanel.mjs` preserves `uploads/` + `fanart-data/`; checks `dist/api/fanart.php` exists.
- GLOSSARY: "mechanics" (API contracts, URL format, storage keys) are the frozen contract surface.
  Repo convention: one PHP file per domain; all UI Turkish; logic-only test convention (vitest).

## Decisions (settled in grilling; D5/D7/D9 revised by revision 1)

| # | Decision | Answer |
|---|----------|--------|
| D1 | Page structure | One `/medya` page, tabs **Eserler / Ekran Görüntüleri / Videolar**; NavRail = Yayınlar + Medya; `/fanart` → 301 `/medya` |
| D2 | Categories | "Artwork" vs "Screenshots" = **separate stores** (user overrode the unified-pool recommendation); village filter + search stay on every tab |
| D3 | Move buttons | **Admin-only**, on gallery cards + lightbox; videos excluded; pending items not movable (category = queue membership) |
| D4 | Screenshots | Mirror fanart 1:1: fields, visitor→pending→admin flow, 8 MB cap, lightbox, search + village filter |
| D5 | Video submission | **Link-only** (revision 1 — direct file uploads removed): platform embeds or direct video URLs; same moderation as fanart |
| D6 | Streamable links | Direct `.mp4/.webm/.ogg` URL → HTML5 `<video>`; **YouTube / Streamable / Vimeo** → iframe; allowlist rejects others at submit; server normalizes `embedUrl` |
| D7 | Video tiles | **Placeholder for every video** (revision 1 — no uploads ⇒ no poster capture; oEmbed-derived thumbnails noted as a future enhancement) |
| D8 | Video metadata | title, **uploader** (artist→uploader), village, description; same filter/search on Videolar tab |
| D9 | Rate limits | Fanart + screenshots 5/15 min; video links **5 / 15 min** (revision 1: the file-upload bucket is gone) |
| D10 | Admin UI | Single **'Medya'** tab replacing 'Fanart': all pending queues + type filter |
| D11 | Backend shape | Separate endpoints per domain: `screenshots.php`, `videos.php`, `media-move.php`; **`fanart.php` byte-identical** |

> **Revision 1 (2026-12-10, post-filing):** the user removed direct video uploads — "I don't want the
> user to upload the edit directly, I want them to use a streaming platform." A follow-up question
> settled that direct `.mp4/.webm/.ogg` URL links **stay** acceptable alongside platform embeds.
> Removed from the original spec: chunked upload protocol, 64 MB cap, `video_max_file_size_bytes`
> config, `.tmp/` assembly, Range-capable streaming, the `/videos-media/` alias, `uploads/videos/`
> storage, client-side poster capture, cPanel upload-limit notes, and the 2-files/15 min rate bucket.
> `videos.php` becomes metadata-only. Issue bodies #32/#36/#37/#38/#39 (and titles of #32/#36/#37)
> updated to match.

Tension surfaced and resolved (D2): separate stores make a "move" a cross-store migration
(file relocation + record rewrite in two JSON stores + URL change), instead of a field flip in a
unified pool. User chose separate stores anyway; the migration is isolated in `media-move.php`.

## Architecture

### 1. Routing & nav

- `useAppRoute`: `AppRoute = 'multiwatch' | 'medya' | 'admin'`. `parseAppRoute('/medya') → 'medya'`;
  `parseAppRoute('/fanart') → 'medya'` (dev-server alias; prod handled by the 301 below);
  `routeToPath('medya') → '/medya'`.
- `public/.htaccess`: `RewriteRule ^fanart$ /medya [R=301,L]` (before the SPA fallback); keep the
  AI-crawler block and existing fanart-media rules.
- `NavRail` ROUTES: `{multiwatch, 'Yayınlar', Tv}`, `{medya, 'Medya', <media icon>}` — Fanart button absorbed.
- `App.tsx`: render `MedyaPage` on `route === 'medya'`; multiwatch never-unmount pattern untouched.

### 2. MedyaPage (frontend)

- Tab bar: **Eserler | Ekran Görüntüleri | Videolar**; tab state synced to `?tab=` via
  `history.replaceState` (stable slugs chosen at implementation); default tab = Eserler.
- **Image tabs share one gallery section** (village pills + counts, search, `FanartGallery` grid,
  upload button, lightbox) parameterized by source (`fanart` | `screenshots`): data fetch, upload
  modal config, move direction. `FanartPage.tsx` is dissolved into this; `FanartGallery` seam reused.
- **Admin session**: `MedyaPage` calls `getAdminSession()` on mount → `isAdmin` state gates the move
  buttons (fixes the hardcoded `isAdmin={false}`) and enables auto-approve submissions for admins.
- **Move control** (image tabs only, when `isAdmin`): one toggle button on each card + same control
  in the lightbox (`FanartLightbox` already has an `isAdmin` prop — the seam exists). Label states the
  destination, e.g. "Taşı: Ekran Görüntüleri". On success: remove item from the current list, toast,
  counts refresh. On failure: error toast, item stays.
- **Videolar tab**: video grid (placeholder tile + play overlay, title, uploader, date, village
  badge), village filter + search, "Video Gönder" button, `VideoLightbox`.

### 3. Submission modals

- `FanartUploadModal` **parameterized** (not duplicated): props select endpoint + labels
  ("Fanart Gönder" / "Ekran Görüntüsü Gönder") + success toast copy. One component, one test suite.
- `VideoUploadModal` (new): **link-only form** (revision 1) — URL input with client-side pre-validation
  mirroring the server allowlist (platform embed vs direct video URL detected client-side; the server
  is authoritative), Turkish error messages; metadata fields (title, uploader, village, description)
  + honeypot. No file mode, no chunk progress, no poster capture.

### 4. Video playback

- `VideoLightbox` (new): iframe `embedUrl` for platform embeds; HTML5 `<video controls>` for direct
  URLs. The server **normalizes and stores `embedUrl`** at submit time (YouTube
  `youtube-nocookie.com/embed/<id>`, Vimeo `player.vimeo.com/video/<id>`, Streamable
  `streamable.com/embed/<id>`); the client just iframes it. Prev/next navigation like `FanartLightbox`.
- Tiles: placeholder + play icon for **every** video (revision 1 — no local files, no posters).
  Future enhancement (not in scope): per-provider thumbnails via oEmbed (`thumbnail_url`, no API key
  needed for YouTube/Vimeo).

### 5. Backend — endpoints & contracts

Shared helpers land in `public/api/bootstrap.php` (dir helpers per domain, link normalization/
allowlist, rate-limit buckets — no video MIME/Range helpers; revision 1 removed them). All new
visitor POSTs: `verify_same_origin()` + `website` honeypot + rate-limit bucket, mirroring `fanart.php`.

**`public/api/screenshots.php`** — 1:1 clone of `fanart.php`'s contract against its own store:
- `GET ?image=<file>[&thumb=1]` (public), `GET ?pending_image=<id>[&thumb=1]` (admin),
  `GET ?scope=pending` (admin), `GET ?village=` (gallery).
- `POST` multipart (image, title, artist, village, description, website) — rate limit
  `visitor_upload_screenshots` 5/900; admin → approved + public dir; visitor → pending queue.
- `PATCH {id, action: approve|update, …updates}` (admin), `DELETE ?id=&scope=` (admin).
- Same 8 MB / JPG-PNG-WEBP-GIF validation + GD/Imagick thumbnails.

**`public/api/videos.php`** (revision 1 — **metadata only, no video files on the server**):
- Storage: `videos-data/{gallery.json, pending.json}`. No uploads dir, no temp assembly, no
  file-serving endpoints (no `/videos-media/` alias, no Range streaming — there is nothing to serve).
- `GET ?village=` (gallery); `GET ?scope=pending` (admin).
- `POST` multipart — link submission: `link_url` + metadata (title, uploader, village, description)
  + `website` honeypot. Validation: direct video URL (`.mp4/.webm/.ogg` suffix → `sourceType:'direct'`)
  or allowlisted embed (YouTube watch / youtu.be / shorts, `streamable.com/<id>`, `vimeo.com/<id>` →
  normalized `embedUrl`, `sourceType:'embed'`); anything else → 400 with a clear Turkish error.
  Rate limit `visitor_video_link` 5/900. Visitor → pending queue; admin → auto-approve (mirror fanart).
- `PATCH {id, action: approve|update, …}` (admin) — approve moves the record pending→gallery (no
  files involved). `DELETE ?id=&scope=` (admin).

**`public/api/media-move.php`** — admin-only cross-store migration (keeps `fanart.php` untouched):
- `POST {id, from: 'fanart' | 'screenshots'}` → destination is the opposite store.
- Validates the record exists in the **approved** gallery of the source (pending not movable), file
  and thumb exist; relocates file + thumb between dirs; removes the record from the source
  gallery.json; unshifts into the destination gallery.json **preserving `id`, `createdAt`,
  `uploadedBy`**; rewrites `url`/`thumbUrl` to the destination alias (`/fanart-media/` ↔
  `/screenshots-media/`).
- Non-transactional multi-write, consistent with the existing approve-flow pattern (risk noted below).
- New `.htaccess` alias: `/screenshots-media/[thumbs/]<f>` → `api/screenshots.php?image=…`.

**`fanart.php`: byte-identical.** Existing fanart data, URLs, and behavior untouched.

### 6. Admin panel — Medya tab

- `AdminTab = 'streamers' | 'suggestions' | 'medya'`; 'Fanart' tab replaced.
- Medya tab: type filter (Eserler | Ekran Görüntüleri | Videolar) over the three pending queues;
  same approve / edit-metadata / reject-delete capabilities the fanart tab has today; pending video
  preview = the stored link, opened in a new tab (revision 1 — no `?pending_video=` endpoint; all
  videos are links).

### 7. Deploy & infra

- `scripts/deploy-cpanel.mjs`: `PRESERVED_TOP_ENTRIES` += `screenshots-data`, `videos-data`
  (`uploads/` already preserved wholesale — `uploads/screenshots` rides along; videos are
  metadata-only, revision 1: no `uploads/videos/` dir is ever created).
- `public/.htaccess` → built into `dist/`: `/screenshots-media/` rewrites + the `/fanart` 301.
  **No `/videos-media/`** (revision 1 — nothing to serve).
- cPanel/PHP: no new notes — video submissions are metadata-only (revision 1); image upload limits
  are unchanged from fanart behavior. `config.example.php` needs **no new keys** (the video size
  config was dropped); production `config.php` stays out of git (deploy preserves it).
- `package.json` `preview:apache`: extend the mkdir line or rely on per-endpoint dir self-ensure
  (prefer self-ensure, mirroring `ensure_fanart_dirs`).

### 8. Docs

- `GLOSSARY.md`: add the new domain terms (Medya sekmesi, kategori taşıma, streamable bağlantı —
  embed/direct).
- `docs/adr/`: first ADR — separate stores for screenshots + cross-store move endpoint, link-only
  video submissions (revision 1), and the additive mechanics changes (new endpoints/aliases/stores;
  `fanart.php` contract untouched).
- `README.md`: fanart section → Medya; document video link submissions (platform embeds + direct
  URLs); no cPanel upload-limit notes (revision 1).

## File-level change list

**New — frontend:** `src/components/MedyaPage.tsx`, `src/components/VideoUploadModal.tsx`,
`src/components/VideoLightbox.tsx`, `src/services/screenshotService.ts`,
`src/services/videoService.ts`, `src/services/mediaMove.ts`, `src/types/media.ts`
(`VideoItem` with link fields only; screenshot items reuse `FanartItem` shape).

**Modified — frontend:** `src/hooks/useAppRoute.ts`, `src/App.tsx`, `src/components/NavRail.tsx`,
`src/components/FanartUploadModal.tsx` (parameterized source), `src/components/FanartLightbox.tsx`
(admin move seam), `src/components/AdminPage.tsx` (Medya tab), `src/components/FanartPage.tsx`
(dissolved into MedyaPage; `FanartGallery` seam reused).

**New — backend:** `public/api/screenshots.php`, `public/api/videos.php`, `public/api/media-move.php`.

**Modified — backend/infra:** `public/api/bootstrap.php` (helpers: dir helpers for the screenshots
store + videos-data store, link normalization/allowlist, rate-limit buckets), `public/.htaccess`,
`scripts/deploy-cpanel.mjs`, `package.json` (preview:apache, only if needed).
`config.example.php`: **unchanged** (revision 1 dropped the video size config).

**Docs/tests:** `GLOSSARY.md`, `docs/adr/0001-*.md`, `README.md`; tests: route parsing (medya +
fanart alias), `NavRail.test`, `App.test`, `FanartPage.test` → `MedyaPage.test` (tabs, move gating),
`FanartUploadModal.test` (parameterized), `AdminPage.test` (Medya tab), new
`screenshotService.upload-contract.test` (mirror of the fanart one), `videoService.test` (allowlist +
normalization cases — no chunk protocol), `mediaMove` contract, `VideoUploadModal.test` (link
validation + type detection). PHP endpoints: no test harness in repo — manual verification via
`npm run preview:apache`.

## Implementation order (each step verified before the next)

1. **Route + nav skeleton** (#40) — useAppRoute medya/fanart-alias, NavRail, App render, `.htaccess` 301.
   Verify: `npm test`, manual navigation + `/fanart` redirect.
2. **Screenshots backend** (#33) — `screenshots.php` + bootstrap dir helpers + `/screenshots-media/`
   rewrite. Verify: `preview:apache` + curl (gallery, visitor POST → pending, admin approve, delete).
3. **MedyaPage image tabs** (#34) — screenshotService, parameterized upload modal, tabbed page with
   Eserler + Ekran Görüntüleri, admin session wiring. Verify: vitest + manual two-tab gallery flow.
4. **Category move** (#35) — `media-move.php` + `mediaMove.ts` + admin-only card/lightbox buttons.
   Verify: manual moves both directions (id preserved, URL rewritten, counts right, 403 for
   non-admin), fanart.php diff-empty.
5. **Videos backend** (#36) — `videos.php` (link validation/normalization, gallery + pending
   endpoints, moderation, 5/15 min rate bucket; metadata-only). Verify: curl — embed normalization
   cases, direct-URL acceptance, junk rejection 400, 429 after 5 links, approve/reject/delete.
6. **Videolar tab frontend** (#37) — videoService, VideoUploadModal (link form + client pre-validation),
   VideoLightbox (iframe / HTML5), video grid with placeholder tiles. Verify: platform-link +
   direct-URL submission flows, playback (iframe embeds, HTML5 seeking), invalid-URL blocking.
7. **Admin Medya tab** (#38) — replace fanart tab, type filter, three queues. Verify: approve/reject/
   delete/edit across all types; video pending preview = stored link.
8. **Deploy + docs** (#39) — deploy script preservation entries, GLOSSARY, ADR, README (no cPanel
   upload-limit notes). Verify: `npm run deploy:dry-run`, full `npm test` + `tsc -b` + `npm run build`.

## Explicit assumptions (object to any during implementation)

1. Default tab = Eserler; submissions are locked to the active tab's store (no category picker).
2. Existing fanart items stay untouched (implicitly artworks); screenshots store starts empty.
3. Placeholder tile for **every** video (revision 1 — no uploads ⇒ no posters); oEmbed-derived
   thumbnails are a future enhancement, not in scope.
4. The server never fetches remote video content — link validation is string-shape only; playback is
   entirely client-side (no SSRF surface from video links).
5. JSON writes stay non-transactional (last-write-wins per store), matching the existing approve flow.
6. Admin video submissions auto-approve; visitor submissions → pending queue (mirror fanart/screenshots).

## Risks & open items

- **Cross-store move is the most complex piece** (two JSON stores + file relocation); isolated in
  `media-move.php`. Failure mode: file moved but a store write fails → recoverable via sync
  pruning + manual JSON repair; keep the write order "file first, then records" to match how
  approve already behaves.
- Remote video content cannot be server-validated or guaranteed — deleted/private/unembeddable
  videos (X-Frame-Options, login walls) and rotting direct URLs reach users; the admin queue is the
  gate, and an approved video can still become unplayable later. Accepted tradeoff (revision 1
  removes local storage entirely — nothing rots on our disk, and there is zero server video
  bandwidth).
- ~~File this as GitHub issue(s)~~ — done 2026-12-10: parent **#32** + sub-issues **#40** (step 1),
  **#33–#39** (steps 2–8), all `ready-for-agent`, native sub-issue edges linked (gh 2.46 REST
  fallback; `Part of #32` body lines as the relationship marker). Revision 1 updated bodies of
  #32/#36/#37/#38/#39 and titles of #32/#36/#37.
- Implementation not started yet (user: "not right now") — when it starts, the 8 steps above are
  the execution order, one issue per step.
