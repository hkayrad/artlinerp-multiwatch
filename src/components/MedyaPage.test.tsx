import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import {
  FanartGallery,
  VideoSection,
  VideoGallery,
  ClipGallery,
  StandaloneImagePage,
  StandaloneVideoPage,
  StandaloneClipPage,
  VIDEO_SECTION_COPY,
  CLIP_SECTION_COPY,
} from './MedyaPage';
import { parseAppRoute } from '../hooks/useAppRoute';
import { MEDYA_SOURCES } from '../utils/medyaSourceMeta';
import type { FanartItem } from '../types/fanart';
import type { KickClipItem, VideoItem } from '../types/media';

/**
 * Characterization of the Medya page (#32/#34) — the fanart gallery restyle
 * pins (spec: docs/ui-redesign.md §4.2/§4.3/§4.5/§6.4, ticket #13) migrated
 * 1:1 from FanartPage.test.tsx when #34 dissolved FanartPage into MedyaPage,
 * plus the new tab surface (?tab= sync, tab bar, admin-session gating).
 *
 * WHY these seams: the page's gallery data arrives via useEffect, which
 * renderToStaticMarkup never runs — the page-level render is therefore
 * pinned at its initial isLoading state (tab bar, action bar, filter pills,
 * search, skeleton) and its initial isAdmin=false (visitor surface). The
 * error/empty/grid states and the village badges only exist once items
 * arrive, so the gallery body stays the pure presentational seam
 * (FanartGallery) that takes the state as props — the repo's logic-only
 * convention, same as EmptyStateShowcase (ticket #7). The ?tab= mapping is
 * pure and tested directly; the replaceState call itself needs a DOM — the
 * same documented gap as the rest of the repo's state-gated surfaces.
 *
 * The empty-state copy moved into MEDYA_SOURCES (per-source parameterization,
 * D4): the fanart strings stay verbatim, the screenshots mirror is pinned at
 * config level because tab switching (the only way to reach it in SSR) needs
 * a DOM.
 */

const noop = () => {};

/** The opening tag of the first button whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

function makeItem(overrides: Partial<FanartItem> & Pick<FanartItem, 'id'>): FanartItem {
  return {
    filename: `${overrides.id}.png`,
    url: `/uploads/${overrides.id}.png`,
    title: `Eser ${overrides.id}`,
    artist: 'Çizer',
    village: 'genel',
    createdAt: '2026-03-05T12:00:00.000Z',
    uploadedBy: 'admin',
    ...overrides,
  };
}

function renderPage() {
  return renderToStaticMarkup(<StandaloneImagePage source="fanart" onNotify={noop} />);
}

function renderGallery(overrides: Partial<ComponentProps<typeof FanartGallery>> = {}) {
  const props: ComponentProps<typeof FanartGallery> = {
    isLoading: false,
    loadError: null,
    items: [],
    filteredItems: [],
    emptyTitle: MEDYA_SOURCES.fanart.emptyTitle,
    emptyHint: MEDYA_SOURCES.fanart.emptyHint,
    onOpenItem: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<FanartGallery {...props} />);
}

describe('Legacy /medya?tab= route mapping & source copy', () => {
  it('maps legacy /medya?tab= queries to standalone media routes', () => {
    expect(parseAppRoute('/medya', '')).toBe('eserler');
    expect(parseAppRoute('/medya', '?tab=eserler')).toBe('eserler');
    expect(parseAppRoute('/medya', '?tab=ekran-goruntuleri')).toBe('ekran-goruntuleri');
    expect(parseAppRoute('/ai-gorseller')).toBe('ai-gorseller');
    expect(parseAppRoute('/medya', '?tab=ai')).toBe('ai-gorseller');
    expect(parseAppRoute('/medya', '?tab=videolar')).toBe('videolar');
    expect(parseAppRoute('/medya', '?tab=klipler')).toBe('klipler');
    expect(parseAppRoute('/medya', '?tab=bogus')).toBe('eserler');
    expect(parseAppRoute('/medya', '?tab=')).toBe('eserler');
  });

  it('pins the screenshots source copy until the route is DOM-reachable', () => {
    expect(MEDYA_SOURCES.screenshots.title).toBe('Artline Ekran Görüntüleri');
    expect(MEDYA_SOURCES.screenshots.submitLabel).toBe('Ekran Görüntüsü Gönder');
    expect(MEDYA_SOURCES.screenshots.emptyTitle).toBe('Henüz yayınlanmış ekran görüntüsü yok');
    expect(MEDYA_SOURCES.screenshots.pendingToast).toContain('Ekran Görüntüsü gönderiniz alındı!');
    expect(MEDYA_SOURCES.fanart.title).toBe('Artline Fanart Galerisi');
    expect(MEDYA_SOURCES.fanart.submitLabel).toBe('Fanart Gönder');
    expect(MEDYA_SOURCES.fanart.moveTargets.map((t) => t.label)).toEqual([
      'Ekran Görüntüleri',
      'AI Görseller',
    ]);
    expect(MEDYA_SOURCES.screenshots.moveTargets.map((t) => t.label)).toEqual([
      'Eserler',
      'AI Görseller',
    ]);
    expect(MEDYA_SOURCES.ai.title).toBe('Artline AI Görseller');
    expect(MEDYA_SOURCES.ai.moveTargets.map((t) => t.label)).toEqual([
      'Eserler',
      'Ekran Görüntüleri',
    ]);
  });
});

describe('StandaloneImagePage initial state & gating (SSR)', () => {
  it('pins the page shell at the comfy whitespace steps', () => {
    const html = renderPage();
    expect(html).toContain('p-6 sm:p-8');
    expect(html).toContain('max-w-7xl mx-auto space-y-6');
  });

  it('renders the default image section at its initial loading state', () => {
    const html = renderPage();
    // The dissolved FanartPage header rides inside the default (Eserler)
    // section — identity + intro copy stay verbatim (Turkish, §12).
    expect(html).toContain('Artline Fanart Galerisi');
    expect(html).toContain('Topluluğun çizimleri ve RP sahne çalışmaları. Kendi eserini gönder veya galeriyi keşfet.');
    expect(html).toContain('title="Galeriyi yenile"');

    const ctaTag =
      (html.match(/<button[^>]*>/g) ?? []).find(
        t => t.includes('bg-orange-600') && t.includes('h-10')
      ) ?? '';
    expect(ctaTag).toContain('rounded-lg');
    expect(html).toContain('>Fanart Gönder<');

    // §4.5: comfy controls — the CTA and the refresh chip lift to h-10.
    expect(buttonTag(html, 'Galeriyi yenile')).toContain('h-10 w-10');
  });

  it('keeps the village filter pills with labels, counts and the active village treatment', () => {
    const html = renderPage();
    // §6.4: the pill filter stays; labels come from VILLAGE_META (ticket #1
    // consolidation), counts ride the pills (zero on the initial load).
    expect(html).toContain('>Tümü<');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Genel<');
    expect(html.match(/>0</g)?.length).toBeGreaterThanOrEqual(4);

    // Active pill (Tümü is the default) carries the orange active treatment;
    // inactive village pills keep their VILLAGE_META hover tint — the
    // Header/RosterDrawer chip convention (§4.3 allows village tints on chips).
    expect(html).toContain('bg-orange-500 text-white font-bold border-orange-400');
    expect(html).toContain('hover:text-emerald-400');
    expect(html).toContain('hover:text-amber-400');

    // §4.5: pills lift from h-8 px-3 to h-9 px-3.5.
    expect(buttonTag(html, 'hover:text-emerald-400')).toContain('h-9 px-3.5');
  });

  it('keeps the search field and lifts it to a comfortable control size', () => {
    const html = renderPage();
    const inputTag = html.match(/<input[^>]*>/)?.[0] ?? '';
    // §6.4: search stays; the Turkish placeholder is existing vocabulary.
    expect(inputTag).toContain('type="search"');
    expect(html).toContain('placeholder="Başlık veya çizer ara..."');
    // §4.5 + §4.2: h-9/text-xs cramped control -> h-10/text-sm comfortable one.
    expect(inputTag).toContain('h-10');
    expect(inputTag).toContain('text-sm');
    expect(inputTag).not.toContain('text-xs');
  });

  it('renders the skeleton state with the responsive grid while loading', () => {
    const html = renderPage();
    // Static render lands on the initial isLoading state: the skeleton is the
    // page-level observable of the three states the ticket must keep (§6.4).
    expect(html.match(/animate-pulse/g)).toHaveLength(8);
    // Responsive grid contract preserved — same column set the loaded grid uses.
    expect(html).toContain('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4');
    // §4.5: comfy gap (gap-4 -> gap-5 sm:gap-6) and taller placeholders.
    expect(html).toContain('gap-5 sm:gap-6');
    expect(html).toContain('h-72');
  });

  it('starts on the visitor surface — admin gating resolves after mount', () => {
    const html = renderPage();
    // The getAdminSession effect never runs under renderToStaticMarkup, so
    // SSR pins the initial isAdmin=false: no admin publish titles, no delete
    // chrome. The admin half of the gating (auto-approve modal titles) is
    // pinned at FanartUploadModal.test — the session→isAdmin wiring itself
    // needs a DOM (documented gap, same as the repo's other effects).
    expect(html).not.toContain('Doğrudan');
    expect(html).not.toContain('Eseri sil');
    expect(html).not.toContain('>Sil<');
    // The admin move control (#35) is equally absent on the visitor surface.
    expect(html).not.toContain('Taşı:');
  });
});

describe('FanartGallery states & badges (§6.4 + §4.3)', () => {
  it('keeps the error state on the rose semantic with the server hint', () => {
    const html = renderGallery({ loadError: 'Sunucu hatası (500)' });
    // §4.3: rose stays the semantic error color.
    expect(html).toContain('border-rose-500/30');
    expect(html).toContain('text-rose-300');
    // Kept copy: the error message plus the local-server hint, verbatim.
    expect(html).toContain('Sunucu hatası (500)');
    expect(html).toContain('Yerel geliştirme için Docker Apache');
    expect(html).toContain('npm run preview:apache');
  });

  it('keeps the empty state and distinguishes an empty gallery from a no-match filter', () => {
    // The two copies carry different user guidance (upload vs re-filter);
    // collapsing them would lose the kept empty state's behavior (§6.4).
    const emptyGallery = renderGallery();
    expect(emptyGallery).toContain('Henüz yayınlanmış fanart yok');
    expect(emptyGallery).toContain('İlk çalışmayı göndermek için yukarıdaki Fanart Gönder butonunu kullanın.');

    const noMatch = renderGallery({
      items: [makeItem({ id: 'a1', village: 'konoha' })],
      filteredItems: [],
    });
    expect(noMatch).toContain('Aramayla eşleşen eser bulunamadı');
    expect(noMatch).toContain('Farklı bir köy filtresi veya arama kelimesi deneyin.');

    // §4.5: the empty card breathes more (py-16 -> py-20).
    expect(emptyGallery).toContain('py-20');
  });

  it('renders the grid with village badges from the shared Badge primitive', () => {
    const konoha = makeItem({
      id: 'k1',
      village: 'konoha',
      title: 'Yağmur Sonrası',
      artist: 'Hokage Çizeri',
      description: 'Konoha yağmurdan sonra.',
    });
    const suna = makeItem({ id: 's1', village: 'suna', title: 'Çöl Rüzgârı', artist: 'Gaara' });
    const genel = makeItem({ id: 'g1', village: 'genel' });
    const html = renderGallery({ items: [konoha, suna, genel], filteredItems: [konoha, suna, genel] });

    // One article per item, wrapped in the responsive grid.
    expect(html.match(/<article/g)).toHaveLength(3);
    // Badge tints are consumed from VILLAGE_META via the Badge village
    // variant — never re-declared in the page (§5.2/§6.4).
    expect(html).toContain('bg-emerald-500/15 text-emerald-300 border-emerald-500/40');
    expect(html).toContain('bg-amber-500/15 text-amber-300 border-amber-500/40');
    expect(html).toContain('bg-orange-500/15 text-orange-300 border-orange-500/40');
    // The badge keeps its emblem + label, positioned over the artwork.
    expect(html).toContain('absolute top-2.5 left-2.5 backdrop-blur-sm');
    // Card meta stays: title, artist and the tr-TR formatted date.
    expect(html).toContain('Yağmur Sonrası');
    expect(html).toContain('Hokage Çizeri');
    expect(html).toContain('05 Mar 2026');
    // Lightbox trigger keeps its per-item aria-label (1:1 behavior).
    expect(html).toContain('aria-label="Yağmur Sonrası eserini büyüt"');
    // Perf contracts kept: content-visibility cards + eager first images.
    expect(html).toContain('fanart-card-cv');
    expect(html).toContain('loading="eager"');

    const aiHtml = renderGallery({
      items: [konoha],
      filteredItems: [{ ...konoha, isAi: true, aiSource: 'NovelAI' }],
    });
    expect(aiHtml).toContain('>AI<');
    expect(aiHtml).toContain('Yapay Zeka (NovelAI)');
  });

  it('renders the move control on cards only when the admin control is passed', () => {
    // #35, D3: the card control is presence-gated — the page passes
    // moveControls only when isAdmin, so visitors never render the button.
    // The label names the destination category ("Taşı: ...").
    const item = makeItem({ id: 'k1', village: 'konoha', title: 'Yağmur Sonrası' });
    const withMove = renderGallery({
      items: [item],
      filteredItems: [item],
      moveControls: [{ label: 'Ekran Görüntüleri', onMove: noop }],
    });
    expect(withMove).toContain('title="Taşı"');
    expect(withMove).toContain('aria-label="Yağmur Sonrası — Taşı"');
    expect(withMove).toContain('aria-haspopup="menu"');
    // Sits top-right over the artwork; the village badge owns the top-left.
    expect(withMove).toContain('absolute top-2.5 right-2.5');
    // Neutral chrome — move is not a danger action (§4.3 keeps rose for delete).
    const moveBtn =
      (withMove.match(/<button[^>]*top-2\.5 right-2\.5[^>]*>/g) ?? [])[0] ?? '';
    expect(moveBtn).not.toContain('rose');

    // Without the control (visitor surface) no move chrome renders at all.
    const withoutMove = renderGallery({ items: [item], filteredItems: [item] });
    expect(withoutMove).not.toContain('Taşı:');
    expect(withoutMove).not.toContain('top-2.5 right-2.5');
  });

  it('keeps village colors confined to the badges on card chrome (§4.3)', () => {
    const konoha = makeItem({ id: 'k1', village: 'konoha' });
    const suna = makeItem({ id: 's1', village: 'suna' });
    const html = renderGallery({ items: [konoha, suna], filteredItems: [konoha, suna] });
    // Annotated string[]: `match() ?? []` infers `RegExpMatchArray | []`,
    // whose elements would be `string | undefined`.
    const articles: string[] = html.match(/<article[\s\S]*?<\/article>/g) ?? [];
    expect(articles).toHaveLength(2);

    // §4.3 confines emerald/amber to village badges: strip each card's badge
    // opening tag, then no village tint may remain in the card chrome
    // (container, hover border, title, artist, meta, description).
    const konohaCard = articles[0];
    const sunaCard = articles[1];
    const konohaBadge = konohaCard.match(/<span[^>]*bg-emerald-500\/15[^>]*>/)?.[0] ?? '';
    const sunaBadge = sunaCard.match(/<span[^>]*bg-amber-500\/15[^>]*>/)?.[0] ?? '';
    expect(konohaBadge).not.toBe('');
    expect(sunaBadge).not.toBe('');
    expect(konohaCard.replace(konohaBadge, '')).not.toContain('emerald-');
    expect(sunaCard.replace(sunaBadge, '')).not.toContain('amber-');

    // Card chrome accents ride the orange family (single primary accent).
    expect(html).toContain('hover:border-orange-500/50');
  });
});

describe('FanartGallery comfy density (§4.5 + §4.2)', () => {
  it('lifts cards and type to comfortable steps', () => {
    const item = makeItem({ id: 'k1', village: 'konoha', description: 'Konoha sonrası.' });
    const html = renderGallery({ items: [item], filteredItems: [item] });
    // Image-first open metadata below thumbnail with clean rhythm.
    expect(html).toContain('pt-3 px-0.5 space-y-1');
    // §4.2: the 9–11px floor is the exception, not the rule — the card title
    // steps up from text-xs and the meta/description from text-[11px].
    expect(html).toContain('text-sm sm:text-base font-bold');
    expect(html).toContain('justify-between gap-2 text-xs');
    expect(html).toContain('text-xs text-slate-400 line-clamp-2');
  });
});

describe('Videolar section (#37, revision 1)', () => {
  function makeVideo(overrides: Partial<VideoItem> & Pick<VideoItem, 'id'>): VideoItem {
    return {
      title: `Video ${overrides.id}`,
      uploader: 'Yükleyici',
      village: 'genel',
      linkUrl: 'https://youtu.be/dQw4w9WgXcQ',
      sourceType: 'embed',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      createdAt: '2026-03-05T12:00:00.000Z',
      uploadedBy: 'visitor',
      ...overrides,
    };
  }

  function renderVideoGallery(
    overrides: Partial<ComponentProps<typeof VideoGallery>> = {}
  ) {
    const props: ComponentProps<typeof VideoGallery> = {
      isLoading: false,
      loadError: null,
      items: [],
      filteredItems: [],
      emptyTitle: VIDEO_SECTION_COPY.emptyTitle,
      emptyHint: VIDEO_SECTION_COPY.emptyHint,
      onOpenItem: noop,
      ...overrides,
    };
    return renderToStaticMarkup(<VideoGallery {...props} />);
  }

  it('pins the section copy until the tab is DOM-reachable', () => {
    // Same parameterization precedent as MEDYA_SOURCES: the video section's
    // user-visible copy is the SSR-reachable config surface (reaching the
    // tab needs a DOM), mirroring the image tabs' sentence structure (§12).
    expect(VIDEO_SECTION_COPY.title).toBe('Artline Video Galerisi');
    expect(VIDEO_SECTION_COPY.submitLabel).toBe('Video Gönder');
    expect(VIDEO_SECTION_COPY.searchPlaceholder).toBe('Başlık veya yükleyici ara...');
    expect(VIDEO_SECTION_COPY.emptyTitle).toBe('Henüz yayınlanmış video yok');
    expect(VIDEO_SECTION_COPY.pendingToast).toContain('Video gönderiniz alındı!');
  });

  it('renders the video section at its initial loading state', () => {
    const html = renderToStaticMarkup(<VideoSection isAdmin={false} onNotify={noop} />);
    // Header identity + intro (Turkish, §12) — same shape as the image
    // sections' headers.
    expect(html).toContain('Artline Video Galerisi');
    expect(html).toContain('Topluluğun oyun videoları ve highlight montajları.');
    // The CTA + refresh chip ride the same h-10 lift as the image sections.
    expect(html).toContain('>Video Gönder<');
    expect(buttonTag(html, 'Galeriyi yenile')).toContain('h-10 w-10');
    // Village pills + search — the shared filter bar (same pattern as #34).
    expect(html).toContain('>Tümü<');
    expect(html).toContain('placeholder="Başlık veya yükleyici ara..."');
    // Skeleton while loading (8 pulsing aspect-video tiles).
    expect(html.match(/animate-pulse/g)).toHaveLength(8);
  });

  it('renders thumbnails for videos with thumbnail sources and play placeholders for direct videos', () => {
    const embed = makeVideo({ id: 'v1', title: 'Konoha Düellosu', village: 'konoha' });
    const direct = makeVideo({
      id: 'v2',
      title: 'Çöl Kaydı',
      village: 'suna',
      sourceType: 'direct',
      embedUrl: undefined,
      linkUrl: 'https://cdn.example.com/a.mp4',
      description: 'Gece kaydı.',
    });
    const html = renderVideoGallery({ items: [embed, direct], filteredItems: [embed, direct] });

    // YouTube card renders its derived thumbnail via OptimizedImage; direct .mp4 stays placeholder-only.
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).toContain('src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"');
    expect(html.match(/<article/g)).toHaveLength(2);
    // Play overlay + per-item open label; village badges from the shared meta.
    expect(html).toContain('aria-label="Konoha Düellosu videosunu oynat"');
    expect(html).toContain('bg-emerald-500/15 text-emerald-300 border-emerald-500/40');
    expect(html).toContain('bg-amber-500/15 text-amber-300 border-amber-500/40');
    // Card meta: title, uploader (D8 rename), date, description.
    expect(html).toContain('Konoha Düellosu');
    expect(html).toContain('Yükleyici');
    expect(html).toContain('05 Mar 2026');
    expect(html).toContain('Gece kaydı.');
    // Official YouTube attribution link renders on YouTube cards only (inline SVG, no <img> inside badge).
    expect(html).toContain('Konoha Düellosu — YouTube&#x27;da izle');
    expect(html).not.toContain('Çöl Kaydı — YouTube&#x27;da izle');
  });

  it('keeps the four gallery states and the video vocabulary', () => {
    // Error state rides the same rose semantic + server hint as FanartGallery.
    const error = renderVideoGallery({ loadError: 'Sunucu hatası (500)' });
    expect(error).toContain('border-rose-500/30');
    expect(error).toContain('npm run preview:apache');

    // Empty vs no-match distinction (same behavior as the image grid).
    const empty = renderVideoGallery();
    expect(empty).toContain('Henüz yayınlanmış video yok');
    expect(
      empty
    ).toContain('İlk video bağlantısını göndermek için yukarıdaki Video Gönder butonunu kullanın.');
    const noMatch = renderVideoGallery({
      items: [makeVideo({ id: 'v1' })],
      filteredItems: [],
    });
    expect(noMatch).toContain('Aramayla eşleşen video bulunamadı');

    // Skeleton state: 8 pulsing tiles.
    const loading = renderVideoGallery({ isLoading: true });
    expect(loading.match(/animate-pulse/g)).toHaveLength(8);
  });

  it('carries no move chrome on video cards (D3)', () => {
    // D3: category moves apply to the image domains only — the video grid
    // must never render the move control, admin or visitor.
    const item = makeVideo({ id: 'v1', village: 'konoha' });
    const html = renderVideoGallery({ items: [item], filteredItems: [item] });
    expect(html).not.toContain('Taşı:');
    expect(html).not.toContain('top-2.5 right-2.5');
  });
});

function makeClip(overrides: Partial<KickClipItem> & Pick<KickClipItem, 'id'>): KickClipItem {
  return {
    title: `Klip ${overrides.id}`,
    uploader: 'Yükleyici',
    village: 'genel',
    linkUrl: `https://kick.com/zade/clips/${overrides.id}`,
    sourceType: 'direct',
    clipId: overrides.id,
    channelSlug: 'zade',
    thumbnailUrl: 'https://clips.kick.com/clips/thumb.webp',
    streamUrl: 'https://clips.kick.com/clips/playlist.m3u8',
    duration: 75,
    createdAt: '2026-12-10T10:00:00.000Z',
    uploadedBy: 'visitor',
    ...overrides,
  };
}

describe('ClipGallery & Standalone media pages (#Kick clips standalone pages)', () => {
  it('renders the Kick clips header, CTA, and standalone page wrapper without cross-tab bar', () => {
    const html = renderToStaticMarkup(<StandaloneClipPage onNotify={noop} />);
    expect(html).toContain('Artline Kick Klipleri');
    expect(html).toContain(CLIP_SECTION_COPY.intro);
    expect(html).toContain('>Klip Gönder<');
    // Standalone page has no multi-tab Medya switcher bar.
    expect(html).not.toContain('aria-label="Medya kategorileri"');
    expect(html.match(/animate-pulse/g)).toHaveLength(8);
  });

  it('renders StandaloneImagePage and StandaloneVideoPage cleanly', () => {
    const eserHtml = renderToStaticMarkup(<StandaloneImagePage source="fanart" onNotify={noop} />);
    expect(eserHtml).toContain(MEDYA_SOURCES.fanart.title);
    expect(eserHtml).not.toContain('aria-label="Medya kategorileri"');

    const ssHtml = renderToStaticMarkup(
      <StandaloneImagePage source="screenshots" onNotify={noop} />
    );
    expect(ssHtml).toContain(MEDYA_SOURCES.screenshots.title);
    expect(ssHtml).not.toContain('aria-label="Medya kategorileri"');

    const videoHtml = renderToStaticMarkup(<StandaloneVideoPage onNotify={noop} />);
    expect(videoHtml).toContain('Artline Video Galerisi');
    expect(videoHtml).not.toContain('aria-label="Medya kategorileri"');
  });

  it('renders clip thumbnails, formatted durations, and @channelSlug badges in ClipGallery', () => {
    const clip = makeClip({
      id: 'clip_111',
      title: 'Konoha Savunması',
      village: 'konoha',
      channelSlug: 'zade',
      duration: 75,
    });
    const html = renderToStaticMarkup(
      <ClipGallery
        isLoading={false}
        loadError={null}
        items={[clip]}
        filteredItems={[clip]}
        emptyTitle={CLIP_SECTION_COPY.emptyTitle}
        emptyHint={CLIP_SECTION_COPY.emptyHint}
        onOpenItem={noop}
      />
    );
    expect(html).toContain('src="https://clips.kick.com/clips/thumb.webp"');
    expect(html).toContain('aria-label="Konoha Savunması klibini oynat"');
    expect(html).toContain('>1:15<');
    expect(html).toContain('>@zade<');
    expect(html).toContain('Konoha Savunması');
  });

  it('renders sort control and omits any Öne Çıkanlar strip or badges', () => {
    const sample = makeItem({ id: 'f-star', title: 'Yıldızlı Eser' });
    const galleryHtml = renderGallery({ items: [sample], filteredItems: [sample] });
    expect(galleryHtml).not.toContain('Öne Çıkanlar');
    expect(galleryHtml).not.toContain('Öne Çıkan');

    const pageHtml = renderPage();
    expect(pageHtml).toContain('aria-label="Sıralama"');
    expect(pageHtml).toContain('>En Yeni<');
    expect(pageHtml).toContain('>En Eski<');
    expect(pageHtml).toContain('>Rastgele<');
  });

  it('wraps standalone pages in a <main> landmark with an <h1> and accessible refresh button', () => {
    const eserHtml = renderPage();
    expect(eserHtml).toContain('<main ');
    expect(eserHtml).toContain('<h1 ');
    expect(eserHtml).toContain('aria-label="Galeriyi yenile"');

    const videoHtml = renderToStaticMarkup(<StandaloneVideoPage onNotify={noop} />);
    expect(videoHtml).toContain('<main ');
    expect(videoHtml).toContain('<h1 ');
    expect(videoHtml).toContain('aria-label="Galeriyi yenile"');
  });

  it('renders upload and filter-reset CTAs inside gallery empty states when handlers are supplied', () => {
    const emptyHtml = renderGallery({
      submitLabel: 'Fanart Gönder',
      onOpenSubmit: noop,
    });
    expect(emptyHtml).toContain('>Fanart Gönder<');

    const noMatchHtml = renderGallery({
      items: [makeItem({ id: 'a1' })],
      filteredItems: [],
      onResetFilters: noop,
    });
    expect(noMatchHtml).toContain('>Filtreleri Sıfırla<');
  });
});