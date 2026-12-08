import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchServerStatuses } from './serverStatus';

/**
 * Characterization of the server-status contract (feat/server-status).
 *
 * WHY these pins: the ozet relay (api/ozet.php) is the only path to game
 * server status — the upstream API sends no CORS headers — and the rail
 * hides the indicator entirely on any failure. So the service must (1) read
 * only sunucular.{konoha,suna}.{acik,oyuncu} — dropping `max`, unknown
 * servers and top-level fields — and (2) resolve to `null` on every failure
 * mode (non-ok, network error, unparseable body, no usable entries), never
 * fabricating status.
 */

describe('serverStatus', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses acik/oyuncu per known server and drops max, unknown servers, top-level fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        karakter: 922,
        klan: 11,
        cevrimici: null,
        esya: 442,
        sunucular: {
          konoha: { acik: false, oyuncu: 0, max: 128 },
          suna: { acik: true, oyuncu: 37, max: 128 },
          bodrum: { acik: true, oyuncu: 5, max: 64 },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchServerStatuses()).toEqual({
      konoha: { acik: false, oyuncu: 0 },
      suna: { acik: true, oyuncu: 37 },
    });
    // The relay endpoint is the mechanics contract — the client never hits
    // artlinerp.com directly (CORS).
    expect(fetchMock.mock.calls[0][0]).toBe('/api/ozet.php');
  });

  it('returns null when the relay is unreachable or not ok (indicator hides)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    expect(await fetchServerStatuses()).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    expect(await fetchServerStatuses()).toBeNull();
  });

  it('returns null when the payload carries no usable sunucular entries', async () => {
    // Malformed entries (wrong field types) — nothing parseable.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sunucular: { konoha: { acik: 'yes', oyuncu: '12' }, suna: {} },
      }),
    }));
    expect(await fetchServerStatuses()).toBeNull();

    // sunucular missing entirely.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ karakter: 922 }),
    }));
    expect(await fetchServerStatuses()).toBeNull();

    // Unparseable JSON body.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => {
        throw new Error('invalid json');
      },
    }));
    expect(await fetchServerStatuses()).toBeNull();
  });
});