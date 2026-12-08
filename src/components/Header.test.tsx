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
 * controls, the brand button's dual-behavior titles, and the overflow
 * trigger on every route. The overflow panel's contents are pinned by
 * HeaderOverflowMenu.test.tsx.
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
    expect(fanart).not.toContain('aria-label="Otomatik Izgara düzeni"');
    expect(fanart).not.toContain('Kadro');
    expect(fanart).not.toContain('Sohbeti');
    expect(fanart).not.toContain('Yayın düzeni URL bağlantısını');
    expect(fanart).not.toContain('Tüm yayınları sustur');
    expect(fanart).not.toContain('Canlı yayıncıları hızlıca');
  });

  it('renders every multiwatch control on the multiwatch route', () => {
    const multiwatch = renderHeader();

    expect(multiwatch).toContain('Konohagakure canlı POV yayınlarını aç'); // village presets
    expect(multiwatch).toContain('Sunagakure canlı POV yayınlarını aç');
    expect(multiwatch).toContain('aria-label="Otomatik Izgara düzeni"');
    expect(multiwatch).toContain('aria-label="2x2 Izgara düzeni"');
    expect(multiwatch).toContain('aria-label="Tiyatro düzeni"');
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

  it('single-sources the layout switcher without viewport-only gating', () => {
    const html = renderHeader();

    // One definition rendered at all widths. The old rule sets — desktop-only
    // `hidden lg:flex` for layout and `hidden md:/sm:inline-flex` fallbacks
    // into the mobile menu for mute/clear/share — are gone; the menu
    // duplicates no longer exist, so each control renders once, everywhere.
    expect(html).not.toContain('hidden lg:flex');
    expect(html).not.toContain('hidden md:inline-flex');
    expect(html).not.toContain('hidden sm:inline-flex');
    expect(html).toContain('aria-label="Otomatik Izgara düzeni"');
    expect(html).toContain('aria-label="2x2 Izgara düzeni"');
    expect(html).toContain('aria-label="Tiyatro düzeni"');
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
