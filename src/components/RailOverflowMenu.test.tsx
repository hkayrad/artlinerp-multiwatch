import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { RailOverflowMenu } from './RailOverflowMenu';

/**
 * Characterization of the rail overflow popover (spec:
 * docs/redesign-from-scratch.md §3.1; repurposed from HeaderOverflowMenu).
 *
 * WHY: the popover's five secondary items (channel suggest, Discord link,
 * keyboard-shortcut reference, creator credit, hidden admin entry) moved
 * 1:1 from the old header menu into the nav rail's overflow cluster. These
 * tests pin what the move must not change: the trigger's aria-expanded
 * contract, all five items rendering in the open panel, and the
 * keyboard-shortcuts reference staying multiwatch-only. The anchor geometry
 * (right of the rail on desktop, below the trigger on mobile) is a class
 * contract pinned by NavRail.test.tsx's rail structure pins.
 */

type MenuProps = ComponentProps<typeof RailOverflowMenu>;

const noop = () => {};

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

describe('RailOverflowMenu', () => {
  it('renders the trigger with its aria-expanded contract and no panel items while closed', () => {
    const closed = renderMenu({ isOpen: false });

    expect(closed).toContain('Diğer seçenekler ve kısayollar');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).not.toContain('Kadroya Kanal Öner');
    // The trigger's label rides an instant ui/Tooltip, not a native title
    // (2026-12-08: OS delay + stuck-after-click).
    expect(closed).toContain('group-hover:block');
    expect(closed).not.toContain('title="Diğer seçenekler');

    const open = renderMenu({ isOpen: true });
    expect(open).toContain('aria-expanded="true"');
  });

  it('contains all five consolidated items in the open panel', () => {
    const html = renderMenu();

    // 1. Channel suggest
    expect(html).toContain('Kadroya Kanal Öner');

    // 2. Community Discord link — opens in a new tab
    expect(html).toContain('Artline Discord');
    expect(html).toContain('href="https://discord.gg/artline"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    // 3. Keyboard-shortcut reference — three rows with kbd chips (M Sessiz
    // removed with the sound controls, 2026-12-09)
    expect(html).toContain('Klavye Kısayolları');
    expect(html).toContain('>R</kbd>');
    expect(html).toContain('>C</kbd>');
    expect(html).not.toContain('>M</kbd>');
    expect(html).toContain('>1-9</kbd>');

    // 4. Creator credit — streamer-request notice, identity, Discord copy button
    expect(html).toContain(
      'Eklenmesini istediğiniz yayıncı varsa kanal ve oyuncu adlarıyla bana yazabilirsiniz'
    );
    expect(html).toContain('HKD');
    expect(html).toContain('@falconhk');
    expect(html).toContain('>Kopyala<');

    // 5. Hidden admin entry
    expect(html).toContain('aria-label="Yönetici Paneli"');
    expect(html).toContain('title="Yönetici Paneli"');

    // 6. Legal pages (static /privacy and /terms)
    expect(html).toContain('Gizlilik');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('Şartlar');
    expect(html).toContain('href="/terms"');
  });

  it('keeps the keyboard-shortcut reference multiwatch-only while the other items stay', () => {
    const multiwatch = renderMenu({ activeRoute: 'multiwatch' });
    expect(multiwatch).toContain('Klavye Kısayolları');

    const klipler = renderMenu({ activeRoute: 'klipler' });
    expect(klipler).not.toContain('Klavye Kısayolları');
    // The other four items are route-independent.
    expect(klipler).toContain('Kadroya Kanal Öner');
    expect(klipler).toContain('Artline Discord');
    expect(klipler).toContain('>Kopyala<');
    expect(klipler).toContain('aria-label="Yönetici Paneli"');
  });

  it('renders the go-live notification toggle when supported and shows denied hint (#31)', () => {
    const enabled = renderMenu({
      notificationSupported: true,
      notificationPermission: 'granted',
      notificationsEnabled: true,
      onToggleNotifications: noop,
    });
    expect(enabled).toContain('Yayın bildirimi');
    expect(enabled).toContain('aria-checked="true"');

    const denied = renderMenu({
      notificationSupported: true,
      notificationPermission: 'denied',
      notificationsEnabled: false,
      onToggleNotifications: noop,
    });
    expect(denied).toContain('Tarayıcı bildirimleri kapalı — site ayarlarından açabilirsiniz.');
    expect(denied).toContain('aria-checked="false"');

    const unsupported = renderMenu({
      notificationSupported: false,
      notificationPermission: 'unsupported',
      onToggleNotifications: noop,
    });
    expect(unsupported).not.toContain('Yayın bildirimi');
  });
});
