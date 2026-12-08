import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ALL_CONFIG_STREAMS, StreamItem, siteConfig } from '../config/siteConfig';
import { LayoutMode } from '../components/StreamGrid';
import {
  hydrateStreamsFromQuery,
  moveStreamByDirection,
  selectVillagePresetStreams,
  serializeStreamsToQuery,
  swapStreamsById,
} from '../utils/streamUtils';
import { ToastMessage } from '../components/Toast';
import { useLiveStatus } from './useLiveStatus';

export type VillagePresetMode = 'live' | 'all';

interface MultiwatchHistoryState {
  streamsQuery: string;
  activeVillage: 'konoha' | 'suna' | 'all' | 'custom';
  layoutMode: LayoutMode;
  focusedStreamId: string | null;
}

interface SavedUiPrefs {
  layoutMode?: LayoutMode;
  isRosterOpen?: boolean;
  isChatOpen?: boolean;
  /** User-resized chat drawer geometry (md+); null = responsive default. */
  chatWidth?: number | null;
  chatHeight?: number | null;
}

const UI_PREFS_STORAGE_KEY = 'artline_multiwatch_prefs';

function loadUiPrefs(): SavedUiPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedUiPrefs;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveUiPrefs(prefs: SavedUiPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors (e.g. private mode / quota)
  }
}

function getDefaultStreams(rosterStreams: StreamItem[]): StreamItem[] {
  const defaultVillage = siteConfig.defaultVillage;
  if (defaultVillage === 'konoha' || defaultVillage === 'suna') {
    return rosterStreams.filter(s => s.village === defaultVillage && s.isDefaultActive);
  }
  return rosterStreams.filter(s => s.isDefaultActive);
}

export function useMultiwatch(rosterStreams: StreamItem[] = ALL_CONFIG_STREAMS) {
  const rosterStreamsRef = useRef(rosterStreams);
  rosterStreamsRef.current = rosterStreams;

  const hasUserInteractedRef = useRef(false);

  const [streams, setStreams] = useState<StreamItem[]>(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const streamsQuery = searchParams.get('streams');
      if (streamsQuery) {
        const hydrated = hydrateStreamsFromQuery(streamsQuery, rosterStreams);
        if (hydrated.length > 0) return hydrated;
      }
    }

    return getDefaultStreams(rosterStreams);
  });

  const customStreams = useMemo(() => {
    const rosterKeys = new Set(
      rosterStreams.map(s => `${s.platform}:${s.channel.toLowerCase()}`)
    );
    return streams.filter(s => !rosterKeys.has(`${s.platform}:${s.channel.toLowerCase()}`));
  }, [streams, rosterStreams]);
  const { statuses, isLoading: isStatusLoading, refresh: refreshStatuses } = useLiveStatus(
    rosterStreams,
    customStreams
  );

  const [activeVillage, setActiveVillage] = useState<'konoha' | 'suna' | 'all' | 'custom'>(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('streams')) return 'custom';
    }
    return siteConfig.defaultVillage;
  });

  const [layoutMode, setLayoutModeState] = useState<LayoutMode>(() => {
    const saved = loadUiPrefs().layoutMode;
    const valid = saved === 'auto' || saved === '2x2' || saved === 'theatre' ? saved : siteConfig.defaultLayout;
    return valid === '2x2' && streams.length > 4 ? 'auto' : valid;
  });
  const [isChatOpen, setIsChatOpenState] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) return false;
    return Boolean(loadUiPrefs().isChatOpen);
  });
  const [isRosterOpen, setIsRosterOpenState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.innerWidth < 768) return false;
    const saved = loadUiPrefs().isRosterOpen;
    return typeof saved === 'boolean' ? saved : true;
  });
  const [focusedStreamId, setFocusedStreamId] = useState<string | null>(null);

  // Chat drawer resize geometry (2026-12-09): md+ width push + docked height,
  // persisted with the other UI prefs. null = responsive/stretch default.
  const [chatWidth, setChatWidthState] = useState<number | null>(() => {
    const saved = loadUiPrefs().chatWidth;
    return typeof saved === 'number' && Number.isFinite(saved) ? saved : null;
  });
  const [chatHeight, setChatHeightState] = useState<number | null>(() => {
    const saved = loadUiPrefs().chatHeight;
    return typeof saved === 'number' && Number.isFinite(saved) ? saved : null;
  });

  useEffect(() => {
    saveUiPrefs({ layoutMode, isRosterOpen, isChatOpen, chatWidth, chatHeight });
  }, [layoutMode, isRosterOpen, isChatOpen, chatWidth, chatHeight]);

  const setChatWidth = useCallback((value: number) => {
    setChatWidthState(value);
  }, []);

  const setChatHeight = useCallback((value: number) => {
    setChatHeightState(value);
  }, []);

  // Prevent mobile full-screen drawers from stacking over each other
  const setIsRosterOpen = useCallback((value: React.SetStateAction<boolean>) => {
    setIsRosterOpenState(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsChatOpenState(false);
      }
      return next;
    });
  }, []);

  const setIsChatOpen = useCallback((value: React.SetStateAction<boolean>) => {
    setIsChatOpenState(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      if (next && typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsRosterOpenState(false);
      }
      return next;
    });
  }, []);

  const setLayoutMode = useCallback((mode: LayoutMode) => {
    if (mode === '2x2' && streams.length > 4) {
      return;
    }
    setLayoutModeState(mode);
  }, [streams.length]);

  useEffect(() => {
    if (layoutMode === '2x2' && streams.length > 4) {
      setLayoutModeState('auto');
    }
  }, [layoutMode, streams.length]);

  // Audio state
  const [mutedStreams, setMutedStreams] = useState<Set<string>>(() => {
    const initialMuted = new Set<string>();
    streams.slice(1).forEach(s => initialMuted.add(s.id));
    return initialMuted;
  });
  const [soloStreamId, setSoloStreamId] = useState<string | null>(() => streams[0]?.id || null);

  // Toast state — the auto-dismiss lifecycle now belongs to the single
  // <Toast> render site (§6.3, ticket #11), so every surface sharing this
  // state gets the same window. showToast just raises the toast.
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now().toString(), message, type });
  }, []);

  // Browser history sync (pushState on navigation changes + popstate for Back/Forward)
  const hasInitializedHistoryRef = useRef(false);
  const isApplyingPopstateRef = useRef(false);
  const streamsRef = useRef(streams);
  streamsRef.current = streams;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const queryString = serializeStreamsToQuery(streams);
    const nextUrl = queryString
      ? `${window.location.pathname}?streams=${queryString}`
      : window.location.pathname;

    const snapshot: MultiwatchHistoryState = {
      streamsQuery: queryString,
      activeVillage,
      layoutMode,
      focusedStreamId,
    };

    if (!hasInitializedHistoryRef.current) {
      hasInitializedHistoryRef.current = true;
      window.history.replaceState(snapshot, '', nextUrl);
      return;
    }

    if (isApplyingPopstateRef.current) {
      isApplyingPopstateRef.current = false;
      return;
    }

    const prevState = window.history.state as MultiwatchHistoryState | null;
    if (
      prevState &&
      prevState.streamsQuery === snapshot.streamsQuery &&
      prevState.activeVillage === snapshot.activeVillage &&
      prevState.layoutMode === snapshot.layoutMode &&
      prevState.focusedStreamId === snapshot.focusedStreamId
    ) {
      return;
    }

    window.history.pushState(snapshot, '', nextUrl);
  }, [streams, activeVillage, layoutMode, focusedStreamId]);

  useEffect(() => {
    setStreams(prev => {
      if (prev.length === 0) {
        if (hasUserInteractedRef.current) return prev;
        if (typeof window !== 'undefined') {
          const streamsQuery = new URLSearchParams(window.location.search).get('streams');
          if (streamsQuery) return prev;
        }
        const defaults = getDefaultStreams(rosterStreams);
        return defaults.length > 0 ? defaults : prev;
      }

      let changed = false;
      const next = prev.map(active => {
        const matched = rosterStreams.find(
          r => r.channel.toLowerCase() === active.channel.toLowerCase() && r.platform === active.platform
        );
        if (!matched) return active;
        if (
          active.name === matched.name &&
          active.village === matched.village &&
          active.roleTag === matched.roleTag
        ) {
          return active;
        }
        changed = true;
        return {
          ...active,
          name: matched.name,
          village: matched.village,
          roleTag: matched.roleTag,
        };
      });
      return changed ? next : prev;
    });
  }, [rosterStreams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = (event: PopStateEvent) => {
      isApplyingPopstateRef.current = true;

      const searchParams = new URLSearchParams(window.location.search);
      const streamsQuery = searchParams.get('streams') || '';
      const state = event.state as MultiwatchHistoryState | null;

      const restoredStreams = streamsQuery
        ? hydrateStreamsFromQuery(streamsQuery, rosterStreamsRef.current, streamsRef.current)
        : state && state.streamsQuery === ''
        ? []
        : getDefaultStreams(rosterStreamsRef.current);

      const restoredLayout = state?.layoutMode ?? siteConfig.defaultLayout;
      const safeLayout =
        restoredLayout === '2x2' && restoredStreams.length > 4 ? 'auto' : restoredLayout;

      setStreams(restoredStreams);
      setActiveVillage(
        state?.activeVillage ?? (streamsQuery ? 'custom' : siteConfig.defaultVillage)
      );
      setLayoutModeState(safeLayout);
      setFocusedStreamId(state?.focusedStreamId ?? null);

      setMutedStreams(prevMuted => {
        const nextMuted = new Set<string>();
        let hasUnmuted = false;
        restoredStreams.forEach(s => {
          const wasOpen = streamsRef.current.some(curr => curr.id === s.id);
          if (wasOpen) {
            if (prevMuted.has(s.id)) {
              nextMuted.add(s.id);
            } else {
              hasUnmuted = true;
            }
          } else if (hasUnmuted) {
            nextMuted.add(s.id);
          } else {
            hasUnmuted = true;
          }
        });
        return nextMuted;
      });
      setSoloStreamId(prevSolo =>
        prevSolo && restoredStreams.some(s => s.id === prevSolo) ? prevSolo : null
      );
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Smart Village Preset selection ('live' loads only live streams; 'all' loads every registered stream)
  const selectVillage = useCallback((
    village: 'konoha' | 'suna' | 'all',
    mode: VillagePresetMode = 'live'
  ) => {
    const pool: StreamItem[] =
      village === 'konoha' || village === 'suna'
        ? rosterStreams.filter(s => s.village === village)
        : rosterStreams;

    const newStreams = selectVillagePresetStreams(pool, statuses, mode);
    const villageLabel =
      village === 'konoha'
        ? 'Konohagakure'
        : village === 'suna'
        ? 'Sunagakure'
        : 'Tüm köyler';

    if (mode === 'live' && newStreams.length === 0) {
      if (isStatusLoading) {
        showToast('Canlı yayın durumları kontrol ediliyor, lütfen bekleyin.', 'info');
      } else {
        showToast(`${villageLabel} için şu anda canlı yayın yok. Menüden "Tüm Kayıtlılar"ı açabilirsiniz.`, 'info');
      }
      return;
    }

    hasUserInteractedRef.current = true;
    setActiveVillage(village);
    setStreams(newStreams);
    if (newStreams.length > 4) {
      setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
    }

    const muted = new Set<string>();
    newStreams.slice(1).forEach(s => muted.add(s.id));
    setMutedStreams(muted);
    setSoloStreamId(newStreams[0]?.id || null);
    setFocusedStreamId(newStreams[0]?.id || null);

    showToast(
      mode === 'live'
        ? `${villageLabel}: ${newStreams.length} canlı POV yüklendi`
        : `${villageLabel}: ${newStreams.length} kayıtlı POV yüklendi`
    );
  }, [rosterStreams, statuses, isStatusLoading, showToast]);

  // Add single stream (deterministic ID matching config/URL hydration, functional mute update)
  const addStream = useCallback((item: Omit<StreamItem, 'id'>) => {
    hasUserInteractedRef.current = true;
    const channelLower = item.channel.toLowerCase();
    const current = streamsRef.current;
    const exists = current.some(
      s => s.channel.toLowerCase() === channelLower && s.platform === item.platform
    );

    if (exists) {
      showToast(`"${item.name}" zaten ekranda açık`, 'info');
      return;
    }

    const matchedConfig = rosterStreams.find(
      s => s.channel.toLowerCase() === channelLower && s.platform === item.platform
    );
    const newId = matchedConfig?.id ?? `${item.platform}-${channelLower}`;
    const newStream: StreamItem = {
      ...item,
      id: newId,
    };

    const nextStreams = [...current, newStream];
    streamsRef.current = nextStreams;
    setStreams(nextStreams);
    if (nextStreams.length > 4) {
      setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
    }

    // Mute newly added stream if there are already streams open so audio doesn't clash
    if (current.length > 0) {
      setMutedStreams(prev => {
        const next = new Set(prev);
        next.add(newId);
        return next;
      });
    } else {
      setSoloStreamId(newId);
      setFocusedStreamId(newId);
    }

    setActiveVillage('custom');
    showToast(`"${item.name}" yayına eklendi`);
  }, [rosterStreams, showToast]);

  // Load multiple streams at once (e.g. "Watch All Live")
  const addMultipleStreams = useCallback((items: StreamItem[]) => {
    if (items.length === 0) return;
    hasUserInteractedRef.current = true;
    setStreams(items);
    if (items.length > 4) {
      setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
    }
    const muted = new Set<string>();
    items.slice(1).forEach(s => muted.add(s.id));
    setMutedStreams(muted);
    setSoloStreamId(items[0]?.id || null);
    setFocusedStreamId(items[0]?.id || null);
    setActiveVillage('custom');
    showToast(`${items.length} canlı yayın ekrana yüklendi`);
  }, [showToast]);

  // Remove stream
  const removeStream = useCallback((id: string) => {
    hasUserInteractedRef.current = true;
    setStreams(prev => prev.filter(s => s.id !== id));
    setMutedStreams(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setSoloStreamId(prev => (prev === id ? null : prev));
    setFocusedStreamId(prev => (prev === id ? null : prev));
  }, []);

  // Clear all streams
  const clearAllStreams = useCallback(() => {
    hasUserInteractedRef.current = true;
    setStreams([]);
    setMutedStreams(new Set());
    setSoloStreamId(null);
    setFocusedStreamId(null);
    setActiveVillage('custom');
    showToast('Tüm yayınlar temizlendi', 'info');
  }, [showToast]);

  // Focus or unfocus stream (toggles Theatre mode when clicking an already-focused stream)
  const focusStream = useCallback((id: string, switchToTheatre = true) => {
    const currentMainId =
      focusedStreamId && streams.some(s => s.id === focusedStreamId)
        ? focusedStreamId
        : streams[0]?.id;

    if (layoutMode === 'theatre' && currentMainId === id) {
      setLayoutMode('auto');
      setFocusedStreamId(null);
      return;
    }

    setFocusedStreamId(id);
    if (switchToTheatre) {
      setLayoutMode('theatre');
    }
  }, [layoutMode, focusedStreamId, streams, setLayoutMode]);

  // Swap two stream positions without unmounting iframes (used for reordering)
  const moveStream = useCallback((id: string, direction: 'prev' | 'next') => {
    setStreams(prev => moveStreamByDirection(prev, id, direction));
  }, []);

  const swapStreams = useCallback((sourceId: string, targetId: string) => {
    setStreams(prev => swapStreamsById(prev, sourceId, targetId));
  }, []);

  // Toggle single stream mute
  const toggleMute = useCallback((id: string) => {
    setMutedStreams(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setSoloStreamId(null);
  }, []);

  // Solo audio
  const soloAudio = useCallback((id: string) => {
    if (soloStreamId === id) {
      setSoloStreamId(null);
      return;
    }

    setSoloStreamId(id);
    const nextMuted = new Set<string>();
    streams.forEach(s => {
      if (s.id !== id) {
        nextMuted.add(s.id);
      }
    });
    setMutedStreams(nextMuted);
    const target = streams.find(s => s.id === id);
    showToast(`Ses yalnızca "${target?.name || 'seçili yayın'}" kanalına verildi`);
  }, [soloStreamId, streams, showToast]);

  // Mute all
  const muteAll = useCallback(() => {
    const allIds = new Set(streams.map(s => s.id));
    setMutedStreams(allIds);
    setSoloStreamId(null);
    showToast('Tüm yayınların sesi kapatıldı');
  }, [streams, showToast]);

  // Unmute all
  const unmuteAll = useCallback(() => {
    setMutedStreams(new Set());
    setSoloStreamId(null);
    showToast('Tüm yayınların sesi açıldı');
  }, [showToast]);

  // Share link
  const shareLink = useCallback(() => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(
      () => {
        showToast('URL kopyalandı!');
      },
      () => {
        showToast('URL kopyalanamadı, lütfen adres çubuğundan kopyalayın.', 'error');
      }
    );
  }, [showToast]);

  const existingStreamChannels = useMemo(() => {
    return new Set(streams.map(s => s.channel.toLowerCase()));
  }, [streams]);

  const isAllMuted = useMemo(() => {
    return streams.length > 0 && streams.every(s => mutedStreams.has(s.id));
  }, [streams, mutedStreams]);

  return {
    streams,
    statuses,
    isStatusLoading,
    refreshStatuses,
    activeVillage,
    layoutMode,
    isChatOpen,
    isRosterOpen,
    mutedStreams,
    soloStreamId,
    focusedStreamId,
    toast,
    existingStreamChannels,
    isAllMuted,
    chatWidth,
    chatHeight,
    setChatWidth,
    setChatHeight,
    setLayoutMode,
    setIsChatOpen,
    setIsRosterOpen,
    setFocusedStreamId,
    focusStream,
    moveStream,
    swapStreams,
    setToast,
    selectVillage,
    addStream,
    addMultipleStreams,
    removeStream,
    clearAllStreams,
    toggleMute,
    soloAudio,
    muteAll,
    unmuteAll,
    shareLink,
  };
}
