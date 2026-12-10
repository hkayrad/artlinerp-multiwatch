import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadScreenshot, fetchScreenshotGallery } from './screenshotService';
import type { FanartItem, FanartUploadResult } from '../types/fanart';

/**
 * Characterization of the screenshots upload API contract (#34, D4 — the
 * screenshots domain mirrors fanart 1:1).
 *
 * WHY these pins: screenshots.php is a byte-level clone of the fanart.php
 * contract against its own store, so the client side must mirror too — same
 * FormData shape, same trims, same optional-description rule, same
 * honeypot slot, same pre-network validation gate. These pins are the mirror
 * of fanartService.upload-contract.test.ts: if either domain's form drifts
 * from its endpoint, this file fails first. The fetch-gallery pin adds the
 * one screenshots-specific wire detail the fanart file does not carry: the
 * /api/screenshots.php endpoint and its village query.
 */

const pendingItem: FanartItem = {
  id: 'f1',
  filename: 'shot.png',
  url: '/screenshots-media/shot.png',
  title: 'T',
  artist: 'A',
  village: 'konoha',
  createdAt: '2026-12-10T00:00:00.000Z',
  uploadedBy: 'visitor',
};

function stubFetch(result: FanartUploadResult = { status: 'pending', item: pendingItem }) {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> =>
      new Response(JSON.stringify(result), {
        headers: { 'Content-Type': 'application/json' },
      })
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('uploadScreenshot — API contract incl. honeypot (D4 mirror)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the full form contract to /api/screenshots.php — honeypot forwarded', async () => {
    const fetchMock = stubFetch();
    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });

    await uploadScreenshot({
      file,
      title: '  Ekran Görüntüsü  ',
      artist: '  Oyuncu  ',
      village: 'suna',
      description: '  kısa not  ',
      website: 'http://spam.example',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/screenshots.php');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');

    const form = init?.body as FormData;
    expect(form.get('image')).toBe(file);
    // Same wire trims as fanart (the service contract, mirrored).
    expect(form.get('title')).toBe('Ekran Görüntüsü');
    expect(form.get('artist')).toBe('Oyuncu');
    expect(form.get('village')).toBe('suna');
    expect(form.get('description')).toBe('kısa not');
    // Honeypot: forwarded whenever provided — screenshots.php rejects
    // submissions with a filled honeypot, exactly like fanart.php.
    expect(form.get('website')).toBe('http://spam.example');
  });

  it('omits a blank description but still sends the honeypot slot', async () => {
    const fetchMock = stubFetch();
    const file = new File([new Uint8Array([1])], 'shot.png', { type: 'image/png' });

    await uploadScreenshot({
      file,
      title: 'T',
      artist: 'A',
      village: 'konoha',
      description: '   ',
      website: '',
    });

    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(form.has('description')).toBe(false);
    expect(form.get('website')).toBe('');
  });

  it('rejects invalid files before any network call', async () => {
    const fetchMock = stubFetch();

    await expect(
      uploadScreenshot({
        file: new File(['x'], 'a.svg', { type: 'image/svg+xml' }),
        title: 'T',
        artist: 'A',
        village: 'konoha',
      })
    ).rejects.toThrow('Yalnızca JPG, PNG, WEBP veya GIF görselleri yüklenebilir.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('fetchScreenshotGallery — endpoint + village query', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches the screenshots gallery with the village query only when filtered', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> =>
        new Response(JSON.stringify({ items: [] }), {
          headers: { 'Content-Type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await fetchScreenshotGallery('all');
    await fetchScreenshotGallery('konoha');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/screenshots.php');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/screenshots.php?village=konoha');
  });
});