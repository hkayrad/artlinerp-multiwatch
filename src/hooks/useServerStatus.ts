import { useState, useEffect } from 'react';
import { fetchServerStatuses, ServerStatusMap } from '../services/serverStatus';

/**
 * Game server status (acik/oyuncu per village), fetched once on mount.
 * No polling by design (user decision 2026-12-09): the status refreshes
 * on reload. Returns `null` until data arrives, or on failure — surfaces
 * hide the indicator entirely rather than show a placeholder.
 */
export function useServerStatus(): ServerStatusMap | null {
  const [serverStatuses, setServerStatuses] = useState<ServerStatusMap | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerStatuses().then(result => {
      if (active) setServerStatuses(result);
    });
    return () => {
      active = false;
    };
  }, []);

  return serverStatuses;
}