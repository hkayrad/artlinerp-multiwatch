import { describe, it, expect, vi, afterEach } from 'vitest';
import { moveMediaItem } from './mediaMove';
import type { FanartItem } from '../types/fanart';

/**
 * Characterization of the media-move API contract (#35, D2/D3).
 *
 * WHY these pins: the move is the only write that crosses the fanart ↔
 * screenshots boundary, so its wire contract — endpoint, JSON body shape
 * ({id, from}), credentials, and the server-error surfacing the UI toasts —
 * is the seam the admin move buttons depend on. The PHP side decides the
 * destination (the opposite store) and preserves id/createdAt/uploadedBy;
 * the client only sends the source.
 */

const movedItem: FanartItem = {
  id: 'fa-abc123',
  filename: 'shot.png',
  url: '/screenshots-media/shot.png',
  title: 'Taşınan Eser',
  artist: 'Çizer',
  village: 'konoha',
  createdAt: '2026-12-01T00:00:00.000Z',
  approvedAt: '2026-12-02T00:00:00.000Z',
  uploadedBy: 'visitor',
};

function stubFetch(responseBody: unknown, status = 200) {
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

describe('moveMediaItem — API contract (#35)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts {id, from, to} as JSON to /api/media-move.php and returns the moved item', async () => {
    const fetchMock = stubFetch({ item: movedItem });

    const result = await moveMediaItem('fa-abc123', 'fanart', 'screenshots');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/media-move.php');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');
    expect((init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      id: 'fa-abc123',
      from: 'fanart',
      to: 'screenshots',
    });
    // The response item passes through untouched — the server decides the
    // destination, rewrites url/thumbUrl, and preserves id/createdAt/
    // uploadedBy (pinned by the PHP e2e, not here).
    expect(result).toEqual(movedItem);
  });

  it('passes the screenshots source through unchanged', async () => {
    const fetchMock = stubFetch({ item: { ...movedItem, url: '/fanart-media/shot.png' } });

    await moveMediaItem('sc-def456', 'screenshots', 'ai');

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      id: 'sc-def456',
      from: 'screenshots',
      to: 'ai',
    });
  });

  it('surfaces the server error message for the toast (e.g. 404 unknown id)', async () => {
    stubFetch({ error: 'Taşınacak eser bulunamadı.' }, 404);

    await expect(moveMediaItem('nope', 'fanart', 'ai')).rejects.toThrow('Taşınacak eser bulunamadı.');
  });

  it('falls back to the status-code message when the error body has none', async () => {
    stubFetch({}, 500);

    await expect(moveMediaItem('fa-abc123', 'fanart', 'ai')).rejects.toThrow('Sunucu hatası (500)');
  });
});