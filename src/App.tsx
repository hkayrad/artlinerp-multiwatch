import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ALL_CONFIG_STREAMS, StreamItem } from './config/siteConfig';
import { fetchStreamers } from './services/streamerService';
import { useMultiwatch } from './hooks/useMultiwatch';
import { useAppRoute, AppRoute } from './hooks/useAppRoute';
import { useServerStatus } from './hooks/useServerStatus';
import { NavRail } from './components/NavRail';
import { Toolbar } from './components/Toolbar';
import { RosterDrawer } from './components/RosterDrawer';
import { StreamGrid } from './components/StreamGrid';
import { ChatDrawer } from './components/ChatDrawer';
import { ChannelSuggestModal } from './components/ChannelSuggestModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import {
  EbediGeninModal,
  dismissEbediGeninPopup,
  readEbediGeninPrefs,
  shouldAutoOpenEbediGenin,
} from './components/EbediGeninModal';
import { Toast } from './components/Toast';
import { AdminUploadNotificationCenter } from './components/AdminUploadNotificationCenter';
import { useAdminNotifications } from './hooks/useAdminNotifications';
import { getAdminSession } from './services/fanartService';
import type { AdminSession } from './types/fanart';
import { YouTubeBadge } from './components/YouTubeBadge';
import { isEditableEventTarget } from './utils/dialogFocus';

const StandaloneImagePage = lazy(() =>
  import('./components/MedyaPage').then((m) => ({ default: m.StandaloneImagePage }))
);
const StandaloneVideoPage = lazy(() =>
  import('./components/MedyaPage').then((m) => ({ default: m.StandaloneVideoPage }))
);
const StandaloneClipPage = lazy(() =>
  import('./components/MedyaPage').then((m) => ({ default: m.StandaloneClipPage }))
);
const StandaloneCardPage = lazy(() =>
  import('./components/CardPage').then((m) => ({ default: m.StandaloneCardPage }))
);
const CreditsPage = lazy(() =>
  import('./components/CreditsPage').then((m) => ({ default: m.CreditsPage }))
);
const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);

const RouteFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-400">
    Sayfa yükleniyor...
  </div>
);

class RouteErrorBoundary extends React.Component<
  { routeKey: string; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { routeKey: string }) {
    if (prevProps.routeKey !== this.props.routeKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-semibold text-rose-300">
            Sayfa yüklenirken bir hata oluştu.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-9 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
          >
            Sayfayı Yenile
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Rail-control fly-out window (2026-12-09): the stagger choreography runs
 *  240ms of steps + a 50ms duration = 290ms; the 10ms buffer keeps the
 *  unmount from clipping the last unit — the whole window totals the
 *  user's 300ms (index.css rail-control stagger). */
const RAIL_CONTROL_FLY_OUT_MS = 300;

export function shouldShowLegalFooter(route: AppRoute, streamCount: number): boolean {
  return route !== 'multiwatch' || streamCount === 0;
}

export const App: React.FC = () => {
  const { route, navigate } = useAppRoute();
  const [rosterStreams, setRosterStreams] = useState<StreamItem[]>(ALL_CONFIG_STREAMS);
  const [isSuggestModalOpen, setIsSuggestModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isEbediGeninOpen, setIsEbediGeninOpen] = useState(false);
  const [ebediGeninNeverShowAgain, setEbediGeninNeverShowAgain] = useState(false);
  const hasCheckedEntryPopupRef = useRef(false);

  useEffect(() => {
    if (hasCheckedEntryPopupRef.current) return;
    hasCheckedEntryPopupRef.current = true;
    const prefs = readEbediGeninPrefs();
    setEbediGeninNeverShowAgain(Boolean(prefs.neverShowAgain));
    if (shouldAutoOpenEbediGenin(route, prefs)) {
      setIsEbediGeninOpen(true);
    }
  }, [route]);

  const handleCloseEbediGenin = useCallback((neverShowAgain: boolean) => {
    setEbediGeninNeverShowAgain(neverShowAgain);
    dismissEbediGeninPopup(neverShowAgain);
    setIsEbediGeninOpen(false);
  }, []);

  // Rail-control lifecycle (2026-12-09): leaving multiwatch keeps the
  // workspace controls mounted through their LIFO fly-out, then drops them —
  // the rail collapses only after the controls have flown. Returning
  // mid-window cancels the drop; the entrance replays on the class swap.
  const isMultiwatch = route === 'multiwatch';
  const [railControlsState, setRailControlsState] = useState<'enter' | 'exit' | 'off'>(
    () => (isMultiwatch ? 'enter' : 'off')
  );
  useEffect(() => {
    if (isMultiwatch) {
      setRailControlsState('enter');
      return;
    }
    setRailControlsState(prev => (prev === 'off' ? 'off' : 'exit'));
    const timer = setTimeout(() => setRailControlsState('off'), RAIL_CONTROL_FLY_OUT_MS);
    return () => clearTimeout(timer);
  }, [isMultiwatch]);

  useEffect(() => {
    let active = true;
    fetchStreamers().then(res => {
      if (active) {
        setRosterStreams(res.streams);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const {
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
  } = useMultiwatch(rosterStreams, {
    isActive: isMultiwatch,
    onNotificationSelect: () => navigate('multiwatch'),
  });

  // Stable close for the Toast lifecycle: the auto-dismiss effect keys on
  // onClose identity, so App re-renders (status polling, drawer toggles)
  // must not re-arm the window. setToast is a stable state setter.
  const closeToast = useCallback(() => setToast(null), [setToast]);

  // Admin session lives here so upload notifications work on every route.
  // AdminPage reports login/logout through onSessionChange.
  const [adminSession, setAdminSession] = useState<AdminSession>({
    authenticated: false,
    configured: true,
  });
  const [adminRefreshKey, setAdminRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((session) => {
        if (active) setAdminSession(session);
      })
      .catch(() => {
        // no session / API unavailable: stay a regular visitor
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAdminSessionExpired = useCallback(() => {
    setAdminSession((prev) => ({ ...prev, authenticated: false }));
    setToast({
      id: `admin-expired-${Date.now()}`,
      type: 'info',
      message: 'Yönetici oturumu sona erdi.',
    });
  }, [setToast]);
  const handleModerationApplied = useCallback(() => setAdminRefreshKey((k) => k + 1), []);

  const adminNotifications = useAdminNotifications({
    adminSession,
    notificationsEnabled,
    onSessionExpired: handleAdminSessionExpired,
    onModerationApplied: handleModerationApplied,
    onToast: setToast,
  });
  const { refreshNow: refreshAdminNotifications, setIsInboxOpen } = adminNotifications;

  useEffect(() => {
    if (route !== 'multiwatch') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (isEditableEventTarget(e.target)) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        setIsRosterOpen(prev => !prev);
        return;
      }
      if (key === 'c') {
        e.preventDefault();
        setIsChatOpen(prev => !prev);
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsModalOpen(prev => !prev);
        return;
      }

      const digitMatch = /^Digit([1-9])$/.exec(e.code);
      if (digitMatch) {
        const index = Number(digitMatch[1]) - 1;
        const targetStream = streams[index];
        if (!targetStream) return;
        e.preventDefault();
        focusStream(targetStream.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    route,
    streams,
    setIsRosterOpen,
    setIsChatOpen,
    focusStream,
    setToast,
  ]);

  // Game-server status for the rail chips — fetch-once on mount, null until
  // data arrives (see useServerStatus).
  const serverStatuses = useServerStatus();

  return (
    <div className="flex flex-col md:flex-row h-[100dvh] w-screen overflow-hidden bg-page text-slate-100">
      {/* Nav rail — global navigation on every route (desktop rail, mobile
          top bar); replaces the old top bar's nav duties. */}
      <NavRail
        activeRoute={route}
        onNavigateRoute={navigate}
        onToggleRoster={() => setIsRosterOpen(prev => !prev)}
        onOpenSuggestChannel={() => setIsSuggestModalOpen(true)}
        notificationsEnabled={notificationsEnabled}
        notificationPermission={notificationPermission}
        onToggleNotifications={toggleNotifications}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
        onOpenEbediGenin={() => setIsEbediGeninOpen(true)}
        isAdminAuthenticated={adminSession.authenticated}
        adminPendingCount={adminNotifications.pendingItems.length}
        onToggleAdminInbox={() => setIsInboxOpen((open) => !open)}
        serverStatuses={serverStatuses}
      >
        {/* Multiwatch workspace controls ride in the rail (2026-12-08:
            merged with the main sidebar). They stay mounted through the
            fly-out window after leaving multiwatch (railControlsState —
            index.css rail-control stagger); other routes pass nothing once
            the window closes. */}
        {railControlsState !== 'off' && (
          <Toolbar
            exiting={railControlsState === 'exit'}
            activeVillage={activeVillage}
            streams={streams}
            allConfigStreams={rosterStreams}
            statuses={statuses}
            layoutMode={layoutMode}
            isChatOpen={isChatOpen}
            isRosterOpen={isRosterOpen}
            onSelectVillage={selectVillage}
            onChangeLayout={setLayoutMode}
            onToggleChat={() => setIsChatOpen(prev => !prev)}
            onToggleRoster={() => setIsRosterOpen(prev => !prev)}
            onShareLink={shareLink}
            onClearAll={clearAllStreams}
            customPresets={customPresets}
            onSaveCustomPreset={saveCustomPreset}
            onLoadCustomPreset={loadCustomPreset}
            onDeleteCustomPreset={deleteCustomPreset}
          />
        )}
      </NavRail>

      {/* Page area — always mounted so the multiwatch workspace below never
          unmounts on any route (b66bbd1 precedent); each route's content
          enters with page-in (tailwind.config.js). */}
      <div className="relative flex-1 min-h-0 min-w-0 flex flex-col">
        {/* Multiwatch workspace — never unmounted (b66bbd1 precedent):
            while another route is active it leaves the flow (absolute
            inset-0 — identical geometry, so no iframe reflow), goes
            pointer-inert, and fades out over 200ms on the fade-in family
            curve — visibility rides the same transition (discrete, so it
            holds through the fade) and only flips at the end — so the
            outgoing page exits with the fade instead of blinking out and
            the stream iframes and their audio survive the trip; the
            return is instant. The page-in enter animation plays on route
            enter (tailwind.config.js); the exit fade replaced the instant
            vanish on 2026-12-09 (user caught the hard cut). */}
        <div
          className={
            route === 'multiwatch'
              ? 'flex-1 min-h-0 flex overflow-hidden relative animate-page-in'
              : 'absolute inset-0 flex overflow-hidden pointer-events-none opacity-0 invisible transition-[opacity,visibility] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
          }
        >
          <RosterDrawer
            isOpen={isRosterOpen}
            onClose={() => setIsRosterOpen(false)}
            rosterStreams={rosterStreams}
            activeStreams={streams}
            statuses={statuses}
            isStatusLoading={isStatusLoading}
            focusedStreamId={focusedStreamId}
            onRefreshStatuses={refreshStatuses}
            onAddStream={addStream}
            onRemoveStream={removeStream}
            onAddMultipleStreams={addMultipleStreams}
            onSelectVillage={selectVillage}
            onClearAll={clearAllStreams}
            onFocusStream={focusStream}
            favoriteKeys={favoriteKeys}
            onToggleFavorite={toggleFavorite}
            onWatchFavorites={watchFavorites}
          />

          <main className="flex-1 min-h-0 flex flex-col min-w-0 overflow-hidden bg-page">
            <StreamGrid
              streams={streams}
              rosterStreams={rosterStreams}
              statuses={statuses}
              isStatusLoading={isStatusLoading}
              layoutMode={layoutMode}
              focusedStreamId={focusedStreamId}
              onRemoveStream={removeStream}
              onFocusStream={focusStream}
              onMoveStream={moveStream}
              onSwapStreams={swapStreams}
              onOpenRoster={() => setIsRosterOpen(true)}
              onLoadVillage={selectVillage}
              onAddStream={addStream}
              onAddMultipleStreams={addMultipleStreams}
              onOpenSuggestChannel={() => setIsSuggestModalOpen(true)}
              favoriteKeys={favoriteKeys}
              theatreMainRatio={theatreMainRatio}
              theatreMainHeight={theatreMainHeight}
              onTheatreMainRatioChange={setTheatreMainRatio}
              onTheatreMainHeightChange={setTheatreMainHeight}
              onOpenCommunityMedia={(targetRoute, itemId) =>
                navigate(targetRoute, `?id=${encodeURIComponent(itemId)}`)
              }
            />
          </main>

          <ChatDrawer
            isOpen={isChatOpen}
            streams={streams}
            onClose={() => setIsChatOpen(false)}
            chatWidth={chatWidth}
            onChatWidthChange={setChatWidth}
          />
        </div>

        {route === 'eserler' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneImagePage source="fanart" onNotify={setToast} onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'ekran-goruntuleri' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneImagePage
                  source="screenshots"
                  onNotify={setToast}
                  onNavigateRoute={navigate}
                />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'ai-gorseller' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneImagePage source="ai" onNotify={setToast} onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'videolar' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneVideoPage onNotify={setToast} onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'klipler' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneClipPage onNotify={setToast} onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'kartlar' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <StandaloneCardPage onNotify={setToast} onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'credits' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <CreditsPage onNavigateRoute={navigate} />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {route === 'admin' && (
          <div className="flex-1 min-h-0 min-w-0 flex flex-col animate-page-in">
            <RouteErrorBoundary routeKey={route}>
              <Suspense fallback={<RouteFallback />}>
                <AdminPage
                  rosterStreams={rosterStreams}
                  onStreamersChange={setRosterStreams}
                  onNavigate={navigate}
                  onNotify={setToast}
                  onSessionChange={setAdminSession}
                  externalRefreshKey={adminRefreshKey}
                  onPendingMutated={refreshAdminNotifications}
                />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        )}

        {shouldShowLegalFooter(route, streams.length) && (
          <footer
            aria-label="Yasal bağlantılar ve YouTube bildirimi"
            className="shrink-0 border-t border-line/40 bg-page/95 px-4 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-400"
          >
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="font-medium text-slate-400">
                Community website for Artline RP built by <a href="https://www.youtube.com/watch?v=GzLllwXpNgY" target="_blank" rel="noopener noreferrer" className="hover:text-slate-200 hover:underline underline-offset-2 transition-colors">
                    FalconHK
                  </a> with ❤️
              </span>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-200 hover:underline underline-offset-2 transition-colors"
              >
                Gizlilik Politikası (Privacy Policy)
              </a>
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-200 hover:underline underline-offset-2 transition-colors"
              >
                Kullanım Şartları (Terms of Service)
              </a>
              <a
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-200 hover:underline underline-offset-2 transition-colors"
              >
                YouTube Terms of Service
              </a>
              <a
                href="/credits"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('credits');
                }}
                className="hover:text-slate-200 hover:underline underline-offset-2 transition-colors"
              >
                Katkıda Bulunanlar
              </a>
            </div>
            <YouTubeBadge
              href="https://www.youtube.com"
              label="YouTube"
              title="YouTube"
              compact
            />
          </footer>
        )}
      </div>

      {/* Channel suggest — reachable from the rail overflow on every route */}
      <ChannelSuggestModal
        isOpen={isSuggestModalOpen}
        onClose={() => setIsSuggestModalOpen(false)}
        onSubmitted={(suggestion) => {
          setIsSuggestModalOpen(false);
          setToast({
            id: `suggest-${Date.now()}`,
            type: 'success',
            message: `"${suggestion.name}" (@${suggestion.channel}) öneriniz alındı! Yönetici onayından sonra kadroya eklenecektir.`,
          });
        }}
      />

      {/* Keyboard shortcuts cheatsheet */}
      <ShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      {/* Entry tribute popup */}
      <EbediGeninModal
        isOpen={isEbediGeninOpen}
        initialNeverShowAgain={ebediGeninNeverShowAgain}
        onClose={handleCloseEbediGenin}
      />

      {/* Notifications */}
      <AdminUploadNotificationCenter
        floatingToasts={adminNotifications.floatingToasts}
        pendingItems={adminNotifications.pendingItems}
        busyKeys={adminNotifications.busyKeys}
        isInboxOpen={adminNotifications.isInboxOpen}
        onOpenInbox={() => setIsInboxOpen(true)}
        onCloseInbox={() => setIsInboxOpen(false)}
        onDismiss={adminNotifications.dismissToast}
        onAccept={adminNotifications.acceptItem}
        onReject={adminNotifications.rejectItem}
        onEdit={() => navigate('admin')}
      />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
};

export default App;
