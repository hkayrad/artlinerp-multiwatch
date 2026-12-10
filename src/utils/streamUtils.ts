import { Platform, StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo } from '../services/streamStatus';

export interface ParseChannelOptions {
  lowercase?: boolean;
}

/**
 * URL veya kullanıcı adı girdisini platform ve kanal adına ayrıştırır.
 * Desteklenen formatlar:
 * - "elraenn" -> varsayılan platformla eşleşir
 * - "twitch.tv/elraenn", "https://www.twitch.tv/elraenn"
 * - "kick.com/elraenn", "https://kick.com/elraenn"
 */
export function parseChannelInput(
  input: string,
  defaultPlatform: Platform = 'twitch',
  options: ParseChannelOptions = {}
): { channel: string; platform: Platform } {
  const { lowercase = true } = options;
  const trimmed = input.trim().replace(/^@/, '');
  const format = (value: string) => (lowercase ? value.toLowerCase() : value);

  // Twitch URL eşleşmesi
  const twitchMatch = trimmed.match(/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([a-zA-Z0-9_-]{2,40})/i);
  if (twitchMatch) {
    return { channel: format(twitchMatch[1]), platform: 'twitch' };
  }

  // Kick URL eşleşmesi
  const kickMatch = trimmed.match(/(?:https?:\/\/)?(?:www\.)?kick\.com\/([a-zA-Z0-9_-]{2,40})/i);
  if (kickMatch) {
    return { channel: format(kickMatch[1]), platform: 'kick' };
  }

  // Sadece kullanıcı adı verilmişse
  const cleanUsername = trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    channel: format(cleanUsername),
    platform: defaultPlatform,
  };
}

/**
 * Yayın listesini URL arama parametresine dönüştürür.
 * Format: "t:streamer1,k:streamer2" veya "twitch:streamer1,kick:streamer2"
 */
export function serializeStreamsToQuery(streams: StreamItem[]): string {
  if (streams.length === 0) return '';
  return streams
    .map(s => `${s.platform === 'twitch' ? 't' : 'k'}:${s.channel}`)
    .join(',');
}

/**
 * URL arama parametresinden yayın listesini çözer.
 */
export function deserializeStreamsFromQuery(query: string): { channel: string; platform: Platform }[] {
  if (!query) return [];
  const parts = query.split(',');
  const results: { channel: string; platform: Platform }[] = [];

  for (const part of parts) {
    const [prefix, rawChannel] = part.split(':');
    if (!prefix || !rawChannel) continue;

    const channel = rawChannel.trim().toLowerCase();
    if (!channel) continue;

    const platform: Platform = (prefix === 't' || prefix === 'twitch') ? 'twitch' : 'kick';
    results.push({ channel, platform });
  }

  return results;
}

/**
 * Mevcut alan adını Twitch parent parametresi için hazırlar.
 * Twitch IP adreslerini (örn: 127.0.0.1) kabul etmez, localhost veya geçerli alan adı gerektirir.
 */
export function getParentDomain(): string {
  if (typeof window === 'undefined') return 'localhost';
  const hostname = window.location.hostname;
  if (!hostname || hostname === '127.0.0.1') return 'localhost';
  return hostname;
}

/**
 * Hydrates StreamItem objects from a serialized query string, matching known
 * config streams and preserving existing stream IDs to avoid iframe reloads.
 */
export function hydrateStreamsFromQuery(
  query: string,
  configStreams: StreamItem[],
  existingStreams: StreamItem[] = []
): StreamItem[] {
  const parsed = deserializeStreamsFromQuery(query);
  if (parsed.length === 0) return [];

  return parsed.map((item) => {
    const channelLower = item.channel.toLowerCase();

    const existing = existingStreams.find(
      s => s.channel.toLowerCase() === channelLower && s.platform === item.platform
    );
    if (existing) return existing;

    const matched = configStreams.find(
      s => s.channel.toLowerCase() === channelLower && s.platform === item.platform
    );
    if (matched) return matched;

    return {
      id: `${item.platform}-${channelLower}`,
      name: item.channel,
      channel: item.channel,
      platform: item.platform,
      village: 'diger',
    };
  });
}

/**
 * Compares two streams alphabetically by display name (Turkish locale, case-insensitive).
 */
export function compareStreamNames(a: StreamItem, b: StreamItem): number {
  return a.name.localeCompare(b.name, 'tr', { sensitivity: 'base' });
}

/**
 * Returns a new array of streams sorted alphabetically by display name.
 */
export function sortStreamsAlphabetically(streams: StreamItem[]): StreamItem[] {
  return [...streams].sort(compareStreamNames);
}

/**
 * Sorts streams so live channels appear first (highest viewer count first),
 * sorting ties and offline channels alphabetically by display name.
 */
export function sortStreamsLiveFirst(
  streams: StreamItem[],
  statuses: Record<string, LiveStatusInfo>
): StreamItem[] {
  return [...streams].sort((a, b) => {
    const aLive = Boolean(statuses[a.id]?.isLive);
    const bLive = Boolean(statuses[b.id]?.isLive);
    if (aLive !== bLive) return aLive ? -1 : 1;
    if (aLive && bLive) {
      const aViewers = statuses[a.id]?.viewers ?? 0;
      const bViewers = statuses[b.id]?.viewers ?? 0;
      if (bViewers !== aViewers) {
        return bViewers - aViewers;
      }
    }
    return compareStreamNames(a, b);
  });
}

/**
 * Filters a village's stream list according to preset mode ('live' vs 'all').
 */
export function selectVillagePresetStreams(
  streams: StreamItem[],
  statuses: Record<string, LiveStatusInfo>,
  mode: 'live' | 'all'
): StreamItem[] {
  if (mode === 'all') return streams;
  const live = streams.filter(s => statuses[s.id]?.isLive);
  return sortStreamsLiveFirst(live, statuses);
}

/**
 * Moves a stream one slot backward or forward without mutating the original array.
 */
export function moveStreamByDirection(
  streams: StreamItem[],
  id: string,
  direction: 'prev' | 'next'
): StreamItem[] {
  const idx = streams.findIndex(s => s.id === id);
  if (idx === -1) return streams;
  const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= streams.length) return streams;
  const copy = [...streams];
  [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
  return copy;
}

/**
 * Swaps two streams by ID without mutating the original array.
 */
export function swapStreamsById(
  streams: StreamItem[],
  sourceId: string,
  targetId: string
): StreamItem[] {
  if (sourceId === targetId) return streams;
  const sourceIdx = streams.findIndex(s => s.id === sourceId);
  const targetIdx = streams.findIndex(s => s.id === targetId);
  if (sourceIdx === -1 || targetIdx === -1) return streams;
  const copy = [...streams];
  [copy[sourceIdx], copy[targetIdx]] = [copy[targetIdx], copy[sourceIdx]];
  return copy;
}

export const THEATRE_MAIN_RATIO_MIN = 0.35;
export const THEATRE_MAIN_RATIO_MAX = 0.82;
export const THEATRE_STACK_WIDTH_BREAKPOINT = 720;
export const THEATRE_SECONDARY_TWO_COL_MIN_WIDTH = 520;

/** Clamps a theatre-mode main-column width ratio into [0.35, 0.82]. */
export function clampTheatreMainRatio(ratio: number): number {
  const clamped = Math.min(Math.max(ratio, THEATRE_MAIN_RATIO_MIN), THEATRE_MAIN_RATIO_MAX);
  return Math.round(clamped * 1000) / 1000;
}

export interface TheatreLayoutConfig {
  mode: 'stack' | 'split';
  secCols: 1 | 2;
  secRows: number;
  /**
   * Column tracks are a fixed variant set when using defaults, so they are
   * static Tailwind classes (spec §6.2). When the user resizes the main
   * stream (`mainRatio`), `gridTemplateColumns` overrides it inline. Row tracks
   * (`repeat(secRows, …)`) depend on the stream count — genuinely dynamic —
   * so they stay in `gridTemplateRows` for inline consumption.
   */
  colsClass: string;
  gridTemplateColumns?: string;
  gridTemplateRows?: string;
}

/**
 * Computes the responsive Theatre mode layout from stream count, measured canvas
 * width, and optional user-resized main-column ratio.
 *
 * - Below `720px` canvas width, collapses to a single vertical column (`stack`).
 * - At `>= 1320px` with `>= 5` streams, uses 2 secondary columns unless the
 *   user-resized main stream leaves less than `520px` for the secondary area,
 *   in which case the secondary area collapses back to 1 column (`secCols: 1`).
 */
export function getTheatreLayoutConfig(
  count: number,
  containerWidth: number,
  mainRatio?: number | null
): TheatreLayoutConfig {
  const secCount = Math.max(1, count - 1);

  if (containerWidth < THEATRE_STACK_WIDTH_BREAKPOINT) {
    return {
      mode: 'stack',
      secCols: 1,
      secRows: secCount,
      colsClass: 'grid-cols-1',
    };
  }

  const hasCustomRatio = typeof mainRatio === 'number' && Number.isFinite(mainRatio);
  const clampedRatio = hasCustomRatio ? clampTheatreMainRatio(mainRatio) : null;
  const remainingWidth =
    clampedRatio != null ? Math.max(0, containerWidth - 20) * (1 - clampedRatio) : containerWidth;
  const canFitTwoSecCols =
    containerWidth >= 1320 &&
    count >= 5 &&
    (clampedRatio == null || remainingWidth >= THEATRE_SECONDARY_TWO_COL_MIN_WIDTH);
  const secCols: 1 | 2 = canFitTwoSecCols ? 2 : 1;
  const secRows = Math.ceil(secCount / secCols);

  if (clampedRatio != null) {
    const secShare = Math.round(((1 - clampedRatio) / secCols) * 10000) / 10000;
    const gridTemplateColumns =
      secCols === 2
        ? `minmax(0, ${clampedRatio}fr) minmax(0, ${secShare}fr) minmax(0, ${secShare}fr)`
        : `minmax(0, ${clampedRatio}fr) minmax(0, ${secShare}fr)`;
    return {
      mode: 'split',
      secCols,
      secRows,
      colsClass: '',
      gridTemplateColumns,
      gridTemplateRows: `repeat(${secRows}, minmax(175px, 1fr))`,
    };
  }

  return {
    mode: 'split',
    secCols,
    secRows,
    colsClass:
      secCols === 2
        ? 'grid-cols-[minmax(0,2.8fr)_minmax(0,1fr)_minmax(0,1fr)]'
        : 'grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
    gridTemplateRows: `repeat(${secRows}, minmax(175px, 1fr))`,
  };
}
