import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildMediaDeepLinkUrl,
  buildSearchString,
  copyTextToClipboard,
  normalizeCreatorUrl,
  readMediaDeepLinkId,
  readSearchParam,
  sortMediaItems,
  syncMediaDeepLink,
  syncSearchParam,
} from './mediaGalleryUtils';
import { buildMultiwatchShareUrl } from '../hooks/useMultiwatch';
import { parseAppRoute } from '../hooks/useAppRoute';

describe('mediaGalleryUtils', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const sample = [
    { id: 'a', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'b', createdAt: '2026-03-01T00:00:00Z', approvedAt: '2026-03-02T00:00:00Z' },
    { id: 'c', createdAt: '2026-02-01T00:00:00Z' },
  ];

  it('sorts newest, oldest, and deterministically random by seed', () => {
    expect(sortMediaItems(sample, 'newest').map(i => i.id)).toEqual(['b', 'c', 'a']);
    expect(sortMediaItems(sample, 'oldest').map(i => i.id)).toEqual(['a', 'c', 'b']);

    const rand1 = sortMediaItems(sample, 'random', 42).map(i => i.id);
    const rand2 = sortMediaItems(sample, 'random', 42).map(i => i.id);
    expect(rand1).toEqual(rand2);
    expect(rand1.sort()).toEqual(['a', 'b', 'c']);
  });

  it('parses and builds deep-link URLs cleanly', () => {
    expect(readMediaDeepLinkId('?id=fa-123')).toBe('fa-123');
    expect(readMediaDeepLinkId('?id=   ')).toBeNull();
    expect(readMediaDeepLinkId('')).toBeNull();
    expect(buildMediaDeepLinkUrl('/eserler?foo=1', 'fa-123', 'https://naruto.hkayrad.tr')).toBe(
      'https://naruto.hkayrad.tr/eserler?id=fa-123'
    );
  });

  it('syncs media deep-links to canonical pathname without touching multiwatch routes', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/medya', search: '?tab=videolar&id=vd-1' },
      history: { replaceState },
    });

    syncMediaDeepLink('vd-1', '/videolar');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/videolar?id=vd-1');

    syncMediaDeepLink(null, '/videolar');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/videolar');
    expect(parseAppRoute('/eserler', '?id=fa-123')).toBe('eserler');
    expect(parseAppRoute('/videolar', '?id=vd-1')).toBe('videolar');
    expect(parseAppRoute('/klipler', '?id=kc-1')).toBe('klipler');
  });

  it('reads and builds the gallery search param', () => {
    expect(readSearchParam('?q=Kakashi')).toBe('Kakashi');
    expect(readSearchParam('?q=%20')).toBeNull();
    expect(readSearchParam('?id=fa-1')).toBeNull();
    expect(readSearchParam('')).toBeNull();
    expect(buildSearchString('Ali Kaya')).toBe('?q=Ali%20Kaya');
    expect(buildSearchString('Şafak')).toBe('?q=%C5%9Eafak');
  });

  it('preserves the search param when the lightbox writes its deep-link id', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/eserler', search: '?q=Kakashi' },
      history: { replaceState },
    });

    syncMediaDeepLink('fa-1', '/eserler');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?q=Kakashi&id=fa-1');
  });

  it('drops the lightbox id but keeps the search param when it closes', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/eserler', search: '?q=Kakashi&id=fa-1' },
      history: { replaceState },
    });

    syncMediaDeepLink(null, '/eserler');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?q=Kakashi');
  });

  it('syncs the search param while preserving the lightbox id', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/eserler', search: '?id=fa-1' },
      history: { replaceState },
    });

    syncSearchParam('Kakashi', '/eserler');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?q=Kakashi&id=fa-1');
  });

  it('removes the search param on clear while keeping the lightbox id', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/eserler', search: '?q=Kakashi&id=fa-1' },
      history: { replaceState },
    });

    syncSearchParam('', '/eserler');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/eserler?id=fa-1');
  });

  it('does not rewrite the URL when the search param already matches the input', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: '/medya', search: '?tab=videolar' },
      history: { replaceState },
    });

    syncSearchParam('', '/videolar');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('copies text via Clipboard API and falls back to execCommand when unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    expect(await copyTextToClipboard('https://naruto.hkayrad.tr/eserler?id=fa-1')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://naruto.hkayrad.tr/eserler?id=fa-1');

    const appendChild = vi.fn();
    const removeChild = vi.fn();
    const execCommand = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', {
      createElement: () => ({
        value: '',
        style: {},
        setAttribute: vi.fn(),
        focus: vi.fn(),
        select: vi.fn(),
      }),
      body: { appendChild, removeChild },
      execCommand,
    });

    expect(await copyTextToClipboard('https://naruto.hkayrad.tr/?streams=k:zade')).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(appendChild).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalledTimes(1);
  });

  it('builds multiwatch share URLs with active streams or root fallback', () => {
    expect(
      buildMultiwatchShareUrl('https://naruto.hkayrad.tr', [
        { id: '1', name: 'Zade', channel: 'zade', platform: 'kick', village: 'konoha' },
        { id: '2', name: 'Tenzo', channel: 'tenzo', platform: 'twitch', village: 'konoha' },
      ])
    ).toBe('https://naruto.hkayrad.tr/?streams=k:zade,t:tenzo');
    expect(buildMultiwatchShareUrl('https://naruto.hkayrad.tr', [])).toBe(
      'https://naruto.hkayrad.tr/'
    );
  });

  it('sanitizes creator URLs to http/https only', () => {
    expect(normalizeCreatorUrl('https://x.com/falconhk')).toBe('https://x.com/falconhk');
    expect(normalizeCreatorUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeCreatorUrl('   ')).toBeNull();
  });
});
