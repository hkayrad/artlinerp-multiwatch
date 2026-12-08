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
 * viewers, roleTag, title); the tile carries NO sound controls (2026-12-08 —
 * mute/solo live in the roster drawer and the keyboard shortcuts). It sits at
 * the tile TOP because the embeds' native control band owns the tile bottom
 * (grill decision 2026-12-08): the bar must not cover or intercept it. The
 * overlay stays mounted-but-invisible (group-hover) so hidden controls never
 * sit in the tab order, must not interfere with drag reordering, and rides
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
    isMuted: false,
    isSolo: false,
    onRemove: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<StreamPlayer {...props} />);
}

/** Index where the hover-overlay container starts; -1 when suppressed. */
function overlayStart(html: string) {
  return html.indexOf('group-hover:visible');
}

/** The opening tag of the hover-overlay container (null when suppressed). */
function overlayTag(html: string) {
  return html.match(/<div[^>]*group-hover:visible[^>]*>/)?.[0] ?? null;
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

    // Sound controls are not tile chrome (2026-12-08): mute/solo live in the
    // roster drawer and the keyboard shortcuts, so none of their strings —
    // including the Kick reload-limitation disclosure that rode the old mute
    // tooltip — may render on the tile in any state.
    for (const needle of ['Sesi Kapat', 'Sesi Aç', 'Sesi Yalnızca Buraya Ver', 'Tek Ses']) {
      expect(html, needle).not.toContain(needle);
      expect(renderPlayer({ liveStatus, isMuted: true }), needle).not.toContain(needle);
      expect(renderPlayer({ liveStatus, isSolo: true }), needle).not.toContain(needle);
    }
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
    expect(html).toContain('Klavye kısayolu: 1 (Odakla) · Shift+1 (Solo)');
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
  it('mounts the overlay bottom-anchored above the scrim bar, invisible by default, on a group root', () => {
    const html = renderPlayer();

    // Tile root carries the group marker for group-hover.
    const rootTag = html.match(/^<div[^>]*>/)![0];
    expect(rootTag).toContain('stream-tile');
    expect(rootTag).toContain('group');

    // Overlay hugs the top scrim bar, hidden until hover (invisible also
    // removes the buttons from the tab order while hidden).
    const tag = overlayTag(html);
    expect(tag).toBeTruthy();
    expect(tag).toContain('invisible');
    expect(tag).toContain('group-hover:visible');
    expect(tag).toContain('top-10');
    expect(tag).toContain('inset-x-0');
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
  it('suppresses the overlay while any drag is active, keeping drop feedback', () => {
    const html = renderPlayer({
      onMove: noop,
      canMovePrev: true,
      canMoveNext: true,
      isAnyDragging: true,
      isDraggingSelf: false,
      isDropTarget: true,
    });

    // The hover overlay must never appear mid-drag: the group-hover reveal
    // class is gone, so the strip stays invisible.
    expect(overlayTag(html)).toBeNull();
    expect(html).not.toContain('group-hover:visible');

    // Drag reorder contract stays intact: drop-target feedback and the inert
    // (pointer-events-none) video region of non-dragged tiles.
    expect(html).toContain('Yer değiştirmek için bırakın');
    expect(html).toContain('pointer-events-none');
  });
});
