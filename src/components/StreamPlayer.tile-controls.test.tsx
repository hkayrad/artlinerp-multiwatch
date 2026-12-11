import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { StreamPlayer } from './StreamPlayer';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the slim bar + hover overlay split (spec:
 * docs/ui-redesign.md §6.2, ticket #8).
 *
 * WHY these pins: the tile's five secondary actions (move prev/next, focus,
 * reload, fullscreen, remove) live in a floating hover-overlay card group
 * anchored directly below the top scrim bar, because hover state cannot
 * survive the pointer crossing the raw cross-origin embed — the overlay
 * must hug the bar, not float mid-video. The persistent bar keeps identity
 * (never swallowed by iframes) plus the §1 feature-parity items (slot badge,
 * viewers, roleTag, title); the tile carries NO sound controls (2026-12-08),
 * and none app-wide anymore (2026-12-09 — the kick.cx embed parses no muted
 * param; each embed owns its volume UI). It sits at the tile TOP because the embeds' native control band owns the tile bottom
 * (grill decision 2026-12-08): the bar must not cover or intercept it. The
 * overlay stays mounted so hidden controls never sit in the tab order —
 * each stagger unit (.tile-control) carries its own visibility, and the
 * container itself is pointer-inert at rest (pointer-events-none, auto only
 * while hovered). The units pop in one-by-one from above and pop out LIFO
 * (index.css choreography, grill 2026-12-09; drop axis per user direction
 * same day); during a drag reorder they snap
 * away via the container's tile-controls-dragging class. The overlay rides
 * the high-contrast orange accent family as the tile's only action surface.
 */

type PlayerProps = ComponentProps<typeof StreamPlayer>;

const noop = () => {};

const kickStream: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
  roleTag: 'Kazekage',
};

const twitchStream: StreamItem = {
  id: 't1',
  name: 'Gaara POV',
  channel: 'gaara',
  platform: 'twitch',
  village: 'suna',
};

const liveStatus: LiveStatusInfo = {
  channel: 'hokage',
  isLive: true,
  title: 'Jonin Chuunin Exam',
  viewers: 1234,
};

function renderPlayer(overrides: Partial<PlayerProps> = {}) {
  const props: PlayerProps = {
    stream: kickStream,
    onRemove: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamPlayer {...props} />);
}

/** Index where the hover-overlay container starts (always mounted now). */
function overlayStart(html: string) {
  return html.indexOf('tile-controls');
}

/** The opening tag of the hover-overlay container. */
function overlayTag(html: string) {
  return html.match(/<div[^>]*tile-controls[^>]*>/)?.[0] ?? null;
}

/** Count of stagger units (.tile-control, never the .tile-controls container). */
function unitCount(html: string) {
  return html.match(/tile-control(?![-s])/g)?.length ?? 0;
}

describe('StreamPlayer slim bar (persistent controls)', () => {
  it('keeps identity and live dot on the bar, with no sound controls anywhere on the tile', () => {
    const html = renderPlayer({ liveStatus, slotNumber: 1 });
    const barEnd = overlayStart(html);
    expect(barEnd).toBeGreaterThan(0);

    // Identity: name, platform chip, live dot (rose), bar title from liveStatus.
    expect(html).toContain('>Hokage POV<');
    expect(html).toMatch(/<span[^>]*bg-kick[^>]*>kick<\/span>/);
    const liveDot = html.match(/<span[^>]*bg-rose-500[^>]*>/)?.[0];
    expect(liveDot).toContain('Canlı yayında');
    // The bar is the only h-8 div that is pointer-transparent (the hover
    // catcher sibling also carries h-8 and precedes the bar in the DOM).
    const barTag = html.match(/<div[^>]*h-8[^>]*pointer-events-none[^>]*>/)?.[0];
    // Title rides the identity label (the bar container is pointer-transparent).
    expect(html).toContain('title="Jonin Chuunin Exam"');
    // Grill decision 2026-12-08: the bar is the TOP scrim — absolutely
    // positioned at the tile top, gradient over the full-bleed video (§3.2),
    // leaving the embed's native bottom control band clear.
    expect(barTag).toContain('absolute top-0');
    expect(barTag).not.toContain('bottom-0');
    expect(barTag).toContain('bg-gradient-to-b');

    // Sound controls are gone from the whole app (2026-12-09): the kick.cx
    // embed parses no muted param at all and each embed owns its volume
    // UI — none of their strings, including the Kick reload-limitation
    // disclosure that rode the old mute tooltip, may render on the tile.
    for (const needle of ['Sesi Kapat', 'Sesi Aç', 'Sesi Yalnızca Buraya Ver', 'Tek Ses']) {
      expect(html, needle).not.toContain(needle);
    }
  });

  it('gives the offline state a muted dot, distinct from no-status-yet', () => {
    // Friction pass B2 (finding #5): offline / still-loading / fetch-failure
    // all rendered as "no dot" — identical. streamStatus.ts collapses fetch
    // failures into isLive:false (the precise distinction is deferred as
    // #29), so the muted dot's title hedges rather than over-claiming.
    const offline = renderPlayer({ liveStatus: { channel: 'hokage', isLive: false } });
    const dot = offline.match(/<span[^>]*bg-slate-500[^>]*>/)?.[0];
    expect(dot).toBeTruthy();
    expect(dot).toContain('Yayın kapalı veya durum bilgisi yok');
    expect(offline).not.toContain('Canlı yayında');

    // Still-loading / never-fetched (no liveStatus): no dot at all — the
    // muted dot is distinguishable from "no status yet".
    expect(renderPlayer()).not.toContain('Yayın kapalı veya durum bilgisi yok');
  });

  it('keeps the bar pointer-transparent except its controls, leaving the native strip clear', () => {
    const html = renderPlayer({ liveStatus, slotNumber: 1, canDrag: true });
    // The bar is the only h-8 div that is pointer-transparent (the hover
    // catcher sibling also carries h-8 and precedes the bar in the DOM).
    const barTag = html.match(/<div[^>]*h-8[^>]*pointer-events-none[^>]*>/)?.[0];
    // The bar container passes clicks through to the embed; only the grip
    // and the identity label (tooltip) opt back in.
    expect(barTag).toContain('pointer-events-none');
    expect(barTag).not.toContain('cursor-');
    const auto = html.match(/<div[^>]*pointer-events-auto[^>]*>/g) ?? [];
    expect(auto.length).toBeGreaterThanOrEqual(2);
    // Drag reorder stays discoverable at rest via the grip, off the bar flow.
    const grip = html.match(/<div[^>]*draggable="true"[^>]*>/)?.[0];
    expect(grip).toBeTruthy();
    expect(grip).toContain('cursor-grab');
    // Hover-catcher strip: re-establishes the full-width group-hover trigger
    // on the top scrim (the embed swallows :hover), leaving the badge zone
    // (right ~150px) pointer-transparent.
    const catcher = html.match(/<div[^>]*pointer-events-auto[^>]*right-\[150px\][^>]*>/)?.[0];
    expect(catcher).toBeTruthy();
    // The identity cluster is inset from the same badge zone, so wide tiles
    // cannot flow the audio buttons onto the attribution badge.
    expect(barTag).toContain('pr-[150px]');
  });

  it('keeps the twitch platform chip and no sound controls or limitation text', () => {
    const html = renderPlayer({ stream: twitchStream });

    expect(html).toMatch(/<span[^>]*bg-twitch[^>]*>twitch<\/span>/);
    // The sound controls are gone on every platform, including the Kick
    // reload-limitation disclosure that rode the old mute tooltip.
    expect(html).not.toContain('Sesi Kapat');
    expect(html).not.toContain('Kick kısıtlaması');
    // No live status -> no live dot.
    expect(html).not.toContain('Canlı yayında');
  });

  it('keeps the feature-parity items on the bar: slot badge, viewers, roleTag', () => {
    const html = renderPlayer({ liveStatus, slotNumber: 1 });
    const barEnd = overlayStart(html);

    // Slot-number keyboard-shortcut badge.
    expect(html).toContain('Klavye kısayolu: 1 (Odakla)');
    // Viewer count (tr-TR) and roleTag ride the .tile-meta container-query gate.
    expect(html).toContain('1.234');
    expect(html).toContain('Kazekage');
    expect(html.match(/tile-meta/g)!.length).toBeGreaterThanOrEqual(2);

    // All of it lives on the bar, before the overlay.
    for (const needle of ['Klavye kısayolu: 1', '1.234', 'Kazekage']) {
      expect(html.indexOf(needle)).toBeLessThan(barEnd);
    }
  });
});

describe('StreamPlayer hover overlay (secondary actions)', () => {
  it('mounts the overlay bottom-anchored above the scrim bar on a group root, pointer-inert at rest', () => {
    const html = renderPlayer();

    // Tile root carries the group marker for the hover choreography.
    const rootTag = html.match(/^<div[^>]*>/)![0];
    expect(rootTag).toContain('stream-tile');
    expect(rootTag).toContain('group');

    // Overlay hugs the top scrim bar. Visibility lives on the units (their
    // own .tile-control rules keep hidden buttons out of the tab order); the
    // container never captures the pointer at rest and only becomes
    // interactive while the tile is hovered.
    const tag = overlayTag(html);
    expect(tag).toBeTruthy();
    expect(tag).toContain('tile-controls');
    expect(tag).toContain('pointer-events-none');
    expect(tag).toContain('group-hover:pointer-events-auto');
    expect(tag).not.toContain('invisible');
    expect(tag).toContain('top-10');
    expect(tag).toContain('inset-x-0');
  });

  it('marks every overlay child as a stagger unit (.tile-control)', () => {
    // Bare props: the unconditional trio (reload/fullscreen/remove).
    expect(unitCount(renderPlayer())).toBe(3);

    // Full set: the move pair counts as ONE unit (it pops as a pair).
    expect(
      unitCount(
        renderPlayer({
          onMove: noop,
          canMovePrev: true,
          canMoveNext: true,
          canFocus: true,
          onFocus: noop,
        })
      )
    ).toBe(5);
  });

  it('holds all five secondary actions, and only those, inside the overlay', () => {
    const html = renderPlayer({
      liveStatus,
      onMove: noop,
      canMovePrev: true,
      canMoveNext: true,
      canFocus: true,
      onFocus: noop,
    });
    const overlayStartIdx = overlayStart(html);

    const secondary = [
      'Önceki sıraya taşı',
      'Sonraki sıraya taşı',
      'Bu yayına odaklan (Tiyatro modu - yayın kesilmez)',
      'Yayını yenile',
      'Tam ekran',
      'Yayını kaldır',
    ];
    for (const text of secondary) {
      const idx = html.indexOf(text);
      expect(idx, `${text} should render`).toBeGreaterThan(-1);
      expect(idx, `${text} should render inside the overlay`).toBeGreaterThan(overlayStartIdx);
    }

    // The persistent bar keeps identity only — the sound controls are gone
    // from the tile entirely (2026-12-08).
    const barEnd = overlayStartIdx;
    expect(html).not.toContain('Sesi Yalnızca Buraya Ver');
    expect(html.indexOf('Yayını yenile')).toBeGreaterThan(barEnd);
    expect(html.indexOf('Tam ekran')).toBeGreaterThan(barEnd);
    expect(html.indexOf('Yayını kaldır')).toBeGreaterThan(barEnd);
  });

  it('always offers reload, fullscreen and remove in the overlay', () => {
    // Bare props: no onMove, no canFocus — the unconditional trio still renders.
    const html = renderPlayer();
    const barEnd = overlayStart(html);
    for (const text of ['Yayını yenile', 'Tam ekran', 'Yayını kaldır']) {
      expect(html.indexOf(text)).toBeGreaterThan(barEnd);
    }
  });

  it('gates move and focus exactly like the old bar cluster', () => {
    // No onMove at all -> no move buttons anywhere.
    expect(renderPlayer()).not.toContain('Önceki sıraya taşı');
    expect(renderPlayer()).not.toContain('Sonraki sıraya taşı');

    // canMovePrev=false disables only the prev button.
    const html = renderPlayer({ onMove: noop, canMovePrev: false, canMoveNext: true });
    const prevTag = html.match(/<button[^>]*Önceki sıraya taşı[^>]*>/)?.[0];
    const nextTag = html.match(/<button[^>]*Sonraki sıraya taşı[^>]*>/)?.[0];
    expect(prevTag).toContain('disabled=""');
    expect(nextTag).not.toContain('disabled=""');

    // No canFocus -> no focus button.
    expect(renderPlayer()).not.toContain('Bu yayına odaklan');

    // Focused tile shows the Odakta active state with the unfocus tooltip.
    const focusedHtml = renderPlayer({ canFocus: true, onFocus: noop, isFocused: true });
    expect(focusedHtml).toContain('Odaktan çık (Otomatik ızgaraya dön)');
    expect(focusedHtml).toContain('Odakta');
  });

  it('rides the high-contrast orange accent family on every overlay control', () => {
    const html = renderPlayer({
      onMove: noop,
      canMovePrev: true,
      canMoveNext: true,
      canFocus: true,
      onFocus: noop,
    });

    // Move pair: orange container, white icons, brightening hover tint.
    const moveGroup = html.match(/<div[^>]*bg-orange-600[^>]*overflow-hidden[^>]*>/)?.[0];
    expect(moveGroup).toBeTruthy();
    expect(moveGroup).toContain('border-orange-500');
    // Unconditional trio (reload/fullscreen/remove): orange-600/white at rest.
    expect(
      html.match(/bg-orange-600 hover:bg-orange-500 text-white border border-orange-500/g)?.length
    ).toBe(3);
    // Focus idle matches the family; the focused state keeps the established
    // active convention (bright accent, dark text, bold) so the two states
    // stay distinguishable.
    expect(html).toContain('bg-orange-600 text-white border-orange-500 hover:bg-orange-500');
    const focused = renderPlayer({ canFocus: true, onFocus: noop, isFocused: true });
    expect(focused).toContain('bg-orange-500 text-slate-950 border-orange-400 font-bold');
    // The old rose remove-hover is gone; rose stays sanctioned elsewhere
    // (roster drawer, toolbar), never on the tile overlay.
    expect(html).not.toContain('hover:bg-rose-600');
  });
});

describe('StreamPlayer overlay during drag', () => {
  it('snaps the overlay away while any drag is active, keeping drop feedback', () => {
    const html = renderPlayer({
      onMove: noop,
      canMovePrev: true,
      canMoveNext: true,
      isAnyDragging: true,
      isDraggingSelf: false,
      isDropTarget: true,
    });

    // The hover overlay must never appear mid-drag: the container marks the
    // drag state (index.css snaps every unit to the hidden rest state with
    // no choreography) and the hover pointer-enable variant is gone.
    const tag = overlayTag(html);
    expect(tag).toContain('tile-controls-dragging');
    expect(html).not.toContain('group-hover:pointer-events-auto');

    // Drag reorder contract stays intact: drop-target feedback and the inert
    // (pointer-events-none) video region of non-dragged tiles.
    expect(html).toContain('Yer değiştirmek için bırakın');
    expect(html).toContain('pointer-events-none');
  });

  it('renders a keyboard-and-touch controls toggle in the slim top bar (#30, P0-1) and live title snippet', () => {
    const html = renderPlayer({ liveStatus });
    expect(html).toContain('aria-label="Yayın kontrollerini göster"');
    expect(html).toContain('[@media(hover:hover)]:opacity-0');
    expect(html).toContain('[@media(hover:hover)]:focus-visible:opacity-100');
    expect(html).toContain('Jonin Chuunin Exam');
  });
});
