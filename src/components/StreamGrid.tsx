import React, { useEffect, useRef, useState } from 'react';
import { Platform, StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { getTheatreLayoutConfig, parseChannelInput } from '../utils/streamUtils';
import { StreamPlayer } from './StreamPlayer';
import { EmptyStateShowcase } from './EmptyStateShowcase';

export type LayoutMode = 'auto' | '2x2' | 'theatre';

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
  onOpenFeaturedMedia,
}) => {
  const [draggingStreamId, setDraggingStreamId] = useState<string | null>(null);
  const [dragOverStreamId, setDragOverStreamId] = useState<string | null>(null);
  const [quickInput, setQuickInput] = useState('');
  const [quickPlatform, setQuickPlatform] = useState<Platform>('kick');
  const gridWrapperRef = useRef<HTMLDivElement>(null);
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
    ? getTheatreLayoutConfig(count, settledSize.width)
    : null;
  const colsClass = theatreConfig?.colsClass ?? '';
  const isSplitTheatre = theatreConfig?.mode === 'split';
  const stickyMainHeight =
    settledSize.height > 200
      ? `${Math.floor(settledSize.height) - 17}px`
      : 'calc(100dvh - 64px)';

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

  return (
    <div ref={gridWrapperRef} className="flex-1 h-full w-full min-h-0 min-w-0 overflow-hidden">
      <div
        style={
          theatreConfig?.gridTemplateRows
            ? { gridTemplateRows: theatreConfig.gridTemplateRows }
            : undefined
        }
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
                ? ' h-full min-h-[240px] order-first'
                : ' h-full min-h-[185px] order-none';
            }
          } else {
            itemClass += ' h-full col-span-1 row-span-1 order-none';
          }

          return (
            <div key={stream.id} className={itemClass} style={itemStyle}>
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
