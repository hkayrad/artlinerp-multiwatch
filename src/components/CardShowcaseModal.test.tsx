import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardShowcaseModal } from './CardShowcaseModal';
import type { CardItem } from '../types/card';

const noop = () => {};

const baseCard: CardItem = {
  id: 'cd-1',
  filename: 'akane.webp',
  url: '/cards-media/akane.webp',
  title: 'Akane Usui',
  artist: '@Corvilen',
  village: 'konoha',
  cardCode: 'GENIN #01',
  cardLevel: 'LV 55',
  cardSubtitle: 'Klansız, Konohagakure',
  description: "Konoha'nın bir genini varsa o benim.\nEbedi Genin.",
  creatorUrl: 'https://example.com/corvilen',
  createdAt: '2026-12-11T12:00:00.000Z',
  uploadedBy: 'admin',
};

describe('CardShowcaseModal', () => {
  it('renders nothing when item is null', () => {
    expect(
      renderToStaticMarkup(
        <CardShowcaseModal
          item={null}
          hasPrev={false}
          hasNext={false}
          isAdmin={false}
          onClose={noop}
          onPrev={noop}
          onNext={noop}
        />
      )
    ).toBe('');
  });

  it('renders progressive thumb placeholder and auto-generated back face when no backUrl is uploaded', () => {
    const html = renderToStaticMarkup(
      <CardShowcaseModal
        item={{
          ...baseCard,
          thumbUrl: '/cards-media/thumbs/akane.webp',
        }}
        hasPrev={false}
        hasNext={true}
        currentIndex={0}
        totalCount={3}
        isAdmin={false}
        onClose={noop}
        onPrev={noop}
        onNext={noop}
        onFilterCreator={noop}
      />
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('src="/cards-media/thumbs/akane.webp"');
    expect(html).toContain('src="/cards-media/akane.webp"');
    expect(html).toContain('Etkileşimli Arka Yüz');
    expect(html).toContain('GENIN #01');
    expect(html).toContain('LV 55');
    expect(html).toContain('AKANE USUI');
    expect(html).toContain('Klansız, Konohagakure');
    expect(html).toContain('Artline Koleksiyon Mührü');
    expect(html).toContain('Konoha&#x27;nın bir genini varsa o benim.');
    expect(html).toContain('Ebedi Genin.');
    expect(html).toContain('1 / 3');
    expect(html).toContain('Paylaş');
    expect(html).not.toContain('>Sil<');
  });

  it('renders the Yapay Zeka badge when isAi is true', () => {
    const html = renderToStaticMarkup(
      <CardShowcaseModal
        item={{ ...baseCard, isAi: true, aiSource: 'Stable Diffusion' }}
        hasPrev={false}
        hasNext={false}
        isAdmin={false}
        onClose={noop}
        onPrev={noop}
        onNext={noop}
      />
    );
    expect(html).toContain('Yapay Zeka');
    expect(html).toContain('Stable Diffusion');
  });

  it('uses custom back preview and defers full back image load until interaction while exposing admin delete', () => {
    const html = renderToStaticMarkup(
      <CardShowcaseModal
        item={{
          ...baseCard,
          backFilename: 'akane-arka.webp',
          backUrl: '/cards-media/akane-arka.webp',
          backThumbUrl: '/cards-media/thumbs/akane-arka.webp',
        }}
        hasPrev={true}
        hasNext={false}
        currentIndex={1}
        totalCount={2}
        isAdmin={true}
        onDelete={noop}
        onClose={noop}
        onPrev={noop}
        onNext={noop}
      />
    );

    expect(html).toContain('src="/cards-media/thumbs/akane-arka.webp"');
    expect(html).not.toContain('src="/cards-media/akane-arka.webp"');
    expect(html).toContain('Özel Arka Yüz');
    expect(html).not.toContain('Artline Koleksiyon Mührü');
    expect(html).toContain('>Sil<');
  });
});
