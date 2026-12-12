import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CreditsContent } from './CreditsPage';
import { RailOverflowMenu } from './RailOverflowMenu';
import { App } from '../App';
import { parseAppRoute, routeToPath } from '../hooks/useAppRoute';
import type { CreditEntry } from '../services/creditsService';

const noop = () => {};

const SAMPLE_CREDITS: CreditEntry[] = [
  {
    name: 'Kakashi',
    total: 5,
    counts: { eserler: 3, videolar: 2 },
  },
  {
    name: 'Naruto',
    total: 1,
    counts: { kartlar: 1 },
  },
];

describe('credits route', () => {
  it('parses /credits and /katkida-bulunanlar and serializes to /credits', () => {
    expect(parseAppRoute('/credits')).toBe('credits');
    expect(parseAppRoute('/credits/')).toBe('credits');
    expect(parseAppRoute('/katkida-bulunanlar')).toBe('credits');
    expect(routeToPath('credits')).toBe('/credits');
  });
});

describe('CreditsContent', () => {
  it('renders contributor cards, totals, and non-zero category chips', () => {
    const html = renderToStaticMarkup(
      <CreditsContent
        credits={SAMPLE_CREDITS}
        isLoading={false}
        loadError={null}
        search=""
        onSearchChange={noop}
        onRefresh={noop}
        onNavigateRoute={noop}
      />
    );

    expect(html).toContain('Katkıda Bulunanlar');
    expect(html).toContain('2</span> kişi');
    expect(html).toContain('6</span> paylaşım');
    expect(html).toContain('Kakashi');
    expect(html).toContain('Naruto');
    expect(html).toContain('Eserler');
    expect(html).toContain('Videolar');
    expect(html).toContain('Kartlar');
    // Zero-count categories are omitted
    expect(html).not.toContain('Kick Klipleri');
    expect(html).not.toContain('Ekran Görüntüleri');
  });

  it('filters contributors by search query', () => {
    const html = renderToStaticMarkup(
      <CreditsContent
        credits={SAMPLE_CREDITS}
        isLoading={false}
        loadError={null}
        search="nar"
        onSearchChange={noop}
        onRefresh={noop}
        onNavigateRoute={noop}
      />
    );

    expect(html).toContain('Naruto');
    expect(html).not.toContain('Kakashi');
  });

  it('renders empty state when no approved uploads exist', () => {
    const html = renderToStaticMarkup(
      <CreditsContent
        credits={[]}
        isLoading={false}
        loadError={null}
        search=""
        onSearchChange={noop}
        onRefresh={noop}
        onNavigateRoute={noop}
      />
    );

    expect(html).toContain('Henüz onaylı paylaşım bulunmuyor');
  });

  it('renders error state when loadError is set', () => {
    const html = renderToStaticMarkup(
      <CreditsContent
        credits={[]}
        isLoading={false}
        loadError="Sunucu hatası"
        search=""
        onSearchChange={noop}
        onRefresh={noop}
        onNavigateRoute={noop}
      />
    );

    expect(html).toContain('Sunucu hatası');
  });
});

describe('RailOverflowMenu credits entry', () => {
  it('includes Katkıda Bulunanlar in the open overflow menu', () => {
    const html = renderToStaticMarkup(
      <RailOverflowMenu
        isOpen={true}
        onToggle={noop}
        onClose={noop}
        activeRoute="multiwatch"
        onNavigateRoute={noop}
        onOpenSuggestChannel={noop}
      />
    );

    expect(html).toContain('Katkıda Bulunanlar');
  });
});

describe('App footer credits link', () => {
  it('renders Katkıda Bulunanlar link in the footer', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('href="/credits"');
    expect(html).toContain('Katkıda Bulunanlar');
  });
});
