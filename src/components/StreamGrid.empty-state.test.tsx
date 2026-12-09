import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { StreamGrid } from './StreamGrid';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the empty-state showcase (spec: docs/ui-redesign.md §6.2).
 *
 * WHY: the showcase is extracted into its own component so the grid restyle can
 * land on a clean boundary — these tests pin the behavior the extraction must
 * not change: an empty roster still shows the live grid (or the loading/offline
 * panel) plus the quick-add bar and village actions, with live-first ordering.
 */

const roster: StreamItem[] = [
  { id: 'k1', name: 'Hokage POV', channel: 'hokage', platform: 'kick', village: 'konoha', roleTag: 'Hokage' },
  { id: 'k2', name: 'ANBU Lideri', channel: 'anbu', platform: 'twitch', village: 'konoha' },
  { id: 's1', name: 'Kazekage POV', channel: 'kazekage', platform: 'kick', village: 'suna' },
];

const liveStatuses: Record<string, LiveStatusInfo> = {
  k1: { channel: 'hokage', isLive: true, viewers: 1200, title: 'Hokage ofisi', thumbnail: '/t1.jpg' },
  s1: { channel: 'kazekage', isLive: true, viewers: 300 },
};

type GridProps = ComponentProps<typeof StreamGrid>;

const noop = () => {};

function renderGrid(overrides: Partial<GridProps> = {}) {
  const props: GridProps = {
    streams: [],
    rosterStreams: roster,
    statuses: {},
    isStatusLoading: false,
    layoutMode: 'auto',
    focusedStreamId: null,
    onRemoveStream: noop,
    onFocusStream: noop,
    onMoveStream: noop,
    onOpenRoster: noop,
    onLoadVillage: noop,
    onAddStream: noop,
    onAddMultipleStreams: noop,
    onOpenSuggestChannel: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamGrid {...props} />);
}

describe('StreamGrid empty-state showcase', () => {
  it('renders the live showcase with live-first ordering and bulk-watch when channels are live', () => {
    const html = renderGrid({ statuses: liveStatuses });

    expect(html).toContain('Şu Anda Canlı Yayında');
    expect(html).toContain('2 POV');
    expect(html).toContain('Tüm Canlıları İzle (2)');

    // Live channels only, ordered by viewers (sortStreamsLiveFirst): k1 (1200) before s1 (300).
    const hokageIdx = html.indexOf('Hokage POV');
    const kazekageIdx = html.indexOf('Kazekage POV');
    expect(hokageIdx).toBeGreaterThan(-1);
    expect(kazekageIdx).toBeGreaterThan(hokageIdx);
    // Offline roster member is not shown in the live grid.
    expect(html).not.toContain('ANBU Lideri');

    // Viewer count formatted with the Turkish locale.
    expect(html).toContain('1.200');
  });

  it('keeps the quick-add bar and village actions available in the showcase', () => {
    const html = renderGrid({ statuses: liveStatuses });

    expect(html).toContain('Özel kanal ekle');
    expect(html).toContain('Kanalı Aç');
    // Live counts drive the village button labels.
    expect(html).toContain('Konoha Canlı (1)');
    expect(html).toContain('Suna Canlı (1)');
    expect(html).toContain('Kanal Öner');
    expect(html).toContain('Tüm Yayıncı Kadrosunu Aç');
  });

  it('falls back to the offline panel with all-member counts, or the loading notice', () => {
    const offline = renderGrid();
    expect(offline).toContain('Şu Anda Aktif Canlı Yayın Bulunmuyor');
    // Offline-inclusive fallback reads "çevrimdışı dahil", not the juxtaposed
    // "Konoha Tümü" (friction pass A4 — two nouns side by side read as a bug).
    expect(offline).toContain('Konoha — çevrimdışı dahil (2)');
    expect(offline).toContain('Suna — çevrimdışı dahil (1)');

    const loading = renderGrid({ isStatusLoading: true });
    expect(loading).toContain('Yayıncı Durumları Kontrol Ediliyor...');
  });
});
