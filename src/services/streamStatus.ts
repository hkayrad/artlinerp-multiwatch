import { StreamItem } from '../config/siteConfig';

export type StreamLiveState = 'live' | 'offline' | 'unknown';

export interface LiveStatusInfo {
  channel: string;
  isLive: boolean;
  state?: StreamLiveState;
  fetchedAt?: number;
  title?: string;
  viewers?: number;
  thumbnail?: string;
  category?: string;
}

export interface FetchStatusOptions {
  force?: boolean;
}

// 30s in-memory cache
const cache = new Map<string, { data: LiveStatusInfo; timestamp: number }>();
const inFlightRequests = new Map<string, Promise<LiveStatusInfo>>();
const inFlightBatchRequests = new Map<string, Promise<Record<string, LiveStatusInfo>>>();
const CACHE_DURATION_MS = 30 * 1000;
let twitchHelixConfigured: boolean | null = null;

export function clearStreamStatusCache(): void {
  cache.clear();
  inFlightRequests.clear();
  inFlightBatchRequests.clear();
  twitchHelixConfigured = null;
}

function isDecapiUptimeLive(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  if (lower.includes('offline') || lower.includes('no user') || lower.includes('error')) {
    return false;
  }
  return /\b(second|minute|hour|day)s?\b/.test(lower);
}

function parseKickChannelPayload(
  channelDisplay: string,
  json: unknown
): LiveStatusInfo {
  const payload = json && typeof json === 'object' ? (json as Record<string, unknown>) : null;
  const livestream =
    payload?.livestream && typeof payload.livestream === 'object'
      ? (payload.livestream as Record<string, unknown>)
      : null;
  const isLive = Boolean(livestream && livestream.is_live);
  const thumbObj =
    livestream?.thumbnail && typeof livestream.thumbnail === 'object'
      ? (livestream.thumbnail as Record<string, unknown>)
      : null;
  const categories = Array.isArray(livestream?.categories) ? livestream.categories : [];
  const firstCat =
    categories[0] && typeof categories[0] === 'object'
      ? (categories[0] as Record<string, unknown>)
      : null;

  return {
    channel: channelDisplay,
    isLive,
    state: isLive ? 'live' : 'offline',
    fetchedAt: Date.now(),
    title: typeof livestream?.session_title === 'string' && livestream.session_title ? livestream.session_title : undefined,
    viewers: typeof livestream?.viewer_count === 'number' ? livestream.viewer_count : undefined,
    thumbnail: typeof thumbObj?.url === 'string' && thumbObj.url ? thumbObj.url : undefined,
    category: typeof firstCat?.name === 'string' && firstCat.name ? firstCat.name : undefined,
  };
}

/**
 * Fetches live status for a single Kick or Twitch channel.
 */
export async function fetchChannelStatus(
  stream: StreamItem,
  options: FetchStatusOptions = {}
): Promise<LiveStatusInfo> {
  const channelLower = stream.channel.toLowerCase();
  const cacheKey = `${stream.platform}:${channelLower}`;
  const now = Date.now();

  if (!options.force) {
    const cached = cache.get(cacheKey);
    if (cached && now - cached.timestamp < CACHE_DURATION_MS) {
      return cached.data;
    }
    const pending = inFlightRequests.get(cacheKey);
    if (pending) {
      return pending;
    }
  }

  const defaultUnknown: LiveStatusInfo = {
    channel: stream.channel,
    isLive: false,
    state: 'unknown',
    fetchedAt: Date.now(),
  };

  const defaultOffline: LiveStatusInfo = {
    channel: stream.channel,
    isLive: false,
    state: 'offline',
    fetchedAt: Date.now(),
  };

  const run = async (): Promise<LiveStatusInfo> => {
    if (stream.platform === 'kick') {
      try {
        // kick.com sends no CORS headers and rate-limits browser polling, so the
        // fetch goes through the same-origin api/kick.php relay (same pattern as ozet).
        const response = await fetch(
          `/api/kick.php?channel=${encodeURIComponent(channelLower)}`,
          {
            headers: { Accept: 'application/json' },
          }
        );

        if (!response.ok) {
          return defaultUnknown;
        }

        const json = await response.json();
        const result = parseKickChannelPayload(stream.channel, json);
        cache.set(cacheKey, { data: result, timestamp: Date.now() });
        return result;
      } catch {
        return defaultUnknown;
      }
    }

    // Twitch live check via DecAPI uptime endpoint with short timeout
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? globalThis.setTimeout(() => controller.abort(), 4500)
      : null;

    try {
      const response = await fetch(
        `https://decapi.me/twitch/uptime/${encodeURIComponent(channelLower)}`,
        controller ? { signal: controller.signal } : undefined
      );

      if (!response.ok) {
        return defaultUnknown;
      }

      const text = await response.text();
      const lower = text.trim().toLowerCase();
      if (!lower || lower.includes('error')) {
        return defaultUnknown;
      }
      const isLive = isDecapiUptimeLive(text);

      if (!isLive) {
        cache.set(cacheKey, { data: defaultOffline, timestamp: Date.now() });
        return defaultOffline;
      }

      const result: LiveStatusInfo = {
        channel: stream.channel,
        isLive: true,
        state: 'live',
        fetchedAt: Date.now(),
        thumbnail: `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(channelLower)}-640x360.jpg`,
      };

      cache.set(cacheKey, { data: result, timestamp: Date.now() });
      return result;
    } catch {
      return defaultUnknown;
    } finally {
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
      }
    }
  };

  const promise = run().finally(() => {
    if (inFlightRequests.get(cacheKey) === promise) {
      inFlightRequests.delete(cacheKey);
    }
  });
  if (!options.force) {
    inFlightRequests.set(cacheKey, promise);
  }
  return promise;
}

// Firing every channel at once (28+ parallel requests per 45s poll, per
// tab) bursts the shared relay IP into Kick's rate limiter, which 502s
// the relay for everyone and blanks all online channels — so fan out in
// small batches instead.
const FETCH_CONCURRENCY = 6;

function assignStatusKeys(
  statusMap: Record<string, LiveStatusInfo>,
  stream: StreamItem,
  status: LiveStatusInfo
): void {
  statusMap[stream.id] = status;
  statusMap[stream.channel.toLowerCase()] = status;
}

/**
 * Fetches live statuses for multiple channels, in bounded concurrent batches.
 */
export async function fetchMultipleStreamStatuses(
  streams: StreamItem[],
  options: FetchStatusOptions = {}
): Promise<Record<string, LiveStatusInfo>> {
  const statusMap: Record<string, LiveStatusInfo> = {};

  for (let i = 0; i < streams.length; i += FETCH_CONCURRENCY) {
    const batch = streams.slice(i, i + FETCH_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async stream => {
        const status = await fetchChannelStatus(stream, options);
        return { stream, status };
      })
    );

    results.forEach(res => {
      if (res.status === 'fulfilled') {
        assignStatusKeys(statusMap, res.value.stream, res.value.status);
      }
    });
  }

  return statusMap;
}

function parseTwitchRelayEntry(channelDisplay: string, raw: unknown, fetchedAt: number): LiveStatusInfo {
  const entry = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const isLive = Boolean(entry && entry.isLive);
  if (!isLive) {
    return {
      channel: channelDisplay,
      isLive: false,
      state: 'offline',
      fetchedAt,
    };
  }
  return {
    channel: channelDisplay,
    isLive: true,
    state: 'live',
    fetchedAt,
    title: typeof entry?.title === 'string' && entry.title ? entry.title : undefined,
    viewers: typeof entry?.viewers === 'number' ? entry.viewers : undefined,
    thumbnail: typeof entry?.thumbnail === 'string' && entry.thumbnail ? entry.thumbnail : undefined,
    category: typeof entry?.category === 'string' && entry.category ? entry.category : undefined,
  };
}

/**
 * Polls Kick channels via /api/kick.php?channels=... and Twitch channels via
 * /api/twitch.php?channels=... (Helix relay with automatic DecAPI fallback).
 */
export async function fetchBatchStreamStatuses(
  streams: StreamItem[],
  options: FetchStatusOptions = {}
): Promise<Record<string, LiveStatusInfo>> {
  const statusMap: Record<string, LiveStatusInfo> = {};
  const kickMisses: StreamItem[] = [];
  const twitchMisses: StreamItem[] = [];
  const now = Date.now();

  for (const stream of streams) {
    const channelLower = stream.channel.toLowerCase();
    const cacheKey = `${stream.platform}:${channelLower}`;
    if (!options.force) {
      const cached = cache.get(cacheKey);
      if (cached && now - cached.timestamp < CACHE_DURATION_MS) {
        assignStatusKeys(statusMap, stream, cached.data);
        continue;
      }
    }
    if (stream.platform === 'twitch') {
      twitchMisses.push(stream);
    } else {
      kickMisses.push(stream);
    }
  }

  const kickTask = (async () => {
    if (kickMisses.length === 0) return;
    if (kickMisses.length === 1) {
      const only = kickMisses[0];
      assignStatusKeys(statusMap, only, await fetchChannelStatus(only, options));
      return;
    }

    const slugs = Array.from(new Set(kickMisses.map(s => s.channel.toLowerCase()))).sort();
    const batchKey = slugs.join(',');

    const runBatch = async (): Promise<Record<string, LiveStatusInfo>> => {
      try {
        const response = await fetch(
          `/api/kick.php?channels=${encodeURIComponent(batchKey)}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const json = (await response.json()) as { channels?: Record<string, unknown> };
        const channelsPayload = json?.channels;
        if (!channelsPayload || typeof channelsPayload !== 'object') {
          throw new Error('Malformed batch payload');
        }

        const out: Record<string, LiveStatusInfo> = {};
        const fetchedAt = Date.now();
        for (const stream of kickMisses) {
          const slug = stream.channel.toLowerCase();
          const rawEntry = channelsPayload[slug];
          const status = rawEntry
            ? parseKickChannelPayload(stream.channel, rawEntry)
            : { channel: stream.channel, isLive: false, state: 'unknown' as const, fetchedAt };
          if (rawEntry) {
            cache.set(`kick:${slug}`, { data: status, timestamp: fetchedAt });
          }
          assignStatusKeys(out, stream, status);
        }
        return out;
      } catch {
        return fetchMultipleStreamStatuses(kickMisses, options);
      }
    };

    let batchPromise = !options.force ? inFlightBatchRequests.get(batchKey) : undefined;
    if (!batchPromise) {
      batchPromise = runBatch().finally(() => {
        if (inFlightBatchRequests.get(batchKey) === batchPromise) {
          inFlightBatchRequests.delete(batchKey);
        }
      });
      if (!options.force) {
        inFlightBatchRequests.set(batchKey, batchPromise);
      }
    }

    Object.assign(statusMap, await batchPromise);
  })();

  const twitchTask = (async () => {
    if (twitchMisses.length === 0) return;
    if (twitchHelixConfigured === false) {
      Object.assign(statusMap, await fetchMultipleStreamStatuses(twitchMisses, options));
      return;
    }

    const logins = Array.from(new Set(twitchMisses.map(s => s.channel.toLowerCase()))).sort();
    const batchKey = `twitch:${logins.join(',')}`;

    const runTwitchBatch = async (): Promise<Record<string, LiveStatusInfo>> => {
      try {
        const response = await fetch(
          `/api/twitch.php?channels=${encodeURIComponent(logins.join(','))}`,
          { headers: { Accept: 'application/json' } }
        );
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const json = (await response.json()) as {
          configured?: boolean;
          channels?: Record<string, unknown>;
        };
        if (json?.configured === false) {
          twitchHelixConfigured = false;
          return fetchMultipleStreamStatuses(twitchMisses, options);
        }
        if (json?.configured !== true || !json.channels || typeof json.channels !== 'object') {
          throw new Error('Malformed Twitch batch payload');
        }
        twitchHelixConfigured = true;
        const out: Record<string, LiveStatusInfo> = {};
        const fetchedAt = Date.now();
        for (const stream of twitchMisses) {
          const login = stream.channel.toLowerCase();
          const status = parseTwitchRelayEntry(stream.channel, json.channels[login], fetchedAt);
          cache.set(`twitch:${login}`, { data: status, timestamp: fetchedAt });
          assignStatusKeys(out, stream, status);
        }
        return out;
      } catch {
        return fetchMultipleStreamStatuses(twitchMisses, options);
      }
    };

    let batchPromise = !options.force ? inFlightBatchRequests.get(batchKey) : undefined;
    if (!batchPromise) {
      batchPromise = runTwitchBatch().finally(() => {
        if (inFlightBatchRequests.get(batchKey) === batchPromise) {
          inFlightBatchRequests.delete(batchKey);
        }
      });
      if (!options.force) {
        inFlightBatchRequests.set(batchKey, batchPromise);
      }
    }

    Object.assign(statusMap, await batchPromise);
  })();

  await Promise.all([kickTask, twitchTask]);
  return statusMap;
}
