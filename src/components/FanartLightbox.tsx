import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, ExternalLink, Loader2, Trash2, ArrowLeftRight } from 'lucide-react';
import { FanartItem } from '../types/fanart';
import { formatFanartDate } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Badge } from './ui/Badge';

interface FanartLightboxProps {
  item: FanartItem | null;
  hasPrev: boolean;
  hasNext: boolean;
  preloadUrls?: string[];
  isAdmin: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDelete?: (item: FanartItem) => void;
  /**
   * Admin move control (#35, D3): rendered next to delete when both the
   * admin flag and the handler are present — the label names the
   * destination category ("Taşı: ...").
   */
  moveLabel?: string;
  onMove?: (item: FanartItem) => void;
}

/**
 * Pure seam for the keyboard contract (§6.4): the navigation action a key
 * press maps to, or null when the lightbox ignores it. The end-of-gallery
 * guards live here (hasPrev/hasNext), so arrows never wrap. Exported for
 * the logic-only test setup — the keydown effect itself needs a DOM to
 * observe (same precedent as Toast's scheduleToastDismiss).
 */
export function resolveLightboxNavAction(
  key: string,
  hasPrev: boolean,
  hasNext: boolean
): 'close' | 'prev' | 'next' | null {
  if (key === 'Escape') return 'close';
  if (key === 'ArrowLeft') return hasPrev ? 'prev' : null;
  if (key === 'ArrowRight') return hasNext ? 'next' : null;
  return null;
}

export const FanartLightbox: React.FC<FanartLightboxProps> = ({
  item,
  hasPrev,
  hasNext,
  preloadUrls,
  isAdmin,
  onClose,
  onPrev,
  onNext,
  onDelete,
  moveLabel,
  onMove,
}) => {
  const fullImgRef = useRef<HTMLImageElement | null>(null);
  const [fullLoaded, setFullLoaded] = useState(false);
  const [fullError, setFullError] = useState(false);

  useEffect(() => {
    setFullLoaded(false);
    setFullError(false);
  }, [item?.id, item?.url]);

  useEffect(() => {
    const img = fullImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setFullLoaded(true);
    }
  }, [item?.id, item?.url]);

  useEffect(() => {
    if (!item || !preloadUrls?.length) return;
    const preloaded: HTMLImageElement[] = [];
    for (const url of preloadUrls) {
      if (!url || url === item.url) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      preloaded.push(img);
    }
    return () => {
      for (const img of preloaded) {
        img.src = '';
      }
    };
  }, [item, preloadUrls]);
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const action = resolveLightboxNavAction(e.key, hasPrev, hasNext);
      if (action === 'close') onClose();
      else if (action === 'prev') onPrev();
      else if (action === 'next') onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item) return null;

  const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
  const hasThumbPreview = Boolean(item.thumbUrl && item.thumbUrl !== item.url);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-line/80 bg-page/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <Badge variant="village" village={item.village} className="shrink-0">
            <VillageEmblem village={item.village === 'genel' ? 'all' : item.village} className="w-3 h-3" />
            {villageMeta.label}
          </Badge>
          <h2 className="text-sm sm:text-base font-bold text-slate-100 truncate">
            {item.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Orijinal boyutta aç"
            className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Orijinal</span>
          </a>

          {/* Move control (#35): neutral chrome next to the rose delete —
              gated on the admin flag AND the handler, same as delete. */}
          {isAdmin && onMove && moveLabel && (
            <button
              type="button"
              onClick={() => onMove(item)}
              aria-label={moveLabel}
              title={moveLabel}
              className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">{moveLabel}</span>
            </button>
          )}

          {isAdmin && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(item)}
              title="Eseri sil"
              className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sil</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="h-8 w-8 rounded-lg bg-surface hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Image Stage */}
      <div
        className="flex-1 min-h-0 relative flex items-center justify-center p-4 sm:p-8"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {hasPrev && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Önceki eser"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="relative w-full h-full flex items-center justify-center">
          {((!fullLoaded || fullError) && hasThumbPreview) && (
            <img
              src={item.thumbUrl ?? undefined}
              alt={item.title}
              decoding="async"
              className={`max-h-full max-w-full object-contain rounded-xl border border-line/80 select-none ${
                fullError ? '' : 'blur-[2px] opacity-90'
              }`}
            />
          )}

          {!fullError && (
            // React 18 runtime only recognizes the lowercase attribute name;
            // the camelCase fetchPriority prop triggers a dev-mode DOM warning.
            <img
              ref={fullImgRef}
              src={item.url}
              alt={item.title}
              width={item.width ?? undefined}
              height={item.height ?? undefined}
              decoding="async"
              {...{ fetchpriority: 'high' }}
              onLoad={() => setFullLoaded(true)}
              onError={() => {
                setFullError(true);
                setFullLoaded(true);
              }}
              className={`max-h-full max-w-full object-contain rounded-xl border border-line/80 select-none transition-opacity duration-200 ${
                fullLoaded
                  ? 'opacity-100'
                  : hasThumbPreview
                    ? 'opacity-0 absolute inset-0 m-auto pointer-events-none'
                    : 'opacity-0'
              }`}
            />
          )}

          {!fullLoaded && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-page/90 border border-line/80 text-[11px] text-slate-300 pointer-events-none">
              <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />
              <span>Yükleniyor...</span>
            </div>
          )}
        </div>

        {hasNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Sonraki eser"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-4 py-3 border-t border-line/80 bg-page/80">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5 min-w-0">
            <div className="text-slate-400">
              Çizer: <span className="text-slate-200 font-semibold">{item.artist}</span>
            </div>
            {item.description && (
              <p className="text-slate-400 text-xs leading-relaxed">{item.description}</p>
            )}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {formatFanartDate(item.approvedAt || item.createdAt)}
            {item.width && item.height ? ` · ${item.width}×${item.height}` : ''}
          </div>
        </div>
      </div>
    </div>
  );
};
