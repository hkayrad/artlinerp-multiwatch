import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ExternalLink,
  Loader2,
  Trash2,
  ArrowLeftRight,
  Link2,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Image as ImageIcon,
} from 'lucide-react';
import { FanartItem } from '../types/fanart';
import { formatFanartDate } from '../utils/fanartMeta';
import {
  buildMediaDeepLinkUrl,
  copyTextToClipboard,
  normalizeCreatorUrl,
} from '../utils/mediaGalleryUtils';
import { LightboxFilmstripItem, MediaLightboxShell } from './MediaLightboxShell';
import { isEditableEventTarget } from '../utils/dialogFocus';

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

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
  creatorLabel?: string;
  currentIndex?: number;
  totalCount?: number;
  filmstripItems?: LightboxFilmstripItem[];
  onSelectId?: (id: string) => void;
  onFilterCreator?: (creator: string) => void;
  sharePathname?: string;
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

export function clampLightboxZoom(next: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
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
  creatorLabel = 'Çizer',
  currentIndex,
  totalCount,
  filmstripItems,
  onSelectId,
  onFilterCreator,
  sharePathname,
}) => {
  const fullImgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, panX: 0, panY: 0, moved: false });

  const [fullLoaded, setFullLoaded] = useState(false);
  const [fullError, setFullError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    setFullLoaded(false);
    setFullError(false);
    setCopiedLink(false);
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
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
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableEventTarget(e.target)) return;
      const action = resolveLightboxNavAction(e.key, hasPrev, hasNext);
      if (action === 'close') {
        onClose();
        return;
      }
      if (action === 'prev') {
        onPrev();
        return;
      }
      if (action === 'next') {
        onNext();
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => clampLightboxZoom(z + ZOOM_STEP));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => {
          const next = clampLightboxZoom(z - ZOOM_STEP);
          if (next <= MIN_ZOOM) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(MIN_ZOOM);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item) return null;

  const hasThumbPreview = Boolean(item.thumbUrl && item.thumbUrl !== item.url);
  const safeCreatorUrl = normalizeCreatorUrl(item.creatorUrl);
  const canZoom = fullLoaded && !fullError;

  const handleResetZoom = () => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
  };

  const handleZoomIn = () => {
    if (!canZoom) return;
    setZoom((z) => clampLightboxZoom(z + ZOOM_STEP));
  };

  const handleZoomOut = () => {
    if (!canZoom) return;
    setZoom((z) => {
      const next = clampLightboxZoom(z - ZOOM_STEP);
      if (next <= MIN_ZOOM) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!canZoom || e.button !== 0) return;
    e.stopPropagation();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    if (zoom > MIN_ZOOM) {
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic environments without pointer capture
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragRef.current.active || zoom <= MIN_ZOOM) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({
      x: dragRef.current.panX + dx,
      y: dragRef.current.panY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!dragRef.current.active) return;
    const didMove = dragRef.current.moved;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore in synthetic environments
    }
    if (!didMove) {
      if (zoom > MIN_ZOOM) {
        handleResetZoom();
      } else {
        setZoom(2);
      }
    }
  };

  const handleCopyDeepLink = () => {
    if (typeof window === 'undefined') return;
    const link = buildMediaDeepLinkUrl(
      sharePathname || window.location.pathname,
      item.id,
      window.location.origin
    );
    copyTextToClipboard(link).then((ok) => {
      if (!ok) return;
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const actions = (
    <>
      <button
        type="button"
        onClick={handleCopyDeepLink}
        title="Bağlantıyı kopyala"
        aria-label="Bağlantıyı kopyala"
        className="h-9 px-3 rounded-lg bg-page hover:bg-raised border border-line text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
      >
        {copiedLink ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-400">Kopyalandı</span>
          </>
        ) : (
          <>
            <Link2 className="w-3.5 h-3.5 text-slate-400" />
            <span>Bağlantıyı kopyala</span>
          </>
        )}
      </button>

      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        title="Orijinal boyutta aç"
        className="h-9 px-3 rounded-lg bg-page hover:bg-raised border border-line text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        <span>Orijinal</span>
      </a>

      <a
        href={item.url}
        download={item.filename}
        title="Görseli indir"
        className="h-9 px-3 rounded-lg bg-page hover:bg-raised border border-line text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
      >
        <Download className="w-3.5 h-3.5 text-slate-400" />
        <span>İndir</span>
      </a>
    </>
  );

  const adminActions =
    isAdmin && ((onMove && moveLabel) || onDelete) ? (
      <>
        {/* Move control (#35): neutral chrome next to the rose delete —
            gated on the admin flag AND the handler, same as delete. */}
        {onMove && moveLabel && (
          <button
            type="button"
            onClick={() => onMove(item)}
            aria-label={moveLabel}
            title={moveLabel}
            className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400" />
            <span>{moveLabel}</span>
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(item)}
            title="Eseri sil"
            className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Sil</span>
          </button>
        )}
      </>
    ) : undefined;

  const zoomToolbar = (
    <div className="inline-flex items-center gap-1 p-1 rounded-full bg-page/85 border border-line/80 backdrop-blur-md shadow-lg">
      <button
        type="button"
        onClick={handleZoomOut}
        disabled={!canZoom || zoom <= MIN_ZOOM}
        aria-label="Uzaklaştır"
        title="Uzaklaştır (-)"
        className="h-7 w-7 rounded-full hover:bg-raised disabled:opacity-35 disabled:pointer-events-none text-slate-200 inline-flex items-center justify-center transition-colors"
      >
        <ZoomOut className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={handleResetZoom}
        disabled={!canZoom || zoom === MIN_ZOOM}
        title="Yakınlaştırmayı sıfırla (0)"
        className="h-7 px-2 rounded-full hover:bg-raised disabled:hover:bg-transparent font-mono text-[11px] font-semibold text-slate-200 transition-colors"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        type="button"
        onClick={handleZoomIn}
        disabled={!canZoom || zoom >= MAX_ZOOM}
        aria-label="Yakınlaştır"
        title="Yakınlaştır (+)"
        className="h-7 w-7 rounded-full hover:bg-raised disabled:opacity-35 disabled:pointer-events-none text-slate-200 inline-flex items-center justify-center transition-colors"
      >
        <ZoomIn className="w-3.5 h-3.5" />
      </button>
      {zoom > MIN_ZOOM && (
        <button
          type="button"
          onClick={handleResetZoom}
          aria-label="Sığdır"
          title="Ekrana sığdır (0)"
          className="h-7 w-7 rounded-full hover:bg-raised text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const extraShortcutHints = (
    <span className="inline-flex items-center gap-1">
      <kbd className="font-mono px-1.5 py-0.5 rounded bg-raised border border-line text-slate-300">
        +
      </kbd>
      <span>Yakınlaştır</span>
    </span>
  );

  return (
    <MediaLightboxShell
      itemId={item.id}
      title={item.title}
      village={item.village}
      hasPrev={hasPrev}
      hasNext={hasNext}
      prevLabel="Önceki eser"
      nextLabel="Sonraki eser"
      onClose={onClose}
      onPrev={onPrev}
      onNext={onNext}
      currentIndex={currentIndex}
      totalCount={totalCount}
      filmstripItems={filmstripItems}
      onSelectId={onSelectId}
      statusBadges={
        item.isAi ? (
          <span
            title={item.aiSource ? `Üstveri algılaması: ${item.aiSource}` : 'Yapay Zeka (AI) ile üretildi'}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-line text-[11px] font-semibold text-slate-200"
          >
            <Bot className="w-3 h-3 text-orange-400" aria-hidden="true" />
            <span>Yapay Zeka</span>
          </span>
        ) : undefined
      }
      creatorLabel={creatorLabel}
      creatorName={item.artist}
      creatorUrl={safeCreatorUrl}
      onFilterCreator={onFilterCreator}
      description={item.description}
      dateText={formatFanartDate(item.approvedAt || item.createdAt)}
      extraMeta={item.width && item.height ? `${item.width}×${item.height}` : null}
      actions={actions}
      adminActions={adminActions}
      stageToolbar={zoomToolbar}
      extraShortcutHints={extraShortcutHints}
      allowBackdropClose={!isDragging && zoom === MIN_ZOOM}
    >
      {(!fullLoaded || fullError) && hasThumbPreview && (
          <img
            src={item.thumbUrl ?? undefined}
            alt={item.title}
            decoding="async"
            className={`max-h-full max-w-full object-contain rounded-xl border border-line/80 select-none ${
              fullError ? '' : 'blur-[2px] opacity-90'
            }`}
          />
        )}

        {fullError && !hasThumbPreview && (
          <div className="p-6 rounded-2xl bg-surface border border-line/80 text-center space-y-3 max-w-sm">
            <ImageIcon className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm text-slate-300">Görsel yüklenemedi.</p>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-raised hover:bg-line border border-line text-xs font-semibold text-slate-100 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              <span>Orijinal Boyutta Aç</span>
            </a>
          </div>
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
            draggable={false}
            {...{ fetchpriority: 'high' }}
            onLoad={() => setFullLoaded(true)}
            onError={() => {
              setFullError(true);
              setFullLoaded(true);
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={
              zoom > MIN_ZOOM || pan.x !== 0 || pan.y !== 0
                ? {
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  }
                : undefined
            }
            className={`max-h-full max-w-full object-contain rounded-xl border border-line/80 select-none transition-opacity duration-200 ${
              isDragging ? '' : 'transition-transform duration-150'
            } ${
              zoom > MIN_ZOOM
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : canZoom
                  ? 'cursor-zoom-in'
                  : ''
            } ${
              fullLoaded
                ? 'opacity-100'
                : hasThumbPreview
                  ? 'opacity-0 absolute inset-0 m-auto pointer-events-none'
                  : 'opacity-0'
            }`}
          />
        )}

      {!fullLoaded && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-page/90 border border-line/80 text-[11px] text-slate-300 pointer-events-none">
          <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin" />
          <span>Yükleniyor...</span>
        </div>
      )}
    </MediaLightboxShell>
  );
};
