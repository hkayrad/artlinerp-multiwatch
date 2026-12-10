import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { VideoLightbox } from './VideoLightbox';
import type { KickClipItem, VideoItem } from '../types/media';

/**
 * Characterization of the video lightbox (#37, D6).
 *
 * WHY these pins: the playback contract is the acceptance surface — platform
 * embeds must play through an iframe with the SERVER-NORMALIZED embedUrl
 * (never the raw linkUrl, which may carry tracking params), direct URLs must
 * play through the HTML5 <video> element with the stored linkUrl. The chrome
 * mirrors FanartLightbox's visitor shape (village badge, title, uploader,
 * date, source link) and carries NO admin chrome — D3 excludes videos from
 * move controls, so a stray move button here would be a spec violation.
 * Actual playback (iframe load, video decoding) needs a browser; the SSR
 * render pins the element/URL wiring that drives it.
 */

type LightboxProps = ComponentProps<typeof VideoLightbox>;

const noop = () => {};

function makeVideo(overrides: Partial<VideoItem> & Pick<VideoItem, 'id'>): VideoItem {
  return {
    title: `Video ${overrides.id}`,
    uploader: 'Yükleyici',
    village: 'genel',
    linkUrl: 'https://youtu.be/dQw4w9WgXcQ',
    sourceType: 'embed',
    embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    createdAt: '2026-03-05T12:00:00.000Z',
    uploadedBy: 'visitor',
    ...overrides,
  };
}

function renderLightbox(overrides: Partial<LightboxProps> = {}) {
  const props: LightboxProps = {
    item: null,
    hasPrev: false,
    hasNext: false,
    onClose: noop,
    onPrev: noop,
    onNext: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<VideoLightbox {...props} />);
}

describe('VideoLightbox playback contract (#37, D6)', () => {
  it('renders nothing without an item', () => {
    expect(renderLightbox()).toBe('');
  });

  it('plays platform embeds through an iframe with the normalized embedUrl', () => {
    const item = makeVideo({ id: 'vd-1', title: 'Konoha Düellosu' });
    const html = renderLightbox({ item });

    // The iframe src is the server-normalized embed URL, never the raw link.
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(html).not.toContain('src="https://youtu.be/dQw4w9WgXcQ"');
    // Embeddable-player permissions + fullscreen (same contract as YouTube).
    // SSR serializer lowercases `allowFullScreen` → `allowfullscreen` (the
    // documented casing quirk — casing is not the contract).
    expect(html).toContain('allowfullscreen');
    expect(html).toContain('allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"');
    // 16:9 stage, no HTML5 video element on the embed path.
    expect(html).toContain('aspect-video');
    expect(html).not.toMatch(/<video/);
  });

  it('plays direct URLs through the HTML5 video element', () => {
    const item = makeVideo({
      id: 'vd-2',
      sourceType: 'direct',
      embedUrl: undefined,
      linkUrl: 'https://cdn.example.com/clip.mp4',
    });
    const html = renderLightbox({ item });

    expect(html).toMatch(/<video[^>]*controls[^>]*>/);
    expect(html).toContain('src="https://cdn.example.com/clip.mp4"');
    expect(html).not.toMatch(/<iframe/);
  });

  it('keeps the visitor chrome: badge, title, uploader, date and source link', () => {
    const item = makeVideo({
      id: 'vd-3',
      title: 'Çöl Kaydı',
      uploader: '@kum_gorusu',
      village: 'suna',
      description: 'Gece kaydı.',
    });
    const html = renderLightbox({ item });

    // Village badge from the shared meta vocabulary (§6.4).
    expect(html).toContain('bg-amber-500/15 text-amber-300 border-amber-500/40');
    expect(html).toContain('>Suna<');
    // Card meta: title, uploader (D8 rename), description, tr-TR date.
    expect(html).toContain('Çöl Kaydı');
    expect(html).toContain('@kum_gorusu');
    expect(html).toContain('Gece kaydı.');
    expect(html).toContain('05 Mar 2026');
    // Source link opens the ORIGINAL submitted URL in a new tab.
    expect(html).toContain('href="https://youtu.be/dQw4w9WgXcQ"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('title="Kaynakta aç"');
  });

  it('carries no admin chrome — D3 excludes videos from move controls', () => {
    const html = renderLightbox({ item: makeVideo({ id: 'vd-4' }) });
    expect(html).not.toContain('Taşı:');
    expect(html).not.toContain('Eseri sil');
    expect(html).not.toContain('Doğrudan');
  });

  it('shows official YouTube branding linked to the YouTube video only for YouTube items', () => {
    const ytHtml = renderLightbox({ item: makeVideo({ id: 'vd-yt' }) });
    expect(ytHtml).toContain("title=\"YouTube&#x27;da izle\"");
    expect(ytHtml).toContain('#FF0000');

    const directHtml = renderLightbox({
      item: makeVideo({
        id: 'vd-mp4',
        sourceType: 'direct',
        embedUrl: undefined,
        linkUrl: 'https://cdn.example.com/clip.mp4',
      }),
    });
    expect(directHtml).not.toContain("YouTube&#x27;da izle");
  });

  it('plays Kick clips through the direct/HLS video player with @channelSlug attribution', () => {
    const kickClip: KickClipItem = {
      id: 'kc-1',
      title: 'Zade Klip',
      uploader: 'Topluluk',
      village: 'konoha',
      linkUrl: 'https://kick.com/zade/clips/clip_01M9G2',
      sourceType: 'direct',
      clipId: 'clip_01M9G2',
      channelSlug: 'zade',
      thumbnailUrl: 'https://clips.kick.com/clips/thumb.webp',
      streamUrl: 'https://clips.kick.com/clips/playlist.m3u8',
      createdAt: '2026-12-10T10:00:00.000Z',
      uploadedBy: 'visitor',
    };
    const html = renderLightbox({ item: kickClip });
    expect(html).toMatch(/<video[^>]*controls[^>]*>/);
    expect(html).toContain('poster="https://clips.kick.com/clips/thumb.webp"');
    expect(html).toContain('@zade');
    expect(html).toContain('href="https://kick.com/zade/clips/clip_01M9G2"');
    expect(html).not.toMatch(/<iframe/);
  });

  it('supports copy deep-link, creatorUrl, submittedBy, and gated admin delete', () => {
    const visitor = renderLightbox({
      item: makeVideo({
        id: 'vd-attr',
        creatorUrl: 'https://youtube.com/@kanal',
        submittedBy: '@destekci',
      }),
    });
    expect(visitor).toContain('aria-label="Bağlantıyı kopyala"');
    expect(visitor).toContain('İçerik sahibi:');
    expect(visitor).toContain('Gönderen:');
    expect(visitor).toContain('@destekci');
    expect(visitor).toContain('href="https://youtube.com/@kanal"');
    expect(visitor).not.toContain('title="İçeriği sil"');

    const admin = renderLightbox({
      item: makeVideo({ id: 'vd-del' }),
      isAdmin: true,
      onDelete: noop,
    });
    expect(admin).toContain('title="İçeriği sil"');
  });

  it('renders clip duration, featured badge, gallery counter, creator filter, and filmstrip when provided', () => {
    const clip: KickClipItem = {
      id: 'kc-2',
      title: 'Köprü Baskını',
      uploader: 'Topluluk',
      village: 'suna',
      linkUrl: 'https://kick.com/zade/clips/clip_2',
      sourceType: 'direct',
      clipId: 'clip_2',
      channelSlug: 'zade',
      thumbnailUrl: 'https://clips.kick.com/clips/thumb2.webp',
      streamUrl: 'https://clips.kick.com/clips/playlist2.m3u8',
      duration: 95,
      featured: true,
      createdAt: '2026-12-10T10:00:00.000Z',
      uploadedBy: 'visitor',
    };
    const html = renderLightbox({
      item: clip,
      hasPrev: true,
      hasNext: false,
      currentIndex: 1,
      totalCount: 2,
      onFilterCreator: noop,
      onSelectId: noop,
      filmstripItems: [
        { id: 'kc-1', title: 'İlk Klip', thumbnailUrl: null },
        { id: 'kc-2', title: 'Köprü Baskını', thumbnailUrl: 'https://clips.kick.com/clips/thumb2.webp' },
      ],
    });
    expect(html).toContain('1:35');
    expect(html).toContain('Öne Çıkan');
    expect(html).toContain('2 / 2');
    expect(html).toContain('title="Topluluk içeriklerini filtrele"');
    expect(html).toContain('aria-label="Bilgi panelini gizle"');
    expect(html).toContain('İlk Klip');
  });
});