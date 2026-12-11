import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { NavRail } from './NavRail';
import { siteConfig } from '../config/siteConfig';

/**
 * Characterization of the nav rail (spec: docs/redesign-from-scratch.md
 * §3.1, ticket 1 of the ground-up redesign).
 *
 * WHY these seams: the rail replaces the old top bar's navigation on every
 * route — brand → multiwatch, the two route buttons with their active
 * state, and the overflow trigger — and adapts to a slim horizontal top bar
 * below md. Server-rendered markup is the only observable surface without
 * jsdom, so these pins cover what it can show: the brand's navigation
 * target, the route buttons' tooltips and orange-family active tint, the
 * overflow trigger contract on every route (including admin, where no
 * route button is active), and the mobile top-bar structural classes. The
 * popover's contents are pinned by RailOverflowMenu.test.tsx. The TV icon's
 * active-route secondary action (toggle the kadro sidebar instead of
 * re-navigating) is a runtime click contract — no DOM test env exists in
 * this repo, so it is verified in the browser; friction pass C1 pins its
 * contextual label (the DOM-observable half of the contract).
 */

type RailProps = ComponentProps<typeof NavRail>;

const noop = () => {};

function renderRail(overrides: Partial<RailProps> = {}) {
  const props: RailProps = {
    activeRoute: 'multiwatch',
    onNavigateRoute: noop,
    onToggleRoster: noop,
    onOpenSuggestChannel: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<NavRail {...props} />);
}

/** The first button element (tag + content) whose markup contains `needle`. */
function buttonTag(html: string, needle: string) {
  const tags = html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
  return tags.find(t => t.includes(needle)) ?? '';
}

describe('NavRail', () => {
  it('renders the brand as a multiwatch-navigation button with two equal square marks and an × between', () => {
    const html = renderRail();

    // Brand = lockup button → multiwatch (spec §3.1, 2026-12-08): two equal
    // square marks at the rail's normal button scale with an × between —
    // not one shrunken stack; the label is the markup-observable half of
    // the navigation contract (friction pass C3: the native title joined
    // the rail's instant ui/Tooltip pattern).
    expect(html).toContain(`${siteConfig.serverName} — Yayınlara dön`);
    expect(html).toContain(`src="${siteConfig.serverLogo}"`);
    expect(html).toContain(`alt="${siteConfig.serverName}"`);
    expect(html).toContain(`src="${siteConfig.creatorLogo}"`);
    expect(html).toContain(`alt="${siteConfig.creatorName}"`);
    const brand = buttonTag(html, siteConfig.serverName);
    // Two equal squares: identical 32px contain boxes.
    expect(brand.split('h-8 w-8 object-contain').length - 1).toBe(2);
    // The × sits between the marks (HKD × Artline); column at md+, row below md+.
    const xIdx = brand.indexOf('>×<');
    expect(xIdx).toBeGreaterThan(brand.indexOf(siteConfig.creatorLogo));
    expect(xIdx).toBeLessThan(brand.indexOf(siteConfig.serverLogo));
    expect(brand).toContain('flex-row md:flex-col');
  });

  it('renders six top-level route buttons with instant tooltip labels', () => {
    const html = renderRail();

    // Friction pass C1 (finding #3): the default render is the multiwatch
    // route, where the TV button toggles the kadro instead of navigating —
    // the label states the dual role (SSR escapes the apostrophe to &#x27;).
    expect(html).toContain('aria-label="Yayınlar — Kadro&#x27;yu aç/kapat"');
    expect(html).toContain('aria-label="Eserler"');
    expect(html).toContain('aria-label="Ekran Görüntüleri"');
    expect(html).toContain('aria-label="Videolar"');
    expect(html).toContain('aria-label="Kick Klipleri"');
    expect(html).toContain('aria-label="Kartlar"');
    expect(html).not.toContain('aria-label="Medya"');
    expect(html).not.toContain('aria-label="Fanart"');
    // Off-route the label stays plain — the dual-role phrasing is
    // multiwatch-active-only.
    const klipler = renderRail({ activeRoute: 'klipler' });
    expect(klipler).toContain('aria-label="Yayınlar"');
    // 36×36 hit area, icon buttons.
    const yayinlar = buttonTag(html, 'aria-label="Yayınlar — Kadro');
    expect(yayinlar).toContain('h-9 w-9');
    // Instant ui/Tooltip on the brand, all 6 page links, plus the overflow
    // trigger (RailOverflowMenu renders its own wrapper)
    // — eight wrappers total — and no native title left on the routes
    // (2026-12-08) or the brand (C3).
    expect(html.split('<span class="relative inline-flex group">').length - 1).toBe(8);
    expect(html).not.toContain('title="Yayınlar"');
    expect(html).not.toContain('title="Eserler"');
    expect(html).not.toContain('title="Ekran Görüntüleri"');
    expect(html).not.toContain('title="Videolar"');
    expect(html).not.toContain('title="Kick Klipleri"');
    expect(html).not.toContain('title="Kartlar"');
    expect(html).not.toContain(`title="${siteConfig.serverName}`);
  });

  it('tints the active route orange-family and leaves the others muted', () => {
    const multiwatch = renderRail({ activeRoute: 'multiwatch' });
    const activeYayinlar = buttonTag(multiwatch, 'aria-label="Yayınlar — Kadro');
    expect(activeYayinlar).toContain('bg-orange-500/15 text-orange-400');
    expect(buttonTag(multiwatch, 'aria-label="Eserler"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(multiwatch, 'aria-label="Ekran Görüntüleri"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(multiwatch, 'aria-label="Videolar"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(multiwatch, 'aria-label="Kick Klipleri"')).not.toContain('bg-orange-500/15');

    const eserler = renderRail({ activeRoute: 'eserler' });
    expect(buttonTag(eserler, 'aria-label="Eserler"')).toContain('bg-orange-500/15 text-orange-400');
    expect(buttonTag(eserler, 'aria-label="Yayınlar"')).not.toContain('bg-orange-500/15');

    const klipler = renderRail({ activeRoute: 'klipler' });
    expect(buttonTag(klipler, 'aria-label="Kick Klipleri"')).toContain('bg-orange-500/15 text-orange-400');
    expect(buttonTag(klipler, 'aria-label="Videolar"')).not.toContain('bg-orange-500/15');

    const kartlar = renderRail({ activeRoute: 'kartlar' });
    expect(buttonTag(kartlar, 'aria-label="Kartlar"')).toContain('bg-orange-500/15 text-orange-400');
    expect(buttonTag(kartlar, 'aria-label="Kick Klipleri"')).not.toContain('bg-orange-500/15');
  });

  it('mounts the overflow trigger on every route — including admin, where no route button is active', () => {
    for (const route of [
      'multiwatch',
      'eserler',
      'ekran-goruntuleri',
      'videolar',
      'klipler',
      'kartlar',
      'admin',
    ] as const) {
      const html = renderRail({ activeRoute: route });
      expect(html).toContain('Diğer seçenekler ve kısayollar');
      expect(html).toContain('aria-expanded="false"');
    }

    // Admin is a hidden route with no rail button: neither route renders the
    // active tint there.
    const admin = renderRail({ activeRoute: 'admin' });
    expect(buttonTag(admin, 'aria-label="Yayınlar"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(admin, 'aria-label="Eserler"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(admin, 'aria-label="Ekran Görüntüleri"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(admin, 'aria-label="Videolar"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(admin, 'aria-label="Kick Klipleri"')).not.toContain('bg-orange-500/15');
    expect(buttonTag(admin, 'aria-label="Kartlar"')).not.toContain('bg-orange-500/15');
  });

  it('keeps the mobile top-bar adaptation: a wrapping 48px-min row that becomes a 56px column at md+', () => {
    const html = renderRail();

    // Mobile (<768px): horizontal top bar carrying the same contents; the
    // multiwatch workspace controls wrap onto extra rows inside the same
    // bar (2026-12-08 merge), so the height is min-driven, not fixed.
    expect(html).toContain('min-h-12');
    expect(html).toContain('flex-row');
    expect(html).toContain('flex-wrap');
    // Desktop: slim vertical rail on the left edge.
    expect(html).toContain('md:w-14');
    expect(html).toContain('md:flex-col');
    // The popover panel is closed by default; its contents are pinned by
    // RailOverflowMenu.test.tsx.
    expect(html).not.toContain('Kadroya Kanal Öner');
  });

  it('hosts workspace controls (the children slot) between the routes and the overflow trigger', () => {
    const html = renderRail({ children: <span>RAIL-SLOT</span> });

    // The multiwatch Toolbar rides in the rail via the children slot; other
    // routes pass nothing (App gates it on the route).
    expect(html).toContain('RAIL-SLOT');
    const kliplerIdx = html.indexOf('aria-label="Kick Klipleri"');
    const slotIdx = html.indexOf('RAIL-SLOT');
    const overflowIdx = html.indexOf('Diğer seçenekler ve kısayollar');
    expect(slotIdx).toBeGreaterThan(kliplerIdx);
    expect(slotIdx).toBeLessThan(overflowIdx);
    // Centering contract (2026-12-08): two flex-1 spacers bracket the slot
    // so the controls sit vertically centered — links pinned top, overflow
    // pinned bottom.
    expect(html.match(/<div class="flex-1"><\/div>/g)?.length).toBe(2);
    const spacers = html.split('<div class="flex-1"></div>');
    expect(spacers[0]).toContain('aria-label="Kick Klipleri"');
    expect(spacers[1]).toContain('RAIL-SLOT');
    expect(spacers[2]).toContain('Diğer seçenekler ve kısayollar');
  });

  it('hides the server-status chips until ozet data arrives', () => {
    // No prop, or null (loading/failed): no chip markup at all — the rail
    // shows no placeholder (user decision 2026-12-09: hide, don't guess).
    const withoutProp = renderRail();
    expect(withoutProp).not.toContain('oyuncu');

    const withNull = renderRail({ serverStatuses: null });
    expect(withNull).not.toContain('oyuncu');
  });

  it('renders one village chip per server with open dot, mono count, and full tooltip text', () => {
    const html = renderRail({
      serverStatuses: {
        konoha: { acik: true, oyuncu: 12 },
        suna: { acik: false, oyuncu: 0 },
      },
    });

    // Full Turkish text rides the instant tooltip + the mirrored aria-label.
    expect(html).toContain('Konoha — Açık · 12 oyuncu');
    expect(html).toContain('Suna — Kapalı · 0 oyuncu');
    // Open = green dot, closed = red dot; counts render as mono numerals.
    expect(html.split('bg-emerald-400').length - 1).toBe(1);
    expect(html.split('bg-red-400').length - 1).toBe(1);
    expect(html).toContain('>12<');
    expect(html).toContain('>0<');
    // Placement: the chip block sits between the brand and the route
    // buttons — below the brand lockup, above the routes.
    const brandIdx = html.indexOf(siteConfig.serverName);
    const chipIdx = html.indexOf('Konoha —');
    const routesIdx = html.indexOf('aria-label="Yayınlar — Kadro');
    expect(chipIdx).toBeGreaterThan(brandIdx);
    expect(chipIdx).toBeLessThan(routesIdx);
  });

  it('renders a chip only for servers present in the map', () => {
    const html = renderRail({ serverStatuses: { konoha: { acik: false, oyuncu: 3 } } });
    expect(html).toContain('Konoha — Kapalı · 3 oyuncu');
    expect(html).not.toContain('Suna —');
    expect(html.split('bg-red-400').length - 1).toBe(1);
    expect(html.split('bg-emerald-400').length - 1).toBe(0);
  });

  it('marks only the active route with aria-current="page"', () => {
    const html = renderRail({ activeRoute: 'eserler' });
    expect(buttonTag(html, 'aria-label="Eserler"')).toContain('aria-current="page"');
    expect(buttonTag(html, 'aria-label="Yayınlar"')).not.toContain('aria-current');
  });

  it('renders the Ebedi Genin rail button directly above the overflow trigger when provided', () => {
    const withoutProp = renderRail();
    expect(withoutProp).not.toContain('aria-label="Ebedi Genin"');

    const withProp = renderRail({
      children: <span>RAIL-SLOT</span>,
      onOpenEbediGenin: noop,
    });
    expect(withProp).toContain('aria-label="Ebedi Genin"');
    const slotIdx = withProp.indexOf('RAIL-SLOT');
    const ebediIdx = withProp.indexOf('aria-label="Ebedi Genin"');
    const overflowIdx = withProp.indexOf('Diğer seçenekler ve kısayollar');
    expect(ebediIdx).toBeGreaterThan(slotIdx);
    expect(ebediIdx).toBeLessThan(overflowIdx);
  });
});
describe('NavRail admin upload bell', () => {
  it('stays invisible to visitors so no admin affordance leaks', () => {
    expect(renderRail()).not.toContain('Bekleyen yüklemeler');
  });

  it('shows the bell with the pending count only for an authenticated admin', () => {
    const html = renderRail({ isAdminAuthenticated: true, adminPendingCount: 3 });
    expect(html).toContain('aria-label="Bekleyen yüklemeler (3)"');
    expect(html).toContain('>3</span>');
  });

  it('omits the count badge when nothing is pending', () => {
    const html = renderRail({ isAdminAuthenticated: true, adminPendingCount: 0 });
    expect(html).toContain('aria-label="Bekleyen yüklemeler"');
    expect(html).not.toContain('bg-orange-500 text-black');
  });
});
