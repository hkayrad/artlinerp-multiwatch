import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { Header } from './Header';
import { ALL_CONFIG_STREAMS } from '../config/siteConfig';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the rezoned header (spec: docs/ui-redesign.md §6.1/§7).
 *
 * WHY these seams: the rezone moves the multiwatch-only controls into gated
 * zones and repairs two silent visibility bugs — village labels wrapped in
 * `hidden xs:inline` (no `xs` screen exists in tailwind.config.js, so they
 * never rendered) and layout controls duplicated between the desktop bar
 * (`hidden lg:flex`) and the mobile menu (`lg:hidden`). Server-rendered
 * markup is the only observable surface without jsdom, so these tests pin
 * what it can show: route gating, the repaired labels, the single-sourced
 * controls, the narrow-width reachability net, the brand button's
 * dual-behavior titles, and the overflow trigger on every route. The
 * overflow panel's contents are pinned by HeaderOverflowMenu.test.tsx.
 */

type HeaderTestProps = ComponentProps<typeof Header>;

const noop = () => {};

const oneStream: StreamItem = {
  id: 'zade',
  name: 'Akio Akasaki',
  channel: 'zade',
  platform: 'kick',
  village: 'konoha',
};

// Layout-switcher aria-labels (Header.tsx), asserted verbatim by several
// tests — one definition each so a label change updates them all at once.
const LAYOUT_LABELS = {
  auto: 'Otomatik Izgara düzeni',
  grid2x2: '2x2 Izgara düzeni',
  theatre: 'Tiyatro düzeni',
} as const;

function renderHeader(overrides: Partial<HeaderTestProps> = {}) {
  const props: HeaderTestProps = {
    activeRoute: 'multiwatch',
    onNavigateRoute: noop,
    activeVillage: 'all',
    streams: [oneStream],
    allConfigStreams: ALL_CONFIG_STREAMS,
    statuses: {},
    isStatusLoading: false,
    layoutMode: 'auto',
    isChatOpen: false,
    isRosterOpen: false,
    isAllMuted: false,
    onRefreshStatuses: noop,
    onSelectVillage: noop,
    onAddStream: noop,
    onRemoveStream: noop,
    onAddMultipleStreams: noop,
    onChangeLayout: noop,
    onMuteAll: noop,
    onUnmuteAll: noop,
    onClearAll: noop,
    onToggleChat: noop,
    onToggleRoster: noop,
    onShareLink: noop,
    onOpenSuggestChannel: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<Header {...props} />);
}

function liveStatuses(ids: string[]): Record<string, LiveStatusInfo> {
  return Object.fromEntries(ids.map(id => [id, { channel: id, isLive: true }]));
}

describe('Header', () => {
  it('keeps the fanart route slim: brand + route switcher + overflow trigger only', () => {
    const fanart = renderHeader({ activeRoute: 'fanart' });

    // The slim header keeps its identity and navigation.
    expect(fanart).toContain('Artline');
    expect(fanart).toContain('Yayınlar');
    expect(fanart).toContain('Fanart');
    expect(fanart).toContain('Diğer seçenekler ve kısayollar');

    // Spec §3: multiwatch-only controls render on the multiwatch route only —
    // fanart must not show village presets, layout, audio, share or quick switch.
    expect(fanart).not.toContain('Konoha');
    expect(fanart).not.toContain(`aria-label="${LAYOUT_LABELS.auto}"`);
    // Precise roster marker: bare 'Kadro' also occurs inside the overflow
    // menu's 'Kadroya Kanal Öner' item, so it can't pin this control alone.
    expect(fanart).not.toContain('Yayıncı kadrosunu aç / kapat');
    expect(fanart).not.toContain('Sohbeti');
    expect(fanart).not.toContain('Yayın düzeni URL bağlantısını');
    expect(fanart).not.toContain('Tüm yayınları sustur');
    expect(fanart).not.toContain('Canlı yayıncıları hızlıca');
  });

  it('renders every multiwatch control on the multiwatch route', () => {
    const multiwatch = renderHeader();

    expect(multiwatch).toContain('Konohagakure canlı POV yayınlarını aç'); // village presets
    expect(multiwatch).toContain('Sunagakure canlı POV yayınlarını aç');
    expect(multiwatch).toContain(`aria-label="${LAYOUT_LABELS.auto}"`);
    expect(multiwatch).toContain(`aria-label="${LAYOUT_LABELS.grid2x2}"`);
    expect(multiwatch).toContain(`aria-label="${LAYOUT_LABELS.theatre}"`);
    expect(multiwatch).toContain('Tüm yayınları sustur'); // mute-all, streams > 0
    expect(multiwatch).toContain('Tüm yayınları ekrandan kaldır'); // clear-all
    expect(multiwatch).toContain('Kadro');
    expect(multiwatch).toContain('Sohbeti göster');
    expect(multiwatch).toContain('Yayın düzeni URL bağlantısını kopyala');
    expect(multiwatch).toContain('Canlı yayıncıları hızlıca aç veya değiştir');
  });

  it('renders the village labels the broken xs: breakpoint used to hide', () => {
    const html = renderHeader();

    // tailwind.config.js defines no `xs` screen, so any `xs:` class in the
    // header silently never renders. The rezone makes the Konoha/Suna labels
    // unconditional; guard against reintroducing a phantom breakpoint.
    expect(html).not.toContain('xs:');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>Tümü<');
  });

  it('shows live-count badges on the village pills from the status map', () => {
    const konohaIds = ALL_CONFIG_STREAMS.filter(s => s.village === 'konoha').slice(0, 3).map(s => s.id);
    const sunaIds = ALL_CONFIG_STREAMS.filter(s => s.village === 'suna').slice(0, 2).map(s => s.id);
    const html = renderHeader({ statuses: liveStatuses([...konohaIds, ...sunaIds]) });

    expect(html).toContain('>3<'); // Konoha live count
    expect(html).toContain('>2<'); // Suna live count
    expect(html).toContain('>5<'); // Tümü live count
  });

  it('single-sources the layout switcher and keeps controls reachable at narrow widths', () => {
    const html = renderHeader();

    // Single source: each layout control renders exactly once. The old
    // duplication — desktop-only `hidden lg:flex` bar copy vs `lg:hidden`
    // mobile-menu copy — is what this guards against; counting the rendered
    // aria-labels pins "exactly once" without coupling to any one class
    // string that could legitimately appear for unrelated reasons.
    const occurrences = (needle: string) => html.split(needle).length - 1;
    expect(occurrences(`aria-label="${LAYOUT_LABELS.auto}"`)).toBe(1);
    expect(occurrences(`aria-label="${LAYOUT_LABELS.grid2x2}"`)).toBe(1);
    expect(occurrences(`aria-label="${LAYOUT_LABELS.theatre}"`)).toBe(1);

    // The old viewport-only rule sets stay gone: the desktop-only layout
    // gate and the mute/clear/share fallbacks that used to live in the
    // mobile menu. Each control renders once, everywhere, at every width.
    expect(html).not.toContain('hidden lg:flex');
    expect(html).not.toContain('hidden md:inline-flex');
    expect(html).not.toContain('hidden sm:inline-flex');

    // Narrow-width contract (spec §2 "nothing broken at mobile widths"): the
    // single-sourced bar's min-content (~800px+ at 360–414px) exceeds the
    // viewport and body/App clip overflow, so the row must scroll instead —
    // `overflow-x-auto` is the width-agnostic safety net. Zones must not
    // collapse into it: `min-w-0` on the left zone shrank it to 0 while its
    // shrink-0 children overlapped the other zones, making controls
    // unreachable. (The dropdown panels escape the scroller by anchoring to
    // <header>; see the comments in Header.tsx / LiveQuickSwitch.tsx /
    // HeaderOverflowMenu.tsx.)
    expect(html).toContain('overflow-x-auto');
    expect(html).not.toContain('min-w-0');
  });

  it('mounts the overflow menu trigger on every route', () => {
    for (const route of ['multiwatch', 'fanart'] as const) {
      const html = renderHeader({ activeRoute: route });
      // The trigger is the header-side half of the HeaderOverflowMenu
      // integration; the open panel's five items are pinned by its own tests.
      expect(html).toContain('Diğer seçenekler ve kısayollar');
      expect(html).toContain('aria-expanded="false"');
    }
  });

  it('keeps the brand button dual behavior: clear-all on multiwatch, route-return elsewhere', () => {
    // Load-bearing (spec §7): the brand click navigates home from another
    // route, or clears the screen when streams are already loaded. The title
    // is the markup-observable half of that contract.
    const loaded = renderHeader({ streams: [oneStream] });
    expect(loaded).toContain('Ana ekrana dön');

    const onFanart = renderHeader({ activeRoute: 'fanart' });
    expect(onFanart).toContain('Yayınlara dön');

    const empty = renderHeader({ streams: [] });
    expect(empty).not.toContain('Ana ekrana dön');
    expect(empty).not.toContain('Yayınlara dön');
  });
});
