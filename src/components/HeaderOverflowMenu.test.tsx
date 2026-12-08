import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { HeaderOverflowMenu } from './HeaderOverflowMenu';

/**
 * Characterization of the header overflow menu (spec: docs/ui-redesign.md §6.1).
 *
 * WHY: the menu's five secondary items (channel suggest, Discord link,
 * keyboard-shortcut reference, creator credit, hidden admin entry) are ported
 * 1:1 out of Header's inline "more" menu into this standalone component so the
 * header rezone can place it. These tests pin what the port must not change:
 * the trigger's aria-expanded contract, all five items rendering in the open
 * panel, and the keyboard-shortcuts reference staying multiwatch-only.
 */

type MenuProps = ComponentProps<typeof HeaderOverflowMenu>;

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
  return renderToStaticMarkup(<HeaderOverflowMenu {...props} />);
}

describe('HeaderOverflowMenu', () => {
  it('renders the trigger with its aria-expanded contract and no panel items while closed', () => {
    const closed = renderMenu({ isOpen: false });

    expect(closed).toContain('Diğer seçenekler ve kısayollar');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).not.toContain('Kadroya Kanal Öner');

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

    // 3. Keyboard-shortcut reference — four rows with kbd chips
    expect(html).toContain('Klavye Kısayolları');
    expect(html).toContain('>R</kbd>');
    expect(html).toContain('>C</kbd>');
    expect(html).toContain('>M</kbd>');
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
  });

  it('keeps the keyboard-shortcut reference multiwatch-only while the other items stay', () => {
    const multiwatch = renderMenu({ activeRoute: 'multiwatch' });
    expect(multiwatch).toContain('Klavye Kısayolları');

    const fanart = renderMenu({ activeRoute: 'fanart' });
    expect(fanart).not.toContain('Klavye Kısayolları');
    // The other four items are route-independent.
    expect(fanart).toContain('Kadroya Kanal Öner');
    expect(fanart).toContain('Artline Discord');
    expect(fanart).toContain('>Kopyala<');
    expect(fanart).toContain('aria-label="Yönetici Paneli"');
  });
});
