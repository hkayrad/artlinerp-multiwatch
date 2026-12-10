import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  detectKickClipLink,
  filterClipItems,
  lookupKickClip,
  listClips,
  getPendingClips,
  submitClipLink,
  approveClip,
  updateClip,
  deleteClip,
  KICK_CLIP_LINK_ERROR,
} from './clipService';
import type { KickClipItem } from '../types/media';

function makeClip(overrides: Partial<KickClipItem> & Pick<KickClipItem, 'id'>): KickClipItem {
  return {
    title: `Klip ${overrides.id}`,
    uploader: 'Yükleyici',
    village: 'genel',
    linkUrl: `https://kick.com/zade/clips/${overrides.id}`,
    sourceType: 'direct',
    clipId: overrides.id,
    channelSlug: 'zade',
    thumbnailUrl: 'https://clips.kick.com/clips/thumb.webp',
    streamUrl: 'https://clips.kick.com/clips/playlist.m3u8',
    duration: 42,
    createdAt: '2026-12-10T10:00:00.000Z',
    uploadedBy: 'visitor',
    ...overrides,
  };
}

function mockFetchOnce(body: unknown, status = 200) {
  const spy = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  vi.stubGlobal('fetch', spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('detectKickClipLink — allowlist & normalization mirror of bootstrap parse_kick_clip_link', () => {
  it('parses standard /<channel>/clips/<clip_id>, /clips/<clip_id>, and /<channel>?clip=<clip_id>', () => {
    expect(
      detectKickClipLink('https://kick.com/Zade/clips/clip_01M9G2DAFN4Q5BF51GDFYVQ2RR')
    ).toEqual({
      clipId: 'clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
      channelSlug: 'zade',
      linkUrl: 'https://kick.com/zade/clips/clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
    });

    expect(
      detectKickClipLink('https://www.kick.com/clips/clip_01M9G2DAFN4Q5BF51GDFYVQ2RR/')
    ).toEqual({
      clipId: 'clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
      channelSlug: null,
      linkUrl: 'https://kick.com/clips/clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
    });

    expect(
      detectKickClipLink('https://kick.com/ArtlineRP?clip=clip_01M9G2DAFN4Q5BF51GDFYVQ2RR')
    ).toEqual({
      clipId: 'clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
      channelSlug: 'artlinerp',
      linkUrl: 'https://kick.com/artlinerp/clips/clip_01M9G2DAFN4Q5BF51GDFYVQ2RR',
    });
  });

  it('rejects non-Kick domains, channel pages without clips, and malformed clip ids', () => {
    const rejected = [
      '',
      'not a url',
      'https://youtube.com/watch?v=dQw4w9WgXcQ',
      'https://kick.com/zade',
      'https://kick.com/zade/clips/abc', // too short (< 6 chars)
      'https://kick.com/zade?clip=short',
      'ftp://kick.com/zade/clips/clip_123456',
    ];
    for (const url of rejected) {
      expect(detectKickClipLink(url)).toBeNull();
    }
  });
});

describe('filterClipItems', () => {
  const sample = [
    makeClip({ id: 'clip_111111', title: 'Konoha Baskını', uploader: 'Ali', village: 'konoha' }),
    makeClip({ id: 'clip_222222', title: 'Suna Savaşı', uploader: 'Veli', village: 'suna' }),
  ];

  it('filters by village and title/uploader/description query', () => {
    expect(filterClipItems(sample, 'all', '')).toHaveLength(2);
    expect(filterClipItems(sample, 'konoha', '').map(i => i.id)).toEqual(['clip_111111']);
    expect(filterClipItems(sample, 'all', 'veli').map(i => i.id)).toEqual(['clip_222222']);
    expect(filterClipItems(sample, 'suna', 'konoha')).toEqual([]);
  });
});

describe('clipService network contract (/api/clips.php)', () => {
  it('lookupKickClip validates pre-flight and calls GET /api/clips.php?lookup=', async () => {
    await expect(lookupKickClip('https://example.com/nope')).rejects.toThrow(KICK_CLIP_LINK_ERROR);

    const spy = mockFetchOnce({
      clip: {
        clipId: 'clip_01M9G2',
        linkUrl: 'https://kick.com/zade/clips/clip_01M9G2',
        title: 'Büyük Savaş',
        channelSlug: 'zade',
      },
    });
    const result = await lookupKickClip('https://kick.com/zade/clips/clip_01M9G2');
    expect(result.title).toBe('Büyük Savaş');
    expect(spy).toHaveBeenCalledWith(
      '/api/clips.php?lookup=https%3A%2F%2Fkick.com%2Fzade%2Fclips%2Fclip_01M9G2',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' })
    );
  });

  it('listClips and getPendingClips call the expected GET endpoints', async () => {
    const spy = mockFetchOnce({ items: [makeClip({ id: 'clip_111111' })] });
    const items = await listClips('konoha');
    expect(items).toHaveLength(1);
    expect(spy).toHaveBeenCalledWith(
      '/api/clips.php?village=konoha',
      expect.objectContaining({ method: 'GET' })
    );

    const pendingSpy = mockFetchOnce({ items: [] });
    expect(await getPendingClips()).toEqual([]);
    expect(pendingSpy).toHaveBeenCalledWith(
      '/api/clips.php?scope=pending',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('submitClipLink rejects bad links before fetch and POSTs multipart FormData otherwise', async () => {
    await expect(
      submitClipLink({
        linkUrl: 'https://youtu.be/dQw4w9WgXcQ',
        title: 'Test',
        uploader: 'User',
        village: 'genel',
      })
    ).rejects.toThrow(KICK_CLIP_LINK_ERROR);

    const clip = makeClip({ id: 'clip_111111' });
    const spy = mockFetchOnce({ status: 'pending', item: clip });
    const res = await submitClipLink({
      linkUrl: ' https://kick.com/zade/clips/clip_111111 ',
      title: ' Konoha ',
      uploader: ' Tester ',
      village: 'konoha',
      description: ' Harika klip ',
      website: '',
    });

    expect(res).toEqual({ status: 'pending', item: clip });
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe('/api/clips.php');
    expect(init.method).toBe('POST');
    const body = init.body as FormData;
    expect(body.get('link_url')).toBe('https://kick.com/zade/clips/clip_111111');
    expect(body.get('title')).toBe('Konoha');
    expect(body.get('uploader')).toBe('Tester');
    expect(body.get('village')).toBe('konoha');
    expect(body.get('description')).toBe('Harika klip');
    expect(body.get('website')).toBe('');
  });

  it('approveClip, updateClip, and deleteClip hit PATCH and DELETE with expected payloads', async () => {
    const clip = makeClip({ id: 'clip_111111' });
    const approveSpy = mockFetchOnce({ item: clip });
    await approveClip('clip_111111', { title: 'Yeni Başlık' });
    expect(approveSpy).toHaveBeenCalledWith(
      '/api/clips.php',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: 'clip_111111', action: 'approve', title: 'Yeni Başlık' }),
      })
    );

    const updateSpy = mockFetchOnce({ item: clip });
    await updateClip('clip_111111', { village: 'suna' });
    expect(updateSpy).toHaveBeenCalledWith(
      '/api/clips.php',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: 'clip_111111', action: 'update', village: 'suna' }),
      })
    );

    const deleteSpy = mockFetchOnce({ ok: true });
    await deleteClip('clip_111111', 'pending');
    expect(deleteSpy).toHaveBeenCalledWith(
      '/api/clips.php?id=clip_111111&scope=pending',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
