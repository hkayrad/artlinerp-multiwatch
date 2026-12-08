# UI Redesign Plan — Artline Multiwatch

> **Superseded (2026-12-08)**: implemented in full and merged to `master` (`6b01144`), but judged to have been a presentation refactor inside the old structure rather than a redesign. The ground-up redesign spec is `docs/redesign-from-scratch.md`. This document is kept as the record of the first effort; its "Not yet implemented" note below is stale.

> Agreed via grilling session on 2026-12-08. **Not yet implemented** — this is the implementation spec.
> Branch: `ui-redesign` (cut from `master` @ `5ccff66`).

## 1. Goal

Redesign every public surface of Artline Multiwatch into a cleaner, more usable interface while preserving **every feature 1:1**. Turkish-only UI. Desktop-first.

## 2. Settled decisions

| Decision | Choice |
| --- | --- |
| Scope | Full redesign of public surfaces (multiwatch, fanart, shared chrome); admin gets a consistency pass only |
| Visual direction | Hybrid: neutral dark chrome base + Naruto accents (logo, village names/badges, emblem flourishes) |
| Feature parity | All features and behavior preserved 1:1; presentation and interaction patterns redesigned |
| Language | Turkish-only ("Saf Türkçe"), reuse existing vocabulary |
| Stack | React + Vite + Tailwind, hand-rolled components; no new dependencies |
| Theme | Dark only |
| Density | Compact controls (multiwatch), comfy content (fanart) |
| Responsive | Desktop-first; nothing broken at mobile widths, no separate mobile design |
| Typography | Inter for UI text; JetBrains Mono only for numerals/meta (viewer counts, channel handles, kbd chips) |
| Refactor depth | Design tokens + small shared primitives; `useMultiwatch` / `useAppRoute` / history logic untouched |
| Tile controls | Persistent slim bar (name, live dot, platform, mute/solo) + hover overlay for secondary actions |
| Header | Single 48px bar, reorganized into zones: brand/nav \| villages \| primary actions \| overflow |
| Color discipline | Orange = single primary accent; emerald/amber confined to village badges; platform colors only on platform chips; red dot = live; drop the sky/purple semantic spread |
| Usability priorities | Un-cramp controls; unify toast lifecycle; drawer enter/exit polish |

## 3. Scope

**Full redesign:**
- Multiwatch workspace: `StreamGrid` (incl. empty-state showcase), `StreamPlayer` tiles, `RosterDrawer`, `ChatDrawer`, theatre mode
- Fanart: `FanartPage`, `FanartLightbox`, `FanartUploadModal`
- Shared chrome: `Header`, `LiveQuickSwitch`, `Toast`, `ChannelSuggestModal`, `OptimizedImage`
- New shared layer: tokens + `Modal`, `DrawerShell`, `Badge`, `Button` primitives

**Consistency pass only:**
- `AdminPage`, `StreamerAdminPanel`, admin auth card — reuse the new tokens/primitives, keep its own top bar and 3-tab structure, no bespoke redesign

**Header adapts per route:** multiwatch-only controls (village presets, layout switcher, audio controls, share) render only on the `multiwatch` route; fanart keeps the slim header plus its existing filter row.

## 4. Design language

### 4.1 Palette

Keep the `ninja` family as the neutral base (`tailwind.config.js:11–17`):

- 950 `#06080d` page bg · 900 `#0b0f17` panels/bars · 800 `#121824` raised surfaces · 700 `#1e293b` borders · 600 `#334155` subtle borders

Introduce CSS-variable tokens so surfaces reference semantic names (surface, surface-raised, border, text-muted, …) instead of raw `ninja-*` picks. Keep the token set small; exact names chosen during implementation.

### 4.2 Typography

- Replace site-wide JetBrains Mono with **Inter** (Google Fonts; same preconnect pattern as `index.html:12–14`)
- Keep JetBrains Mono loaded, used only for numerals/meta: viewer counts, channel handles, `<kbd>` chips
- Establish a real type hierarchy: the current 9–11px floor is the exception, not the rule; base UI text should sit at comfortable sizes with clear label/heading/body steps

### 4.3 Color discipline

- Orange-500/600: the single primary accent — primary buttons, active states, focus ring (keep the global orange focus outline, `index.css:35–42`)
- Konoha emerald / Suna amber: small village badges and chips only
- Kick `#53fc18` / Twitch `#a970ff`: platform chips only
- Live: red/rose dot + CANLI badge (semantic, keep)
- Remove: sky for share/drop-target and purple for chat as standing semantic colors. Drag-target highlight and active toggles move into the orange accent family or neutral treatment.

### 4.4 Motion

- Keep the existing keyframe family: fade-in 150ms, slide-in-left/right 180ms, toast-in 180ms, easing `cubic-bezier(0.16, 1, 0.3, 1)` (`tailwind.config.js:36–59`)
- Add drawer **exit** transitions — drawers currently snap (they return `null` when closed)
- Keep the `prefers-reduced-motion` kill switch (`index.css:44–52`)

### 4.5 Density

- Multiwatch: compact controls — slightly taller hit targets than the current `h-7` controls, more breathing room between control groups (the "un-cramp" decision)
- Fanart: comfortable grid, more whitespace

## 5. Shared layer (build first)

### 5.1 Tokens

- Extend `tailwind.config.js` + CSS variables in `src/index.css`
- Consolidate village meta into one source: village labels, icon-chip classes, and active classes are currently duplicated across `src/utils/fanartMeta.ts` (`FANART_VILLAGE_META`), `ChannelSuggestModal.tsx:14–30` (own `VILLAGE_CHOICES`), and inline maps in `RosterDrawer`, `LiveQuickSwitch`, `StreamerAdminPanel`, `StreamGrid`

### 5.2 Primitives (new files, e.g. `src/components/ui/`)

- **`Modal`** — overlay + centered card + Esc + backdrop-mousedown close + title bar. Replaces the five ad-hoc shells: `FanartUploadModal`, `ChannelSuggestModal`, `StreamerAdminPanel` edit modal (`StreamerAdminPanel.tsx:407–544`), `AdminPage` edit modal (`AdminPage.tsx:821–927`), and the unused `AdminAuthModal` wrapper
- **`DrawerShell`** — side drawer with enter/exit animation + responsive fixed/relative behavior. Replaces the duplicated `fixed inset-0 z-40 md:relative …` pattern in `RosterDrawer` / `ChatDrawer`
- **`Badge`** — village/platform/count chips under the color discipline of §4.3
- **`Button`** — primary (orange) / secondary (neutral) / ghost / danger variants

Keep primitives small — only what these surfaces need; do not build a general design system.

## 6. Surface work

### 6.1 Header (`Header.tsx`, 747 lines)

Rezone the single 48px bar:

- Left: brand lockup + route switcher (Yayınlar/Fanart) + `LiveQuickSwitch`
- Center: village presets (Konoha/Suna/Tümü + live-count badges + "load all incl. offline" dropdown) — multiwatch route only
- Right: layout switcher, roster/chat toggles, share, mute-all/clear-all — multiwatch route only
- Overflow menu: suggest-channel, Discord link, keyboard-shortcut reference, creator credit, hidden admin entry
- Fix the broken `xs:` breakpoint at `Header.tsx:253,278` (`hidden xs:inline` never renders — no `xs` screen exists in the config)
- Extract the Discord-copy + 2s-checkmark logic shared between Header (`Header.tsx:121–125`) and `RosterDrawer` (`RosterDrawer.tsx:632–652`) into one hook/util
- Layout controls currently appear twice (desktop bar `392–435`, mobile menu `541–569`): single source, rendered responsively

### 6.2 Multiwatch

- `StreamGrid`: keep both states — the "Şu Anda Canlı Yayında" empty-state showcase (currently ~275 inline lines, `StreamGrid.tsx:113–388`; extract into its own component) and the grid state. Theatre mode: replace the imperative inline `style` objects (`StreamGrid.tsx:438–445`, `470–477`) with computed classes where possible; keep inline only where genuinely dynamic
- `StreamPlayer` tiles: persistent slim bar (name, live dot, platform chip, mute/solo) + hover overlay for move/focus/reload/fullscreen/remove. The overlay's stagger units pop in one-by-one from above on tile hover and pop out back up LIFO on leave — -12px slide + scale 0.9→1 + fade, 200ms on the fade-in family curve, 56ms step, enter delays counting from the DOM start and exit delays from the rendered end so the conditional move/focus units keep the chain (index.css choreography, grill 2026-12-09; the drop axis replaced the left slide per user direction same day); the container stays pointer-inert at rest, and the units snap away with no choreography while a drag reorder is active. Keep the `.stream-tile` container-query CSS (`index.css:54–74`) — `StreamPlayer` depends on it. Keep Twitch SDK + `player.kick.cx` iframe behavior, including the mute-reload limitation and its tooltips
- `RosterDrawer`: `DrawerShell` + restyle; keep search, custom-channel add form, 3-tab village switcher, live/active filters, bulk-load buttons, row quick controls (Solo/Sesli/Odak)
- `ChatDrawer`: `DrawerShell` + restyle; keep single/multi mode, tab strip, per-panel popout/close
- Preserve keyboard shortcuts: `R`, `C`, `M`, `?`, `1–9`, `Shift+1–9` (`App.tsx:65–139`)

### 6.3 Toasts (`Toast.tsx` + callers)

- Keep single toast (no queue)
- One unified lifecycle: auto-dismiss (~3.5–4s) + manual close everywhere. Currently `useMultiwatch.showToast` auto-dismisses, but toasts set directly from App (suggest-modal success, `App.tsx:241–248`), `FanartPage`, `AdminPage`, and `StreamerAdminPanel` never auto-dismiss

### 6.4 Fanart

- `FanartPage`: keep village filter pills + search + responsive grid + skeleton/error/empty states; comfy density; village badges via the `Badge` primitive
- `FanartLightbox`: keep prev/next, keyboard nav, blurred→full crossfade, admin delete; restyle within the chrome language
- `FanartUploadModal`: move onto the shared `Modal`; keep drag-and-drop, client validation, honeypot field, preview, village picker

### 6.5 Admin consistency pass

- `AdminPage` + `StreamerAdminPanel` + admin auth card: apply tokens/primitives (`Modal` for the two edit modals, `Badge`, buttons, top-bar styling)
- Keep: 3-tab structure (Yayıncı Kadrosu / Kanal Önerileri / Fanart Yönetimi), count badges, login flow, all CRUD behavior

## 7. Behavior contracts (must not break)

- URL format `?streams=t:channel,k:channel` + history snapshots; `useAppRoute` query preservation across route changes
- localStorage key `artline_multiwatch_prefs` = `{layoutMode, isRosterOpen, isChatOpen}`; on mobile (<768px) drawers are closed and mutually exclusive
- Roster fetch 3-tier fallback: `/api/streamers.php` → static `/streamers.json` → `ALL_CONFIG_STREAMS`
- Live status polling every 45s (`useLiveStatus`), Kick API + DecAPI fallback
- Twitch embeds via JS SDK; Kick via `player.kick.cx` iframe (the `muted` query param forces reload on mute change); chat embeds `twitch.tv/embed/.../chat?darkpopout=true` and `chat.kick.cx/embed/...?7tv=true`
- Fanart / suggestions / streamers API contracts, including honeypot fields
- Drag-and-drop stream reordering with visible drop-target feedback
- Village preset behavior (live-first selection; "Tümü" includes offline via the dropdown)
- Solo audio semantics: solo unmutes the target and mutes all others

## 8. Explicit non-goals

- No refactor of `useMultiwatch` (588-line god-hook), `useAppRoute`, the dual popstate systems, or prop interfaces beyond what the redesign requires
- No i18n layer (Turkish strings stay hardcoded)
- No new dependencies / component libraries
- No light mode, no mobile-specific design work
- No feature additions, removals, or behavior changes
- No deletion of pre-existing dead code (see §10)

## 9. Verification criteria

1. `npm test` — all 5 existing test files green (they are logic-only; this work must not touch them)
2. `npm run build` passes (tsc strict + Vite)
3. Manual pass via `npm run dev` (desktop-first):
   - [ ] All layout modes work (auto, 2x2, theatre)
   - [ ] Mute / solo / mute-all / unmute-all; Kick mute-reload limitation still surfaced
   - [ ] Roster drawer: add/remove, search, village tabs, filters, bulk load
   - [ ] Chat drawer: single/multi mode, tabs, popout/close
   - [ ] Share link copies with `?streams=`; Discord copy button
   - [ ] Keyboard shortcuts R / C / M / ? / 1–9 / Shift+1–9
   - [ ] Fanart: filters, search, upload (pending notice), lightbox nav + admin delete
   - [ ] Channel suggest modal submits; honeypot intact
   - [ ] Admin: login, roster CRUD, suggestion review, fanart management
   - [ ] Empty-state showcase loads villages
   - [ ] Drawers animate in and out; nothing broken at mobile widths
4. No console errors on any surface

## 10. Observations — mention, do not delete

- `public/logos/*.svg` (7 files) — not referenced by any component
- `AdminAuthModal` wrapper export — unused (`AdminPage` inlines `AdminAuthForm`)
- `darkMode: 'class'` + `class="dark"` on `index.html` — no-ops (no light styles exist); harmless under the dark-only decision
- `vite.config.js`, `vite.config.d.ts`, `tsconfig*.tsbuildinfo` — committed build artifacts duplicating `vite.config.ts`
- `parseChannelInput` (`streamUtils.ts:11–35`) vs `parseStreamerChannelInput` (`streamerService.ts:29–50`) — near-duplicate parsing with divergent rules; consolidating is a logic change, out of scope here
- Local `.env` contains a real cPanel API token (gitignored) — never commit it

## 11. Work breakdown (commit plan on `ui-redesign`)

1. Tokens + primitives (`tailwind.config.js`, `index.css`, `src/components/ui/*`, village-meta consolidation)
2. Header rezone + overflow menu + `xs:` fix + shared Discord-copy util
3. Multiwatch: grid + empty-state extraction + tiles + drawers + theatre
4. Toast lifecycle unification
5. Fanart surfaces
6. Admin consistency pass
7. Final verification (test + build + §9 checklist)

## 12. Canonical Turkish terminology

Reuse these existing terms; do not coin new vocabulary for the same concept:

| Term | Meaning |
| --- | --- |
| Yayın / Yayınlar | Stream(s) — multiwatch route name |
| Kadro | Roster (streamer list; drawer + admin tab) |
| Yayıncı | Streamer |
| Köy | Village; Konohagakure / Sunagakure |
| Tümü | All (village filter) |
| Canlı / CANLI | Live / LIVE badge |
| İzleyici | Viewers |
| Tiyatro / Odak modu | Theater / focus mode |
| Otomatik (yerleşim) | Auto layout |
| Solo ses / Sesli / Sustur | Solo audio / unmute / mute |
| Sohbet | Chat |
| Kanal Öner | Suggest channel |
| Paylaş | Share |
| Fanart | Fanart (gallery + upload) |
| Yönetici | Admin |

## Appendix — current component map (pre-redesign)

| File | Lines | Role |
| --- | --- | --- |
| `Header.tsx` | 747 | Top bar: brand, route switch, villages, layout, toggles, overflow, hidden admin entry |
| `StreamGrid.tsx` | 544 | Empty-state showcase + grid layout computation + theatre + drag state |
| `StreamPlayer.tsx` | 438 | One tile: 32px control bar + Twitch SDK / Kick iframe embed |
| `RosterDrawer.tsx` | 657 | Left sidebar: search, add form, village tabs, filters, stream list |
| `ChatDrawer.tsx` | 299 | Right sidebar: single/multi chat iframes, tab strip |
| `FanartPage.tsx` | 307 | Gallery: filters, grid, skeletons, lightbox/upload wiring |
| `FanartLightbox.tsx` | 234 | Fullscreen viewer: crossfade, nav, admin delete |
| `FanartUploadModal.tsx` | 333 | Upload form: drag-drop, validation, honeypot |
| `AdminPage.tsx` | 930 | Admin shell: login card, 3 tabs, suggestion review, fanart management |
| `StreamerAdminPanel.tsx` | 547 | Roster CRUD: add form, cards, edit modal |
| `AdminAuthModal.tsx` | 176 | `AdminAuthForm` (used) + modal wrapper (unused) |
| `LiveQuickSwitch.tsx` | 257 | Header dropdown: live stream quick add/remove |
| `ChannelSuggestModal.tsx` | 288 | Visitor channel-suggestion form |
| `VillageEmblems.tsx` | 76 | Inline SVG village emblems |
| `OptimizedImage.tsx` | 86 | Image wrapper: skeleton, fade-in, fallback chain |
| `Toast.tsx` | 53 | Single toast, type→style mapping |

State layer (untouched by this redesign): `useMultiwatch.ts` (588), `useLiveStatus.ts` (51), `useAppRoute.ts` (68).
