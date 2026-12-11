import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardGallery, StandaloneCardPage } from './CardPage';
import { CARD_SECTION_COPY, CardUploadModal } from './CardUploadModal';
import { parseAppRoute, routeToPath } from '../hooks/useAppRoute';
import type { CardItem } from '../types/card';

const noop = () => {};

const sampleCard: CardItem = {
  id: 'cd-1',
  filename: 'akane.webp',
  url: '/cards-media/akane.webp',
  thumbUrl: '/cards-media/thumbs/akane.webp',
  backFilename: 'akane-back.webp',
  backUrl: '/cards-media/akane-back.webp',
  title: 'Akane Usui',
  artist: '@Corvilen',
  village: 'konoha',
  cardCode: 'GENIN #01',
  cardSubtitle: 'Klansız, Konohagakure',
  createdAt: '2026-12-11T12:00:00.000Z',
  uploadedBy: 'admin',
};

describe('/kartlar route & StandaloneCardPage', () => {
  it('parses /kartlar, /cards, and /medya?tab=kartlar to the kartlar route', () => {
    expect(parseAppRoute('/kartlar')).toBe('kartlar');
    expect(parseAppRoute('/cards')).toBe('kartlar');
    expect(parseAppRoute('/medya', '?tab=kartlar')).toBe('kartlar');
    expect(parseAppRoute('/medya', '?tab=cards')).toBe('kartlar');
    expect(routeToPath('kartlar')).toBe('/kartlar');
  });

  it('renders the card gallery page header, sibling nav, and loading skeletons', () => {
    const html = renderToStaticMarkup(
      <StandaloneCardPage onNotify={noop} onNavigateRoute={noop} />
    );
    expect(html).toContain(CARD_SECTION_COPY.title);
    expect(html).toContain(CARD_SECTION_COPY.submitLabel);
    expect(html).toContain('aria-label="Medya kategorileri"');
    expect(html).toContain('>Kartlar<');
    expect(html.match(/animate-pulse/g)).toHaveLength(10);
  });

  it('renders cards in 2:3 aspect ratio with custom back indicator and empty state', () => {
    const emptyHtml = renderToStaticMarkup(
      <CardGallery
        isLoading={false}
        loadError={null}
        items={[]}
        filteredItems={[]}
        onOpenSubmit={noop}
        onOpenItem={noop}
      />
    );
    expect(emptyHtml).toContain(CARD_SECTION_COPY.emptyTitle);
    expect(emptyHtml).toContain(CARD_SECTION_COPY.submitLabel);

    const gridHtml = renderToStaticMarkup(
      <CardGallery
        isLoading={false}
        loadError={null}
        items={[sampleCard]}
        filteredItems={[{ ...sampleCard, isAi: true }]}
        onOpenItem={noop}
      />
    );
    expect(gridHtml).toContain('aspect-[2/3]');
    expect(gridHtml).toContain('Akane Usui');
    expect(gridHtml).toContain('GENIN #01');
    expect(gridHtml).toContain('2 Yüz');
    expect(gridHtml).toContain('>AI<');
    expect(gridHtml).toContain('3D Vitrinde Aç');
  });

  it('renders front & optional back upload slots, card fields, and AI disclosure checkbox in CardUploadModal', () => {
    const html = renderToStaticMarkup(
      <CardUploadModal isOpen={true} isAdmin={false} onClose={noop} onUploaded={noop} />
    );
    expect(html).toContain('Ön Yüz Görseli *');
    expect(html).toContain('Arka Yüz');
    expect(html).toContain('Kart / Karakter Adı *');
    expect(html).toContain('Çizer / Kart Sahibi *');
    expect(html).toContain('Kart Kodu / Rütbe');
    expect(html).toContain('Seviye / Etiket');
    expect(html).toContain('Klan / Alt Başlık');
    expect(html).toContain('Söz / Hikaye');
    expect(html).toContain('Yapay Zeka (AI) ile üretildi');
  });
});
