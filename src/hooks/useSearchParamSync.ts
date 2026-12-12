import { useEffect, useRef } from 'react';
import { syncSearchParam } from '../utils/mediaGalleryUtils';

/** How long the search box must stay still before `?q=` is rewritten. */
const SEARCH_PARAM_DEBOUNCE_MS = 300;

export interface DebouncedSearchSync {
  /** (Re)start the debounce window with the current search text. */
  schedule(searchQuery: string, pathname?: string): void;
  /** Cancel any pending write — call on unmount. */
  dispose(): void;
}

/**
 * Debounce machinery behind `useSearchParamSync`, kept free of React state so
 * the timer lifecycle is testable on its own (mirrors `createDiscordCopyFeedback`).
 */
export function createDebouncedSearchSync(): DebouncedSearchSync {
  let timer: number | undefined;

  return {
    schedule(searchQuery, pathname) {
      // Each keystroke restarts the window instead of stacking timers, so the
      // param is written once after typing stops.
      clearTimeout(timer);
      timer = setTimeout(() => syncSearchParam(searchQuery, pathname), SEARCH_PARAM_DEBOUNCE_MS);
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}

/**
 * Keeps a gallery's `?q=` URL param in sync with its search box, debounced:
 * rewriting the param on every keystroke churns history/state, so it is only
 * written once typing settles. A pending write is cancelled on unmount
 * (navigation away mid-typing).
 */
export function useSearchParamSync(searchQuery: string, pathname: string): void {
  const syncRef = useRef<DebouncedSearchSync | null>(null);
  if (syncRef.current === null) {
    syncRef.current = createDebouncedSearchSync();
  }

  useEffect(() => {
    syncRef.current?.schedule(searchQuery, pathname);
  }, [searchQuery, pathname]);

  useEffect(() => () => syncRef.current?.dispose(), []);
}