import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  RotateCw,
  X,
  Maximize2,
  Expand,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Users,
  SlidersHorizontal,
} from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { getParentDomain } from '../utils/streamUtils';

interface StreamPlayerProps {
  stream: StreamItem;
  isSingleStream?: boolean;
  slotNumber?: number;
  liveStatus?: LiveStatusInfo;
  onRemove: (id: string) => void;
  isFocused?: boolean;
  canFocus?: boolean;
  onFocus?: (id: string) => void;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
  onMove?: (id: string, direction: 'prev' | 'next') => void;
  canDrag?: boolean;
  isAnyDragging?: boolean;
  isDraggingSelf?: boolean;
  isDropTarget?: boolean;
  onDragStartTile?: (id: string) => void;
  onDragEndTile?: () => void;
  onDragOverTile?: (id: string) => void;
  onDropTile?: (targetId: string, sourceId?: string) => void;
}

function loadTwitchScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.Twitch?.Player) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://player.twitch.tv/js/embed/v1.js"]');
    if (existing) {
      if (window.Twitch?.Player) {
        resolve();
      } else {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject());
      }
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://player.twitch.tv/js/embed/v1.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject();
    document.head.appendChild(script);
  });
}

export const StreamPlayer: React.FC<StreamPlayerProps> = React.memo(({
  stream,
  isSingleStream = false,
  slotNumber,
  liveStatus,
  onRemove,
  isFocused = false,
  canFocus = false,
  onFocus,
  canMovePrev = false,
  canMoveNext = false,
  onMove,
  canDrag = false,
  isAnyDragging = false,
  isDraggingSelf = false,
  isDropTarget = false,
  onDragStartTile,
  onDragEndTile,
  onDragOverTile,
  onDropTile,
}) => {
  const [reloadKey, setReloadKey] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoWrapperRef = useRef<HTMLDivElement>(null);
  const twitchPlayerRef = useRef<TwitchPlayerInstance | null>(null);
  const kickIframeRef = useRef<HTMLIFrameElement>(null);
  const kickFocusGuardRef = useRef<number | undefined>(undefined);

  const parentDomain = getParentDomain();
  const isKick = stream.platform === 'kick';

  // 1. Twitch: Official JS SDK embed
  useEffect(() => {
    if (stream.platform !== 'twitch' || !videoWrapperRef.current) return;

    let isCancelled = false;

    loadTwitchScript().then(() => {
      if (isCancelled || !videoWrapperRef.current || !window.Twitch?.Player) return;

      if (twitchPlayerRef.current) {
        try {
          twitchPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        twitchPlayerRef.current = null;
      }

      videoWrapperRef.current.innerHTML = '';

      const player = new window.Twitch.Player(videoWrapperRef.current, {
        channel: stream.channel,
        parent: [parentDomain],
        autoplay: true,
        width: '100%',
        height: '100%',
      });

      twitchPlayerRef.current = player;
    }).catch(() => {});

    return () => {
      isCancelled = true;
      if (twitchPlayerRef.current) {
        try {
          twitchPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        twitchPlayerRef.current = null;
      }
    };
  }, [stream.platform, stream.channel, parentDomain, reloadKey]);

  // 2. Kick: plain embed URL. The kick.cx bundle parses no `muted`/`autoplay`
  // param (verified from its source bundle 2026-12-09 — only
  // reload/opentokick/pip/volume/fullscreen/quality/playpause), and it
  // starts the video muted by its own choice; the app's sound controls
  // were removed with it (each embed owns its volume UI). The trailing
  // autoplay=true is inert (unparsed) but kept — harmless, and outside
  // this removal's scope.
  const kickEmbedUrl = useMemo(() => {
    if (stream.platform !== 'kick') return '';
    return `https://player.kick.cx/${encodeURIComponent(stream.channel)}?autoplay=true`;
  }, [stream.platform, stream.channel, reloadKey]);

  // The kick.cx embed grabs focus on every load — its bundle sets
  // tabindex="0" on #player-container and calls focus() when framed, for
  // the player's own keyboard control. While the iframe holds focus, key
  // events go to the embed's document and never reach this app's window,
  // so the input-guarded shortcuts (R, C, 1-9) go dead (2026-12-09 bug
  // report: "unmute does nothing" — the M key never reached the handler;
  // the sound controls it drove were removed the same day, the guard
  // stays for the shortcuts that remain). The grab lands ~100ms after the
  // load event, so after each load a bounded poll hands focus back to the
  // app side. Clicking into the player still focuses the iframe (no load
  // event → no guard), keeping the embed's keyboard control for users who
  // deliberately enter it.
  useEffect(() => () => window.clearInterval(kickFocusGuardRef.current), []);

  const handleKickLoad = () => {
    window.clearInterval(kickFocusGuardRef.current);
    let ticks = 0;
    kickFocusGuardRef.current = window.setInterval(() => {
      const el = kickIframeRef.current;
      if (!el || ++ticks > 20) {
        window.clearInterval(kickFocusGuardRef.current);
        return;
      }
      if (document.activeElement === el) {
        el.blur();
        // The grab is one-shot per load (the embed focuses on mount), so
        // stop after handing focus back — a full-window poll could steal
        // focus from a user who clicks into the player mid-window.
        window.clearInterval(kickFocusGuardRef.current);
      }
    }, 100);
  };

  const [controlsOpen, setControlsOpen] = useState(false);
  useEffect(() => {
    if (isAnyDragging) setControlsOpen(false);
  }, [isAnyDragging]);

  const handleReload = (e: React.MouseEvent) => {
    e.stopPropagation();
    setReloadKey(prev => prev + 1);
  };

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      data-controls-open={controlsOpen ? 'true' : undefined}
      className="stream-tile group w-full h-full min-h-0 min-w-0 flex items-center justify-center"
    >
      <div
        onDragOver={(e) => {
          if (!isAnyDragging || isDraggingSelf) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          onDragOverTile?.(stream.id);
        }}
        onDrop={(e) => {
          if (!isAnyDragging || isDraggingSelf) return;
          e.preventDefault();
          const sourceId = e.dataTransfer.getData('text/plain');
          onDropTile?.(stream.id, sourceId);
        }}
        className={`relative flex flex-col w-full h-full min-h-0 bg-page overflow-hidden transition-all duration-150 ${
          isSingleStream
            ? 'border-0 rounded-none shadow-none'
            : `border rounded-xl ${
                isDropTarget
                  ? 'ring-2 ring-orange-400 border-orange-400/70'
                  : isFocused
                  ? 'ring-1 ring-orange-500/25 border-orange-500/45'
                  : 'border-line/50 hover:border-line/90'
              }`
        } ${isDraggingSelf ? 'opacity-60 scale-[0.99]' : ''}`}
      >
        {/* Hover catcher: the cross-origin embed swallows the parent :hover,
            so the pointer-transparent bar alone cannot trigger the tile's
            group-hover reveal (grill decision 2026-12-08, round 4). This
            strip sits one z-level below the bar (z-10 vs z-20, and as a
            sibling so the bar's own controls keep painting on top of it) and
            re-establishes the old full-width hover trigger on the top scrim;
            the right badge zone stays pointer-transparent so the kick.cx
            attribution link stays clickable. */}
        <div
          aria-hidden="true"
          className="pointer-events-auto absolute top-0 left-0 right-[150px] h-8 z-10"
        />
        {/* Persistent Slim Top Bar — gradient scrim (spec §3.2; grill decision
            2026-12-08): the cross-origin embeds own the tile bottom (native
            control band, undetectable and unhideable cross-origin), so identity
            + live dot + platform chip live at the top instead. No sound
            controls on the tile (2026-12-08), and none app-wide anymore
            (2026-12-09): the kick.cx embed parses no muted param and each
            embed owns its volume UI. Absolute + z-20 keeps the bar
            above the embed — never swallowed by it; DOM-first order keeps the
            bar's markup ahead of the video region for the pin separation
            logic. The container is pointer-transparent (clicks fall through
            to the embed); only the drag grip re-enables pointer events, and
            content clusters left and is inset from the right badge zone
            (`pr-[150px]`, same zone the hover catcher excludes) so the
            identity cluster can never flow onto the kick.cx attribution
            badge (embed top-right) and cover it. */}
        <div
          className="stream-tile-bar absolute top-0 inset-x-0 z-20 h-8 pl-2 pr-[150px] bg-gradient-to-b from-black/70 via-black/30 to-transparent flex items-center gap-2 select-none pointer-events-none"
        >
          {/* Left cluster: Drag Handle + Slot + Platform + Streamer + Live/Viewers + Role */}
          <div className="flex items-center gap-1.5 min-w-0">
            {canDrag && (
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', stream.id);
                  e.dataTransfer.effectAllowed = 'move';
                  onDragStartTile?.(stream.id);
                }}
                onDragEnd={() => onDragEndTile?.()}
                title="Sürükleyerek sırayı değiştir"
                className="pointer-events-auto cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
              >
                <GripVertical className="w-3 h-3 text-slate-500" />
              </div>
            )}
            {typeof slotNumber === 'number' && (
              <span
                className="hidden sm:inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded bg-black/50 font-mono tabular-nums text-[10px] font-bold text-slate-300 shrink-0"
                title={`Klavye kısayolu: ${slotNumber} (Odakla)`}
              >
                {slotNumber}
              </span>
            )}
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-wide uppercase shrink-0 ${
                isKick ? 'bg-kick text-black' : 'bg-twitch text-white'
              }`}
            >
              {stream.platform}
            </span>
            {liveStatus?.isLive && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"
                title="Canlı yayında"
              />
            )}
            {/* Friction pass B2 (finding #5): a known-offline stream gets a
                muted dot instead of the live dot's silence — offline,
                still-loading and fetch-failure used to render identically.
                The title hedges because streamStatus.ts collapses fetch
                failures into isLive:false (the precise distinction is
                deferred as #29). No liveStatus at all stays dot-less. */}
            {liveStatus && !liveStatus.isLive && (
              <>
                <span
                  className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"
                  title="Yayın kapalı veya durum bilgisi yok"
                />
                <span className="tile-meta px-1.5 py-0.5 rounded bg-black/55 text-[10px] font-medium text-slate-400 shrink-0">
                  Çevrimdışı
                </span>
              </>
            )}
            <span
              title={liveStatus?.title || stream.name || stream.channel}
              className="pointer-events-auto font-semibold text-xs text-slate-100 truncate"
            >
              {stream.name || <span className="font-mono">{stream.channel}</span>}
            </span>
            {liveStatus?.isLive && typeof liveStatus.viewers === 'number' && (
              <span
                title="İzleyici"
                className="tile-meta items-center gap-0.5 font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-slate-300 shrink-0"
              >
                <Users className="w-2.5 h-2.5 text-slate-400" />
                {liveStatus.viewers.toLocaleString('tr-TR')}
              </span>
            )}
            {stream.roleTag && (
              <span className="tile-meta tile-meta-secondary text-[10px] px-1.5 py-0.5 rounded bg-black/45 text-slate-400 truncate max-w-[140px]">
                {stream.roleTag}
              </span>
            )}
            {liveStatus?.isLive && liveStatus.title && (
              <span
                title={liveStatus.title}
                className="tile-meta tile-meta-secondary hidden xl:inline text-[11px] text-slate-400 truncate max-w-[200px]"
              >
                {liveStatus.title}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setControlsOpen(prev => !prev);
              }}
              aria-expanded={controlsOpen}
              aria-label={controlsOpen ? 'Yayın kontrollerini gizle' : 'Yayın kontrollerini göster'}
              title={controlsOpen ? 'Kontrolleri gizle' : 'Kontrolleri göster'}
              className={`pointer-events-auto [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100 p-1 rounded transition-colors shrink-0 ${
                controlsOpen
                  ? 'bg-orange-600 text-white [@media(hover:hover)]:opacity-100'
                  : 'text-slate-300 hover:text-white bg-raised/80'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
          </div>

        </div>

        {/* Full-bleed Video Embed — the scrim bar is out of flow, so this
            fills the whole tile and the video runs under the top gradient.
            The native embed control band at the video bottom stays clear. */}
        <div
          className={`relative flex-1 w-full min-h-0 bg-page overflow-hidden ${
            isAnyDragging && !isDraggingSelf ? 'pointer-events-none' : ''
          }`}
        >
          {stream.platform === 'twitch' ? (
            <div
              ref={videoWrapperRef}
              className="w-full h-full absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
            />
          ) : (
            <iframe
              key={`${stream.channel}-${reloadKey}`}
              ref={kickIframeRef}
              src={kickEmbedUrl}
              onLoad={handleKickLoad}
              title={`${stream.platform} - ${stream.channel}`}
              className="w-full h-full border-0 absolute inset-0"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              loading="eager"
            />
          )}

          {isDropTarget && (
            <div className="absolute inset-0 bg-orange-500/15 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
              <span className="px-3 py-1.5 rounded-full bg-page/90 border border-orange-400/70 text-orange-300 text-xs font-bold shadow-lg">
                Yer değiştirmek için bırakın
              </span>
            </div>
          )}

          {/* Hover overlay: secondary actions (move/focus/reload/fullscreen/remove)
              as a floating card group anchored directly below the top scrim
              bar because hover state does not survive the pointer crossing the
              raw cross-origin iframe — hugging the bar keeps the pointer path
              off the embed. The units pop in one-by-one from above and pop
              out LIFO (index.css choreography); each unit carries its own
              visibility so hidden buttons never sit in the tab order, and the
              container itself never captures the pointer at rest
              (pointer-events-none, auto only while hovered — the same
              hit-test surface the old invisible/visible toggle gave). While
              any drag is active the units snap away (tile-controls-dragging)
              so reorder stays undisturbed. High-contrast orange treatment
              (2026-12-08): with the tile's sound controls gone this overlay
              is the tile's only action surface, so every control rides the
              primary accent family — orange-600/white at rest, orange-500 on
              hover — and the focused state keeps the established active
              convention (bright accent, dark text, bold). */}
          <div
            className={`tile-controls absolute inset-x-0 top-10 z-10 flex flex-wrap items-center justify-center gap-1.5 px-2 pointer-events-none ${
              isAnyDragging
                ? 'tile-controls-dragging'
                : controlsOpen
                ? 'pointer-events-auto'
                : 'group-hover:pointer-events-auto group-focus-within:pointer-events-auto'
            }`}
          >
            {onMove && (canMovePrev || canMoveNext) && (
              <div className="tile-control flex items-center bg-orange-600 rounded-md border border-orange-500 overflow-hidden">
                <button
                  type="button"
                  disabled={!canMovePrev}
                  onClick={() => onMove(stream.id, 'prev')}
                  title="Önceki sıraya taşı"
                  aria-label="Önceki sıraya taşı"
                  className="p-1 text-white hover:bg-orange-500 disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canMoveNext}
                  onClick={() => onMove(stream.id, 'next')}
                  title="Sonraki sıraya taşı"
                  aria-label="Sonraki sıraya taşı"
                  className="p-1 text-white hover:bg-orange-500 disabled:opacity-30 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {canFocus && onFocus && (
              <button
                type="button"
                onClick={() => onFocus(stream.id)}
                title={
                  isFocused
                    ? 'Odaktan çık (Otomatik ızgaraya dön)'
                    : 'Bu yayına odaklan (Tiyatro modu - yayın kesilmez)'
                }
                aria-label={isFocused ? 'Odaktan çık' : 'Bu yayına odaklan'}
                className={`tile-control px-1.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 border ${
                  isFocused
                    ? 'bg-orange-500 text-slate-950 border-orange-400 font-bold'
                    : 'bg-orange-600 text-white border-orange-500 hover:bg-orange-500'
                }`}
              >
                {isFocused ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="tile-action-label">Odakta</span>
                  </>
                ) : (
                  <>
                    <Expand className="w-3.5 h-3.5" />
                    <span className="tile-action-label">Odak</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleReload}
              title="Yayını yenile"
              aria-label="Yayını yenile"
              className="tile-control p-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white border border-orange-500"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleFullscreen}
              title="Tam ekran"
              aria-label="Tam ekran"
              className="tile-control p-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white border border-orange-500"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onRemove(stream.id)}
              title="Yayını kaldır"
              aria-label="Yayını kaldır"
              className="tile-control p-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white border border-orange-500"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
