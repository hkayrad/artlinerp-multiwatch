import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { StreamItem } from '../config/siteConfig';
import { fetchBatchStreamStatuses, LiveStatusInfo } from '../services/streamStatus';

const POLL_INTERVAL_MS = 90 * 1000;
const VISIBILITY_STALE_MS = 60 * 1000;

export function useLiveStatus(rosterStreams: StreamItem[], extraStreams: StreamItem[] = []) {
  const [statuses, setStatuses] = useState<Record<string, LiveStatusInfo>>({});
  const [isLoading, setIsLoading] = useState(true);
  const lastFetchAtRef = useRef<number>(0);

  const combined = useMemo(() => {
    const seen = new Set<string>();
    const list: StreamItem[] = [];
    for (const s of [...rosterStreams, ...extraStreams]) {
      const key = `${s.platform}:${s.channel.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(s);
      }
    }
    return list;
  }, [rosterStreams, extraStreams]);

  // Stable key prevents redundant re-polls when rosterStreams gets a new array
  // reference with identical channels (e.g. fetchStreamers() resolving on mount).
  const channelsKey = useMemo(
    () =>
      combined
        .map(s => `${s.platform}:${s.channel.toLowerCase()}`)
        .sort()
        .join(','),
    [combined]
  );

  const combinedRef = useRef<StreamItem[]>(combined);
  combinedRef.current = combined;

  const checkStatuses = useCallback(
    async (force = false) => {
      if (force) {
        setIsLoading(true);
      }

      try {
        const results = await fetchBatchStreamStatuses(combinedRef.current, { force });
        lastFetchAtRef.current = Date.now();
        setStatuses(results);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    checkStatuses(false);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      checkStatuses(false);
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastFetchAtRef.current >= VISIBILITY_STALE_MS) {
          checkStatuses(false);
        }
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [channelsKey, checkStatuses]);

  const refresh = useCallback(() => checkStatuses(true), [checkStatuses]);

  return {
    statuses,
    isLoading,
    refresh,
  };
}
