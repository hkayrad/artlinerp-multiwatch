import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { EmptyStateShowcase } from './EmptyStateShowcase';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the empty-state showcase density (spec:
 * docs/ui-redesign.md §4.5, ticket #7).
 *
 * WHY these pins: the density decision keeps multiwatch controls compact but
 * un-cramped — hit targets slightly taller than the old h-7 (28px) controls.
 * The quick-add bar was the tightest cluster (py-1.5 ≈ 28px controls); the
 * restyle lifts input, platform toggle and submit to py-2 (≈32px) and widens
 * the gaps between the control groups, without touching the already-tall
 * village/CTA buttons.
 */

type ShowcaseProps = ComponentProps<typeof EmptyStateShowcase>;

const noop = () => {};

const roster: StreamItem[] = [
  { id: 'k1', name: 'Hokage POV', channel: 'hokage', platform: 'kick', village: 'konoha', roleTag: 'Hokage' },
];

const statuses: Record<string, LiveStatusInfo> = {
  k1: { channel: 'hokage', isLive: true, viewers: 500 },
};

function renderShowcase(overrides: Partial<ShowcaseProps> = {}) {
  const props: ShowcaseProps = {
    rosterStreams: roster,
    statuses,
    isStatusLoading: false,
    quickInput: '',
    onQuickInputChange: noop,
    quickPlatform: 'kick',
    onToggleQuickPlatform: noop,
    onQuickAdd: noop,
    onAddStream: noop,
    onAddMultipleStreams: noop,
    onLoadVillage: noop,
    onOpenSuggestChannel: noop,
    onOpenRoster: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<EmptyStateShowcase {...props} />);
}

describe('EmptyStateShowcase compact density', () => {
  it('lifts the quick-add controls to un-cramped hit targets', () => {
    const html = renderShowcase();

    // The bar's three controls (input, platform toggle, submit) all reach
    // py-2 (~32px) — no py-1.5 (~28px, h-7-sized) controls left behind.
    const inputTag = html.match(/<input[^>]*>/)![0];
    expect(inputTag).toContain('py-2');
    expect(inputTag).not.toContain('py-1.5');

    const toggleTag = html.match(/<button[^>]*Varsayılan platformu[^>]*>/)![0];
    expect(toggleTag).toContain('py-2');

    const submitTag = html.match(/<button[^>]*disabled:pointer-events-none[^>]*>/)![0];
    expect(submitTag).toContain('py-2');
    expect(submitTag).not.toContain('py-1.5');
  });

  it('keeps breathing room between the control groups', () => {
    const html = renderShowcase();

    // The quick-add form and both action groups widen their internal gaps.
    const formTag = html.match(/<form[^>]*>/)![0];
    expect(formTag).toContain('gap-2.5');

    const groupGaps = html.match(/flex flex-wrap items-center gap-2\.5/g) ?? [];
    expect(groupGaps.length).toBeGreaterThanOrEqual(2);
  });
});
