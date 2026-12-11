import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { RailOverflowMenu } from './RailOverflowMenu';
import { StreamPlayer } from './StreamPlayer';
import { RosterDrawer } from './RosterDrawer';
import { LiveQuickSwitch } from './LiveQuickSwitch';
import { ALL_CONFIG_STREAMS } from '../config/siteConfig';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Sweep pins for the §4.2 typography scoping found by the integration
 * review (spec: docs/ui-redesign.md §4.2): the site-wide mono face becomes
 * Inter, and "Keep JetBrains Mono loaded, used only for numerals/meta:
 * viewer counts, channel handles, <kbd> chips".
 *
 * WHY these pins: once the base font flips to Inter, every numeral/meta
 * site that previously rode the global mono face by inheritance would
 * silently drop to Inter unless it carries `font-mono` explicitly. These
 * pins lock the scoping at the sites the review listed: viewer counts
 * (StreamPlayer tile, RosterDrawer row), channel handles (StreamPlayer
 * identity fallback, RosterDrawer row), and the keyboard-shortcut <kbd>
 * chips (HeaderOverflowMenu). The LiveQuickSwitch handle/viewer sites
 * already carried `font-mono` before the flip — its closed trigger count
 * chip is pinned here as the regression guard; the open-panel rows sit
 * behind the trigger's client-side `isOpen` state (the same documented SSR
 * gap as color-discipline.sweep.test.tsx).
 *
 * The font files themselves (index.html preconnect + stylesheet link,
 * tailwind.config.js fontFamily, index.css base family) are outside the
 * server-rendered surface — `npm run build` plus the manual §9 pass cover
 * them.
 */

type MenuProps = ComponentProps<typeof RailOverflowMenu>;
type PlayerProps = ComponentProps<typeof StreamPlayer>;
type RosterProps = ComponentProps<typeof RosterDrawer>;
type QuickSwitchProps = ComponentProps<typeof LiveQuickSwitch>;

const noop = () => {};

const kickStream: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
  roleTag: 'Kazekage',
};

const liveStatus: LiveStatusInfo = {
  channel: 'hokage',
  isLive: true,
  title: 'Jonin Chuunin Exam',
  viewers: 1234,
};

function renderMenu(overrides: Partial<MenuProps> = {}) {
  const props: MenuProps = {
    isOpen: true,
    onToggle: noop,
    onClose: noop,
    activeRoute: 'multiwatch',
    onNavigateRoute: noop,
    onOpenSuggestChannel: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<RailOverflowMenu {...props} />);
}

function renderPlayer(overrides: Partial<PlayerProps> = {}) {
  const props: PlayerProps = {
    stream: kickStream,
    onRemove: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamPlayer {...props} />);
}

function renderRoster(overrides: Partial<RosterProps> = {}) {
  const props: RosterProps = {
    isOpen: true,
    onClose: noop,
    rosterStreams: [kickStream],
    activeStreams: [kickStream],
    statuses: { k1: liveStatus },
    isStatusLoading: false,
    focusedStreamId: null,
    onRefreshStatuses: noop,
    onAddStream: noop,
    onRemoveStream: noop,
    onAddMultipleStreams: noop,
    onSelectVillage: noop,
    onClearAll: noop,
    onFocusStream: noop,
    onOpenSuggestChannel: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<RosterDrawer {...props} />);
}

function renderQuickSwitch(overrides: Partial<QuickSwitchProps> = {}) {
  const props: QuickSwitchProps = {
    allConfigStreams: ALL_CONFIG_STREAMS,
    activeStreams: [],
    statuses: {},
    isLoading: false,
    onRefresh: noop,
    onAddStream: noop,
    onRemoveStream: noop,
    onAddMultipleStreams: noop,
    onOpenRoster: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<LiveQuickSwitch {...props} />);
}

/** All opening tags of the given element name. */
function tags(html: string, element: string) {
  return html.match(new RegExp(`<${element}[^>]*>`, 'g')) ?? [];
}

describe('§4.2 numerals/meta mono scoping', () => {
  it('keeps the keyboard-shortcut kbd chips on the mono face', () => {
    const kbds = tags(renderMenu(), 'kbd');
    // The reference lists exactly three shortcuts (R, C, 1-9 — M Sessiz
    // removed with the sound controls, 2026-12-09).
    expect(kbds).toHaveLength(3);
    expect(kbds.every(k => k.includes('font-mono'))).toBe(true);
  });

  it('keeps the tile viewer count on the mono face', () => {
    const html = renderPlayer({ liveStatus });
    const viewersTag =
      tags(html, 'span').find(t => t.includes('tile-meta') && t.includes('text-slate-300')) ?? '';
    expect(viewersTag).toContain('font-mono');
    // The count itself still renders (tr-TR grouping) inside the meta chip.
    expect(html).toContain('1.234');
  });

  it('keeps the tile identity channel handle on the mono face, the name off it', () => {
    // The tile identity shows the streamer name, falling back to the raw
    // channel handle — only the handle is numerals/meta.
    const fallback = renderPlayer({ stream: { ...kickStream, name: '' }, liveStatus });
    expect(fallback).toContain('<span class="font-mono">hokage</span>');

    // Pin updated with the grill decision (top scrim): the identity label now
    // carries the stream-title tooltip and opts into pointer events; the
    // typography scoping it pins (name off mono) is unchanged.
    const named = renderPlayer({ liveStatus });
    expect(named).toContain(
      '<span title="Jonin Chuunin Exam" class="pointer-events-auto font-semibold text-xs text-slate-100 truncate">Hokage POV</span>'
    );
    expect(named).not.toContain('font-mono">Hokage POV');
  });

  it('keeps the roster row handle and viewer count on the mono face', () => {
    const html = renderRoster();
    expect(html).toContain('<span class="font-mono truncate">@hokage</span>');
    // Friction pass A5 adds the "İzleyici" label to the viewer count; the
    // §4.2 mono scoping this pin guards is unchanged (title rides alongside).
    expect(html).toContain('<span title="İzleyici" class="font-mono tabular-nums text-[10px] text-slate-300 shrink-0">• 1.234</span>');
  });

  it('guards the LiveQuickSwitch trigger count chip (open-panel rows are state-gated)', () => {
    // The closed trigger already carried `font-mono` on the live-count chip
    // and the handle/viewer rows before the font flip; the rows themselves
    // render only behind the trigger's client-side isOpen state.
    const html = renderQuickSwitch();
    expect(html).toContain('font-mono');
    expect(html).toContain('Canlı');
  });
});
