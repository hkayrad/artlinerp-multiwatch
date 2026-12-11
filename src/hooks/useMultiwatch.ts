import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ALL_CONFIG_STREAMS, Platform, StreamItem, siteConfig } from '../config/siteConfig';
import { LayoutMode } from '../components/StreamGrid';
import {
  clampTheatreMainRatio,
  hydrateStreamsFromQuery,
  moveStreamByDirection,
  selectVillagePresetStreams,
  serializeStreamsToQuery,
  swapStreamsById,
} from '../utils/streamUtils';
import { ToastMessage } from '../components/Toast';
import { StreamLiveState } from '../services/streamStatus';
import {
  detectGoLiveTransitions,
  getNotificationPermission,
  isNotificationSupported,
  NotificationPermissionState,
  requestNotificationPermission,
  sendGoLiveNotification,
  streamNotificationKey,
} from '../services/notifications';
import { useLiveStatus } from './useLiveStatus';
import { parseAppRoute } from './useAppRoute';
import { copyTextToClipboard } from '../utils/mediaGalleryUtils';

export type VillagePresetMode = 'live' | 'all';

export interface CustomPresetChannel {
  platform: Platform;
  channel: string;
}

export interface CustomPreset {
  id: string;
  name: string;
  channels: CustomPresetChannel[];
  layoutMode?: LayoutMode;
}

export interface UseMultiwatchOptions {
  isActive?: boolean;
  onNotificationSelect?: () => void;
}

export function buildMultiwatchShareUrl(origin: string, streams: StreamItem[]): string {
  const queryString = serializeStreamsToQuery(streams);
  return queryString ? `${origin}/?streams=${queryString}` : `${origin}/`;
}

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
  /** User-resized chat drawer width (md+, Çoklu mode); null = responsive default. */
  chatWidth?: number | null;
  /** User-resized theatre main stream geometry; null = responsive default. */
  theatreMainRatio?: number | null;
  theatreMainHeight?: number | null;
  notificationsEnabled?: boolean;
  favoriteStreamers?: string[];
  customPresets?: CustomPreset[];
}

const UI_PREFS_STORAGE_KEY = 'artline_multiwatch_prefs';

function normalizeFavoriteKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim().toLowerCase();
    if (/^(kick|twitch):[a-z0-9_-]{2,40}$/.test(trimmed)) {
      seen.add(trimmed);
    }
  }
  return Array.from(seen);
}

function normalizeCustomPresets(raw: unknown): CustomPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomPreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 40) : '';
    if (!id || !name || !Array.isArray(obj.channels)) continue;
    const channels: CustomPresetChannel[] = [];
    for (const ch of obj.channels) {
      if (!ch || typeof ch !== 'object') continue;
      const c = ch as Record<string, unknown>;
      const platform: Platform | null = c.platform === 'twitch' ? 'twitch' : c.platform === 'kick' ? 'kick' : null;
      const channel = typeof c.channel === 'string' ? c.channel.trim().toLowerCase() : '';
      if (platform && channel) {
        channels.push({ platform, channel });
      }
    }
    if (channels.length === 0) continue;
    const layoutMode: LayoutMode | undefined =
      obj.layoutMode === 'auto' || obj.layoutMode === '2x2' || obj.layoutMode === 'theatre'
        ? obj.layoutMode
        : undefined;
    out.push({ id, name, channels, layoutMode });
  }
  return out;
}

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

export function useMultiwatch(
  rosterStreams: StreamItem[] = ALL_CONFIG_STREAMS,
  options: UseMultiwatchOptions = {}
) {
  const { isActive = true, onNotificationSelect } = options;
  const onNotificationSelectRef = useRef(onNotificationSelect);
  onNotificationSelectRef.current = onNotificationSelect;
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
  const [theatreMainRatio, setTheatreMainRatioState] = useState<number | null>(() => {
    const saved = loadUiPrefs().theatreMainRatio;
    return typeof saved === 'number' && Number.isFinite(saved)
      ? clampTheatreMainRatio(saved)
      : null;
  });
  const [theatreMainHeight, setTheatreMainHeightState] = useState<number | null>(() => {
    const saved = loadUiPrefs().theatreMainHeight;
    return typeof saved === 'number' && Number.isFinite(saved) && saved >= 200 ? saved : null;
  });
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() =>
    Boolean(loadUiPrefs().notificationsEnabled)
  );
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(
    () => getNotificationPermission()
  );
  const [favoriteStreamers, setFavoriteStreamers] = useState<string[]>(() =>
    normalizeFavoriteKeys(loadUiPrefs().favoriteStreamers)
  );
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() =>
    normalizeCustomPresets(loadUiPrefs().customPresets)
  );

  useEffect(() => {
    saveUiPrefs({
      layoutMode,
      isRosterOpen,
      isChatOpen,
      chatWidth,
      theatreMainRatio,
      theatreMainHeight,
      notificationsEnabled,
      favoriteStreamers,
      customPresets,
    });
  }, [
    layoutMode,
    isRosterOpen,
    isChatOpen,
    chatWidth,
    theatreMainRatio,
    theatreMainHeight,
    notificationsEnabled,
    favoriteStreamers,
    customPresets,
  ]);

  const setChatWidth = useCallback((value: number) => {
    setChatWidthState(value);
  }, []);

  const setTheatreMainRatio = useCallback((value: number | null) => {
    setTheatreMainRatioState(
      typeof value === 'number' && Number.isFinite(value) ? clampTheatreMainRatio(value) : null
    );
  }, []);

  const setTheatreMainHeight = useCallback((value: number | null) => {
    setTheatreMainHeightState(
      typeof value === 'number' && Number.isFinite(value) ? Math.max(200, Math.round(value)) : null
    );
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

  // Toast state — the auto-dismiss lifecycle now belongs to the single
  // <Toast> render site (§6.3, ticket #11), so every surface sharing this
  // state gets the same window. showToast just raises the toast.
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (
      message: string,
      type: 'success' | 'error' | 'info' = 'success',
      action?: ToastMessage['action']
    ) => {
      setToast({ id: Date.now().toString(), message, type, action });
    },
    []
  );

  // Browser history sync (pushState on navigation changes + popstate for Back/Forward)
  const hasInitializedHistoryRef = useRef(false);
  const isApplyingPopstateRef = useRef(false);
  const streamsRef = useRef(streams);
  streamsRef.current = streams;

  useEffect(() => {
    if (typeof window === 'undefined' || !isActive) return;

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

    if (window.location.pathname + window.location.search === nextUrl) {
      window.history.replaceState(snapshot, '', nextUrl);
      return;
    }

    window.history.pushState(snapshot, '', nextUrl);
  }, [isActive, streams, activeVillage, layoutMode, focusedStreamId]);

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
      if (parseAppRoute(window.location.pathname, window.location.search) !== 'multiwatch') {
        return;
      }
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
        showToast(
          `${villageLabel} için şu anda canlı yayın yok. Hepsini yüklemek için köy seçicideki "Çevrimdışı Dahil Tümünü Yükle" menüsünü kullanabilirsiniz.`,
          'info'
        );
      }
      return;
    }

    hasUserInteractedRef.current = true;
    setActiveVillage(village);
    setStreams(newStreams);
    if (newStreams.length > 4) {
      setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
    }

    setFocusedStreamId(newStreams[0]?.id || null);

    showToast(
      mode === 'live'
        ? `${villageLabel}: ${newStreams.length} canlı POV yüklendi`
        : `${villageLabel}: ${newStreams.length} kayıtlı POV yüklendi`
    );
  }, [rosterStreams, statuses, isStatusLoading, showToast]);

  // Add single stream (deterministic ID matching config/URL hydration)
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

    // The first stream on screen takes focus. There is no app-side audio
    // model (sound controls removed 2026-12-09): the kick.cx embed parses
    // no muted param at all and each embed owns its own volume UI.
    if (current.length === 0) {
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
    setFocusedStreamId(items[0]?.id || null);
    setActiveVillage('custom');
    showToast(`${items.length} canlı yayın ekrana yüklendi`);
  }, [showToast]);

  // Remove stream
  const removeStream = useCallback((id: string) => {
    hasUserInteractedRef.current = true;
    // Friction pass C2 (finding #4): removal was the one screen mutation
    // without a toast (add/load/clear all raise one) — and with the row's
    // stray-click removal gone, the labeled "Kaldır" pill is the only
    // removal path. Mirrors the add toast's shape; streamsRef is
    // render-synced, so the lookup is current.
    const removed = streamsRef.current.find(s => s.id === id);
    setStreams(prev => prev.filter(s => s.id !== id));
    setFocusedStreamId(prev => (prev === id ? null : prev));
    if (removed) {
      showToast(`"${removed.name}" yayından kaldırıldı`);
    }
  }, [showToast]);

  // Clear all streams (with one-click Undo in the toast)
  const clearAllStreams = useCallback(() => {
    const previousStreams = streamsRef.current;
    if (previousStreams.length === 0) return;
    const previousFocused = focusedStreamId;
    const previousVillage = activeVillage;
    hasUserInteractedRef.current = true;
    setStreams([]);
    setFocusedStreamId(null);
    setActiveVillage('custom');
    showToast('Tüm yayınlar temizlendi', 'info', {
      label: 'Geri Al',
      onClick: () => {
        setStreams(previousStreams);
        setFocusedStreamId(previousFocused);
        setActiveVillage(previousVillage);
      },
    });
  }, [activeVillage, focusedStreamId, showToast]);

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

  // Share link
  const shareLink = useCallback(() => {
    if (typeof window === 'undefined') return;
    const url = buildMultiwatchShareUrl(window.location.origin, streams);
    copyTextToClipboard(url).then((ok) => {
      if (ok) {
        showToast('URL kopyalandı!');
      } else {
        showToast('URL kopyalanamadı, lütfen adres çubuğundan kopyalayın.', 'error');
      }
    });
  }, [streams, showToast]);

  const existingStreamChannels = useMemo(() => {
    return new Set(streams.map(s => s.channel.toLowerCase()));
  }, [streams]);

  const favoriteKeys = useMemo(() => new Set(favoriteStreamers), [favoriteStreamers]);

  const toggleFavorite = useCallback((platform: Platform, channel: string) => {
    const key = `${platform}:${channel.toLowerCase()}`;
    setFavoriteStreamers(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  }, []);

  const watchFavorites = useCallback(() => {
    const favPool = rosterStreams.filter(s =>
      favoriteKeys.has(`${s.platform}:${s.channel.toLowerCase()}`)
    );
    if (favPool.length === 0) {
      showToast('Henüz favori yayıncı seçmediniz.', 'info');
      return;
    }
    const liveFavs = selectVillagePresetStreams(favPool, statuses, 'live');
    const chosen = liveFavs.length > 0 ? liveFavs : favPool;
    hasUserInteractedRef.current = true;
    setStreams(chosen);
    if (chosen.length > 4) {
      setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
    }
    setFocusedStreamId(chosen[0]?.id || null);
    setActiveVillage('custom');
    showToast(
      liveFavs.length > 0
        ? `Favoriler: ${chosen.length} canlı POV yüklendi`
        : `Favoriler: ${chosen.length} kayıtlı POV yüklendi`
    );
  }, [rosterStreams, favoriteKeys, statuses, showToast]);

  const saveCustomPreset = useCallback(
    (rawName: string) => {
      const name = rawName.trim().slice(0, 40);
      if (!name) {
        showToast('Lütfen izleme grubu için bir ad girin.', 'error');
        return false;
      }
      const current = streamsRef.current;
      if (current.length === 0) {
        showToast('Kaydetmek için önce en az bir yayın açın.', 'info');
        return false;
      }
      const channels: CustomPresetChannel[] = current.map(s => ({
        platform: s.platform,
        channel: s.channel.toLowerCase(),
      }));
      setCustomPresets(prev => {
        const existingIdx = prev.findIndex(
          p => p.name.toLowerCase() === name.toLowerCase()
        );
        const nextPreset: CustomPreset = {
          id: existingIdx >= 0 ? prev[existingIdx].id : `preset-${Date.now()}`,
          name,
          channels,
          layoutMode,
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextPreset;
          return copy;
        }
        return [nextPreset, ...prev].slice(0, 12);
      });
      showToast(`"${name}" izleme grubu kaydedildi`);
      return true;
    },
    [layoutMode, showToast]
  );

  const loadCustomPreset = useCallback(
    (presetId: string) => {
      const preset = customPresets.find(p => p.id === presetId);
      if (!preset) return;
      const query = preset.channels
        .map(c => `${c.platform === 'twitch' ? 't' : 'k'}:${c.channel}`)
        .join(',');
      const hydrated = hydrateStreamsFromQuery(query, rosterStreams, streamsRef.current);
      if (hydrated.length === 0) return;

      hasUserInteractedRef.current = true;
      setStreams(hydrated);
      const targetLayout = preset.layoutMode ?? siteConfig.defaultLayout;
      setLayoutModeState(
        targetLayout === '2x2' && hydrated.length > 4 ? 'auto' : targetLayout
      );
      setFocusedStreamId(hydrated[0]?.id || null);
      setActiveVillage('custom');
      showToast(`"${preset.name}" izleme grubu yüklendi (${hydrated.length} POV)`);
    },
    [customPresets, rosterStreams, showToast]
  );

  const deleteCustomPreset = useCallback(
    (presetId: string) => {
      const target = customPresets.find(p => p.id === presetId);
      setCustomPresets(prev => prev.filter(p => p.id !== presetId));
      if (target) {
        showToast(`"${target.name}" izleme grubu silindi`, 'info');
      }
    },
    [customPresets, showToast]
  );

  const toggleNotifications = useCallback(async () => {
    if (!isNotificationSupported()) return;
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      showToast('Yayın bildirimleri kapatıldı', 'info');
      return;
    }

    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission === 'granted') {
      setNotificationsEnabled(true);
      showToast('Yayın bildirimleri açıldı');
    } else {
      setNotificationsEnabled(false);
      showToast('Tarayıcı bildirimleri kapalı — site ayarlarından açabilirsiniz.', 'info');
    }
  }, [notificationsEnabled, showToast]);

  // Go-live notification detection (#31): fires only on confirmed offline -> live.
  const prevConfirmedStatesRef = useRef<Map<string, StreamLiveState>>(new Map());
  useEffect(() => {
    const combined = [...rosterStreams, ...customStreams];
    if (combined.length === 0) return;

    if (notificationsEnabled && getNotificationPermission() === 'granted') {
      const hits = detectGoLiveTransitions(
        prevConfirmedStatesRef.current,
        statuses,
        combined
      );
      for (const { stream, status } of hits) {
        sendGoLiveNotification(stream, status, targetStream => {
          onNotificationSelectRef.current?.();
          hasUserInteractedRef.current = true;
          const channelLower = targetStream.channel.toLowerCase();
          const current = streamsRef.current;
          const existing = current.find(
            s => s.channel.toLowerCase() === channelLower && s.platform === targetStream.platform
          );
          const targetId = existing?.id ?? targetStream.id;
          if (!existing) {
            const nextStreams = [...current, targetStream];
            streamsRef.current = nextStreams;
            setStreams(nextStreams);
            setActiveVillage('custom');
            if (nextStreams.length > 4) {
              setLayoutModeState(curr => (curr === '2x2' ? 'auto' : curr));
            }
          }
          setFocusedStreamId(targetId);
          setLayoutModeState('theatre');
        });
      }
    }

    for (const stream of combined) {
      const nextStatus = statuses[stream.id] ?? statuses[stream.channel.toLowerCase()];
      if (!nextStatus) continue;
      const nextState: StreamLiveState =
        nextStatus.state ?? (nextStatus.isLive ? 'live' : 'unknown');
      prevConfirmedStatesRef.current.set(streamNotificationKey(stream), nextState);
    }
  }, [statuses, rosterStreams, customStreams, notificationsEnabled]);

  return {
    streams,
    statuses,
    isStatusLoading,
    refreshStatuses,
    activeVillage,
    layoutMode,
    isChatOpen,
    isRosterOpen,
    focusedStreamId,
    toast,
    existingStreamChannels,
    chatWidth,
    theatreMainRatio,
    theatreMainHeight,
    notificationsEnabled,
    notificationPermission,
    favoriteKeys,
    customPresets,
    setChatWidth,
    setTheatreMainRatio,
    setTheatreMainHeight,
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
    shareLink,
    toggleFavorite,
    watchFavorites,
    saveCustomPreset,
    loadCustomPreset,
    deleteCustomPreset,
    toggleNotifications,
  };
}
