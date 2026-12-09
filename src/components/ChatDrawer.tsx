import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, MessageSquare, ExternalLink, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { getParentDomain } from '../utils/streamUtils';
import { DrawerShell } from './ui/DrawerShell';
import { Tooltip } from './ui/Tooltip';

interface ChatDrawerProps {
  isOpen: boolean;
  streams: StreamItem[];
  onClose: () => void;
  /** md+ user-resized width in px (edge-drag, 2026-12-09); null = the
   * responsive default (md:w-80 xl:w-96). */
  chatWidth?: number | null;
  /** md+ docked height in px (bottom-edge drag); null = full-height stretch. */
  chatHeight?: number | null;
  onChatWidthChange?: (width: number) => void;
  onChatHeightChange?: (height: number) => void;
}

// md+ resize bounds (2026-12-09): the width floor keeps the chat legible and
// the ceiling (half the viewport) keeps room for the grid; the height floor
// clears header + tabs + one minimum chat pane, the ceiling is the workspace
// row — the full viewport at md+ (an earlier innerHeight-48 guess sat BELOW
// the natural full-height panel, so dragging down snapped the panel smaller
// and froze it there; DrawerShell additionally backs the height with
// min(Xpx, 100%) for any residual mismatch).
const CHAT_WIDTH_MIN = 260;
const CHAT_HEIGHT_MIN = 280;

function clampChatWidth(width: number): number {
  const max =
    typeof window !== 'undefined'
      ? Math.max(CHAT_WIDTH_MIN, Math.floor(window.innerWidth * 0.5))
      : Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(Math.round(width), CHAT_WIDTH_MIN), max);
}

function clampChatHeight(height: number): number {
  const max =
    typeof window !== 'undefined'
      ? Math.max(CHAT_HEIGHT_MIN, window.innerHeight)
      : Number.MAX_SAFE_INTEGER;
  return Math.min(Math.max(Math.round(height), CHAT_HEIGHT_MIN), max);
}

// Çoklu-mode pane dividers (2026-12-09): each pane keeps the 180px floor;
// the drag ceiling is the dragged pair's combined height minus the floor,
// so the two adjacent chats trade height in exact conservation.
const CHAT_PANE_MIN = 180;

function clampPaneHeight(height: number, pairSum: number): number {
  const max = Math.max(CHAT_PANE_MIN, pairSum - CHAT_PANE_MIN);
  return Math.min(Math.max(Math.round(height), CHAT_PANE_MIN), max);
}

function getChatUrl(stream: StreamItem, parentDomain: string): string {
  if (stream.platform === 'twitch') {
    return `https://www.twitch.tv/embed/${encodeURIComponent(stream.channel)}/chat?parent=${parentDomain}&darkpopout=true`;
  }
  return `https://chat.kick.cx/embed/${encodeURIComponent(stream.channel)}?7tv=true`;
}

function getPopoutUrl(stream: StreamItem): string {
  if (stream.platform === 'twitch') {
    return `https://www.twitch.tv/popout/${encodeURIComponent(stream.channel)}/chat`;
  }
  return `https://kick.com/popout/${encodeURIComponent(stream.channel)}/chat`;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  isOpen,
  streams,
  onClose,
  chatWidth = null,
  chatHeight = null,
  onChatWidthChange,
  onChatHeightChange,
}) => {
  const [chatMode, setChatMode] = useState<'single' | 'multi'>('single');
  const [selectedStreamIds, setSelectedStreamIds] = useState<string[]>([]);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  // Edge-separator resizing (2026-12-09). The handles are children of
  // DrawerShell's inner wrapper, whose rect IS the panel's live geometry (the
  // wrapper mirrors the panel width and fills its height), so drags and
  // keyboard steps measure from there — no ref plumbing through the shell.
  const [activeResizeAxis, setActiveResizeAxis] = useState<'width' | 'height' | 'pane' | null>(null);
  const resizeOriginRef = useRef<{
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  } | null>(null);

  // Çoklu-mode pane dividers (2026-12-09): per-pane heights keyed by stream
  // id. Session-only (the drawer's own size persists; the pane layout is a
  // separate scope). Panes without a stored height keep the flex-1 equal
  // split; the LAST pane is never fixed (dividers above it pass a null
  // neighbor), so a flexible pane always remains to absorb drawer-height
  // changes — no gaps. Heights are pruned with the stream list.
  const [paneHeights, setPaneHeights] = useState<Record<string, number>>({});
  const paneResizeRef = useRef<{
    paneId: string;
    neighborId: string | null;
    startY: number;
    startHeight: number;
    neighborStartHeight: number;
  } | null>(null);

  useEffect(() => {
    setPaneHeights(prev => {
      const keys = Object.keys(prev);
      const valid = keys.filter(id => streams.some(s => s.id === id));
      return valid.length === keys.length ? prev : Object.fromEntries(valid.map(id => [id, prev[id]]));
    });
  }, [streams]);

  const handleStartResize =
    (axis: 'width' | 'height') => (e: React.PointerEvent<HTMLDivElement>) => {
      const wrapper = e.currentTarget.parentElement;
      if (!wrapper) return;
      const rect = wrapper.getBoundingClientRect();
      resizeOriginRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startWidth: rect.width,
        startHeight: rect.height,
      };
      setActiveResizeAxis(axis);
      // Keep the pointer flowing across the whole viewport: the Kick/Twitch
      // embeds are cross-origin, and events over an iframe never reach this
      // document — the drag would die the moment the pointer crossed one.
      // The body class zeroes iframe pointer-events for the drag (index.css);
      // capture then retargets the fall-through events back to the handle.
      document.body.classList.add('chat-resize-drag');
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Capture is best-effort; the body class already keeps events in the
        // parent document (a lost capture only degrades retargeting).
      }
    };

  const handleResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = resizeOriginRef.current;
    if (!origin) return;
    if (activeResizeAxis === 'width' && onChatWidthChange) {
      // The panel rides the right edge: dragging its left edge leftward
      // widens it, pushing the grid in step.
      onChatWidthChange(clampChatWidth(origin.startWidth + origin.startX - e.clientX));
    } else if (activeResizeAxis === 'height' && onChatHeightChange) {
      onChatHeightChange(clampChatHeight(origin.startHeight + e.clientY - origin.startY));
    }
  };

  const handleResizeEnd = () => {
    resizeOriginRef.current = null;
    paneResizeRef.current = null;
    setActiveResizeAxis(null);
    document.body.classList.remove('chat-resize-drag');
  };

  // Freeze every pane but the last at its current height (stack children map
  // 1:1 to activeStreams in order). Without this, pinning one pane makes the
  // remaining flex-1 panes re-split the leftover equally — untouched chats
  // above the dragged divider would shrink. The last pane stays flexible to
  // absorb drawer-height changes. Idempotent: already-fixed panes measure
  // their stored height.
  const materializePaneHeights = (paneEl: HTMLElement) => {
    const stack = paneEl.parentElement;
    if (!stack) return;
    const count = stack.children.length;
    setPaneHeights(prev => {
      const next: Record<string, number> = { ...prev };
      let changed = false;
      for (let i = 0; i < count - 1; i++) {
        const stream = activeStreams[i];
        if (!stream) break;
        const h = Math.round(
          (stack.children[i] as HTMLElement).getBoundingClientRect().height
        );
        if (next[stream.id] !== h) {
          next[stream.id] = h;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  };

  // Pane-divider drag (Çoklu mode): the two adjacent chats trade height in
  // exact conservation — pane i takes start+dy, pane i+1 takes the pair
  // remainder (both clamped to the 180px floor). A divider above the last
  // pane passes a null neighbor: the last pane stays flexible and absorbs.
  const handleStartPaneResize =
    (paneId: string, neighborId: string | null) =>
    (e: React.PointerEvent<HTMLDivElement>) => {
      const pane = e.currentTarget.parentElement;
      if (!pane) return;
      materializePaneHeights(pane);
      const neighbor = pane.nextElementSibling;
      const rect = pane.getBoundingClientRect();
      paneResizeRef.current = {
        paneId,
        neighborId,
        startY: e.clientY,
        startHeight: rect.height,
        neighborStartHeight: neighbor?.getBoundingClientRect().height ?? 0,
      };
      setActiveResizeAxis('pane');
      // Same iframe guard as the drawer-edge drags: the chat embeds are
      // cross-origin and would swallow the pointer mid-drag.
      document.body.classList.add('chat-resize-drag');
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Capture is best-effort; the body class keeps events in the document.
      }
    };

  const handlePaneResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = paneResizeRef.current;
    if (!origin || activeResizeAxis !== 'pane') return;
    const dy = e.clientY - origin.startY;
    const pairSum = origin.startHeight + origin.neighborStartHeight;
    const next = clampPaneHeight(origin.startHeight + dy, pairSum);
    setPaneHeights(prev => {
      const nextHeights = { ...prev, [origin.paneId]: next };
      if (origin.neighborId != null) nextHeights[origin.neighborId] = pairSum - next;
      return nextHeights;
    });
  };

  const handlePaneResizeKey =
    (paneId: string, neighborId: string | null) =>
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.key === 'ArrowDown' ? 16 : e.key === 'ArrowUp' ? -16 : 0;
      if (step === 0) return;
      e.preventDefault();
      const pane = e.currentTarget.parentElement;
      if (!pane) return;
      materializePaneHeights(pane);
      const startHeight = pane.getBoundingClientRect().height;
      const neighborStartHeight =
        pane.nextElementSibling?.getBoundingClientRect().height ?? 0;
      const pairSum = startHeight + neighborStartHeight;
      const next = clampPaneHeight(startHeight + step, pairSum);
      setPaneHeights(prev => {
        const nextHeights = { ...prev, [paneId]: next };
        if (neighborId != null) nextHeights[neighborId] = pairSum - next;
        return nextHeights;
      });
    };

  // A drag interrupted by an unmount (route change) must not leave the body
  // class behind — it would blank iframe interaction app-wide.
  useEffect(
    () => () => document.body.classList.remove('chat-resize-drag'),
    []
  );

  const handleResizeKey =
    (axis: 'width' | 'height') => (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = 16;
      let grow = 0;
      if (axis === 'width') {
        if (e.key === 'ArrowLeft') grow = step;
        else if (e.key === 'ArrowRight') grow = -step;
      } else {
        if (e.key === 'ArrowDown') grow = step;
        else if (e.key === 'ArrowUp') grow = -step;
      }
      if (grow === 0) return;
      e.preventDefault();
      const rect = e.currentTarget.parentElement?.getBoundingClientRect();
      if (axis === 'width' && onChatWidthChange) {
        const base = chatWidth ?? Math.round(rect?.width ?? 0);
        if (base > 0) onChatWidthChange(clampChatWidth(base + grow));
      } else if (axis === 'height' && onChatHeightChange) {
        const base = chatHeight ?? Math.round(rect?.height ?? 0);
        if (base > 0) onChatHeightChange(clampChatHeight(base + grow));
      }
    };

  const resizeHandles = (
    <>
      {/* Width: left-edge separator, md+ only — the mobile overlay keeps its
          full-screen geometry. */}
      <div
        role="separator"
        aria-label="Sohbet genişliği"
        aria-orientation="vertical"
        aria-valuenow={chatWidth ?? undefined}
        tabIndex={0}
        onPointerDown={handleStartResize('width')}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onKeyDown={handleResizeKey('width')}
        className="hidden md:block absolute inset-y-0 left-0 w-1.5 z-10 cursor-col-resize touch-none hover:bg-orange-400/30 group"
      >
        {/* Friction pass B3 (finding #11): persistent low-opacity grip so the
            edge reads as resizable at rest — the 6px strip used to paint only
            on hover. Purely visual; all resize mechanics unchanged. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-3 rounded-full bg-slate-400/20 group-hover:bg-orange-400/60 transition-colors"
        />
      </div>
      {/* Height: bottom-edge separator; the panel docks top with a gap below. */}
      <div
        role="separator"
        aria-label="Sohbet yüksekliği"
        aria-orientation="horizontal"
        aria-valuenow={chatHeight ?? undefined}
        tabIndex={0}
        onPointerDown={handleStartResize('height')}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onKeyDown={handleResizeKey('height')}
        className="hidden md:block absolute bottom-0 inset-x-0 h-1.5 z-10 cursor-row-resize touch-none hover:bg-orange-400/30 group"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-0.5 rounded-full bg-slate-400/20 group-hover:bg-orange-400/60 transition-colors"
        />
      </div>
    </>
  );

  useEffect(() => {
    setSelectedStreamIds(prev => {
      const valid = prev.filter(id => streams.some(s => s.id === id));
      if (valid.length > 0) return valid;
      return streams[0] ? [streams[0].id] : [];
    });
  }, [streams]);

  const updateScrollButtons = useCallback(() => {
    const el = tabsRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const rafId = window.requestAnimationFrame(updateScrollButtons);
    window.addEventListener('resize', updateScrollButtons);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [isOpen, streams, updateScrollButtons]);

  if (streams.length === 0) {
    return (
      <DrawerShell
        isOpen={isOpen}
        side="right"
        ariaLabel="Canlı Sohbet"
        className="md:w-80 xl:w-96 min-h-0"
        // Geometry persists across the empty state (no handles here — the
        // panel is a transient prompt, not a resize surface).
        customWidth={chatWidth}
        customHeight={chatHeight}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-line/80 bg-page/60 shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <MessageSquare className="w-4 h-4 text-orange-400" />
            <span>Canlı Sohbet</span>
          </div>
          {/* Friction pass C3 (finding #8): icon-only controls ride the
              instant ui/Tooltip instead of native titles. placement
              "left" — the panel is overflow-hidden and these sit at its
              right edge, so right placement would clip. aria-labels
              (the accessible names) are unchanged. */}
          <Tooltip placement="left" label="Sohbeti gizle (C)">
            <button
              type="button"
              onClick={onClose}
              aria-label="Sohbeti gizle"
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-raised transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs">
          <span>Sohbetini görüntülemek için en az bir yayın ekleyin.</span>
        </div>
      </DrawerShell>
    );
  }

  const selectedStreams = streams.filter(s => selectedStreamIds.includes(s.id));
  const activeStreams = selectedStreams.length > 0 ? selectedStreams : [streams[0]];
  const isMulti = chatMode === 'multi' && activeStreams.length > 1;
  const parentDomain = getParentDomain();

  const handleTabClick = (id: string) => {
    if (chatMode === 'single') {
      setSelectedStreamIds([id]);
      return;
    }
    setSelectedStreamIds(prev => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter(item => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleToggleMode = () => {
    if (chatMode === 'single') {
      setChatMode('multi');
      setSelectedStreamIds(streams.map(s => s.id));
    } else {
      setChatMode('single');
      setSelectedStreamIds([activeStreams[0].id]);
    }
  };

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      updateScrollButtons();
    }
  };

  const scrollTabsBy = (delta: number) => {
    const el = tabsRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // Mode-toggle label, computed once: title and aria-label mirror the same
  // string (A2's "Şu an: …" wording; code-review dedup, 2026-12-10).
  const modeToggleLabel =
    chatMode === 'multi'
      ? 'Şu an: Çoklu — Tekli sohbet moduna geç'
      : 'Şu an: Tekli — Çoklu sohbet moduna geç';

  return (
    <DrawerShell
      isOpen={isOpen}
      side="right"
      ariaLabel="Canlı Sohbet"
      className="md:w-80 xl:w-96 min-h-0"
      customWidth={chatWidth}
      customHeight={chatHeight}
      // 1:1 pointer tracking during a width drag — no 300ms open/close curve.
      suppressWidthTransition={activeResizeAxis === 'width'}
    >
      {resizeHandles}

      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-line/80 bg-page/60 shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-orange-400" />
          <span className="font-bold text-sm text-slate-100">Canlı Sohbet</span>
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-raised text-slate-300 border border-line uppercase">
            {isMulti ? `${activeStreams.length} sohbet` : activeStreams[0].platform}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {streams.length > 1 && (
            <button
              type="button"
              onClick={handleToggleMode}
              title={modeToggleLabel}
              aria-label={modeToggleLabel}
              aria-pressed={chatMode === 'multi'}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                chatMode === 'multi'
                  ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40 hover:bg-orange-500/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-raised'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{chatMode === 'multi' ? 'Çoklu' : 'Tekli'}</span>
            </button>
          )}
          {!isMulti && (
            <Tooltip placement="left" label="Sohbeti ayrı pencerede aç">
              <a
                href={getPopoutUrl(activeStreams[0])}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Sohbeti ayrı pencerede aç"
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-raised transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </Tooltip>
          )}
          <Tooltip placement="left" label="Sohbeti gizle (C)">
            <button
              type="button"
              onClick={onClose}
              aria-label="Sohbeti gizle"
              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-raised transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Scrollable Channel Tabs */}
      <div className="flex items-center gap-1 p-1.5 bg-page border-b border-line/80 select-none shrink-0">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollTabsBy(-140)}
            title="Sola kaydır"
            className="p-1.5 rounded bg-surface hover:bg-raised text-slate-300 hover:text-white border border-line shrink-0 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}

        <div
          ref={tabsRef}
          onWheel={handleTabsWheel}
          onScroll={updateScrollButtons}
          className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {streams.map(stream => {
            const isSelected = activeStreams.some(s => s.id === stream.id);
            return (
              <button
                key={stream.id}
                type="button"
                aria-pressed={isSelected}
                onClick={(e) => {
                  handleTabClick(stream.id);
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
                }}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap border transition-colors ${
                  isSelected
                    ? 'bg-raised text-white border-orange-500/60'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-surface'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    stream.platform === 'kick' ? 'bg-kick' : 'bg-twitch'
                  }`}
                />
                <span className="truncate max-w-[120px]">{stream.name || stream.channel}</span>
              </button>
            );
          })}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollTabsBy(140)}
            title="Sağa kaydır"
            className="p-1.5 rounded bg-surface hover:bg-raised text-slate-300 hover:text-white border border-line shrink-0 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Stacked Chat Iframes */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto divide-y divide-line/80 bg-page">
        {activeStreams.map((stream, index) => {
          const paneHeight = isMulti ? paneHeights[stream.id] : undefined;
          // A divider above the LAST pane has no neighbor to fix — the last
          // pane stays flexible and absorbs (see paneHeights comment).
          const neighborId =
            index < activeStreams.length - 2 ? activeStreams[index + 1].id : null;
          return (
          <div
            key={stream.id}
            className={`${paneHeight != null ? 'shrink-0' : 'flex-1'} min-h-[180px] flex flex-col relative`}
            style={paneHeight != null ? { height: paneHeight } : undefined}
          >
            {isMulti && (
              <div className="flex items-center justify-between px-2.5 py-1 bg-surface/90 border-b border-raised shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      stream.platform === 'kick' ? 'bg-kick' : 'bg-twitch'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-200 truncate">
                    {stream.name || stream.channel}
                  </span>
                </div>
                {/* Friction pass C3: icon-only pane controls ride the
                    instant ui/Tooltip (placement "left" — panel edge). */}
                <div className="flex items-center gap-1 shrink-0">
                  <Tooltip placement="left" label="Sohbeti ayrı pencerede aç">
                    <a
                      href={getPopoutUrl(stream)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${stream.name || stream.channel} sohbetini ayrı pencerede aç`}
                      className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-raised transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </Tooltip>
                  <Tooltip placement="left" label="Bu sohbeti kapat">
                    <button
                      type="button"
                      onClick={() => handleTabClick(stream.id)}
                      aria-label={`${stream.name || stream.channel} sohbetini kapat`}
                      className="p-1.5 text-slate-400 hover:text-rose-400 rounded hover:bg-raised transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            )}
            <div className="flex-1 min-h-0 relative">
              <iframe
                key={`${stream.platform}-${stream.channel}`}
                src={getChatUrl(stream, parentDomain)}
                title={`Sohbet - ${stream.channel}`}
                className="w-full h-full border-0 absolute inset-0"
                sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-forms"
              />
            </div>
            {/* Divider between this pane and the next — every pane but the
                last. md+ only, like the drawer-edge handles. */}
            {isMulti && index < activeStreams.length - 1 && (
              <div
                role="separator"
                aria-label={`${stream.name || stream.channel} sohbet yüksekliği`}
                aria-orientation="horizontal"
                aria-valuenow={paneHeights[stream.id] ?? undefined}
                tabIndex={0}
                onPointerDown={handleStartPaneResize(stream.id, neighborId)}
                onPointerMove={handlePaneResizeMove}
                onPointerUp={handleResizeEnd}
                onPointerCancel={handleResizeEnd}
                onKeyDown={handlePaneResizeKey(stream.id, neighborId)}
                className="hidden md:block absolute bottom-0 inset-x-0 h-1.5 z-10 cursor-row-resize touch-none hover:bg-orange-400/30 group"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-0.5 rounded-full bg-slate-400/20 group-hover:bg-orange-400/60 transition-colors"
                />
              </div>
            )}
          </div>
          );
        })}
      </div>
    </DrawerShell>
  );
};
