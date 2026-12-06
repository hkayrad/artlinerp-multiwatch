import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, MessageSquare, ExternalLink, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { getParentDomain } from '../utils/streamUtils';

interface ChatDrawerProps {
  isOpen: boolean;
  streams: StreamItem[];
  onClose: () => void;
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
}) => {
  const [chatMode, setChatMode] = useState<'single' | 'multi'>('single');
  const [selectedStreamIds, setSelectedStreamIds] = useState<string[]>([]);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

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

  if (!isOpen) return null;

  if (streams.length === 0) {
    return (
      <aside className="fixed inset-0 z-40 md:relative md:inset-auto md:z-auto w-full md:w-80 xl:w-96 min-h-0 overflow-hidden bg-ninja-900 border-l border-ninja-700/80 flex flex-col shrink-0 select-none animate-slide-in-right">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-ninja-700/80 bg-ninja-950/60 shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <MessageSquare className="w-4 h-4 text-purple-400" />
            <span>Canlı Sohbet</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-ninja-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs">
          <span>Sohbetini görüntülemek için en az bir yayın ekleyin.</span>
        </div>
      </aside>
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

  return (
    <aside className="fixed inset-0 z-40 md:relative md:inset-auto md:z-auto w-full md:w-80 xl:w-96 min-h-0 overflow-hidden bg-ninja-900 border-l border-ninja-700/80 flex flex-col shrink-0 animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-ninja-700/80 bg-ninja-950/60 shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-purple-400" />
          <span className="font-bold text-sm text-slate-100">Canlı Sohbet</span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-ninja-800 text-slate-300 border border-ninja-700 uppercase">
            {isMulti ? `${activeStreams.length} sohbet` : activeStreams[0].platform}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {streams.length > 1 && (
            <button
              type="button"
              onClick={handleToggleMode}
              title={chatMode === 'multi' ? 'Tekli sohbet moduna geç' : 'Çoklu sohbet moduna geç'}
              aria-label={chatMode === 'multi' ? 'Tekli sohbet moduna geç' : 'Çoklu sohbet moduna geç'}
              aria-pressed={chatMode === 'multi'}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                chatMode === 'multi'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-ninja-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{chatMode === 'multi' ? 'Çoklu' : 'Tekli'}</span>
            </button>
          )}
          {!isMulti && (
            <a
              href={getPopoutUrl(activeStreams[0])}
              target="_blank"
              rel="noopener noreferrer"
              title="Sohbeti ayrı pencerede aç"
              aria-label="Sohbeti ayrı pencerede aç"
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-ninja-800 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Sohbeti gizle (C)"
            aria-label="Sohbeti gizle"
            className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-ninja-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Channel Tabs */}
      <div className="flex items-center gap-1 p-1.5 bg-ninja-950 border-b border-ninja-700/80 select-none shrink-0">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollTabsBy(-140)}
            title="Sola kaydır"
            className="p-1 rounded bg-ninja-900 hover:bg-ninja-800 text-slate-300 hover:text-white border border-ninja-700 shrink-0 transition-colors"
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
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap border transition-colors ${
                  isSelected
                    ? 'bg-ninja-800 text-white border-orange-500/60'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-ninja-900'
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
            className="p-1 rounded bg-ninja-900 hover:bg-ninja-800 text-slate-300 hover:text-white border border-ninja-700 shrink-0 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Stacked Chat Iframes */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto divide-y divide-ninja-700/80 bg-ninja-950">
        {activeStreams.map(stream => (
          <div
            key={stream.id}
            className="flex-1 min-h-[180px] flex flex-col relative"
          >
            {isMulti && (
              <div className="flex items-center justify-between px-2.5 py-1 bg-ninja-900/90 border-b border-ninja-800 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      stream.platform === 'kick' ? 'bg-kick' : 'bg-twitch'
                    }`}
                  />
                  <span className="text-[11px] font-semibold text-slate-200 truncate">
                    {stream.name || stream.channel}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <a
                    href={getPopoutUrl(stream)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Sohbeti ayrı pencerede aç"
                    aria-label={`${stream.name || stream.channel} sohbetini ayrı pencerede aç`}
                    className="p-1 text-slate-400 hover:text-slate-100 rounded hover:bg-ninja-800 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleTabClick(stream.id)}
                    title="Bu sohbeti kapat"
                    aria-label={`${stream.name || stream.channel} sohbetini kapat`}
                    className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-ninja-800 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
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
          </div>
        ))}
      </div>
    </aside>
  );
};
