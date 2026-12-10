import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  detectVideoSource,
  extractYouTubeId,
  filterVideoItems,
  getVideoThumbnailUrl,
  isStreamableUrl,
  listVideos,
  getPendingVideos,
  submitVideoLink,
  approveVideo,
  retryVideoMirror,
  updateVideo,
  deleteVideo,
  VIDEO_LINK_ERROR,
} from './videoService';
import type { VideoItem } from '../types/media';

/**
 * Characterization of the videos contract (#37, revision 1 — links only).
 *
 * WHY these pins: the client-side allowlist in detectVideoSource must match
 * bootstrap's parse_video_link 1:1 — the modal pre-validates with it and the
 * server re-validates, so a drift between the two would let the client show
 * a playback mode the server then rejects (or worse, block a link the server
 * would accept). The matrix below mirrors the server E2E cases exactly
 * (YouTube watch/youtu.be/shorts, Vimeo, Streamable, direct URLs, junk).
 * The wire pins (endpoint, multipart fields WITHOUT a file field, pre-network
 * gate, admin PATCH/DELETE shapes) are the client half of the videos.php
 * contract the page and AdminPage ride on.
 */

const ytId = 'dQw4w9WgXcQ';

describe('detectVideoSource — allowlist/normalization mirrors the server (#36 rules)', () => {
  it('normalizes YouTube watch / youtu.be / shorts to the nocookie embed', () => {
    const expected = `https://www.youtube-nocookie.com/embed/${ytId}`;
    expect(detectVideoSource(`https://www.youtube.com/watch?v=${ytId}&feature=share`)).toEqual({
      sourceType: 'embed',
      embedUrl: expected,
    });
    expect(detectVideoSource(`https://youtu.be/${ytId}`)).toEqual({
      sourceType: 'embed',
      embedUrl: expected,
    });
    expect(detectVideoSource(`https://www.youtube.com/shorts/${ytId}`)).toEqual({
      sourceType: 'embed',
      embedUrl: expected,
    });
    // m.youtube.com rides the same rule (host allowlist, not a second platform).
    expect(detectVideoSource(`https://m.youtube.com/watch?v=${ytId}`)).toEqual({
      sourceType: 'embed',
      embedUrl: expected,
    });
  });

  it('normalizes Vimeo and Streamable', () => {
    expect(detectVideoSource('https://vimeo.com/123456789')).toEqual({
      sourceType: 'embed',
      embedUrl: 'https://player.vimeo.com/video/123456789',
    });
    expect(detectVideoSource('https://streamable.com/abc123xy')).toEqual({
      sourceType: 'embed',
      // Streamable's iframe embed path is /e/<code> (streamable-support docs);
      // /embed/<code> 404s, so the lightbox iframe showed a dead page.
      embedUrl: 'https://streamable.com/e/abc123xy',
    });
  });

  it('accepts direct video URLs as-is (query strings and case included)', () => {
    // Direct URLs carry no embedUrl — the lightbox plays them via HTML5 <video>.
    expect(detectVideoSource('https://cdn.example.com/clip.mp4')).toEqual({
      sourceType: 'direct',
      embedUrl: null,
    });
    expect(detectVideoSource('https://cdn.example.com/clip.webm')).toEqual({
      sourceType: 'direct',
      embedUrl: null,
    });
    expect(detectVideoSource('https://cdn.example.com/clip.ogg')).toEqual({
      sourceType: 'direct',
      embedUrl: null,
    });
    expect(detectVideoSource('https://cdn.example.com/clip.MP4?v=1')).toEqual({
      sourceType: 'direct',
      embedUrl: null,
    });
  });

  it('rejects junk, unknown platforms and malformed shapes with null', () => {
    // Every rejection here has a server-side twin in the videos E2E — the
    // modal blocks these before submit with VIDEO_LINK_ERROR.
    const rejected = [
      'not a url at all',
      'https://example.com/some-page', // non-video page
      'https://www.dailymotion.com/video/x123', // unknown platform
      `https://www.youtube.com/watch?v=tooshort`, // bad YouTube id
      'https://www.youtube.com/feed', // youtube without a video id
      'https://youtu.be/nope', // short-link with bad id
      'https://vimeo.com/channels/staffpicks', // vimeo without numeric id
      'https://streamable.com/ab', // streamable id too short
      'ftp://cdn.example.com/clip.mp4', // non-http scheme
      '/relative/clip.mp4', // no host
      'https://youtube.com.evil.example/watch?v=abcdefghijk', // host suffix trick
    ];
    for (const url of rejected) {
      expect(detectVideoSource(url), url).toBeNull();
    }
  });
});

describe('filterVideoItems — village + free-text (D8 rename)', () => {
  const sample: VideoItem[] = [
    {
      id: 'v1',
      title: 'Konoha Düellosu',
      uploader: '@oyuncu_1',
      village: 'konoha',
      linkUrl: 'https://youtu.be/x',
      sourceType: 'embed',
      createdAt: '2026-12-01T00:00:00.000Z',
      uploadedBy: 'visitor',
    },
    {
      id: 'v2',
      title: 'Çöl Kaydı',
      uploader: 'kum_gorusu',
      village: 'suna',
      description: 'gece',
      linkUrl: 'https://cdn.example.com/a.mp4',
      sourceType: 'direct',
      createdAt: '2026-12-02T00:00:00.000Z',
      uploadedBy: 'admin',
    },
  ];

  it('filters by village and searches title/uploader/description', () => {
    expect(filterVideoItems(sample, 'all', '')).toHaveLength(2);
    expect(filterVideoItems(sample, 'konoha', '').map(i => i.id)).toEqual(['v1']);
    expect(filterVideoItems(sample, 'all', 'ÇÖL').map(i => i.id)).toEqual(['v2']);
    expect(filterVideoItems(sample, 'all', 'oyuncu').map(i => i.id)).toEqual(['v1']);
    expect(filterVideoItems(sample, 'all', 'gece').map(i => i.id)).toEqual(['v2']);
    expect(filterVideoItems(sample, 'suna', 'konoha')).toHaveLength(0);
  });
});

describe('videos.php wire contract (#37)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(responseBody?: unknown, status = 200) {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> =>
        new Response(JSON.stringify(responseBody), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('lists the gallery with the village query only when filtered', async () => {
    const fetchMock = stubFetch({ items: [] });
    await listVideos('all');
    await listVideos('suna');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/videos.php');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/videos.php?village=suna');
  });

  it('fetches the admin pending queue', async () => {
    const fetchMock = stubFetch({ items: [] });
    await getPendingVideos();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/videos.php?scope=pending');
  });

  it('posts the link-only form contract — no file field anywhere', async () => {
    const fetchMock = stubFetch({ status: 'pending', item: { id: 'vd-1' } });
    await submitVideoLink({
      linkUrl: `  https://youtu.be/${ytId}  `,
      title: '  Video Başlığı  ',
      uploader: '  Yükleyici  ',
      village: 'konoha',
      description: '  kısa not  ',
      website: 'http://spam.example',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/videos.php');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');

    const form = init?.body as FormData;
    // Same trims as the image domains (the service contract, mirrored).
    expect(form.get('link_url')).toBe(`https://youtu.be/${ytId}`);
    expect(form.get('title')).toBe('Video Başlığı');
    expect(form.get('uploader')).toBe('Yükleyici');
    expect(form.get('village')).toBe('konoha');
    expect(form.get('description')).toBe('kısa not');
    // Honeypot: forwarded whenever provided — videos.php rejects filled ones.
    expect(form.get('website')).toBe('http://spam.example');
    // Revision 1: there is no file field — the submission is links only.
    expect(form.has('image')).toBe(false);
  });

  it('omits a blank description but still sends the honeypot slot', async () => {
    const fetchMock = stubFetch({ status: 'pending', item: { id: 'vd-1' } });
    await submitVideoLink({
      linkUrl: 'https://vimeo.com/1',
      title: 'T',
      uploader: 'A',
      village: 'genel',
      description: '   ',
      website: '',
    });
    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(form.has('description')).toBe(false);
    expect(form.get('website')).toBe('');
  });

  it('blocks invalid links before any network call', async () => {
    const fetchMock = stubFetch();
    await expect(
      submitVideoLink({
        linkUrl: 'https://example.com/not-a-video',
        title: 'T',
        uploader: 'A',
        village: 'konoha',
      })
    ).rejects.toThrow(VIDEO_LINK_ERROR);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('approves, updates and deletes with the admin wire shapes', async () => {
    const fetchMock = stubFetch({ item: { id: 'vd-1' } });

    await approveVideo('vd-1', { title: 'Yeni' });
    await updateVideo('vd-1', { uploader: 'X' });
    await retryVideoMirror('vd-1');
    await deleteVideo('vd-2', 'pending');

    const [approveUrl, approveInit] = fetchMock.mock.calls[0];
    expect(approveUrl).toBe('/api/videos.php');
    expect(JSON.parse(String(approveInit?.body))).toEqual({
      id: 'vd-1',
      action: 'approve',
      title: 'Yeni',
    });

    const [, updateInit] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(updateInit?.body))).toEqual({
      id: 'vd-1',
      action: 'update',
      uploader: 'X',
    });

    const [retryUrl, retryInit] = fetchMock.mock.calls[2];
    expect(retryUrl).toBe('/api/videos.php');
    expect(JSON.parse(String(retryInit?.body))).toEqual({
      id: 'vd-1',
      action: 'retry_mirror',
    });

    const [deleteUrl, deleteInit] = fetchMock.mock.calls[3];
    expect(deleteUrl).toBe('/api/videos.php?id=vd-2&scope=pending');
    expect(deleteInit?.method).toBe('DELETE');
  });

  it('recognizes streamable watch and embed URLs only', () => {
    expect(isStreamableUrl('https://streamable.com/xajhi6')).toBe(true);
    expect(isStreamableUrl('https://www.streamable.com/e/xajhi6')).toBe(true);
    expect(isStreamableUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false);
    expect(isStreamableUrl('not-a-url')).toBe(false);
  });

  it('resolves video thumbnails from youtubeVideoId, stored thumbnailUrl, or YouTube links', () => {
    expect(extractYouTubeId(`https://www.youtube-nocookie.com/embed/${ytId}`)).toBe(ytId);
    expect(
      getVideoThumbnailUrl({
        youtubeVideoId: ytId,
        thumbnailUrl: 'https://cdn.streamable.com/image/old.jpg',
        linkUrl: `https://www.youtube.com/watch?v=${ytId}`,
      })
    ).toBe(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);

    expect(
      getVideoThumbnailUrl({
        thumbnailUrl: 'https://cdn.streamable.com/image/xajhi6.jpg',
        linkUrl: 'https://streamable.com/xajhi6',
      })
    ).toBe('https://cdn.streamable.com/image/xajhi6.jpg');

    expect(
      getVideoThumbnailUrl({
        linkUrl: `https://youtu.be/${ytId}`,
      })
    ).toBe(`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`);

    expect(
      getVideoThumbnailUrl({
        linkUrl: 'https://cdn.example.com/clip.mp4',
      })
    ).toBeNull();
  });
});
