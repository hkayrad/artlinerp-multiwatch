import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadFanart } from './fanartService';
import type { FanartItem, FanartUploadResult } from '../types/fanart';

/**
 * Characterization of the fanart upload API contract
 * (spec: docs/ui-redesign.md §7, ticket #12).
 *
 * WHY these pins: §7 lists "Fanart / suggestions / streamers API contracts,
 * including honeypot fields" as behavior that must not break while surfaces
 * move onto the shared chrome. Ticket #12 moves the upload form onto the
 * shared Modal without touching the service; the pre-existing
 * fanartService.test.ts pins the file-validation and filter helpers, so
 * this file pins the part they do not: the upload FormData itself — field
 * names, the trims, the optional-description rule, the always-forwarded
 * honeypot slot, and the pre-network validation gate — so a later restyle
 * cannot silently drop any of them.
 */

const pendingItem: FanartItem = {
  id: 'f1',
  filename: 'art.png',
  url: '/fanart-media/art.png',
  title: 'T',
  artist: 'A',
  village: 'konoha',
  createdAt: '2026-12-08T00:00:00.000Z',
  uploadedBy: 'visitor',
};

function stubFetch() {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      const result: FanartUploadResult = { status: 'pending', item: pendingItem };
      return new Response(JSON.stringify(result), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('uploadFanart — API contract incl. honeypot (§7)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the full form contract to /api/fanart.php — honeypot forwarded', async () => {
    const fetchMock = stubFetch();
    const file = new File([new Uint8Array([1, 2, 3])], 'art.png', { type: 'image/png' });

    await uploadFanart({
      file,
      title: '  Eser Başlığı  ',
      artist: '  Çizer  ',
      village: 'suna',
      description: '  kısa not  ',
      website: 'http://spam.example',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/fanart.php');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');

    const form = init?.body as FormData;
    expect(form.get('image')).toBe(file);
    // Title/artist/description are trimmed before the wire (service contract).
    expect(form.get('title')).toBe('Eser Başlığı');
    expect(form.get('artist')).toBe('Çizer');
    expect(form.get('village')).toBe('suna');
    expect(form.get('description')).toBe('kısa not');
    // Honeypot: forwarded whenever provided — the PHP side rejects
    // submissions with a filled honeypot.
    expect(form.get('website')).toBe('http://spam.example');
  });

  it('omits a blank description but still sends the honeypot slot', async () => {
    const fetchMock = stubFetch();
    const file = new File([new Uint8Array([1])], 'art.png', { type: 'image/png' });

    await uploadFanart({
      file,
      title: 'T',
      artist: 'A',
      village: 'konoha',
      description: '   ',
      isAi: true,
      website: '',
    });

    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(form.has('description')).toBe(false);
    expect(form.get('is_ai')).toBe('1');
    expect(form.get('website')).toBe('');
  });

  it('rejects invalid files before any network call', async () => {
    const fetchMock = stubFetch();

    await expect(
      uploadFanart({
        file: new File(['x'], 'a.svg', { type: 'image/svg+xml' }),
        title: 'T',
        artist: 'A',
        village: 'konoha',
      })
    ).rejects.toThrow('Yalnızca JPG, PNG, WEBP veya GIF görselleri yüklenebilir.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
