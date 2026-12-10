import React, { useEffect, useRef, useState } from 'react';
import { Platform, StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { clampTheatreMainRatio, getTheatreLayoutConfig, parseChannelInput } from '../utils/streamUtils';
import { StreamPlayer } from './StreamPlayer';
import { EmptyStateShowcase } from './EmptyStateShowcase';

export type LayoutMode = 'auto' | '2x2' | 'theatre';

const THEATRE_MAIN_HEIGHT_MIN = 220;

function clampTheatreMainHeight(height: number, maxHeight: number): number {
  const ceil = Math.max(THEATRE_MAIN_HEIGHT_MIN, Math.round(maxHeight));
  return Math.min(Math.max(Math.round(height), THEATRE_MAIN_HEIGHT_MIN), ceil);
}

interface StreamGridProps {
  streams: StreamItem[];
  rosterStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  isStatusLoading: boolean;
  layoutMode: LayoutMode;
  focusedStreamId: string | null;
  onRemoveStream: (id: string) => void;
  onFocusStream: (id: string, switchToTheatre?: boolean) => void;
  onMoveStream: (id: string, direction: 'prev' | 'next') => void;
  onSwapStreams?: (sourceId: string, targetId: string) => void;
  onOpenRoster: () => void;
  onLoadVillage: (villageId: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onAddStream: (stream: Omit<StreamItem, 'id'>) => void;
  onAddMultipleStreams: (streams: StreamItem[]) => void;
  onOpenSuggestChannel: () => void;
  favoriteKeys?: Set<string>;
  theatreMainRatio?: number | null;
  theatreMainHeight?: number | null;
  onTheatreMainRatioChange?: (ratio: number | null) => void;
  onTheatreMainHeightChange?: (height: number | null) => void;
  onOpenFeaturedMedia?: (route: AppRoute, id: string) => void;
}

export const StreamGrid: React.FC<StreamGridProps> = ({
  streams,
  rosterStreams,
  statuses,
  isStatusLoading,
  layoutMode,
  focusedStreamId,
  onRemoveStream,
  onFocusStream,
  onMoveStream,
  onSwapStreams,
  onOpenRoster,
  onLoadVillage,
  onAddStream,
  onAddMultipleStreams,
  onOpenSuggestChannel,
  favoriteKeys,
  theatreMainRatio = null,
  theatreMainHeight = null,
  onTheatreMainRatioChange,
  onTheatreMainHeightChange,
  onOpenFeaturedMedia,
}) => {
  const [draggingStreamId, setDraggingStreamId] = useState<string | null>(null);
  const [dragOverStreamId, setDragOverStreamId] = useState<string | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [quickPlatform, setQuickPlatform] = useState<Platform>('kick');
  const [localTheatreRatio, setLocalTheatreRatio] = useState<number | null>(null);
  const [localTheatreHeight, setLocalTheatreHeight] = useState<number | null>(null);
  const activeTheatreRatio = onTheatreMainRatioChange ? theatreMainRatio : localTheatreRatio;
  const updateTheatreRatio = onTheatreMainRatioChange ?? setLocalTheatreRatio;
  const activeTheatreHeight = onTheatreMainHeightChange ? theatreMainHeight : localTheatreHeight;
  const updateTheatreHeight = onTheatreMainHeightChange ?? setLocalTheatreHeight;

  const gridWrapperRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const theatreResizeRef = useRef<{
    axis: 'width' | 'height';
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    trackWidth: number;
    maxHeight: number;
  } | null>(null);

  useEffect(() => () => document.body.classList.remove('chat-resize-drag'), []);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight - 48 : 800,
  }));
  // Layout config derives from the SETTLED width, not the live measured one.
  // During the 300ms drawer width collapse (2026-12-09) the canvas width
  // sweeps across the theatre thresholds (680/1320) mid-motion, and the
  // column config flipped in a single frame — tiles rearranged while the
  // drawer glided. The 120ms settle gate freezes the config during motion
  // and applies it once at rest. SSR is unaffected (effects do not run
  // there, so the initial config still comes from the stubbed canvas).
  const [settledSize, setSettledSize] = useState(containerSize);
  useEffect(() => {
    const t = setTimeout(() => setSettledSize(containerSize), 120);
    return () => clearTimeout(t);
  }, [containerSize]);

  const hasStreams = streams.length > 0;
  useEffect(() => {
    const el = gridWrapperRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize(prev =>
          prev.width === rect.width && prev.height === rect.height
            ? prev
            : { width: rect.width, height: rect.height }
        );
      }
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasStreams]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseChannelInput(quickInput, quickPlatform);
    if (!parsed.channel) return;
    onAddStream({
      name: parsed.channel,
      channel: parsed.channel,
      platform: parsed.platform,
      village: 'diger',
      roleTag: 'Özel Kanal',
    });
    setQuickInput('');
  };

  // Empty State: Live Showcase & Smart Presets
  if (streams.length === 0) {
    return (
      <EmptyStateShowcase
        rosterStreams={rosterStreams}
        statuses={statuses}
        isStatusLoading={isStatusLoading}
        onAddStream={onAddStream}
        onAddMultipleStreams={onAddMultipleStreams}
        onLoadVillage={onLoadVillage}
        onOpenSuggestChannel={onOpenSuggestChannel}
        onOpenRoster={onOpenRoster}
        quickInput={quickInput}
        onQuickInputChange={setQuickInput}
        quickPlatform={quickPlatform}
        onToggleQuickPlatform={() => setQuickPlatform(prev => (prev === 'kick' ? 'twitch' : 'kick'))}
        onQuickAdd={handleQuickAdd}
        favoriteKeys={favoriteKeys}
        onOpenFeaturedMedia={onOpenFeaturedMedia}
      />
    );
  }

  const count = streams.length;
  const isSingleStream = count === 1;

  const effectiveMainId =
    focusedStreamId && streams.some(s => s.id === focusedStreamId)
      ? focusedStreamId
      : streams[0]?.id;

  const isTheatreMulti = layoutMode === 'theatre' && count > 1;
  const theatreConfig = isTheatreMulti
    ? getTheatreLayoutConfig(count, settledSize.width, activeTheatreRatio)
    : null;
  const colsClass = theatreConfig?.colsClass ?? '';
  const isSplitTheatre = theatreConfig?.mode === 'split';
  const defaultSplitHeightPx =
    settledSize.height > 200 ? Math.floor(settledSize.height) - 17 : null;
  const maxTheatreHeightPx = isSplitTheatre
    ? Math.max(THEATRE_MAIN_HEIGHT_MIN, defaultSplitHeightPx ?? 783)
    : Math.max(THEATRE_MAIN_HEIGHT_MIN, Math.floor(settledSize.height * 0.85));
  const stickyMainHeight =
    activeTheatreHeight != null
      ? `${clampTheatreMainHeight(activeTheatreHeight, maxTheatreHeightPx)}px`
      : defaultSplitHeightPx != null
      ? `${defaultSplitHeightPx}px`
      : 'calc(100dvh - 64px)';

  const handleStartTheatreResize =
    (axis: 'width' | 'height') => (e: React.PointerEvent<HTMLDivElement>) => {
      const mainTile = e.currentTarget.parentElement;
      const gridEl = gridContainerRef.current;
      if (!mainTile || !gridEl) return;
      e.preventDefault();
      e.stopPropagation();
      const mainRect = mainTile.getBoundingClientRect();
      const gridRect = gridEl.getBoundingClientRect();
      const secCols = theatreConfig?.secCols ?? 1;
      // Subtract grid padding (20px) + column gaps (10px * secCols) so width ratio maps 1:1 to fr tracks.
      const trackWidth = Math.max(300, gridRect.width - 20 - secCols * 10);
      theatreResizeRef.current = {
        axis,
        startX: e.clientX,
        startY: e.clientY,
        startWidth: mainRect.width,
        startHeight: mainRect.height,
        trackWidth,
        maxHeight: maxTheatreHeightPx,
      };
      document.body.classList.add('chat-resize-drag');
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Capture is best-effort; body class already prevents iframe pointer capture.
      }
    };

  const handleTheatreResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = theatreResizeRef.current;
    if (!origin) return;
    if (origin.axis === 'width') {
      const nextWidth = origin.startWidth + (e.clientX - origin.startX);
      updateTheatreRatio(clampTheatreMainRatio(nextWidth / origin.trackWidth));
    } else {
      const nextHeight = origin.startHeight + (e.clientY - origin.startY);
      updateTheatreHeight(clampTheatreMainHeight(nextHeight, origin.maxHeight));
    }
  };

  const handleTheatreResizeEnd = () => {
    theatreResizeRef.current = null;
    document.body.classList.remove('chat-resize-drag');
  };

  const handleTheatreResizeKey =
    (axis: 'width' | 'height') => (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (axis === 'width') {
        const step = e.key === 'ArrowRight' ? 0.03 : e.key === 'ArrowLeft' ? -0.03 : 0;
        if (step === 0) return;
        e.preventDefault();
        const defaultRatio = theatreConfig?.secCols === 2 ? 2.8 / 4.8 : 2 / 3;
        updateTheatreRatio(clampTheatreMainRatio((activeTheatreRatio ?? defaultRatio) + step));
      } else {
        const step = e.key === 'ArrowDown' ? 24 : e.key === 'ArrowUp' ? -24 : 0;
        if (step === 0) return;
        e.preventDefault();
        const baseHeight = activeTheatreHeight ?? maxTheatreHeightPx;
        updateTheatreHeight(clampTheatreMainHeight(baseHeight + step, maxTheatreHeightPx));
      }
    };

  let containerGridClass = '';
  const isScrollableGrid = layoutMode === 'auto' && count > 6;

  if (layoutMode === '2x2') {
    if (count === 1) {
      containerGridClass = 'grid-cols-1 grid-rows-1';
    } else if (count === 2) {
      containerGridClass = 'grid-cols-1 sm:grid-cols-2 grid-rows-2 sm:grid-rows-1';
    } else {
      containerGridClass = 'grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2';
    }
  } else if (!isTheatreMulti) {
    if (count === 1) {
      containerGridClass = 'grid-cols-1 grid-rows-1';
    } else if (count === 2) {
      containerGridClass = 'grid-cols-1 lg:grid-cols-2 grid-rows-2 lg:grid-rows-1';
    } else if (count === 3) {
      containerGridClass = 'grid-cols-1 md:grid-cols-3 grid-rows-3 md:grid-rows-1';
    } else if (count === 4) {
      containerGridClass = 'grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2';
    } else if (count <= 6) {
      containerGridClass = 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 grid-rows-6 sm:grid-rows-3 md:grid-rows-2';
    } else {
      containerGridClass = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 auto-rows-[minmax(200px,1fr)]';
    }
  }

  const gridStyle: React.CSSProperties | undefined =
    theatreConfig?.gridTemplateColumns || theatreConfig?.gridTemplateRows
      ? {
          ...(theatreConfig.gridTemplateColumns
            ? { gridTemplateColumns: theatreConfig.gridTemplateColumns }
            : {}),
          ...(theatreConfig.gridTemplateRows
            ? { gridTemplateRows: theatreConfig.gridTemplateRows }
            : {}),
        }
      : undefined;

  return (
    <div ref={gridWrapperRef} className="flex-1 h-full w-full min-h-0 min-w-0 overflow-hidden">
      <div
        ref={gridContainerRef}
        style={gridStyle}
        className={`h-full w-full min-h-0 min-w-0 grid ${
          isSingleStream ? 'gap-0 p-0' : 'gap-2.5 p-2.5'
        } ${
          isTheatreMulti
            ? `${colsClass} overflow-y-auto overflow-x-hidden${
                isSplitTheatre ? '' : ' auto-rows-[minmax(190px,1fr)]'
              }`
            : `${containerGridClass} ${
                isScrollableGrid ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden'
              }`
        }`}
      >
        {streams.map((stream, index) => {
          const isMain = layoutMode === 'theatre' && stream.id === effectiveMainId;

          let itemClass = 'w-full min-h-0 min-w-0 flex items-center justify-center';
          let itemStyle: React.CSSProperties | undefined;

          if (isSingleStream) {
            itemClass += ' h-full col-span-1 row-span-1 order-none';
          } else if (isTheatreMulti && theatreConfig) {
            if (isSplitTheatre) {
              if (isMain) {
                itemClass += ' order-first col-start-1 sticky top-0 self-start';
                itemStyle = {
                  gridRow: `1 / span ${theatreConfig.secRows}`,
                  height: stickyMainHeight,
                };
              } else {
                itemClass += ' h-full order-none';
              }
            } else {
              itemClass += isMain
                ? ' relative min-h-[240px] order-first'
                : ' h-full min-h-[185px] order-none';
              if (isMain) {
                itemStyle =
                  activeTheatreHeight != null
                    ? { height: `${clampTheatreMainHeight(activeTheatreHeight, maxTheatreHeightPx)}px` }
                    : undefined;
                if (activeTheatreHeight == null) {
                  itemClass += ' h-full';
                }
              }
            }
          } else {
            itemClass += ' h-full col-span-1 row-span-1 order-none';
          }

          return (
            <div key={stream.id} className={itemClass} style={itemStyle}>
              {isTheatreMulti && isMain && isSplitTheatre && (
                <div
                  role="separator"
                  aria-label="Ana yayın genişliği"
                  aria-orientation="vertical"
                  aria-valuenow={
                    typeof activeTheatreRatio === 'number'
                      ? Math.round(activeTheatreRatio * 100)
                      : undefined
                  }
                  tabIndex={0}
                  title="Sürükleyerek ana yayın genişliğini ayarla (çift tıkla: sıfırla)"
                  onPointerDown={handleStartTheatreResize('width')}
                  onPointerMove={handleTheatreResizeMove}
                  onPointerUp={handleTheatreResizeEnd}
                  onPointerCancel={handleTheatreResizeEnd}
                  onDoubleClick={() => updateTheatreRatio(null)}
                  onKeyDown={handleTheatreResizeKey('width')}
                  className="hidden sm:block absolute inset-y-0 -right-2.5 w-2.5 z-20 cursor-col-resize touch-none group"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-8 rounded-full bg-slate-400/25 group-hover:bg-orange-400/80 transition-colors"
                  />
                </div>
              )}
              {isTheatreMulti && isMain && (
                <div
                  role="separator"
                  aria-label="Ana yayın yüksekliği"
                  aria-orientation="horizontal"
                  aria-valuenow={activeTheatreHeight ?? undefined}
                  tabIndex={0}
                  title="Sürükleyerek ana yayın yüksekliğini ayarla (çift tıkla: sıfırla)"
                  onPointerDown={handleStartTheatreResize('height')}
                  onPointerMove={handleTheatreResizeMove}
                  onPointerUp={handleTheatreResizeEnd}
                  onPointerCancel={handleTheatreResizeEnd}
                  onDoubleClick={() => updateTheatreHeight(null)}
                  onKeyDown={handleTheatreResizeKey('height')}
                  className="absolute -bottom-2.5 inset-x-0 h-2.5 z-20 cursor-row-resize touch-none group"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-0.5 w-8 rounded-full bg-slate-400/25 group-hover:bg-orange-400/80 transition-colors"
                  />
                </div>
              )}
              <StreamPlayer
                stream={stream}
                isSingleStream={isSingleStream}
                slotNumber={count > 1 && index < 9 ? index + 1 : undefined}
                liveStatus={statuses[stream.id] ?? statuses[stream.channel.toLowerCase()]}
                onRemove={onRemoveStream}
                isFocused={isTheatreMulti && isMain}
                canFocus={count > 1}
                onFocus={(id) => onFocusStream(id, true)}
                canMovePrev={layoutMode !== 'theatre' && index > 0}
                canMoveNext={layoutMode !== 'theatre' && index < count - 1}
                onMove={layoutMode !== 'theatre' ? onMoveStream : undefined}
                canDrag={count > 1 && Boolean(onSwapStreams)}
                isAnyDragging={draggingStreamId !== null}
                isDraggingSelf={draggingStreamId === stream.id}
                isDropTarget={
                  draggingStreamId !== null &&
                  draggingStreamId !== stream.id &&
                  dragOverStreamId === stream.id
                }
                onDragStartTile={(id) => {
                  setDraggingStreamId(id);
                  setDragOverStreamId(null);
                }}
                onDragEndTile={() => {
                  setDraggingStreamId(null);
                  setDragOverStreamId(null);
                }}
                onDragOverTile={(id) => {
                  if (draggingStreamId && draggingStreamId !== id) {
                    setDragOverStreamId(id);
                  }
                }}
                onDropTile={(targetId, transferredSourceId) => {
                  const sourceId = transferredSourceId || draggingStreamId;
                  if (sourceId && sourceId !== targetId) {
                    onSwapStreams?.(sourceId, targetId);
                  }
                  setDraggingStreamId(null);
                  setDragOverStreamId(null);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
