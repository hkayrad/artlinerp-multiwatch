import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkRosterHealth } from './rosterHealth';
import type { StreamItem } from '../config/siteConfig';

describe('checkRosterHealth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const streams: StreamItem[] = [
    { id: 'k1', name: 'Kick OK', channel: 'zade', platform: 'kick', village: 'konoha' },
    { id: 'k2', name: 'Kick Bad', channel: 'kayip', platform: 'kick', village: 'suna' },
    { id: 't1', name: 'Twitch OK', channel: 'elraenn', platform: 'twitch', village: 'konoha' },
    { id: 't2', name: 'Twitch Missing', channel: 'yokoylebiri', platform: 'twitch', village: 'suna' },
  ];

  it('validates Kick via /api/kick.php and Twitch via /api/twitch.php?users= without deleting entries', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/kick.php?channel=zade') {
          return { ok: true, json: async () => ({ id: 1, slug: 'zade' }) };
        }
        if (url === '/api/kick.php?channel=kayip') {
          return { ok: false, status: 502 };
        }
        if (url.startsWith('/api/twitch.php?users=')) {
          return {
            ok: true,
            json: async () => ({
              configured: true,
              users: {
                elraenn: { exists: true },
                yokoylebiri: { exists: false },
              },
            }),
          };
        }
        return { ok: false, status: 500 };
      })
    );

    const results = await checkRosterHealth(streams);
    expect(results['kick:zade']).toEqual({ state: 'ok' });
    expect(results['kick:kayip'].state).toBe('unreachable');
    expect(results['twitch:elraenn']).toEqual({ state: 'ok' });
    expect(results['twitch:yokoylebiri'].state).toBe('missing');
  });

  it('falls back to DecAPI twitch/id when /api/twitch.php is unconfigured', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith('/api/twitch.php')) {
          return { ok: true, json: async () => ({ configured: false }) };
        }
        if (url.includes('decapi.me/twitch/id/elraenn')) {
          return { ok: true, text: async () => '123456' };
        }
        if (url.includes('decapi.me/twitch/id/yokoylebiri')) {
          return { ok: true, text: async () => 'No user with the name yokoylebiri found.' };
        }
        return { ok: true, json: async () => ({ id: 1, slug: 'ok' }) };
      })
    );

    const results = await checkRosterHealth(streams.filter((s) => s.platform === 'twitch'));
    expect(results['twitch:elraenn']).toEqual({ state: 'ok' });
    expect(results['twitch:yokoylebiri'].state).toBe('missing');
  });
});
