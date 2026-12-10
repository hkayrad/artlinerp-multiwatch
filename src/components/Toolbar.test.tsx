import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { Toolbar } from './Toolbar';
import { ALL_CONFIG_STREAMS } from '../config/siteConfig';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the multiwatch workspace controls (spec:
 * docs/redesign-from-scratch.md §3.2, ticket 2 of the ground-up redesign).
 *
 * WHY these seams: ticket 2 moved the workspace controls 1:1 out of Header
 * (deleted with the ticket) — village presets with live-count badges + the
 * offline-inclusive dropdown; layout switcher, roster/chat toggles, mute-all
 * and share. 2026-12-08 the top bar dissolved into the side and then merged
 * with the main sidebar (user requests): the controls flow as children of
 * the NavRail flex box with no container chrome of their own — a vertical
 * icon-only stack at md+ (badges as corner overlays, dropdown opening
 * right), wrapping extra rows below md+. Every control rides an
 * instant-on-hover ui/Tooltip (2026-12-08: the native `title` only appears
 * after an OS delay). LiveQuickSwitch left the bar
 * for the roster panel top (pinned by RosterDrawer.test.tsx) and clear-all
 * stays in the roster header (never in the §3.2 toolbar list). What SSR can
 * pin: every control renders with its contract labels/classes, the state
 * flips (2x2 gate, toggle actives, badge visibility), the
 * dual-orientation classes, and the no-remnant contract — the toolbar is the
 * workspace bar, not the old header (no LQS, no clear-all, no nav). The
 * stagger pins (2026-12-09) are there too — the index.css choreography
 * hangs off the root's state class and the wrapper markers, so a refactor
 * that drops one would silently kill the pop. The §4.3
 * color discipline over the same controls is pinned by
 * color-discipline.sweep.test.tsx.
 */

type ToolbarTestProps = ComponentProps<typeof Toolbar>;

const noop = () => {};

const oneStream: StreamItem = {
  id: 'zade',
  name: 'Akio Akasaki',
  channel: 'zade',
  platform: 'kick',
  village: 'konoha',
};

// Layout-switcher aria-labels (Toolbar.tsx), asserted verbatim by several
// tests — one definition each so a label change updates them all at once.
const LAYOUT_LABELS = {
  auto: 'Otomatik Izgara düzeni',
  grid2x2: '2x2 Izgara düzeni',
  theatre: 'Tiyatro düzeni',
} as const;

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

function liveStatuses(ids: string[]): Record<string, LiveStatusInfo> {
  return Object.fromEntries(ids.map(id => [id, { channel: id, isLive: true }]));
}

/** The opening tag of the first button whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('Toolbar (multiwatch workspace bar)', () => {
  it('renders the village presets with live-count badges that hide at zero', () => {
    const konohaIds = ALL_CONFIG_STREAMS.filter(s => s.village === 'konoha').slice(0, 3).map(s => s.id);
    const sunaIds = ALL_CONFIG_STREAMS.filter(s => s.village === 'suna').slice(0, 2).map(s => s.id);
    const html = renderToolbar({ statuses: liveStatuses([...konohaIds, ...sunaIds]) });

    // Live-first preset contracts (the 'live' selection mode itself rides
    // the click handlers — behavior pinned 1:1 from Header by move).
    expect(html).toContain('Konohagakure canlı POV yayınlarını aç');
    expect(html).toContain('Sunagakure canlı POV yayınlarını aç');
    expect(html).toContain('Her iki köyün canlı POV yayınlarını aç');
    expect(html).toContain('>3<'); // Konoha live count
    expect(html).toContain('>2<'); // Suna live count
    expect(html).toContain('>5<'); // Tümü live count

    // Tone language (2026-12-08/09 refinements): idle presets wear a
    // solid village color with dark numerals (readable at 10px), the
    // selected preset (Tümü by default here) flips to white-on-black,
    // and the roster chip stays white on every state. Badges still
    // render only when the count is > 0.
    expect(html).toContain('rounded-full bg-emerald-500 text-slate-950');
    expect(html).toContain('rounded-full bg-amber-500 text-slate-950');
    expect(html).toContain('rounded-full bg-black text-white');
    expect(html.split('rounded-full bg-white').length - 1).toBe(1);
    const empty = renderToolbar({ streams: [] });
    expect(empty).not.toContain('rounded-full bg-');
  });

  it('keeps the offline-inclusive load-all dropdown behind its trigger', () => {
    const html = renderToolbar();

    expect(html).toContain('aria-label="Tüm köy listesi seçenekleri"');
    expect(html).toContain('aria-expanded="false"');
    // The descriptive text rides the instant ui/Tooltip, not a native
    // title (2026-12-08) — plain-string pin, attribute-less.
    expect(html).toContain('Çevrimdışı kanallar dahil tüm köy listesini yükle');
    // The menu panel is state-gated (isPresetMenuOpen) — SSR-unobservable,
    // same gap the drawer tests document for state-gated panels.
    expect(html).not.toContain('Çevrimdışı Dahil Tümünü Yükle');
  });

  it('single-sources the layout switcher and keeps the 2x2 gate', () => {
    const html = renderToolbar();

    // Single source: each layout control renders exactly once (the old
    // desktop/mobile duplication is what this guards against).
    const occurrences = (needle: string) => html.split(needle).length - 1;
    expect(occurrences(`aria-label="${LAYOUT_LABELS.auto}"`)).toBe(1);
    expect(occurrences(`aria-label="${LAYOUT_LABELS.grid2x2}"`)).toBe(1);
    expect(occurrences(`aria-label="${LAYOUT_LABELS.theatre}"`)).toBe(1);

    // 2x2 gate: more than 4 open streams disables it, with the reason
    // tooltip (SSR escapes the apostrophe to &#x27;); at 4 or fewer the
    // button carries no disabled attribute. Needle is the attribute, not
    // the word — the Tailwind `disabled:` variant classes are always on.
    const many = renderToolbar({ streams: ALL_CONFIG_STREAMS.slice(0, 5) });
    expect(buttonTag(many, LAYOUT_LABELS.grid2x2)).toContain('disabled=""');
    expect(many).toContain('4&#x27;ten fazla yayın açıkken 2x2 kullanılamaz');
    expect(html).not.toContain('disabled=""');
  });

  it('keeps the drawer toggles and share — sound controls removed', () => {
    const open = renderToolbar({ isChatOpen: true, isRosterOpen: true });

    // Both drawer toggles open: aria-expanded flips, active state is the
    // orange accent family (the roster toggle's convention).
    expect(buttonTag(open, 'Sohbeti gizle')).toContain('bg-orange-600 text-white border-orange-500');
    expect(buttonTag(open, 'Yayıncı kadrosunu aç / kapat')).toContain(
      'bg-orange-600 text-white border-orange-500'
    );

    // Closed state mirrors the chat toggle's neutral treatment (friction
    // pass B1): the old bg-orange-600/90 closed state sat ~10% opacity away
    // from open, so no user could perceive which state the roster toggle was
    // in. Open stays solid orange.
    const closed = renderToolbar();
    expect(buttonTag(closed, 'Yayıncı kadrosunu aç / kapat')).toContain(
      'border-transparent text-slate-400'
    );
    expect(buttonTag(closed, 'Sohbeti göster')).toContain(
      'border-transparent text-slate-400'
    );

    // Sound controls are gone for good (2026-12-09): no mute-all button in
    // any state — the kick.cx embed parses no muted param and each embed
    // owns its volume UI. Share copy rides its URL-copy contract.
    expect(open).not.toContain('Tüm yayınları sustur');
    expect(open).not.toContain('Tüm yayınların sesini aç');
    expect(open).toContain('Yayın düzeni URL bağlantısını kopyala');

    // Remove-all (2026-12-08): the rail cluster's entry to the roster
    // header's clear-all — same label contract, gated on a non-empty
    // screen exactly like the roster trash.
    expect(open).toContain('Ekrandaki tüm yayınları temizle');
    expect(renderToolbar({ streams: [] })).not.toContain('Ekrandaki tüm yayınları temizle');

    // Open-stream count chip (2026-12-08): white round chip on the roster
    // toggle for contrast against the orange family, gated on a non-empty
    // screen like the rest of the cluster.
    expect(open).toContain('min-w-[18px] h-[18px] px-1 rounded-full bg-white');
    expect(renderToolbar({ streams: [] })).not.toContain('rounded-full bg-white');
  });

  it('carries no old-header remnants — LQS and clear-all live elsewhere now', () => {
    const html = renderToolbar();

    // LQS moved to the roster panel top (spec §3.2); the toolbar is the
    // workspace bar, not the old header.
    expect(html).not.toContain('Canlı yayıncıları hızlıca aç');
    // Clear-all was never in the §3.2 toolbar list; it stays in the roster
    // header (pinned by RosterDrawer.test.tsx).
    expect(html).not.toContain('Tüm yayınları ekrandan kaldır');
    // Navigation is the rail's duty (spec §3.1).
    expect(html).not.toContain('Sayfa seçimi');
  });

  it('keeps the control units wrap-friendly inside the rail at narrow widths', () => {
    const html = renderToolbar();

    // The rail wraps its flex box below md+ (NavRail root) so the two
    // control units stack as extra rows instead of scrolling a strip; the
    // units themselves stay shrink-0 so the rail's wrap decides placement,
    // not a min-w-0 collapse.
    expect(html).toContain('flex items-center shrink-0 relative'); // village unit
    expect(html).toContain('flex items-center gap-1.5 shrink-0 md:flex-col md:gap-1'); // right unit
    expect(html).not.toContain('min-w-0');
  });

  it('flows as rail-integrated contents with a vertical stack at md+', () => {
    const html = renderToolbar();

    // No container chrome of its own: `contents` lets the units flow as
    // direct children of the rail flex box (the merged main sidebar,
    // 2026-12-08). The root also carries the stagger state class — enter on
    // route; the exiting render (App's fly-out window, 2026-12-09) swaps to
    // the exit class and goes inert while the controls fly.
    expect(html).toContain('<div class="contents rail-controls-enter">');
    const exiting = renderToolbar({ exiting: true });
    expect(exiting).toContain('<div class="contents rail-controls-exit"');
    expect(exiting).toContain('inert=""');
    expect(html).not.toContain('rail-controls-exit');
    expect(html).not.toContain('md:w-14');
    expect(html).not.toContain('overflow-x-auto');
    // Vertical stack inside the rail at md+: the right unit turns vertical
    // and the buttons go icon-only squares; village labels and the Kadro
    // label hide at md+; the xl/lg-only label spans are gone entirely.
    expect(html).toContain('md:flex-col md:gap-1');
    // Compact 32px control squares at md+ — the nav links keep 40px, so the
    // centered cluster does not read as page links (2026-12-08).
    expect(html).toContain('md:h-8 md:w-8');
    expect(html).not.toContain('md:h-10 md:w-10');
    expect(html).toContain('md:hidden');
    expect(html).not.toContain('hidden xl:inline');
    expect(html).not.toContain('hidden lg:inline');
    // Instant tooltips (2026-12-08): all 11 controls ride a ui/Tooltip
    // wrapper (village x3, chevron, layout x3, kadro, sohbet, share,
    // remove-all — mute-all was removed with the sound controls on
    // 2026-12-09) — CSS-hover display, delay-free — and no native
    // `title` is left behind to stack an OS-delayed duplicate on top of it.
    expect(html.split('<span class="relative inline-flex group">').length - 1).toBe(11);
    expect(html).toContain('group-hover:block');
    expect(html).not.toContain('title="');
    // The load-all dropdown anchors below its trigger on mobile and to the
    // right of the rail at md+; state-gated (isPresetMenuOpen) and
    // therefore SSR-unobservable — same gap the dropdown test above
    // documents; verified in the browser.
  });

  it('carries the rail-stagger markers the mount choreography hangs off', () => {
    const html = renderToolbar({ streams: [oneStream] });

    // index.css keys the left-to-right mount pop off these markers (user
    // direction 2026-12-09: presets first, then the stack). The pop is
    // CSS-only, so SSR cannot see the animation — but a refactor that drops
    // a marker would silently kill it, so the hooks themselves are pinned.
    expect(html).toContain('rail-controls-presets flex items-center');
    expect(html).toContain('rail-control flex items-center gap-0.5');
    expect(html).toContain('rail-controls-stack flex items-center gap-1.5');
  });

  it('surfaces Watch Groups on a dedicated toolbar button when presets or save handler exist', () => {
    const html = renderToolbar({
      onSaveCustomPreset: () => true,
      customPresets: [
        { id: 'g1', name: 'ANBU', channels: [{ platform: 'kick', channel: 'zade' }] },
      ],
    });

    const btn = buttonTag(html, 'aria-label="İzleme grupları"');
    expect(btn).toContain('aria-expanded="false"');
    expect(html).toContain('İzleme gruplarını kaydet veya yükle');
    expect(html).toContain('>1<');
  });
});