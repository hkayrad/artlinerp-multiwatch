import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { Header } from './Header';
import { ALL_CONFIG_STREAMS } from '../config/siteConfig';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the post-rail header (spec:
 * docs/redesign-from-scratch.md §3.1/§3.2, ticket 1 of the ground-up
 * redesign).
 *
 * WHY these seams: ticket 1 moved the navigation duties (brand, route
 * switcher, overflow menu) to the NavRail and dropped their props from
 * Header; App renders the bar on the multiwatch route only, so the route
 * gating itself is not SSR-observable here. What the pins guard is the two
 * halves of that contract: (a) no navigation remnants survive in the bar —
 * the rail is the single navigation source — and (b) every multiwatch
 * workspace control still renders exactly once until ticket 2 moves them
 * to the Toolbar and deletes this file. The overflow popover's contents are
 * pinned by RailOverflowMenu.test.tsx; the rail's own structure by
 * NavRail.test.tsx.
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
    ...overrides,
  };
  return renderToStaticMarkup(<Header {...props} />);
}

function liveStatuses(ids: string[]): Record<string, LiveStatusInfo> {
  return Object.fromEntries(ids.map(id => [id, { channel: id, isLive: true }]));
}

describe('Header (post-rail workspace bar)', () => {
  it('keeps no navigation remnants — the rail is the single navigation source', () => {
    const html = renderHeader();

    // Brand lockup, route switcher and overflow trigger all moved to the
    // NavRail (spec §3.1). None of their markers may survive in the bar.
    expect(html).not.toContain('Artline');
    expect(html).not.toContain('Sayfa seçimi');
    expect(html).not.toContain('>Yayınlar<');
    expect(html).not.toContain('>Fanart<');
    expect(html).not.toContain('Diğer seçenekler ve kısayollar');
    // The creator lockup (logo alt + name) lived in the brand/overflow too.
    expect(html).not.toContain('HKD');
  });

  it('renders every multiwatch workspace control', () => {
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
    // bar's min-content exceeds a 360–414px viewport and body/App clip
    // overflow, so the row must scroll instead — `overflow-x-auto` is the
    // width-agnostic safety net. Zones must not collapse into it: `min-w-0`
    // on a zone would shrink it to 0 while its shrink-0 children overlapped
    // the other zones, making controls unreachable. (The dropdown panels
    // escape the scroller by anchoring to <header>; see the comments in
    // Header.tsx / LiveQuickSwitch.tsx.)
    expect(html).toContain('overflow-x-auto');
    expect(html).not.toContain('min-w-0');
  });
});