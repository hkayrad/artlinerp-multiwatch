import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchBatchStreamStatuses,
  fetchChannelStatus,
  fetchMultipleStreamStatuses,
  clearStreamStatusCache,
} from './streamStatus';
import { StreamItem } from '../config/siteConfig';

describe('streamStatus', () => {
  const kickStream: StreamItem = {
    id: 'kick-test',
    name: 'Test Kick',
    channel: 'TestKick',
    platform: 'kick',
    village: 'konoha',
  };

  const twitchStream: StreamItem = {
    id: 'twitch-test',
    name: 'Test Twitch',
    channel: 'TestTwitch',
    platform: 'twitch',
    village: 'suna',
  };

  beforeEach(() => {
    clearStreamStatusCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses live Kick channel metadata and caches for subsequent non-forced calls', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        livestream: {
          is_live: true,
          session_title: 'Konoha Patrol',
          viewer_count: 84,
          thumbnail: { url: 'https://example.com/thumb.jpg' },
          categories: [{ name: "Garry's Mod" }],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchChannelStatus(kickStream);
    expect(first).toEqual({
      channel: 'TestKick',
      isLive: true,
      state: 'live',
      fetchedAt: expect.any(Number),
      title: 'Konoha Patrol',
      viewers: 84,
      thumbnail: 'https://example.com/thumb.jpg',
      category: "Garry's Mod",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Non-forced call hits 30s cache
    const second = await fetchChannelStatus(kickStream);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Forced call bypasses cache
    await fetchChannelStatus(kickStream, { force: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fetches Kick status through the same-origin relay, never kick.com directly', async () => {
    // Regression: kick.com sends no CORS headers and rate-limits browser
    // polling (429), so a direct cross-origin fetch breaks live status.
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetchMock);

    await fetchChannelStatus(kickStream);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe('/api/kick.php?channel=testkick');
    expect(url).not.toContain('kick.com');
  });

  it('returns unknown state safely when Kick fetch fails or returns non-ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    const res = await fetchChannelStatus(kickStream);
    expect(res).toEqual({
      channel: 'TestKick',
      isLive: false,
      state: 'unknown',
      fetchedAt: expect.any(Number),
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const errRes = await fetchChannelStatus(kickStream, { force: true });
    expect(errRes).toEqual({
      channel: 'TestKick',
      isLive: false,
      state: 'unknown',
      fetchedAt: expect.any(Number),
    });
  });

  it('detects live vs offline Twitch channels via DecAPI uptime text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => '1 hour, 12 minutes',
      })
    );

    const liveRes = await fetchChannelStatus(twitchStream);
    expect(liveRes.isLive).toBe(true);
    expect(liveRes.thumbnail).toContain('live_user_testtwitch');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => 'testtwitch is offline',
      })
    );

    const offlineRes = await fetchChannelStatus(twitchStream, { force: true });
    expect(offlineRes).toEqual({
      channel: 'TestTwitch',
      isLive: false,
      state: 'offline',
      fetchedAt: expect.any(Number),
    });
  });

  it('aggregates multiple stream statuses keyed by id and lowercase channel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ livestream: { is_live: false } }),
      })
    );

    const map = await fetchMultipleStreamStatuses([kickStream]);
    expect(map['kick-test']).toMatchObject({
      channel: 'TestKick',
      isLive: false,
      state: 'offline',
    });
    expect(map['testkick']).toMatchObject({
      channel: 'TestKick',
      isLive: false,
      state: 'offline',
    });
  });

  it('bounds concurrent fetches so polling bursts do not trip Kick rate limiting', async () => {
    // Regression (2026-12-09): fanning all channels out at once sent 28+
    // parallel requests per 45s poll per tab at the shared relay IP; Kick
    // rate-limited the burst, the relay 502ed, and every online channel
    // blanked out. Fan-out must stay parallel but capped.
    const streams: StreamItem[] = Array.from({ length: 13 }, (_, i) => ({
      id: `k${i}`,
      name: `Stream ${i}`,
      channel: `chan${i}`,
      platform: 'kick',
      village: 'konoha',
    }));

    let inFlight = 0;
    let maxInFlight = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise(resolve => setTimeout(resolve, 5));
        inFlight -= 1;
        return { ok: true, json: async () => ({ livestream: { is_live: false } }) };
      })
    );

    const map = await fetchMultipleStreamStatuses(streams);

    expect(Object.keys(map)).toHaveLength(26); // id + lowercase channel keys
    expect(maxInFlight).toBeGreaterThan(1); // batches still overlap
    expect(maxInFlight).toBeLessThanOrEqual(6); // ...but never exceed the cap
  });

  it('batches multiple Kick channels into one ?channels= request and skips cached entries', async () => {
    const kickB: StreamItem = {
      id: 'kick-b',
      name: 'Kick B',
      channel: 'AlphaKick',
      platform: 'kick',
      village: 'suna',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        channels: {
          alphakick: { livestream: { is_live: true, viewer_count: 12, session_title: 'Live!' } },
          testkick: { livestream: null },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchBatchStreamStatuses([kickStream, kickB]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/kick.php?channels=alphakick%2Ctestkick');
    expect(first['kick-b'].isLive).toBe(true);
    expect(first['kick-b'].viewers).toBe(12);
    expect(first['kick-test'].isLive).toBe(false);

    // Subsequent non-forced call within 30s hits cache with zero network calls.
    const second = await fetchBatchStreamStatuses([kickStream, kickB]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second['kick-b'].isLive).toBe(true);
  });

  it('deduplicates concurrent in-flight batch calls', async () => {
    const kickB: StreamItem = {
      id: 'kick-b',
      name: 'Kick B',
      channel: 'AlphaKick',
      platform: 'kick',
      village: 'suna',
    };
    const fetchMock = vi.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      return {
        ok: true,
        json: async () => ({
          channels: {
            alphakick: { livestream: null },
            testkick: { livestream: null },
          },
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([
      fetchBatchStreamStatuses([kickStream, kickB]),
      fetchBatchStreamStatuses([kickStream, kickB]),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses batched /api/twitch.php Helix relay when configured and populates title/viewers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        configured: true,
        channels: {
          testtwitch: {
            isLive: true,
            title: 'Konoha Akşam RP',
            viewers: 312,
            thumbnail: 'https://static-cdn.jtvnw.net/previews-ttv/live_user_testtwitch-640x360.jpg',
            category: "Garry's Mod",
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchBatchStreamStatuses([twitchStream]);
    expect(fetchMock).toHaveBeenCalledWith('/api/twitch.php?channels=testtwitch', {
      headers: { Accept: 'application/json' },
    });
    expect(res['twitch-test']).toMatchObject({
      channel: 'TestTwitch',
      isLive: true,
      state: 'live',
      title: 'Konoha Akşam RP',
      viewers: 312,
      category: "Garry's Mod",
    });
  });

  it('falls back to DecAPI uptime when /api/twitch.php reports configured: false', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith('/api/twitch.php')) {
        return {
          ok: true,
          json: async () => ({ configured: false, channels: {} }),
        };
      }
      return {
        ok: true,
        text: async () => '25 minutes',
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchBatchStreamStatuses([twitchStream]);
    expect(first['twitch-test'].isLive).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Subsequent poll remembers unconfigured state and skips /api/twitch.php
    await fetchBatchStreamStatuses([twitchStream], { force: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
