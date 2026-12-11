import { describe, it, expect, vi, afterEach } from 'vitest';
import { filterCardItems, uploadCard } from './cardService';
import type { CardItem, CardUploadResult } from '../types/card';

const pendingCard: CardItem = {
  id: 'cd-1',
  filename: 'card.webp',
  url: '/cards-media/card.webp',
  title: 'Akane Usui',
  artist: '@Corvilen',
  village: 'konoha',
  cardCode: 'GENIN #01',
  cardLevel: 'LV 55',
  cardSubtitle: 'Klansız, Konohagakure',
  createdAt: '2026-12-11T00:00:00.000Z',
  uploadedBy: 'visitor',
};

function stubFetch() {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      const result: CardUploadResult = { status: 'pending', item: pendingCard };
      return new Response(JSON.stringify(result), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('uploadCard — API contract & optional back face', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts front image, optional back image, card metadata, and honeypot to /api/cards.php', async () => {
    const fetchMock = stubFetch();
    const frontFile = new File([new Uint8Array([1, 2, 3])], 'front.png', { type: 'image/png' });
    const backFile = new File([new Uint8Array([4, 5, 6])], 'back.png', { type: 'image/webp' });

    await uploadCard({
      file: frontFile,
      backFile,
      title: '  Akane Usui  ',
      artist: '  @Corvilen  ',
      village: 'konoha',
      description: '  Ebedi Genin  ',
      cardCode: '  GENIN #01 ',
      cardLevel: ' LV 55 ',
      cardSubtitle: ' Klansız, Konohagakure ',
      creatorUrl: ' https://example.com/corvilen ',
      isAi: true,
      website: '',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/cards.php');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');

    const form = init?.body as FormData;
    expect(form.get('image')).toBe(frontFile);
    expect(form.get('back_image')).toBe(backFile);
    expect(form.get('title')).toBe('Akane Usui');
    expect(form.get('artist')).toBe('@Corvilen');
    expect(form.get('village')).toBe('konoha');
    expect(form.get('description')).toBe('Ebedi Genin');
    expect(form.get('card_code')).toBe('GENIN #01');
    expect(form.get('card_level')).toBe('LV 55');
    expect(form.get('card_subtitle')).toBe('Klansız, Konohagakure');
    expect(form.get('creator_url')).toBe('https://example.com/corvilen');
    expect(form.get('is_ai')).toBe('1');
    expect(form.get('website')).toBe('');
  });

  it('omits back_image and blank optional fields when only front face is provided', async () => {
    const fetchMock = stubFetch();
    const frontFile = new File([new Uint8Array([1, 2])], 'front.png', { type: 'image/png' });

    await uploadCard({
      file: frontFile,
      backFile: null,
      title: 'Suna Kartı',
      artist: 'Kazekage',
      village: 'suna',
      description: '   ',
      cardCode: '  ',
      website: '',
    });

    const form = fetchMock.mock.calls[0][1]?.body as FormData;
    expect(form.get('image')).toBe(frontFile);
    expect(form.has('back_image')).toBe(false);
    expect(form.has('description')).toBe(false);
    expect(form.has('card_code')).toBe(false);
    expect(form.has('is_ai')).toBe(false);
    expect(form.get('website')).toBe('');
  });

  it('rejects invalid front or back files before making a network call', async () => {
    const fetchMock = stubFetch();
    const validFront = new File([new Uint8Array([1])], 'front.png', { type: 'image/png' });
    const badBack = new File(['x'], 'back.svg', { type: 'image/svg+xml' });

    await expect(
      uploadCard({
        file: validFront,
        backFile: badBack,
        title: 'T',
        artist: 'A',
        village: 'konoha',
      })
    ).rejects.toThrow('Arka yüz görseli:');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('filterCardItems', () => {
  const items: CardItem[] = [
    pendingCard,
    {
      ...pendingCard,
      id: 'cd-2',
      title: 'Kum Muhafızı',
      artist: 'Gaara',
      village: 'suna',
      cardCode: 'KAZEKAGE #05',
      cardSubtitle: 'Sunagakure',
    },
  ];

  it('filters by village, AI mode, and searches across title, artist, code, and subtitle', () => {
    const aiCard: CardItem = { ...pendingCard, id: 'cd-3', isAi: true };
    const mixed = [
      ...items,
      aiCard,
    ];
    expect(filterCardItems(items, 'suna', '')).toHaveLength(1);
    expect(filterCardItems(items, 'all', 'GENIN #01')).toEqual([pendingCard]);
    expect(filterCardItems(items, 'all', 'Sunagakure').map((i) => i.id)).toEqual(['cd-2']);
    expect(filterCardItems(mixed, 'all', '', 'ai').map((i) => i.id)).toEqual(['cd-3']);
    expect(filterCardItems(mixed, 'all', '', 'human').map((i) => i.id)).toEqual(['cd-1', 'cd-2']);
  });
});
