# Artline Multiwatch

Multi-POV stream viewer for the Artline Naruto RP community (Turkish Garry's Mod server): watch Twitch and Kick streams side by side, with roster, chat, standalone media galleries (`/eserler`, `/ekran-goruntuleri`, `/ai-gorseller`, `/videolar`, `/klipler`), and admin surfaces.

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

## Multiwatch

**İzleme grubu**:
A user-named custom POV preset of **Yayıncı** channels (plus an optional layout mode) saved locally, loaded as an exact channel set replacing the current grid.
_Avoid_: Köy ön ayarı (fixed presets for `Konoha`, `Suna`, `Tümü`), Favori listesi

**Favori yayıncı**:
A **Yayıncı** starred by the viewer locally so they float to the top of the roster and empty-state showcase.
_Avoid_: Sabitlenmiş yayın, Takip edilen (no user accounts exist)

**Kanal doğrulama**:
An on-demand admin check in `/admin` that verifies whether a roster channel still exists on Kick or Twitch, flagging unreachable channels without auto-deleting them.
_Avoid_: Otomatik senkronizasyon, Kadro temizliği

## Medya

**Medya rotaları**:
The five standalone media gallery routes — **Eserler** (`/eserler`), **Ekran Görüntüleri** (`/ekran-goruntuleri`), **AI Görseller** (`/ai-gorseller`), **Videolar** (`/videolar`), and **Kick Klipleri** (`/klipler`) — each backed by its own store and endpoint, with legacy `/medya?tab=...` queries mapping to them and all five pending queues consolidated under one 'Medya' tab in `/admin`.
_Avoid_: Medya sekmesi (the superseded single `/medya` 3-tab page), Fanart sekmesi

**AI Görseller**:
The category for AI-generated images, with its own store (`ai-data/`, `uploads/ai/`), endpoint (`api/ai-images.php`) and route. There is no per-upload "AI" checkbox on Eserler / Ekran Görüntüleri: an image is AI because it lives here. Legacy `isAi`-flagged items are migrated with the admin "AI işaretlileri taşı" action. Kartlar keep their own AI disclosure toggle.
_Avoid_: AI filtresi (the superseded in-gallery AI/human filter on Eserler)

**Kategori taşıma**:
Admin-only migration of an image item between the Eserler, Ekran Görüntüleri and AI Görseller **stores**: file relocation + record rewrite in two JSON stores + URL change, isolated in `api/media-move.php`. A cross-store migration, not a field flip; pending items, videos, and Kick clips are never movable. See [ADR 0001](docs/adr/0001-medya-separate-stores-and-link-only-videos.md).
_Avoid_: Kategori değiştirme (implies a unified pool with a category field)

**Video bağlantısı**:
A submission on `/videolar` that is a **link**, never a file: a platform embed (YouTube / Streamable / Vimeo, normalized to `embedUrl`) or a direct `.mp4/.webm/.ogg` URL; Streamable links may also be mirrored to YouTube asynchronously via `api/video-mirror.php`. No video bytes reach the web server. See [ADR 0001](docs/adr/0001-medya-separate-stores-and-link-only-videos.md).
_Avoid_: Video yükleme (revision 1 removed direct video uploads)

**Kick klibi**:
A link-only Kick clip submission on `/klipler`, stored in `clips-data/` with metadata and HLS stream URL resolved from Kick's clip API (`api/clips.php`).
_Avoid_: Video bağlantısı (lives in `/videolar`, not `/klipler`)

**Öne çıkan**:
An admin-pinned media item across the **Medya rotaları** that surfaces in gallery highlight strips and below live POVs on the empty Multiwatch showcase.
_Avoid_: Sabitli medya, Popüler (no voting/popularity counters exist)

**İçerik sahibi**:
The original creator credited on a **Video bağlantısı** (distinct from an optional **Gönderen** who submitted the link to the site); parallel to **Çizer** on Eserler, **Çeken** on Ekran Görüntüleri, and **Yayıncı** + **Klipçi** on **Kick klibi**.
_Avoid_: Yükleyici (ambiguous between original creator and community submitter)

**Gönderen**:
The community member who submitted a **Video bağlantısı** when different from its **İçerik sahibi**.
_Avoid_: Yükleyici, Çizer