import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { FanartPage, FanartGallery } from './FanartPage';
import type { FanartItem } from '../types/fanart';

/**
 * Characterization of the fanart gallery restyle (spec: docs/ui-redesign.md
 * §4.2/§4.3/§4.5/§6.4, ticket #13).
 *
 * WHY these seams: FanartPage's gallery data arrives via useEffect, which
 * renderToStaticMarkup never runs — the page-level render is therefore
 * pinned at its initial isLoading state (action bar, filter pills, search,
 * skeleton). The error/empty/grid states and the village badges only exist
 * once items arrive, so the gallery body is extracted as a pure
 * presentational seam (FanartGallery) that takes the state as props — the
 * repo's logic-only convention, same as EmptyStateShowcase (ticket #7).
 * The pins encode the ticket's acceptance criteria: filters/search/grid and
 * all three states preserved (§6.4), village badges via the shared Badge
 * primitive with village colors confined to badges (§4.3/§5.2), and the
 * comfy-density/whitespace lift (§4.5, §4.2 type floor).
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
  return renderToStaticMarkup(<FanartPage onNotify={noop} />);
}

function renderGallery(overrides: Partial<ComponentProps<typeof FanartGallery>> = {}) {
  const props: ComponentProps<typeof FanartGallery> = {
    isLoading: false,
    loadError: null,
    items: [],
    filteredItems: [],
    onOpenItem: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<FanartGallery {...props} />);
}

describe('FanartPage action bar & filters (§6.4 preserved)', () => {
  it('keeps the title, the refresh chip and the primary Fanart Gönder CTA', () => {
    const html = renderPage();
    // Identity + intro copy stay verbatim (Turkish, §12 vocabulary — no new terms).
    expect(html).toContain('Artline Fanart Galerisi');
    expect(html).toContain('Topluluğun çizimleri ve RP sahne çalışmaları. Kendi eserini gönder veya galeriyi keşfet.');
    expect(html).toContain('title="Galeriyi yenile"');

    // §4.3: orange is the single primary accent — the CTA rides the shared
    // primary Button instead of hand-rolled orange markup with a bespoke shadow.
    const ctaTag = buttonTag(html, 'bg-orange-600');
    expect(ctaTag).toContain('rounded-lg');
    expect(html).toContain('>Fanart Gönder<');

    // §4.5: comfy controls — the CTA and the refresh chip lift to h-10
    // (from the cramped h-9 row).
    expect(ctaTag).toContain('h-10');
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
  it('lifts the page shell to more whitespace', () => {
    const html = renderPage();
    // p-4 sm:p-6 -> p-6 sm:p-8 and the section rhythm space-y-6 -> space-y-8.
    expect(html).toContain('p-6 sm:p-8');
    expect(html).toContain('max-w-7xl mx-auto space-y-8');
  });

  it('lifts cards and type to comfortable steps', () => {
    const item = makeItem({ id: 'k1', village: 'konoha', description: 'Konoha sonrası.' });
    const html = renderGallery({ items: [item], filteredItems: [item] });
    // Card padding p-3 -> p-4 with roomier internal rhythm.
    expect(html).toContain('p-4 space-y-1.5');
    // §4.2: the 9–11px floor is the exception, not the rule — the card title
    // steps up from text-xs and the meta/description from text-[11px].
    expect(html).toContain('text-sm sm:text-base font-bold');
    expect(html).toContain('justify-between gap-2 text-xs');
    expect(html).toContain('text-xs text-slate-400 line-clamp-2');
  });
});
