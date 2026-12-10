import { describe, it, expect } from 'vitest';
import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo, StreamLiveState } from './streamStatus';
import { detectGoLiveTransitions, streamNotificationKey } from './notifications';

const hokage: StreamItem = {
  id: 'k1',
  name: 'Hokage POV',
  channel: 'hokage',
  platform: 'kick',
  village: 'konoha',
};

const gaara: StreamItem = {
  id: 't1',
  name: 'Gaara POV',
  channel: 'gaara',
  platform: 'twitch',
  village: 'suna',
};

describe('detectGoLiveTransitions (#31)', () => {
  it('fires only for confirmed offline -> live transitions', () => {
    const prev = new Map<string, StreamLiveState>([
      [streamNotificationKey(hokage), 'offline'],
      [streamNotificationKey(gaara), 'live'],
    ]);
    const next: Record<string, LiveStatusInfo> = {
      k1: { channel: 'hokage', isLive: true, state: 'live', title: 'Chunin Sınavı' },
      t1: { channel: 'gaara', isLive: true, state: 'live' },
    };

    const hits = detectGoLiveTransitions(prev, next, [hokage, gaara]);
    expect(hits).toHaveLength(1);
    expect(hits[0].stream.id).toBe('k1');
    expect(hits[0].status.title).toBe('Chunin Sınavı');
  });

  it('never fires on initial load (no prevState) or unknown -> live', () => {
    const prev = new Map<string, StreamLiveState>([
      [streamNotificationKey(gaara), 'unknown'],
    ]);
    const next: Record<string, LiveStatusInfo> = {
      k1: { channel: 'hokage', isLive: true, state: 'live' },
      t1: { channel: 'gaara', isLive: true, state: 'live' },
    };

    expect(detectGoLiveTransitions(prev, next, [hokage, gaara])).toEqual([]);
  });

  it('deduplicates streams sharing the same platform:channel', () => {
    const duplicateHokage: StreamItem = { ...hokage, id: 'k1-dup' };
    const prev = new Map<string, StreamLiveState>([
      [streamNotificationKey(hokage), 'offline'],
    ]);
    const next: Record<string, LiveStatusInfo> = {
      k1: { channel: 'hokage', isLive: true, state: 'live' },
    };

    const hits = detectGoLiveTransitions(prev, next, [hokage, duplicateHokage]);
    expect(hits).toHaveLength(1);
  });
});
