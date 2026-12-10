import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { StreamGrid } from './StreamGrid';
import type { StreamItem } from '../config/siteConfig';

/**
 * Characterization of the multiwatch grid restyle (spec: docs/ui-redesign.md
 * §4.5/§6.2, ticket #7).
 *
 * WHY these pins: the restyle must (a) compute the theatre grid's column
 * tracks as static classes instead of imperative inline styles — inline stays
 * only where genuinely dynamic (row repeat count, sticky main span/height);
 * (b) keep every layout mode (auto / 2x2 / theatre) producing its grid
 * classes; (c) keep passing slot numbers 1–9 to the tiles, because the
 * keyboard shortcut 1–9 in App.tsx act on that slot order; and
 * (d) widen the compact-density gaps without crowding the single-stream view.
 *
 * Server-rendered markup is the only observable surface without jsdom; with
 * no `window`, the grid measures 1280×752 (split theatre), and tests that
 * need another canvas width stub `window` around the render.
 */

type GridProps = ComponentProps<typeof StreamGrid>;

const noop = () => {};

function streams(count: number): StreamItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `s${i + 1}`,
    name: `Yayıncı ${i + 1}`,
    channel: `kanal${i + 1}`,
    platform: 'kick' as const,
    village: 'diger' as const,
  }));
}

function renderGrid(overrides: Partial<GridProps> = {}) {
  const props: GridProps = {
    streams: [],
    rosterStreams: [],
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

/** Render with a stubbed `window` so the SSR size initializer measures `win`. */
function withWindow<T>(win: { innerWidth: number; innerHeight: number }, fn: () => T): T {
  const g = globalThis as { window?: unknown };
  const prev = g.window;
  g.window = { ...win, location: { hostname: 'localhost' } };
  try {
    return fn();
  } finally {
    if (prev === undefined) {
      delete g.window;
    } else {
      g.window = prev;
    }
  }
}

describe('StreamGrid theatre layout computation', () => {
  it('computes theatre column tracks as static classes, inline only for dynamic values', () => {
    // SSR default canvas: 1280px wide → split theatre, 1 secondary column.
    const html = renderGrid({ layoutMode: 'theatre', streams: streams(3) });

    // Column tracks: a fixed variant set → Tailwind class, not an inline style.
    expect(html).toContain('grid-cols-[minmax(0,2fr)_minmax(0,1fr)]');
    expect(html).not.toContain('grid-template-columns');

    // Row tracks depend on the (unbounded) stream count → genuinely dynamic,
    // inline stays. 3 streams → 2 secondary rows.
    expect(html).toMatch(/grid-template-rows:\s*repeat\(2,\s*minmax\(175px,\s*1fr\)\)/);

    // The sticky main tile keeps position/top/align-self as classes; only its
    // dynamic span and measured height stay inline. SSR canvas height is 800
    // (no `window`), so the sticky height is 800 - 17 = 783px.
    expect(html).toContain('sticky top-0 self-start');
    expect(html).not.toContain('position:sticky');
    expect(html).toMatch(/height:\s*783px/);
  });

  it('collapses to a single column with auto rows in narrow (stack) theatre', () => {
    const html = withWindow({ innerWidth: 500, innerHeight: 800 }, () =>
      renderGrid({ layoutMode: 'theatre', streams: streams(3) })
    );

    expect(html).toContain('grid-cols-1');
    expect(html).toContain('auto-rows-[minmax(190px,1fr)]');
    expect(html).not.toContain('grid-template-columns');
    expect(html).not.toContain('grid-template-rows');
  });

  it('switches to the 3-column theatre grid on wide canvases', () => {
    // ≥1320px with ≥5 streams → 2 secondary columns (2.8fr main + 2 × 1fr).
    const html = withWindow({ innerWidth: 1400, innerHeight: 800 }, () =>
      renderGrid({ layoutMode: 'theatre', streams: streams(5) })
    );

    expect(html).toContain('grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)]');
    expect(html).not.toContain('grid-template-columns');
  });

  it('renders resize separators on the main stream in theatre mode and applies custom dimensions', () => {
    const html = renderGrid({
      layoutMode: 'theatre',
      streams: streams(3),
      theatreMainRatio: 0.72,
      theatreMainHeight: 480,
      onTheatreMainRatioChange: noop,
      onTheatreMainHeightChange: noop,
    });

    expect(html).toContain('grid-template-columns:minmax(0, 0.72fr) minmax(0, 0.28fr)');
    expect(html).toMatch(/height:\s*480px/);

    const separators = html.match(/<div[^>]*role="separator"[^>]*>/g) ?? [];
    expect(separators).toHaveLength(2);
    expect(separators[0]).toContain('aria-label="Ana yayın genişliği"');
    expect(separators[0]).toContain('aria-valuenow="72"');
    expect(separators[1]).toContain('aria-label="Ana yayın yüksekliği"');
    expect(separators[1]).toContain('aria-valuenow="480"');
  });

  it('renders only the height separator in narrow stack theatre mode', () => {
    const html = withWindow({ innerWidth: 500, innerHeight: 800 }, () =>
      renderGrid({
        layoutMode: 'theatre',
        streams: streams(3),
        theatreMainHeight: 320,
        onTheatreMainHeightChange: noop,
      })
    );

    expect(html).toMatch(/height:\s*320px/);
    const separators = html.match(/<div[^>]*role="separator"[^>]*>/g) ?? [];
    expect(separators).toHaveLength(1);
    expect(separators[0]).toContain('aria-label="Ana yayın yüksekliği"');

    const collapsed = withWindow({ innerWidth: 1500, innerHeight: 800 }, () =>
      renderGrid({
        layoutMode: 'theatre',
        streams: streams(6),
        theatreMainRatio: 0.72,
        onTheatreMainRatioChange: noop,
      })
    );
    expect(collapsed).toContain('grid-template-columns:minmax(0, 0.72fr) minmax(0, 0.28fr)');

    const narrowStack = withWindow({ innerWidth: 700, innerHeight: 800 }, () =>
      renderGrid({
        layoutMode: 'theatre',
        streams: streams(3),
      })
    );
    expect(narrowStack).toContain('grid-cols-1');
  });
});

describe('StreamGrid layout modes and density', () => {
  it('keeps the auto and 2x2 grid classes intact across the restyle', () => {
    const auto = renderGrid({ layoutMode: 'auto', streams: streams(5) });
    expect(auto).toContain(
      'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 grid-rows-6 sm:grid-rows-3 md:grid-rows-2'
    );

    const grid2x2 = renderGrid({ layoutMode: '2x2', streams: streams(5) });
    expect(grid2x2).toContain('grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2');
  });

  it('widens multi-stream gaps at compact density, single stream stays flush', () => {
    // §4.5: compact but un-cramped — the grid breathes a step more than gap-2,
    // while the single-stream view keeps its edge-to-edge treatment.
    const multi = renderGrid({ streams: streams(2) });
    expect(multi).toContain('gap-2.5 p-2.5');

    const single = renderGrid({ streams: streams(1) });
    expect(single).toContain('gap-0 p-0');
  });

  it('passes slot numbers 1–9 to tiles so keyboard shortcuts keep working', () => {
    // App.tsx maps Digit1–9 to slot order — the grid must
    // keep surfacing the slot chip for every tile up to 9.
    const html = renderGrid({ streams: streams(4) });
    expect(html).toContain('Klavye kısayolu: 4 (Odakla)');

    const many = renderGrid({ streams: streams(10) });
    expect(many).toContain('Klavye kısayolu: 9 (Odakla)');
    expect(many).not.toContain('Klavye kısayolu: 10');
  });
});
