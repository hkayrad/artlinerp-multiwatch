import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import {
  CommunityUploadItem,
  CommunityUploadsCarousel,
  MAX_CAROUSEL_UPLOADS,
  buildCommunityUploadPool,
  buildMarqueeStrip,
} from './CommunityUploadsCarousel';
import { EmptyStateShowcase } from './EmptyStateShowcase';
import type { CardItem } from '../types/card';
import type { FanartItem } from '../types/fanart';
import type { KickClipItem, VideoItem } from '../types/media';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

const noop = () => {};

function makeFanart(id: string): FanartItem {
  return {
    id,
    filename: `${id}.webp`,
    url: `/uploads/${id}.webp`,
    thumbUrl: `/uploads/${id}-thumb.webp`,
    title: `Eser ${id}`,
    artist: `Çizer ${id}`,
    village: 'konoha',
    createdAt: '2026-12-01T10:00:00Z',
    uploadedBy: 'visitor',
  };
}

function makeVideo(id: string): VideoItem {
  return {
    id,
    title: `Video ${id}`,
    uploader: `Editör ${id}`,
    village: 'suna',
    linkUrl: `https://www.youtube.com/watch?v=abc${id}`,
    sourceType: 'embed',
    thumbnailUrl: `https://i.ytimg.com/vi/abc${id}/hqdefault.jpg`,
    createdAt: '2026-12-01T10:00:00Z',
    uploadedBy: 'visitor',
  };
}

function makeCard(id: string): CardItem {
  return {
    id,
    filename: `${id}.webp`,
    url: `/cards-media/${id}.webp`,
    thumbUrl: `/cards-media/thumbs/${id}.webp`,
    title: `Kart ${id}`,
    artist: `Çizer ${id}`,
    village: 'konoha',
    createdAt: '2026-12-01T10:00:00Z',
    uploadedBy: 'visitor',
  };
}
function makeClip(id: string): KickClipItem {
  return {
    id,
    clipId: `clip_${id}`,
    title: `Klip ${id}`,
    uploader: `Klipçi ${id}`,
    channelSlug: `yayinci${id}`,
    village: 'genel',
    linkUrl: `https://kick.com/yayinci${id}/clips/clip_${id}`,
    sourceType: 'direct',
    thumbnailUrl: `https://clips.kick.com/${id}.webp`,
    createdAt: '2026-12-01T10:00:00Z',
    uploadedBy: 'visitor',
  };
}

const sampleItems: CommunityUploadItem[] = [
  {
    id: 'f1',
    route: 'eserler',
    routeLabel: 'Eserler',
    title: 'Konoha Gece',
    creator: 'Rinne',
    thumbnailUrl: '/uploads/f1.webp',
    kind: 'image',
  },
  {
    id: 'v1',
    route: 'videolar',
    routeLabel: 'Video',
    title: 'Savaş Editi',
    creator: 'Madara',
    thumbnailUrl: 'https://i.ytimg.com/vi/xyz/hqdefault.jpg',
    kind: 'video',
  },
  {
    id: 'k1',
    route: 'klipler',
    routeLabel: 'Kick Klibi',
    title: 'Son Saniye',
    creator: '@zade',
    thumbnailUrl: 'https://clips.kick.com/k1.webp',
    kind: 'video',
  },
];

type ShowcaseProps = ComponentProps<typeof EmptyStateShowcase>;

const roster: StreamItem[] = [
  { id: 's1', name: 'Hokage POV', channel: 'hokage', platform: 'kick', village: 'konoha' },
];

const liveStatuses: Record<string, LiveStatusInfo> = {
  s1: { channel: 'hokage', isLive: true, viewers: 420 },
};

function renderShowcase(overrides: Partial<ShowcaseProps> = {}) {
  const props: ShowcaseProps = {
    rosterStreams: roster,
    statuses: {},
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
    onOpenCommunityMedia: noop,
    initialCommunityUploads: sampleItems,
    ...overrides,
  };
  return renderToStaticMarkup(<EmptyStateShowcase {...props} />);
}

describe('buildCommunityUploadPool', () => {
  it('includes uploads across all 5 categories and shuffles them', () => {
    const fanarts = [makeFanart('1'), makeFanart('2')];
    const screenshots = [makeFanart('3')];
    const videos = [makeVideo('4')];
    const clips = [makeClip('5')];
    const cards = [makeCard('6')];

    // Deterministic RNG yields a shuffled order across all upload categories.
    let step = 0;
    const values = [0.2, 0.8, 0.1, 0.6];
    const rng = () => values[step++ % values.length];

    const pool = buildCommunityUploadPool({ fanarts, screenshots, videos, clips, cards }, rng);

    expect(pool).toHaveLength(6);
    expect(pool.map(i => `${i.route}:${i.id}`).sort()).toEqual([
      'ekran-goruntuleri:3',
      'eserler:1',
      'eserler:2',
      'kartlar:6',
      'klipler:5',
      'videolar:4',
    ]);
    // Different seed produces a different random order.
    const reversePool = buildCommunityUploadPool({ fanarts, screenshots, videos, clips, cards }, () => 0);
    expect(pool.map(i => i.id)).not.toEqual(reversePool.map(i => i.id));
  });

  it('caps pool size at MAX_CAROUSEL_UPLOADS', () => {
    const manyFanarts = Array.from({ length: MAX_CAROUSEL_UPLOADS + 10 }, (_, idx) =>
      makeFanart(`f${idx}`)
    );
    const pool = buildCommunityUploadPool({ fanarts: manyFanarts }, () => 0.5);
    expect(pool).toHaveLength(MAX_CAROUSEL_UPLOADS);
  });
});

describe('buildMarqueeStrip', () => {
  it('pads small multi-item pools for gapless scrolling while keeping 0/1 item unrepeated', () => {
    expect(buildMarqueeStrip([])).toEqual([]);
    expect(buildMarqueeStrip([sampleItems[0]])).toHaveLength(1);
    expect(buildMarqueeStrip(sampleItems).length).toBeGreaterThanOrEqual(6);
  });
});

describe('CommunityUploadsCarousel', () => {
  it('renders the large scrolling carousel variant with accessible duplicate suppression', () => {
    const html = renderToStaticMarkup(
      <CommunityUploadsCarousel items={sampleItems} variant="large" onSelectItem={noop} />
    );

    expect(html).toContain('data-carousel-variant="large"');
    expect(html).toContain('w-64 sm:w-72');
    expect(html).toContain('aspect-video');
    expect(html).toContain('Topluluk Paylaşımları');
    expect(html).toContain('aria-label="Akışı duraklat"');
    expect(html).toContain('data-scrolling="true"');
    expect(html).toContain('class="community-marquee-duplicate flex shrink-0 gap-3.5 pr-3.5"');
    expect(html).toContain('tabindex="-1"');
    expect(html).not.toContain('Öne Çıkan Topluluk Medyası');
  });

  it('renders the small scrolling carousel variant and disables loop duplication for 1 item', () => {
    const smallHtml = renderToStaticMarkup(
      <CommunityUploadsCarousel items={sampleItems} variant="small" onSelectItem={noop} />
    );
    expect(smallHtml).toContain('data-carousel-variant="small"');
    expect(smallHtml).toContain('w-52 sm:w-56');
    expect(smallHtml).toContain('pt-4 border-t border-line/40');

    const singleHtml = renderToStaticMarkup(
      <CommunityUploadsCarousel items={[sampleItems[0]]} variant="large" onSelectItem={noop} />
    );
    expect(singleHtml).toContain('data-scrolling="false"');
    expect(singleHtml).not.toContain('community-marquee-duplicate');
    expect(singleHtml).not.toContain('Akışı duraklat');

    const emptyHtml = renderToStaticMarkup(
      <CommunityUploadsCarousel items={[]} variant="large" onSelectItem={noop} />
    );
    expect(emptyHtml).toBe('');
  });
});

describe('EmptyStateShowcase community carousel placement', () => {
  it('shows the big scrolling carousel when no one is streaming and removes highlights', () => {
    const html = renderShowcase({ statuses: {}, isStatusLoading: false });

    expect(html).toContain('data-carousel-variant="large"');
    expect(html).not.toContain('data-carousel-variant="small"');
    expect(html).not.toContain('Öne Çıkan Topluluk Medyası');

    // Large carousel appears prominently before the quick-add form when offline.
    const carouselIdx = html.indexOf('data-carousel-variant="large"');
    const formIdx = html.indexOf('<form');
    expect(carouselIdx).toBeGreaterThan(-1);
    expect(carouselIdx).toBeLessThan(formIdx);
  });

  it('shows the small scrolling carousel at the bottom when someone is streaming', () => {
    const html = renderShowcase({ statuses: liveStatuses, isStatusLoading: false });

    expect(html).toContain('data-carousel-variant="small"');
    expect(html).not.toContain('data-carousel-variant="large"');
    expect(html).not.toContain('Öne Çıkan Topluluk Medyası');

    // Small carousel sits below the live grid and village/roster actions at the bottom.
    const rosterBtnIdx = html.indexOf('Tüm Yayıncı Kadrosunu Aç');
    const carouselIdx = html.indexOf('data-carousel-variant="small"');
    expect(rosterBtnIdx).toBeGreaterThan(-1);
    expect(carouselIdx).toBeGreaterThan(rosterBtnIdx);
  });

  it('waits until status loading finishes before showing the large offline carousel', () => {
    const html = renderShowcase({ statuses: {}, isStatusLoading: true });
    expect(html).not.toContain('data-carousel-variant=');
  });
});
