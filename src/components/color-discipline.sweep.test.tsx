import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { Toolbar } from './Toolbar';
import { StreamPlayer } from './StreamPlayer';
import { RosterDrawer } from './RosterDrawer';
import { ALL_CONFIG_STREAMS } from '../config/siteConfig';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Sweep pins for the §4.3 color discipline leftovers found by the integration
 * review (spec: docs/ui-redesign.md §4.3): "Orange-500/600: the single
 * primary accent — primary buttons, active states, focus ring"; "Konoha
 * emerald / Suna amber: small village badges and chips only"; "Remove: sky
 * for share/drop-target and purple for chat as standing semantic colors.
 * Drag-target highlight and active toggles move into the orange accent
 * family or neutral treatment."
 *
 * WHY these pins: the per-surface tickets (#5–#15) already moved the big
 * surfaces off sky/purple (see Toast.test.tsx, ChatDrawer.test.tsx,
 * FanartLightbox.test.tsx, StreamPlayer.drop-target.test.tsx), but four
 * standing sites survived the sweep: the header chat toggle's purple active
 * state, the sky share icon, and emerald used as a standing "sound on"
 * tint (header mute-all, roster mute) plus emerald solo states (roster row
 * quick control). All sound controls were removed app-wide on 2026-12-09
 * (the kick.cx embed parses no muted param; each embed owns its volume
 * UI), so the sound-site pins are gone with them and rose survives only
 * as the sanctioned danger/remove semantic. The tile sweep pins what
 * remains of its color discipline: the focused ring on the orange accent
 * family and the high-contrast orange hover-overlay controls. Active
 * states ride the orange accent family — the roster toggle's
 * `bg-orange-600 text-white border-orange-500` convention is the in-file
 * precedent.
 *
 * Documented gap: the identical "Açık/Kaldır" pill in LiveQuickSwitch rides
 * the same neutral treatment as the RosterDrawer pill pinned below, but it
 * renders only behind the trigger's client-side `isOpen` state — the same
 * SSR gap ChatDrawer.test.tsx documents for state-gated active toggles.
 */

type ToolbarTestProps = ComponentProps<typeof Toolbar>;
type PlayerProps = ComponentProps<typeof StreamPlayer>;
type RosterProps = ComponentProps<typeof RosterDrawer>;

const noop = () => {};

const oneStream: StreamItem = {
  id: 'zade',
  name: 'Akio Akasaki',
  channel: 'zade',
  platform: 'kick',
  village: 'konoha',
};

function renderToolbar(overrides: Partial<ToolbarTestProps> = {}) {
  const props: ToolbarTestProps = {
    activeVillage: 'all',
    streams: [oneStream],
    allConfigStreams: ALL_CONFIG_STREAMS,
    statuses: {},
    layoutMode: 'auto',
    isChatOpen: false,
    isRosterOpen: false,
    onSelectVillage: noop,
    onChangeLayout: noop,
    onToggleChat: noop,
    onToggleRoster: noop,
    onShareLink: noop,
    onClearAll: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<Toolbar {...props} />);
}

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
    activeStreams: [kickStream], // k1 is on screen -> added-row state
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

/** The opening tag of the first button whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('Toolbar §4.3 sweep', () => {
  it('moves the chat toggle active state off purple onto the roster toggle orange convention', () => {
    const html = renderToolbar({ isChatOpen: true, isRosterOpen: true });

    // Both drawer toggles open: the active state is the orange accent family.
    const chat = buttonTag(html, 'Sohbeti gizle');
    const roster = buttonTag(html, 'Yayıncı kadrosunu aç / kapat');
    expect(chat).toContain('bg-orange-600 text-white border-orange-500');
    expect(roster).toContain('bg-orange-600 text-white border-orange-500');

    // Purple was removed as a standing chat semantic (§4.3); no purple may
    // remain anywhere in the toolbar.
    expect(html).not.toContain('purple-');
  });

  it('moves the share icon off sky onto the neutral muted treatment', () => {
    const html = renderToolbar();

    // Precedent: the FanartLightbox external-link icon restyle (sky -> slate).
    expect(html).not.toContain('sky-');
    const icon = html.match(/<svg[^>]*lucide-share-2[^>]*>/)?.[0] ?? '';
    expect(icon).toContain('text-slate-400');
  });
});

describe('StreamPlayer tile §4.3 sweep', () => {
  it('keeps the focused ring on the orange accent family', () => {
    // The tile's sound controls are gone (removed app-wide 2026-12-09);
    // what remains of the tile's color discipline is the state ring,
    // which rides orange.
    expect(renderPlayer({ isFocused: true })).toContain('ring-1 ring-orange-500/25 border-orange-500/45');

    // No emerald may remain on the tile — emerald is village-badge-only.
    expect(renderPlayer()).not.toContain('emerald-');
  });

  it('moves the hover-overlay controls onto the high-contrast orange family, off the neutral cards and the rose remove-hover', () => {
    const html = renderPlayer({
      onMove: noop,
      canMovePrev: true,
      canMoveNext: true,
      canFocus: true,
      onFocus: noop,
    });

    // Orange-600/white at rest, orange-500 hover — the primary accent family.
    expect(html).toContain('bg-orange-600 hover:bg-orange-500 text-white border border-orange-500');
    expect(html).toContain('bg-orange-600 text-white border-orange-500 hover:bg-orange-500');
    // With the sound controls gone, neither the rose mute state nor the rose
    // remove-hover may ride the tile; rose stays sanctioned on the roster
    // drawer and toolbar.
    expect(html).not.toContain('hover:bg-rose-600');
    expect(html).not.toContain('bg-rose-500/15');
    expect(html).not.toContain('emerald-');
  });
});

describe('RosterDrawer row controls §4.3 sweep', () => {
  it('neutralizes the "Açık" added-row pill while keeping its rose remove hover', () => {
    // Emerald was a standing "on screen" tint outside the village family;
    // the pill falls back to the neutral raised treatment, hover stays rose
    // (remove = danger semantic).
    const pill = buttonTag(renderRoster(), 'Yayından kaldır');
    expect(pill).toContain('bg-raised');
    expect(pill).toContain('text-slate-300');
    expect(pill).toContain('border-line');
    expect(pill).toContain('hover:text-rose-400');
    expect(pill).toContain('hover:border-rose-500/30');
    expect(pill).not.toContain('emerald-');
  });
});
