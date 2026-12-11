import { describe, expect, it } from 'vitest';
import { diffNotificationKeys } from './useAdminNotifications';
import type { AdminNotificationItem } from '../types/adminNotifications';

const item = (id: string): AdminNotificationItem => ({
  key: `fanart:${id}`,
  id,
  type: 'fanart',
  title: id,
  creator: 'x',
  village: 'genel',
  createdAt: '2026-12-12T00:00:00Z',
});

describe('diffNotificationKeys', () => {
  it('seeds the backlog silently on the first poll after login (no popup storm)', () => {
    const { fresh, seen } = diffNotificationKeys(null, [item('a'), item('b')]);
    expect(fresh).toEqual([]);
    expect([...seen]).toEqual(['fanart:a', 'fanart:b']);
  });

  it('surfaces only uploads that arrived after the seed', () => {
    const first = diffNotificationKeys(null, [item('a')]);
    const second = diffNotificationKeys(first.seen, [item('b'), item('a')]);
    expect(second.fresh.map((i) => i.id)).toEqual(['b']);
  });

  it('forgets items the server no longer returns (moderated elsewhere)', () => {
    const first = diffNotificationKeys(null, [item('a'), item('b')]);
    const second = diffNotificationKeys(first.seen, [item('b')]);
    expect(second.seen.has('fanart:a')).toBe(false);
  });
});
