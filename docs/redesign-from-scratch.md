# Ground-Up UI Redesign — Artline Multiwatch

> Agreed via grilling session on 2026-12-08 (3 rounds, 18 decisions; shared understanding confirmed). **Implemented** on `master` (spec preserved for reference).
> Branch: `redesign/from-scratch` (cut from `master` @ `6b01144`).
> Supersedes `docs/ui-redesign.md`: the first effort (issues #1–#16, merged) restyled the old structure — per `GLOSSARY.md` that was a refactor, not a redesign. This spec changes the structure itself.

## 1. Goal

Redesign every surface of Artline Multiwatch from the ground up — a new visual language (minimal & airy, content-first) and a new layout structure (nav-rail workspace replacing the top bar) — while preserving every feature and every mechanic. Turkish-only UI. Desktop-first.

## 2. Settled decisions

| Decision | Choice |
| --- | --- |
| Scope | Whole site: multiwatch, fanart, shared chrome, admin — all redesigned |
| Aesthetic | Minimal & airy, content-first: chrome recedes, whitespace, fewer borders/ornaments |
| Layout paradigm | Nav-rail workspace: slim left rail (brand + routes + overflow); no top bar anywhere |
| Feature parity | All features preserved; mechanics frozen (§6), UI surface free to change |
| Brand | Hybrid kept: neutral dark chrome + Naruto accents (village emblems/badges, role flavor) |
| Palette | Kept: ninja dark base tokens; orange single accent; village/platform colors confined to badges/chips; rose = CANLI |
| Typography | Kept: Inter UI text; JetBrains Mono numerals/meta only |
| Density | Kept split: compact controls (multiwatch), comfy content (fanart) |
| Language | Turkish-only ("Saf Türkçe"), reuse existing vocabulary (§11); no new user-facing terms |
| Stack | React + Vite + Tailwind, hand-rolled; no new dependencies |
| Theme | Dark only |
| Responsive | Desktop-first; nothing broken at mobile; minimal rail adaptation (§3.1), no separate mobile design |
| Foundation | Keep tokens + `src/components/ui/` primitives (Modal, DrawerShell, Badge, Button); restyle internals, keep APIs |
| Shortcuts | Keep the set: R / C / ? / 1–9 (M mute-all and Shift+1–9 solo removed with the sound controls, 2026-12-09) |
| State layer | `useMultiwatch` / `useAppRoute` / history logic / services untouched |

## 3. New structure

### 3.1 Nav rail (all routes; replaces the top bar)

- Slim vertical rail on the left edge: `w-14` (56px), full height, `bg-surface`, right border `line`, flex column.
- **Top — brand**: Artline × HKD lockup as a button → navigates to multiwatch: two equal 40×40 square marks (`siteConfig.serverLogo`, `siteConfig.creatorLogo`) with an `×` between them — column at md+, row in the mobile bar (2026-12-08: replaces the shrunken 20/16 stack that read as one small icon).
- **Routes**: Yayınlar (multiwatch), Fanart — icon buttons (40×40 hit area) with instant-on-hover `ui/Tooltip` labels (2026-12-08: native `title` replaced — OS delay, and it stuck visible after a click until focus moved). Active: orange-family tinted background + orange icon; inactive: muted slate with hover lift. 150ms color transition. While multiwatch is already active, the Yayınlar (TV) icon toggles the kadro sidebar instead of re-navigating (2026-12-08).
- **Bottom — overflow cluster**: one trigger button (instant `ui/Tooltip` label) opening a popover anchored to the right of the rail. Contents (order kept from the current header overflow menu):
  1. Kanal Öner — opens the suggest modal
  2. Artline Discord — link, neutral surface treatment (color discipline reserves brand colors for platform chips)
  3. Klavye Kısayolları reference — renders on multiwatch route only
  4. Streamer-request notice + creator credit (logo, name, creator Discord, Kopyala via `useDiscordCopy`)
  5. Hidden admin entry — subtle lock icon, muted treatment, navigates to admin (behavior 1:1)
- Esc / outside-click close; same interaction conventions as the current menus.
- `HeaderOverflowMenu.tsx` is repurposed as the rail overflow popover (renamed to `RailOverflowMenu`, test file updated — visible change, recorded in the ticket). `Header.tsx` is dismantled across tickets 1–2: nav duties → rail (ticket 1), workspace controls → toolbar (ticket 2), then the file is deleted.
- **Workspace controls (multiwatch only)**: the rail hosts the `Toolbar` through its children slot (2026-12-08 merge with the main sidebar), so the controls are one chrome column with navigation instead of a floating column. Vertical order: links (brand + routes) pinned on top, controls vertically centered between them and the overflow trigger at the bottom (same-day request); the wrapping mobile bar keeps the same order row-wise.
- **Mobile (<768px)**: the rail becomes a horizontal top bar (min 48px) carrying the same contents — brand, two route icons, overflow trigger — and on multiwatch the workspace controls wrap onto extra rows inside the same bar. Same behavior; no sheet, no separate mobile design.

### 3.2 Multiwatch workspace

Root layout (desktop): `[rail (+ workspace controls on multiwatch)] [roster column] [main column: grid] [chat column]`, full `100dvh`.

**Workspace controls** (`Toolbar`, multiwatch route only): rendered inside the NavRail via its children slot (2026-12-08 user requests: move the top bar to the side, then merge it with the main sidebar) — no container chrome of their own (`display: contents`). At md+ they stack vertically in the rail, centered between the route buttons (which stay pinned on top) and the overflow trigger: icon-only buttons in compact 32px squares — the nav links keep 40px, so the cluster does not read as page links (2026-12-08) — each with an instant-on-hover custom tooltip (`ui/Tooltip`; the native `title` only appears after an OS delay) and live-count/roster-count badges as corner overlays — village count chips wear a solid village color with dark numerals while the preset is idle (readable at 10px on the dark button) and flip to white-on-black once selected; the roster chip stays white (2026-12-08/09), the load-all dropdown opening to the right of the rail, plus a remove-all entry mirroring the roster header's trash (same handler and gate, 2026-12-08); below md+ the rail bar wraps and the two control units stack as extra rows. The cluster pops in one-by-one on route entry onto multiwatch (first load included) — the preset box first, then the stack's units, each sliding in from the left on the tile overlay's theatrical bundle (-12px slide + scale 0.9→1 + fade, 50ms on the fade-in family curve — cut from the tile bundle's 200ms the same day, on a 40ms step compressed so the full cascade totals 290ms inside the window; user direction 2026-12-09) — and flies out LIFO when the route leaves (last stack unit first, preset box last, same bundle and step; user direction 2026-12-09): App keeps the cluster mounted through the ~300ms fly-out window (the root swaps an enter/exit state class; the flying controls are pointer-inert and inert), then unmounts and the rail collapses; returning mid-window cancels the drop and replays the entrance. The stream-tile controls and the chat drawer are untouched by the move.

- Village presets: Konoha / Suna / Tümü chips with live-count badges + "load all incl. offline" dropdown. Behavior 1:1 (live-first selection; Tümü includes offline via the dropdown).
- Then, in order: layout switcher (Otomatik / 2x2 / Tiyatro), roster toggle, chat toggle, share (Paylaş) — mute-all/unmute-all removed with the sound controls (2026-12-09).
- The toolbar does not render on the fanart or admin routes.

**Roster column** (`RosterDrawer` restyled): search, custom-channel add form, 3-tab village switcher, live/active filters, bulk-load buttons, row quick controls (Odak only — Solo/Sesli removed with the sound controls, 2026-12-09) — all 1:1. **`LiveQuickSwitch` moves here** (top of the panel, above search), behavior 1:1. Desktop: in-flow column via `DrawerShell` (`md:relative`); mobile: overlay, closed by default, mutually exclusive with chat.

**Grid** (`StreamGrid` restyled): auto / 2x2 / theatre layouts kept; drag-and-drop reordering with visible drop-target feedback (orange accent family); theatre mode kept (main stream + thumbnail rail).

**Tiles** (`StreamPlayer` restyled): persistent slim top bar (32px): drag grip, streamer name, live dot, platform chip — clustered left, pointer-transparent except a hover-catcher strip (full width minus the badge zone, re-establishing the group-hover trigger) and the grip, because the cross-origin embeds own the tile bottom (native control band, undetectable and unhideable cross-origin; grill decision 2026-12-08). No sound controls anywhere (2026-12-08: off the tile; 2026-12-09: app-wide by user direction — the kick.cx embed parses no muted param and each embed owns its volume UI, so app-side mute/solo was fiction). Hover overlay: move / focus / reload / fullscreen / remove, hugging the top bar in a high-contrast orange treatment (orange-600/white at rest, orange-500 hover; the focused state keeps the bright-accent/dark-text/bold active convention). Keep the `.stream-tile` container-query CSS (`index.css`) and the Twitch SDK + `player.kick.cx` iframe behavior. The bar restyles as a subtle top gradient scrim.

**Empty-state showcase**: kept as a feature ("Şu Anda Canlı Yayında" village showcase + quick-add bar, `EmptyStateShowcase`), restyled minimal-airy.

### 3.3 Fanart

The rail provides navigation. The page keeps: village filter pills + search + refresh + upload CTA row, responsive comfy grid, skeleton/error/empty states, lightbox (prev/next, keyboard nav, blurred→full crossfade, admin delete), upload modal (drag-and-drop, client validation, honeypot, preview, village picker). All restyled in the new language; village badges via `Badge`.

### 3.4 Admin

The rail renders on the admin route (global nav). Admin keeps: its top bar (restyled slim; route links removed — the rail owns nav; keeps admin identity + Çıkış), the 3-tab structure (Yayıncı Kadrosu / Kanal Önerileri / Fanart Yönetimi) + count badges, the login card, and all CRUD behavior. Edit modals via the shared `Modal`.

### 3.5 Shared chrome

- **Toast**: single-toast lifecycle kept (auto-dismiss ~3.5–4s + manual close, unified across callers); restyled as a minimal floating card; type→style mapping kept within color discipline (success emerald is pinned by `Toast.test.tsx`).
- **Modals**: `ChannelSuggestModal`, `FanartUploadModal`, admin edit modals — restyled via the `Modal` primitive; behavior 1:1 (honeypots, validation, guarded close, busy gates).
- **`OptimizedImage`**: skeleton / fade-in / fallback chain kept; skeleton restyled to the language.

## 4. Design language

### 4.1 Minimal & airy principles

- Chrome recedes: surfaces distinguished by tone (`page` / `surface` / `raised`) and hairline `line` borders — not shadows or ornaments.
- Whitespace: more breathing room around control groups and content; the first effort's un-cramped control sizes are the floor.
- Fewer standing elements: secondary actions live in hover overlays / overflow, not persistent chrome.
- Type hierarchy: base UI text at comfortable sizes; the 9–11px floor stays the exception (kbd chips, micro-meta).

### 4.2 Palette (kept — pinned by `color-discipline.sweep.test.tsx`)

- Tokens: `--color-page/surface/raised/line/line-soft` (RGB triplets, `index.css`).
- Orange-500/600: the single primary accent — primary buttons, active states, focus ring (keep the global orange focus outline).
- Konoha emerald / Suna amber: village badges/chips only. Kick `#53fc18` / Twitch `#a970ff`: platform chips only. Red/rose dot + CANLI badge: live semantic.
- No sky/purple standing semantics; drag-target highlight and active toggles in the orange family or neutral.

### 4.3 Typography (kept — pinned by `numerals-meta.sweep.test.tsx`)

- Inter for UI text; JetBrains Mono only for numerals/meta: viewer counts, channel handles, `<kbd>` chips.

### 4.4 Motion

- Keep the keyframe family: fade-in 150ms, toast-in 180ms on easing `cubic-bezier(0.16, 1, 0.3, 1)`; keep the `prefers-reduced-motion` kill switch; `DrawerShell` enter/exit kept — the drawer slide-in/out retuned to 300ms ease-in-out so opacity/transform track the width collapse instead of popping at ~60ms (2026-12-09). At md+ the drawers additionally collapse/expand their in-flow width over 300ms on a symmetric ease-in-out so the tile grid resizes smoothly in step with the drawer; the panel's content lives in an inner wrapper pinned to the final responsive width, so inner items never squish while the panel clips around them (2026-12-09); below md the overlay slide lifecycle is unchanged. Drawers are never unloaded after their first open: a settled close hides the panel (visibility:hidden, out of the a11y tree and tab order) so reopening never takes the cold fresh-mount path (2026-12-09). The chat drawer is additionally resizable at md+ (2026-12-09): a left-edge separator (`role="separator"`, pointer-drag + arrow keys) drives its in-flow width, pushing the grid in step; a bottom-edge separator sets the height of a top-docked panel (gap below; applied as `min(Xpx, 100%)` + `md:self-start`). Sizes persist with the other UI prefs; the width transition is suppressed during the drag so the panel tracks the pointer 1:1; below md the overlay geometry is untouched. In Çoklu mode, dividers between stacked chats drag that boundary (2026-12-09): the two adjacent chats trade height in exact conservation (180px floor each), every other pane freezes at its current height on drag start so untouched chats never move, and the last pane stays flexible to absorb drawer-height changes; pane sizes are session-only. The theatre grid's width-derived column config applies on the settled canvas width only (120ms gate in StreamGrid), so the 680/1320 threshold switches never fire mid-drawer-glide — tiles rearrange once, at rest (2026-12-09). Route changes animate the incoming page area — `page-in`, 200ms fade + 8px rise on the fade-in family curve — including the first load; the multiwatch workspace never unmounts across navigation: while another route is active it leaves the flow (`absolute inset-0`, identical geometry so no iframe reflow), goes pointer-inert, and fades out over 200ms on the same curve — visibility held through the fade by the discrete-transition trick — so stream iframes and their audio survive the trip, outgoing content exits with the fade instead of blinking out, and the return is instant (2026-12-09; the exit fade replaced the instant vanish after the user caught the hard cut). The rail's workspace-control cluster additionally staggers in on route entry — `rail-control-in` keyframes in index.css, the same 56ms-step bundle sliding from the left, presets first then the stack — and flies out LIFO (`rail-control-out`) through a keep-mounted ~300ms window (50ms pops on a 40ms step, cut from 200ms the same day) before the unmount collapses the rail (2026-12-09 user direction).
- New: rail/toolbar active-state color transitions at 150ms.

### 4.5 Density

- Multiwatch: compact controls. Fanart: comfy grid (kept split).

## 5. Foundation (kept)

- Design tokens + `src/components/ui/` primitives (`Modal`, `DrawerShell`, `Badge`, `Button`): keep APIs and behavior contracts; internals restyled to §4 where the language demands (ticket 7).
- `src/utils/villageMeta.ts` single source: kept.
- `useDiscordCopy` hook: kept, consumed by the rail overflow popover.

## 6. Behavior contracts (frozen mechanics — must not break)

- URL format `?streams=t:channel,k:channel` + history snapshots; `useAppRoute` query preservation across route changes.
- localStorage key `artline_multiwatch_prefs` = `{layoutMode, isRosterOpen, isChatOpen}`; defaults: layout = `siteConfig.defaultLayout`, roster open on desktop / closed <768px, chat closed; mobile drawers mutually exclusive (opening one closes the other).
- Roster fetch 3-tier fallback: `/api/streamers.php` → static `/streamers.json` → `ALL_CONFIG_STREAMS`.
- Live status polling every 45s (`useLiveStatus`); Kick API + DecAPI fallback.
- Twitch embeds via JS SDK; Kick via `player.kick.cx` iframe (the embed's source bundle parses only `reload/opentokick/pip/volume/fullscreen/quality/playpause` params — no `muted`, no `autoplay`; the app URL's `autoplay=true` is inert but kept; verified 2026-12-09 — and it starts the video muted by its own choice; the app's audio controls were removed with this fact); chat embeds `twitch.tv/embed/.../chat?darkpopout=true` and `chat.kick.cx/embed/...?7tv=true`.
- Fanart / suggestions / streamers API contracts, including honeypot fields.
- Drag-and-drop stream reordering with visible drop-target feedback.
- Village preset behavior (live-first selection; "Tümü" includes offline via the dropdown).
- No app-side audio model (removed 2026-12-09): each embed owns its own volume UI; the kick.cx embed parses no `muted` param.
- Keyboard shortcuts (multiwatch route only, input-guarded): `R` roster, `C` chat, `?` shortcuts toast, `1–9` focus (`M` mute-all and `Shift+1–9` solo removed with the sound controls, 2026-12-09). Two load-time focus thieves would otherwise swallow every shortcut, both fixed 2026-12-09 ("unmute does nothing"): the roster search auto-fires only on a user open (the drawer defaults open at md+, parking the cursor in the input where the guard eats keys), and the kick.cx embed's deliberate load-time focus grab (`#player-container` focus when framed) is handed back to the app after every iframe load by a bounded one-shot guard — without it each load silences the remaining shortcuts. Clicking into a player still focuses it, keeping the embed's own keyboard control.
- Admin login/logout flow + session handling.

## 7. Explicit non-goals

- No refactor of `useMultiwatch` (588-line god-hook), `useAppRoute`, the dual popstate systems, or prop interfaces beyond what the redesign requires.
- No i18n layer (Turkish strings stay hardcoded).
- No new dependencies / component libraries.
- No light mode; no mobile-specific design work (only the §3.1 minimal adaptation).
- No feature additions, removals, or behavior changes.
- No deletion of pre-existing dead code (see §8).

## 8. Observations — mention, do not delete

Carried from the first effort, still true:

- `public/logos/*.svg` (7 files) — not referenced by any component.
- `AdminAuthModal` wrapper export — unused (`AdminPage` inlines `AdminAuthForm`).
- `darkMode: 'class'` + `class="dark"` on `index.html` — no-ops (no light styles exist); harmless under dark-only.
- `vite.config.js`, `vite.config.d.ts`, `tsconfig*.tsbuildinfo` — committed build artifacts duplicating `vite.config.ts`.
- `parseChannelInput` (`streamUtils.ts`) vs `parseStreamerChannelInput` (`streamerService.ts`) — near-duplicate parsing with divergent rules; consolidating is a logic change, out of scope.
- Local `.env` contains a real cPanel API token (gitignored) — never commit it.

## 9. Verification criteria

1. `npm test` green. Test policy:
   - Mechanics/logic tests (hooks, services, URL/prefs parsing) are never touched.
   - Component pin tests pin structure/semantics/color-discipline, not exact styling. A ticket that changes a pinned surface updates the affected pins **in the same ticket**, red-first where the contract changes (e.g., LiveQuickSwitch location); every pin update is recorded in the ticket + commit message.
   - `color-discipline.sweep` and `numerals-meta.sweep` stay green unmodified (§4.2/§4.3 discipline).
2. `npm run build` passes (tsc strict + Vite).
3. Manual pass via `npm run dev` (desktop-first):
   - [ ] Rail: brand → multiwatch; route switching; overflow popover (suggest modal opens, Discord link + copy, shortcuts reference multiwatch-only, creator credit + copy, hidden admin entry); Esc/outside close
   - [ ] Mobile widths: rail as top bar; nothing broken; drawers closed + mutually exclusive
   - [ ] Toolbar: village presets + live badges + load-all dropdown; layout switcher; roster/chat toggles; share copy
   - [ ] All layout modes work (auto, 2x2, theatre); theatre main + thumbnails
   - [ ] No sound controls anywhere (removed app-wide 2026-12-09); each embed owns its volume UI
   - [ ] Drag-and-drop reorder with drop-target feedback
   - [ ] Roster: LiveQuickSwitch at top; search, add form, village tabs, filters, bulk load, row quick controls
   - [ ] Chat: single/multi mode, tab strip, popout/close
   - [ ] Keyboard shortcuts R / C / ? / 1–9
   - [ ] Fanart: filters, search, upload (pending notice), lightbox nav + admin delete
   - [ ] Channel suggest modal submits; honeypot intact
   - [ ] Admin: login, roster CRUD, suggestion review, fanart management; rail nav present; logout
   - [ ] Empty-state showcase loads villages; quick-add works
   - [ ] Drawers animate in and out; toasts auto-dismiss + close everywhere
4. No console errors on any surface.

## 10. Work breakdown (tickets on `redesign/from-scratch`)

| # | Ticket | Blocked by |
| --- | --- | --- |
| 1 | App shell + NavRail (brand, routes, overflow popover; mobile top bar; admin top bar nav removed) | — |
| 2 | Toolbar + Header dismantling + LiveQuickSwitch → roster top | 1 |
| 3 | Roster panel restyle | 2, 7 |
| 4 | Stream tiles restyle (`StreamPlayer`) | 7 |
| 5 | Grid + theatre + empty-state showcase restyle | 4, 7 |
| 6 | Chat panel restyle | 7 |
| 7 | Primitive internals + Toast + visitor modals restyle (design-language pass) | — |
| 8 | Fanart surfaces restyle | 7 |
| 9 | Admin restyle | 1, 7 |
| 10 | Final verification | 1–9 |

Initial frontier: tickets 1 and 7.

Commit labels (honest-labels convention): `design(ui):` / `feat(ui):` for visible changes, `refactor(ui):` only for structure moves with zero visual change, `test(ui):` for pin updates/extractions, `docs(redesign):` for spec work.

## 11. Canonical Turkish terminology

Carried from the first effort — reuse these existing terms; do not coin new vocabulary for the same concept. This effort introduces no new user-facing terms (rail/toolbar are structural; their visible labels reuse existing terms).

| Term | Meaning |
| --- | --- |
| Yayın / Yayınlar | Stream(s) — multiwatch route name |
| Kadro | Roster (streamer list; panel + admin tab) |
| Yayıncı | Streamer |
| Köy | Village; Konohagakure / Sunagakure |
| Tümü | All (village filter) |
| Canlı / CANLI | Live / LIVE badge |
| İzleyici | Viewers |
| Tiyatro / Odak modu | Theater / focus mode |
| Otomatik (yerleşim) | Auto layout |
| Sohbet | Chat |
| Kanal Öner | Suggest channel |
| Paylaş | Share |
| Fanart | Fanart (gallery + upload) |
| Yönetici | Admin |

## Appendix — component map after the redesign

| File | Change |
| --- | --- |
| `NavRail.tsx` | NEW — rail: brand, routes, overflow trigger, mobile top-bar variant |
| `RailOverflowMenu.tsx` | REPURPOSED from `HeaderOverflowMenu.tsx` (+ test rename) |
| `Toolbar.tsx` | NEW — workspace controls: rail-integrated children slot; vertical stack at md+, wrapping rows below md+ |
| `ui/Tooltip.tsx` | NEW — instant-on-hover tooltip primitive (CSS hover, zero delay); replaces native `title` on the workspace controls |
| `Header.tsx` + `Header.test.tsx` | DELETED (dismantled across tickets 1–2) |
| `LiveQuickSwitch.tsx` | MOVED into roster panel top; restyled |
| `StreamGrid.tsx`, `EmptyStateShowcase.tsx`, `StreamPlayer.tsx` | RESTYLED |
| `RosterDrawer.tsx`, `ChatDrawer.tsx` | RESTYLED |
| `FanartPage.tsx`, `FanartLightbox.tsx`, `FanartUploadModal.tsx` | RESTYLED |
| `AdminPage.tsx`, `StreamerAdminPanel.tsx`, `AdminAuthModal.tsx` | RESTYLED (top bar nav links removed → rail) |
| `Toast.tsx`, `ui/Modal.tsx`, `ui/DrawerShell.tsx`, `ui/Badge.tsx`, `ui/Button.tsx`, `OptimizedImage.tsx` | RESTYLED internals |
| hooks (`useMultiwatch`, `useAppRoute`, `useLiveStatus`, `useDiscordCopy`), services, config, `villageMeta.ts` | UNTOUCHED |