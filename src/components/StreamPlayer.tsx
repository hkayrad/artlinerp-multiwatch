import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCw,
  X,
  Maximize2,
  Headphones,
  Expand,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Users,
} from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { getParentDomain } from '../utils/streamUtils';

interface StreamPlayerProps {
  stream: StreamItem;
  isSingleStream?: boolean;
  slotNumber?: number;
  liveStatus?: LiveStatusInfo;
  isMuted: boolean;
  isSolo: boolean;
  onToggleMute: (id: string) => void;
  onSoloAudio: (id: string) => void;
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
  isMuted,
  isSolo,
  onToggleMute,
  onSoloAudio,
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

  const parentDomain = getParentDomain();
  const isKick = stream.platform === 'kick';

  // 1. Twitch: Official JS SDK for zero-refresh audio control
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
        muted: isMuted,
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

  // Live update Twitch mute state without reload
  useEffect(() => {
    if (stream.platform === 'twitch' && twitchPlayerRef.current) {
      try {
        twitchPlayerRef.current.setMuted(isMuted);
      } catch {
        // ignore
      }
    }
  }, [isMuted, stream.platform]);

  // 2. Kick: Query param update for mute state
  const kickEmbedUrl = useMemo(() => {
    if (stream.platform !== 'kick') return '';
    return `https://player.kick.cx/${encodeURIComponent(stream.channel)}?autoplay=true&muted=${isMuted ? 'true' : 'false'}`;
  }, [stream.platform, stream.channel, reloadKey, isMuted]);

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
            : `border rounded-xl shadow-lg ${
                isDropTarget
                  ? 'ring-2 ring-orange-400 border-orange-400/70'
                  : isFocused
                  ? 'ring-2 ring-orange-500 border-orange-500/60'
                  : isSolo
                  ? 'ring-2 ring-orange-500 border-orange-500/60'
                  : 'border-line/80 hover:border-line-soft'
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
            + live dot + platform chip + mute/solo live at the top instead.
            Absolute + z-20 keeps the bar above the embed — never swallowed by
            it; DOM-first order keeps the bar's markup ahead of the video
            region for the pin separation logic. The container is
            pointer-transparent (clicks fall through to the embed); only the
            drag grip and the audio controls re-enable pointer events, and
            content clusters left and is inset from the right badge zone
            (`pr-[150px]`, same zone the hover catcher excludes) so the
            identity cluster can never flow onto the kick.cx attribution
            badge (embed top-right) and cover it. */}
        <div
          className="absolute top-0 inset-x-0 z-20 h-8 pl-2 pr-[150px] bg-gradient-to-b from-black/70 via-black/30 to-transparent flex items-center gap-2 select-none pointer-events-none"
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
                className="hidden sm:inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded bg-raised text-[10px] font-bold text-slate-400 border border-line/80 shrink-0"
                title={`Klavye kısayolu: ${slotNumber} (Odakla) · Shift+${slotNumber} (Solo)`}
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
            <span
              title={liveStatus?.title || stream.name || stream.channel}
              className="pointer-events-auto font-semibold text-xs text-slate-100 truncate"
            >
              {stream.name || <span className="font-mono">{stream.channel}</span>}
            </span>
            {liveStatus?.isLive && typeof liveStatus.viewers === 'number' && (
              <span className="tile-meta items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-raised text-slate-300 border border-line shrink-0">
                <Users className="w-2.5 h-2.5 text-slate-400" />
                {liveStatus.viewers.toLocaleString('tr-TR')}
              </span>
            )}
            {stream.roleTag && (
              <span className="tile-meta text-[10px] px-1.5 py-0.5 rounded bg-raised text-slate-400 border border-line truncate">
                {stream.roleTag}
              </span>
            )}
          </div>

          {/* Audio controls: always-reachable, pointer-auto inside the
              transparent bar (secondary actions live in the hover overlay) */}
          <div className="flex items-center gap-1 shrink-0 pointer-events-auto">
            <button
              type="button"
              onClick={() => onSoloAudio(stream.id)}
              title={
                isSolo
                  ? 'Tek Ses Aktif (Diğerleri susturuldu)'
                  : isKick
                  ? 'Sesi Yalnızca Buraya Ver (Kick için yayın anlık yenilenebilir)'
                  : 'Sesi Yalnızca Buraya Ver (Diğerlerini sustur)'
              }
              aria-label={isSolo ? 'Tek Sesi kapat' : 'Sesi Yalnızca Buraya Ver'}
              className={`px-1.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                isSolo
                  ? 'bg-orange-500 text-slate-950 border-orange-400 font-bold'
                  : 'bg-page text-slate-300 hover:text-white hover:bg-raised border-line/80'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="tile-action-label">{isSolo ? 'Tek Ses' : 'Solo'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMute(stream.id)}
              title={
                isMuted
                  ? isKick
                    ? 'Sesi Aç (Kick kısıtlaması nedeniyle yenilenebilir; kesintisiz ses için player içi ses çubuğunu da kullanabilirsiniz)'
                    : 'Sesi Aç'
                  : isKick
                  ? 'Sesi Kapat (Kick kısıtlaması nedeniyle yenilenebilir; kesintisiz ses için player içi ses çubuğunu da kullanabilirsiniz)'
                  : 'Sesi Kapat'
              }
              className={`p-1 rounded-md border transition-colors ${
                isMuted
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
                  : 'bg-page text-slate-400 border-line/80 hover:bg-raised'
              }`}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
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
              src={kickEmbedUrl}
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
              off the embed. Invisible (not unmounted) keeps hidden buttons out
              of the tab order, and it is suppressed while any drag is active
              so reorder stays undisturbed. */}
          <div
            className={`absolute inset-x-0 top-10 z-10 flex flex-wrap items-center justify-center gap-1.5 px-2 ${
              isAnyDragging ? 'invisible' : 'invisible group-hover:visible'
            }`}
          >
            {onMove && (canMovePrev || canMoveNext) && (
              <div className="flex items-center bg-page rounded-md border border-line/80">
                <button
                  type="button"
                  disabled={!canMovePrev}
                  onClick={() => onMove(stream.id, 'prev')}
                  title="Önceki sıraya taşı"
                  aria-label="Önceki sıraya taşı"
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-30 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canMoveNext}
                  onClick={() => onMove(stream.id, 'next')}
                  title="Sonraki sıraya taşı"
                  aria-label="Sonraki sıraya taşı"
                  className="p-1 text-slate-300 hover:text-white disabled:opacity-30 transition-colors"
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
                className={`px-1.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                  isFocused
                    ? 'bg-orange-600 text-white border-orange-500'
                    : 'bg-page text-slate-300 hover:text-orange-400 hover:bg-orange-500/10 border-line/80'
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
              className="p-1 rounded-md bg-page hover:bg-raised text-slate-300 hover:text-white border border-line/80 transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleFullscreen}
              title="Tam ekran"
              aria-label="Tam ekran"
              className="p-1 rounded-md bg-page hover:bg-raised text-slate-300 hover:text-white border border-line/80 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onRemove(stream.id)}
              title="Yayını kaldır"
              aria-label="Yayını kaldır"
              className="p-1 rounded-md bg-page hover:bg-rose-600 text-slate-300 hover:text-white border border-line/80 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
