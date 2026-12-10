import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { RosterDrawer } from './RosterDrawer';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

/**
 * Characterization of the roster drawer restyle (spec: docs/ui-redesign.md
 * §4.3/§4.5/§5.2/§6.2, ticket #9).
 *
 * WHY these pins: the drawer moves off its self-managed legacy shell
 * (`fixed inset-0 ... animate-slide-in-left` — enter only, `return null` on
 * close, i.e. the snap) onto the shared DrawerShell primitive, which owns the
 * enter/exit lifecycle: closing keeps the panel mounted through the 300ms
 * slide-out and ends on `animationend` (below md) / width `transitionend`
 * (md+), after which the panel hides — it is never unloaded since
 * 2026-12-09. The closing transition itself is
 * DrawerShell-internal and needs a DOM to observe; what this repo's logic-only
 * (server-rendered) setup can pin is the delegation contract: the open panel
 * IS a DrawerShell panel (its distinctive class block, width via `className`),
 * and the closed drawer renders nothing — no stray markup, no self-gated
 * null-return that would blank the panel mid-exit.
 *
 * The remaining tests pin the feature surface the restyle must preserve 1:1
 * (§6.2: search, custom-channel form, village tabs, filters, bulk load, row
 * quick controls, Discord copy), the §4.3 color discipline (sky removed as a
 * standing semantic color; custom rows ride the orange family like the Badge
 * genel convention), and the §4.5 un-cramped hit targets.
 */

type RosterProps = ComponentProps<typeof RosterDrawer>;

const noop = () => {};

const kickStream: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
  roleTag: 'Kazekage',
};

const sunaStream: StreamItem = {
  id: 's1',
  name: 'Gaara POV',
  channel: 'gaara',
  platform: 'twitch',
  village: 'suna',
};

const customStream: StreamItem = {
  id: 'c1',
  name: 'ANBU Lideri',
  channel: 'anbu',
  platform: 'kick',
  village: 'diger',
  roleTag: 'Özel Kanal',
};

const liveStatuses: Record<string, LiveStatusInfo> = {
  k1: { channel: 'hokage', isLive: true, title: 'Chunin Exam', viewers: 1234 },
};

function renderRoster(overrides: Partial<RosterProps> = {}) {
  const props: RosterProps = {
    isOpen: true,
    onClose: noop,
    rosterStreams: [kickStream, sunaStream, customStream],
    activeStreams: [kickStream], // k1 is on screen -> added-row state
    statuses: liveStatuses,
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

/** The opening tag of the drawer panel (the DrawerShell `<aside>`). */
function panelTag(html: string) {
  return html.match(/<aside[^>]*>/)?.[0] ?? '';
}

/** The opening tag of the first button whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('RosterDrawer on DrawerShell', () => {
  it('mounts the open drawer as a DrawerShell panel with enter animation and responsive width', () => {
    const html = renderRoster();
    const tag = panelTag(html);

    // The landmark label rides the primitive's ariaLabel prop.
    expect(tag).toContain('aria-label="Yayıncı Kadrosu"');
    // DrawerShell's responsive split: fixed full-screen below md, in-flow at md+.
    expect(tag).toContain('fixed inset-0 z-40 md:relative md:inset-auto md:z-auto');
    // DrawerShell-only marker: the panel clips its content — the legacy
    // self-managed shell did not. Its presence proves the panel is
    // DrawerShell-managed, which is what makes the exit lifecycle reachable.
    expect(tag).toContain('overflow-hidden');
    // Enter animation + token chrome come from the primitive.
    expect(tag).toContain('animate-slide-in-left');
    expect(tag).toContain('bg-surface');
    expect(tag).toContain('border-r border-line/80');
    // The md+ width rides the className prop, exactly as the legacy drawer had it.
    expect(tag).toContain('md:w-[360px] lg:w-[400px]');
    // The md+ width collapse that keeps the tile grid in step (2026-12-09):
    // the panel transitions its own width with the house easing; the inline
    // width-0 gate is client-side and SSR-unobservable.
    expect(tag).toContain('md:transition-[width] md:duration-300');
    // Inner layout wrapper (2026-12-09): content keeps its final width while
    // the collapsing panel clips around it — rows never squish mid-animation.
    expect(html).toContain('absolute inset-y-0 left-0 w-full md:w-auto');
  });

  it('renders nothing when closed before its first open — the lifecycle belongs to DrawerShell', () => {
    // DrawerShell returns null while never-mounted, so a closed-before-first-
    // open drawer leaves no markup of its own. Since 2026-12-09 a drawer that
    // has been open once is never unloaded: the settled close hides the panel
    // (visibility:hidden) instead — a client-only lifecycle, SSR-unobservable.
    // The delegation it relies on is pinned by the panel-identity test above.
    expect(renderRoster({ isOpen: false })).toBe('');
  });
});

describe('RosterDrawer feature parity', () => {
  it('keeps the header zone: title, open count, refresh, clear-all and close', () => {
    const html = renderRoster();
    expect(html).toContain('>Kadro<');
    expect(html).toContain('>1 açık<');
    expect(html).toContain('aria-label="Canlı yayın durumlarını yenile"');
    // Friction pass C3: the header's icon-only controls ride the rail's
    // instant ui/Tooltip instead of native titles — the `>label<` needles
    // pin the tooltip text (aria-labels unchanged; the refresh label also
    // rides its aria above). activeStreams > 0 for the trash.
    expect(html).toContain('>Canlı yayın durumlarını yenile<');
    expect(html).toContain('>Ekrandaki tüm yayınları temizle<');
    expect(html).toContain('>Kadroyu kapat (Esc)<');
    expect(html).toContain('aria-label="Kadroyu kapat"');

    // Refresh spins while statuses load; clear-all hides with an empty screen.
    expect(renderRoster({ isStatusLoading: true })).toContain('animate-spin');
    expect(renderRoster({ activeStreams: [] })).not.toContain(
      'Ekrandaki tüm yayınları temizle'
    );
  });

  it('hosts LiveQuickSwitch at the top of the panel, above search', () => {
    const html = renderRoster();
    // Ticket 2 (spec §3.2) moves the live quick-switch from the old header
    // bar to the roster: the trigger is the panel's first content zone,
    // above the search field, with its live count from the status map
    // (k1 is live in the fixture).
    expect(html).toContain('title="Canlı yayıncıları hızlıca aç veya değiştir"');
    expect(html).toContain('>1 Canlı<');
    expect(html.indexOf('Canlı yayıncıları hızlıca aç')).toBeLessThan(
      html.indexOf('İsim, @kanal, rol veya başlık ara')
    );
    // Roster-local contract: onOpenRoster is not passed here — the
    // redundant "open the roster" affordances inside the popover are
    // hidden (the full list IS the panel). The popover itself is
    // state-gated (isOpen), so its markup is SSR-unobservable, same gap
    // the color sweep documents for LQS.
  });

  it('keeps the search field and the custom-channel toggle with its collapsed form', () => {
    const html = renderRoster();
    expect(html).toContain('placeholder="İsim, @kanal, rol veya başlık ara..."');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('>Özel<');
    expect(html).toContain('title="Kadrodan bağımsız özel Kick veya Twitch kanalı ekle"');
    // The add form stays unmounted until the toggle opens it.
    expect(html).not.toContain('kick.com/kanal veya @kullanici');
  });

  it('keeps the 3-tab village switcher with counts and the active tab state', () => {
    const html = renderRoster();
    // Labels come from VILLAGE_META (ticket #1 consolidation), counts ride the tabs.
    expect(html).toContain('>Tümü<');
    expect(html).toContain('>Konoha<');
    expect(html).toContain('>Suna<');
    expect(html).toContain('>3<'); // Tümü: every roster stream
    expect(html).toContain('>1<'); // Konoha / Suna: one each
    // Default tab (Tümü) carries the orange accent active state; the village
    // tabs keep their VILLAGE_META hover tints.
    expect(html).toContain('bg-orange-600 text-white font-bold');
    expect(html).toContain('hover:text-emerald-400');
    expect(html).toContain('hover:text-amber-400');
  });

  it('keeps the live/active filters and the bulk-load buttons', () => {
    const html = renderRoster();
    expect(html).toContain('Canlı (1)');
    expect(html).toContain('Açık (1)');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('title="Yalnızca canlı yayındakileri göster"');
    expect(html).toContain('title="Yalnızca ekranda açık olanları göster"');
    expect(html).toContain('Canlıları Aç');
    expect(html).toContain('title="Seçili sekmedeki canlı yayınları aç"');
    expect(html).toContain('title="Çevrimdışı dahil tümünü aç"');
  });

  it('renders rows live-first with platform chip, CANLI badge, viewers and row actions', () => {
    const html = renderRoster();
    // Live stream sorts first (sortStreamsLiveFirst), with its status strip.
    expect(html.indexOf('Hokage POV')).toBeLessThan(html.indexOf('Gaara POV'));
    expect(html).toContain('>CANLI<');
    expect(html).toContain('1.234'); // viewers, tr-TR locale
    expect(html).toContain('Chunin Exam'); // live title preview
    // Platform chips carry the brand colors (§4.3): kick green, twitch purple.
    expect(html).toMatch(/<span[^>]*bg-kick[^>]*>kick<\/span>/);
    expect(html).toMatch(/<span[^>]*bg-twitch[^>]*>twitch<\/span>/);
    // Offline custom row: channel handle + roleTag fallback.
    expect(html).toContain('@anbu');
    expect(html).toContain('Özel Kanal');
    // Offline row offers Ekle; the added row swaps it for the Açık/Kaldır pill.
    expect(html).toContain('>Ekle<');
    expect(html).toContain('title="Yayına ekle"');
    expect(html).toContain('>Açık<');
    expect(html).toContain('title="Yayından kaldır"');
  });

  it('makes the labeled pill the sole add/remove target — the row body is inert', () => {
    // Friction pass C2 (finding #4): the whole row used to be an unmarked
    // add/remove toggle (role="button" + row onClick/keyboard) — a stray
    // click on the row body, including the live-title preview users
    // naturally click, removed a stream. The pill is now the sole target;
    // the row is inert (cursor-default, no role, no tab stop). Keyboard
    // users keep both paths through the pill button itself.
    const html = renderRoster();
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain('tabindex="0"');
    expect(html).toContain('cursor-default');
  });

  it('keeps the row quick controls (Odak only) for added streams — sound controls removed', () => {
    const html = renderRoster();
    // The added (on-screen) row carries the quick-control strip...
    expect(html).toContain('>Odak<');
    expect(html).toContain('title="Tiyatro modunda ana ekrana al"');
    // ...exactly once: the offline row has no quick controls.
    expect(html.match(/>Odak</g)).toHaveLength(1);
    // Sound controls are gone for good (2026-12-09): the kick.cx embed
    // parses no muted param at all and each embed owns its volume UI,
    // so app-side mute/solo was fiction.
    expect(html).not.toContain('>Solo<');
    expect(html).not.toContain('Sessiz');
    expect(html).not.toContain('Sesli');
    // The focused state keeps its orange treatment.
    expect(renderRoster({ focusedStreamId: 'k1' })).toContain('bg-orange-500/20 text-orange-300');
  });

  it('keeps the footer: creator credit, Kanal Öner and the Discord copy button', () => {
    const html = renderRoster();
    expect(html).toContain('>HKD<');
    expect(html).toContain('@falconhk');
    expect(html).toContain(
      'title="Eklenmesini istediğiniz yayıncı varsa kanal ve oyuncu adlarıyla bana yazabilirsiniz"'
    );
    expect(html).toContain('>Kanal Öner<');
    expect(html).toContain('title="Kadroya yeni yayıncı veya kanal öner"');
    // Discord copy via the shared hook: idle state shows Kopyala (the timer
    // contract itself is pinned by useDiscordCopy.test.ts).
    expect(html).toContain('>Kopyala<');
  });

  it('keeps the empty state without a stray filter-reset button', () => {
    const html = renderRoster({ rosterStreams: [], activeStreams: [] });
    expect(html).toContain('Aramanızla eşleşen yayıncı bulunamadı.');
    // No filter/search active -> the reset affordance stays hidden.
    expect(html).not.toContain('Filtreleri Sıfırla');
  });
});

describe('RosterDrawer restyle discipline', () => {
  it('keeps the §4.3 color discipline: no sky semantic, custom rows ride the orange family', () => {
    const html = renderRoster();
    // §4.3 removes sky as a standing semantic color; the custom (Diğer) row
    // chip follows the Badge/genel convention (orange tint) instead.
    expect(html).not.toContain('sky-');
    const chips = html.match(/<span[^>]*w-8 h-8[^>]*>/g) ?? [];
    expect(chips).toHaveLength(3); // konoha / suna / custom village chips
    expect(chips.filter(c => c.includes('orange'))).toHaveLength(1);
  });

  it('lifts the search row and village tabs to un-cramped hit targets (§4.5)', () => {
    const html = renderRoster();
    const searchInput = html.match(/<input[^>]*>/)?.[0] ?? '';
    expect(searchInput).toContain('py-2 rounded-lg bg-page');
    // Needle is the Özel toggle's title, not its aria-expanded: since
    // ticket 2 the LQS trigger precedes it with the same attribute, so the
    // generic needle would grab the wrong button.
    expect(buttonTag(html, 'Kadrodan bağımsız özel Kick veya Twitch kanalı ekle')).toContain(
      'px-2.5 py-2 rounded-lg'
    );
    expect(buttonTag(html, 'bg-orange-600 text-white font-bold')).toContain(
      'gap-1 py-1.5 px-1.5 rounded-md'
    );
    // Breathing room between the filter-section control groups.
    // (Ticket 3 airy pass: space-y-2.5 -> space-y-3.)
    expect(html).toContain('bg-page/40 space-y-3');
  });

  it('lifts the filter pills, bulk buttons and row action pills (§4.5)', () => {
    const html = renderRoster();
    // (Ticket 3 type pass: control labels lift off the 11px floor to the
    // comfortable text-xs; counts/meta/chips keep their micro sizes.)
    expect(buttonTag(html, 'Yalnızca canlı yayındakileri göster')).toContain(
      'px-2.5 py-1.5 rounded-md border font-semibold'
    );
    expect(buttonTag(html, 'Seçili sekmedeki canlı yayınları aç')).toContain(
      'px-2.5 py-1.5 rounded-md bg-raised'
    );
    expect(buttonTag(html, 'Yayına ekle')).toContain(
      'px-2.5 py-1.5 rounded-md text-xs font-semibold bg-orange-600'
    );
    expect(buttonTag(html, 'Yayından kaldır')).toContain(
      'px-2.5 py-1.5 rounded-md text-xs font-semibold'
    );
  });

  it('lifts the row quick controls to the tile-bar control size (§4.5)', () => {
    const html = renderRoster();
    // Odak is the sole quick control now (sound controls removed
    // 2026-12-09); it rides the StreamPlayer bar's py-1 sizing, and the
    // ticket-3 type pass lifts the label off the 11px floor to text-xs.
    expect(buttonTag(html, 'Tiyatro modunda ana ekrana al')).toContain(
      'py-1 rounded text-xs font-semibold border'
    );
    expect(html).toContain('border-t border-line/60 flex items-center gap-2');
  });

  it('supports favorite streamer sorting, star toggle, and non-input focus container (#28)', () => {
    const html = renderRoster({
      favoriteKeys: new Set(['twitch:gaara']),
      onToggleFavorite: noop,
      onWatchFavorites: noop,
      statuses: {
        k1: { channel: 'hokage', isLive: false },
        s1: { channel: 'gaara', isLive: false },
      },
    });
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('Favoriler');
    expect(html).toContain('Gaara POV favorilerden çıkar');
    // Favorite offline stream floats ahead of non-favorite offline stream.
    expect(html.indexOf('Gaara POV')).toBeLessThan(html.indexOf('Hokage POV'));
  });
});
