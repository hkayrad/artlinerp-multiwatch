# Artline Multiwatch

Multi-POV stream viewer for the Artline Naruto RP community (Turkish Garry's Mod server): watch Twitch and Kick streams side by side, with roster, chat, Medya galleries (fanart, screenshots, video links), and admin surfaces.

## Language

**Redesign**:
A change to how the interface looks and is structured — visual language, layout, interaction patterns. Preserves **mechanics**.
_Avoid_: Refactor (when used for a change users can see)

**Refactor**:
A change to code structure only, with no change in behavior, appearance, or interaction.
_Avoid_: Redesign

**Mechanics**:
The frozen contract surface of the app: API contracts, URL format, storage keys, player/chat embeds, polling, data flow.

**UI surface**:
The part of the app a **Redesign** may change: layout, controls, interaction patterns, keyboard shortcuts, visual language.

## Medya (#32)

**Medya sekmesi**:
The `/medya` page's tab trio — **Eserler** (fanart), **Ekran Görüntüleri** (screenshots), **Videolar** (video links) — each tab backed by its own store and endpoint. The admin panel consolidates all three pending queues under one 'Medya' tab.
_Avoid_: Fanart sekmesi (the pre-Medya name of the single gallery tab)

**Kategori taşıma**:
Admin-only migration of an image item between the Eserler and Ekran Görüntüleri **stores**: file relocation + record rewrite in two JSON stores + URL change, isolated in `api/media-move.php`. A cross-store migration, not a field flip; pending items and videos are never movable. See [ADR 0001](docs/adr/0001-medya-separate-stores-and-link-only-videos.md).
_Avoid_: Kategori değiştirme (implies a unified pool with a category field)

**Streamable bağlantı**:
A video submission that is a **link**, never a file: a platform embed (YouTube / Streamable / Vimeo, normalized to `embedUrl` for iframe playback) or a direct `.mp4/.webm/.ogg` URL (HTML5 `<video>`). Anything else is rejected at submit; no video bytes reach the server. See [ADR 0001](docs/adr/0001-medya-separate-stores-and-link-only-videos.md).
_Avoid_: Video yükleme (revision 1 removed direct video uploads)