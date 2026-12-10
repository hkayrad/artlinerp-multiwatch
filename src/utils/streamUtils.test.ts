import { describe, it, expect } from 'vitest';
import {
  parseChannelInput,
  serializeStreamsToQuery,
  deserializeStreamsFromQuery,
  hydrateStreamsFromQuery,
  sortStreamsAlphabetically,
  sortStreamsLiveFirst,
  selectVillagePresetStreams,
  moveStreamByDirection,
  swapStreamsById,
  clampTheatreMainRatio,
  getTheatreLayoutConfig,
} from './streamUtils';
import { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

describe('streamUtils', () => {
  describe('parseChannelInput', () => {
    it('parses raw username with default platform', () => {
      const result = parseChannelInput('elraenn', 'twitch');
      expect(result).toEqual({ channel: 'elraenn', platform: 'twitch' });
    });

    it('parses raw username with kick as default platform', () => {
      const result = parseChannelInput('jrokez', 'kick');
      expect(result).toEqual({ channel: 'jrokez', platform: 'kick' });
    });

    it('detects twitch URL automatically', () => {
      const result = parseChannelInput('https://www.twitch.tv/artlinehokage', 'kick');
      expect(result).toEqual({ channel: 'artlinehokage', platform: 'twitch' });
    });

    it('detects kick URL automatically', () => {
      const result = parseChannelInput('https://kick.com/artlinekazekage', 'twitch');
      expect(result).toEqual({ channel: 'artlinekazekage', platform: 'kick' });
    });

    it('handles username with leading @ symbol', () => {
      const result = parseChannelInput('@teststreamer', 'twitch');
      expect(result).toEqual({ channel: 'teststreamer', platform: 'twitch' });
    });
  });

  describe('serializeStreamsToQuery & deserializeStreamsFromQuery', () => {
    it('accurately serializes and deserializes multiple streams', () => {
      const original: StreamItem[] = [
        {
          id: '1',
          name: 'Hokage',
          channel: 'hokage_ch',
          platform: 'twitch',
          village: 'konoha',
        },
        {
          id: '2',
          name: 'Kazekage',
          channel: 'kazekage_ch',
          platform: 'kick',
          village: 'suna',
        },
      ];

      const query = serializeStreamsToQuery(original);
      expect(query).toBe('t:hokage_ch,k:kazekage_ch');

      const restored = deserializeStreamsFromQuery(query);
      expect(restored).toEqual([
        { channel: 'hokage_ch', platform: 'twitch' },
        { channel: 'kazekage_ch', platform: 'kick' },
      ]);
    });

    it('handles empty query string safely', () => {
      expect(deserializeStreamsFromQuery('')).toEqual([]);
      expect(serializeStreamsToQuery([])).toBe('');
    });
  });

  describe('sortStreamsLiveFirst & selectVillagePresetStreams', () => {
    const sampleStreams: StreamItem[] = [
      { id: 's1', name: 'Offline One', channel: 'off1', platform: 'kick', village: 'konoha' },
      { id: 's2', name: 'Live Low', channel: 'low', platform: 'twitch', village: 'konoha' },
      { id: 's3', name: 'Live High', channel: 'high', platform: 'kick', village: 'konoha' },
    ];

    const statuses: Record<string, LiveStatusInfo> = {
      s1: { channel: 'off1', isLive: false },
      s2: { channel: 'low', isLive: true, viewers: 15 },
      s3: { channel: 'high', isLive: true, viewers: 120 },
    };

    it('sorts live streams before offline streams by descending viewer count', () => {
      const sorted = sortStreamsLiveFirst(sampleStreams, statuses);
      expect(sorted.map(s => s.id)).toEqual(['s3', 's2', 's1']);
    });

    it('sorts offline streams and viewer-count ties alphabetically', () => {
      const unsorted: StreamItem[] = [
        { id: 'o-z', name: 'Zen Karatachi', channel: 'zennv', platform: 'kick', village: 'suna' },
        { id: 'l-b', name: 'Indra Uchiha', channel: 'arthasfyre', platform: 'kick', village: 'konoha' },
        { id: 'o-a', name: 'Akio Akasaki', channel: 'zade', platform: 'kick', village: 'konoha' },
        { id: 'l-a', name: 'Akiwata Fumiamochi', channel: 'zarafell', platform: 'kick', village: 'suna' },
      ];
      const tiedStatuses: Record<string, LiveStatusInfo> = {
        'o-z': { channel: 'zennv', isLive: false },
        'o-a': { channel: 'zade', isLive: false },
        'l-b': { channel: 'arthasfyre', isLive: true, viewers: 50 },
        'l-a': { channel: 'zarafell', isLive: true, viewers: 50 },
      };

      expect(sortStreamsLiveFirst(unsorted, tiedStatuses).map(s => s.id)).toEqual([
        'l-a',
        'l-b',
        'o-a',
        'o-z',
      ]);
      expect(sortStreamsAlphabetically(unsorted).map(s => s.id)).toEqual([
        'o-a',
        'l-a',
        'l-b',
        'o-z',
      ]);
    });

    it('selectVillagePresetStreams returns only live streams in live mode', () => {
      const liveOnly = selectVillagePresetStreams(sampleStreams, statuses, 'live');
      expect(liveOnly.map(s => s.id)).toEqual(['s3', 's2']);
    });

    it('selectVillagePresetStreams returns all streams in all mode', () => {
      const all = selectVillagePresetStreams(sampleStreams, statuses, 'all');
      expect(all.map(s => s.id)).toEqual(['s1', 's2', 's3']);
    });
  });

  describe('hydrateStreamsFromQuery', () => {
    const config: StreamItem[] = [
      { id: 'arthasfyre', name: 'Indra Uchiha', channel: 'arthasfyre', platform: 'kick', village: 'konoha', roleTag: 'Hokage' },
    ];

    it('matches config streams and preserves existing stream IDs across history navigation', () => {
      const existing: StreamItem[] = [
        { id: 'custom-id-1', name: 'Custom Stream', channel: 'someone', platform: 'twitch', village: 'diger' },
      ];

      const hydrated = hydrateStreamsFromQuery('k:arthasfyre,t:someone', config, existing);
      expect(hydrated).toHaveLength(2);
      expect(hydrated[0]).toEqual(config[0]);
      expect(hydrated[1]).toEqual(existing[0]);
    });

    it('creates fallback items for unknown channels', () => {
      const hydrated = hydrateStreamsFromQuery('t:newstreamer', config);
      expect(hydrated).toEqual([
        {
          id: 'twitch-newstreamer',
          name: 'newstreamer',
          channel: 'newstreamer',
          platform: 'twitch',
          village: 'diger',
        },
      ]);
    });
  });

  describe('stream reordering helpers', () => {
    const ordered: StreamItem[] = [
      { id: 's1', name: 'A', channel: 'a', platform: 'kick', village: 'konoha' },
      { id: 's2', name: 'B', channel: 'b', platform: 'twitch', village: 'suna' },
      { id: 's3', name: 'C', channel: 'c', platform: 'kick', village: 'konoha' },
    ];

    it('moveStreamByDirection moves adjacent items and leaves bounds unchanged', () => {
      expect(moveStreamByDirection(ordered, 's2', 'prev').map(s => s.id)).toEqual(['s2', 's1', 's3']);
      expect(moveStreamByDirection(ordered, 's2', 'next').map(s => s.id)).toEqual(['s1', 's3', 's2']);
      expect(moveStreamByDirection(ordered, 's1', 'prev')).toBe(ordered);
      expect(moveStreamByDirection(ordered, 's3', 'next')).toBe(ordered);
      expect(moveStreamByDirection(ordered, 'missing', 'next')).toBe(ordered);
    });

    it('swapStreamsById swaps non-adjacent streams and ignores invalid or identical IDs', () => {
      const swapped = swapStreamsById(ordered, 's1', 's3');
      expect(swapped.map(s => s.id)).toEqual(['s3', 's2', 's1']);
      expect(ordered.map(s => s.id)).toEqual(['s1', 's2', 's3']);
      expect(swapStreamsById(ordered, 's2', 's2')).toBe(ordered);
      expect(swapStreamsById(ordered, 's1', 'missing')).toBe(ordered);
    });
  });

  describe('getTheatreLayoutConfig', () => {
    it('stacks vertically on narrow widths (< 720px)', () => {
      const cfg = getTheatreLayoutConfig(9, 480);
      expect(cfg.mode).toBe('stack');
      expect(cfg.colsClass).toBe('grid-cols-1');
      expect(getTheatreLayoutConfig(4, 700).mode).toBe('stack');
    });

    it('uses 1 right column with sticky split on medium widths even for 9 streams', () => {
      const cfg = getTheatreLayoutConfig(9, 1040);
      expect(cfg.mode).toBe('split');
      expect(cfg.secCols).toBe(1);
      expect(cfg.secRows).toBe(8);
      expect(cfg.gridTemplateRows).toBe('repeat(8, minmax(175px, 1fr))');
    });

    it('uses 2 right columns (4 rows) for 9 streams on wide desktop widths', () => {
      const cfg = getTheatreLayoutConfig(9, 1520);
      expect(cfg.mode).toBe('split');
      expect(cfg.secCols).toBe(2);
      expect(cfg.secRows).toBe(4);
      expect(cfg.colsClass).toBe('grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)]');
      expect(cfg.gridTemplateRows).toBe('repeat(4, minmax(175px, 1fr))');
    });

    it('uses 1 right column for 2-4 streams even on wide desktop widths', () => {
      const cfg = getTheatreLayoutConfig(4, 1520);
      expect(cfg.mode).toBe('split');
      expect(cfg.secCols).toBe(1);
      expect(cfg.secRows).toBe(3);
    });

    it('computes custom gridTemplateColumns and collapses 2 secondary columns to 1 when remaining width < 520px', () => {
      expect(clampTheatreMainRatio(0.1)).toBe(0.35);
      expect(clampTheatreMainRatio(0.95)).toBe(0.82);

      const twoCol = getTheatreLayoutConfig(3, 1200, 0.75);
      expect(twoCol.colsClass).toBe('');
      expect(twoCol.gridTemplateColumns).toBe('minmax(0, 0.75fr) minmax(0, 0.25fr)');

      const threeCol = getTheatreLayoutConfig(6, 1500, 0.6);
      expect(threeCol.secCols).toBe(2);
      expect(threeCol.gridTemplateColumns).toBe(
        'minmax(0, 0.6fr) minmax(0, 0.2fr) minmax(0, 0.2fr)'
      );

      // When mainRatio widens so remaining width drops below 520px, collapse to 1 secondary column.
      const collapsedToOneSec = getTheatreLayoutConfig(6, 1500, 0.72);
      expect(collapsedToOneSec.secCols).toBe(1);
      expect(collapsedToOneSec.secRows).toBe(5);
      expect(collapsedToOneSec.gridTemplateColumns).toBe('minmax(0, 0.72fr) minmax(0, 0.28fr)');
    });
  });
});
