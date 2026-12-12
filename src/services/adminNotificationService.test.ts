import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdminAuthExpiredError,
  fetchAdminNotifications,
  moderatePendingUpload,
} from './adminNotificationService';
import type { AdminNotificationMediaType } from '../types/adminNotifications';

function mockFetch(status: number, body: unknown = {}) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchAdminNotifications', () => {
  it('returns items from the admin-only aggregation endpoint without caching', async () => {
    const fn = mockFetch(200, { items: [{ key: 'fanart:1' }], counts: {}, serverTime: 'x' });
    const res = await fetchAdminNotifications();
    expect(res.items).toHaveLength(1);
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe('/api/admin-notifications.php');
    expect(init).toMatchObject({ credentials: 'same-origin', cache: 'no-store' });
  });

  it('throws AdminAuthExpiredError on 401 so the poller can clear the session', async () => {
    mockFetch(401, { error: 'Yetkisiz' });
    await expect(fetchAdminNotifications()).rejects.toBeInstanceOf(AdminAuthExpiredError);
  });
});

describe('moderatePendingUpload', () => {
  const endpoints: Record<AdminNotificationMediaType, string> = {
    fanart: '/api/fanart.php',
    screenshots: '/api/screenshots.php',
    ai: '/api/ai-images.php',
    cards: '/api/cards.php',
    videos: '/api/videos.php',
    clips: '/api/clips.php',
  };

  it.each(Object.entries(endpoints))('approves via PATCH on %s', async (type, endpoint) => {
    const fn = mockFetch(200, { item: {} });
    await moderatePendingUpload(type as AdminNotificationMediaType, 'abc', 'approve');
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe(endpoint);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toMatchObject({ id: 'abc', action: 'approve' });
  });

  it.each(Object.entries(endpoints))('rejects via DELETE scope=pending on %s', async (type, endpoint) => {
    const fn = mockFetch(200, { deleted: 'abc' });
    await moderatePendingUpload(type as AdminNotificationMediaType, 'abc', 'reject');
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe(`${endpoint}?id=abc&scope=pending`);
    expect(init.method).toBe('DELETE');
  });
});
