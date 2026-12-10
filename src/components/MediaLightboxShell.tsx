import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  PanelRightClose,
  PanelRightOpen,
  Play,
  X,
} from 'lucide-react';
import { FanartVillage } from '../types/fanart';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Badge } from './ui/Badge';

export interface LightboxFilmstripItem {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
}

interface MediaLightboxShellProps {
  itemId: string;
  title: string;
  village: FanartVillage;
  hasPrev: boolean;
  hasNext: boolean;
  prevLabel: string;
  nextLabel: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  currentIndex?: number;
  totalCount?: number;
  filmstripItems?: LightboxFilmstripItem[];
  onSelectId?: (id: string) => void;
  /** Badges rendered below the title in the inspector (e.g. Öne Çıkan, @channel, duration) */
  statusBadges?: React.ReactNode;
  creatorLabel: string;
  creatorName: string;
  submittedBy?: string;
  creatorUrl?: string | null;
  onFilterCreator?: (creator: string) => void;
  description?: string;
  dateText: string;
  extraMeta?: string | null;
  /** Primary & visitor action controls */
  actions: React.ReactNode;
  /** Optional admin-only actions */
  adminActions?: React.ReactNode;
  /** Optional floating toolbar at the bottom of the stage (e.g. image zoom controls) */
  stageToolbar?: React.ReactNode;
  /** Optional keyboard hint additions rendered alongside ←/→/I/Esc */
  extraShortcutHints?: React.ReactNode;
  /** Backdrop click closes by default; callers can suppress while dragging/panning */
  allowBackdropClose?: boolean;
  /** Main media stage content */
  children: React.ReactNode;
}

/**
 * Shared cinema-stage + collapsible-inspector lightbox shell for FanartLightbox
 * and VideoLightbox. Keeps the dialog, focus-return, keyboard navigation,
 * color discipline, and responsive layout consistent across media types.
 */
export const MediaLightboxShell: React.FC<MediaLightboxShellProps> = ({
  itemId,
  title,
  village,
  hasPrev,
  hasNext,
  prevLabel,
  nextLabel,
  onClose,
  onPrev,
  onNext,
  currentIndex,
  totalCount,
  filmstripItems,
  onSelectId,
  statusBadges,
  creatorLabel,
  creatorName,
  submittedBy,
  creatorUrl,
  onFilterCreator,
  description,
  dateText,
  extraMeta,
  actions,
  adminActions,
  stageToolbar,
  extraShortcutHints,
  allowBackdropClose = true,
  children,
}) => {
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);

  // Restore focus to the element that opened the lightbox when unmounted.
  useEffect(() => {
    const previouslyFocused =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  // Scroll the active thumbnail into view when stepping through the gallery.
  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: 'smooth',
    });
  }, [itemId]);

  // Toggle inspector panel with `I` (ignore modifiers and text inputs).
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.key === 'i' || e.key === 'I') {
        setIsPanelOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const villageMeta = VILLAGE_META[village] ?? VILLAGE_META.genel;
  const hasCounter =
    typeof currentIndex === 'number' &&
    currentIndex >= 0 &&
    typeof totalCount === 'number' &&
    totalCount > 0;
  const showFilmstrip = Boolean(filmstripItems && filmstripItems.length > 1 && onSelectId);

  const handleBackdropMouseDown = (e: React.MouseEvent) => {
    if (allowBackdropClose && e.target === e.currentTarget) {
      onClose();
    }
  };

  const dialogContent = (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 !mt-0 z-50 bg-black/90 backdrop-blur-md flex flex-col lg:flex-row overscroll-contain animate-fade-in outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={handleBackdropMouseDown}
    >
      {/* Mobile / Tablet Top Header (<lg) */}
      <div className="lg:hidden flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-line/80 bg-page/80 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="village" village={village} className="shrink-0">
            <VillageEmblem village={village === 'genel' ? 'all' : village} className="w-3 h-3" />
            {villageMeta.label}
          </Badge>
          <span className="text-sm font-bold text-slate-100 truncate">{title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {hasCounter && (
            <span className="px-2 py-0.5 rounded-md bg-surface border border-line font-mono text-[11px] text-slate-300">
              {currentIndex + 1} / {totalCount}
            </span>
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

      {/* Main Cinema Stage Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
        {/* Floating Stage Top Controls (desktop counter + collapsed-panel controls) */}
        <div className="hidden lg:flex items-center justify-between px-4 pt-3.5 pb-1 pointer-events-none z-20">
          <div className="flex items-center gap-2 pointer-events-auto">
            {hasCounter && (
              <span className="px-2.5 py-1 rounded-full bg-page/80 border border-line/80 backdrop-blur-md font-mono text-xs text-slate-300">
                {currentIndex + 1} / {totalCount}
              </span>
            )}
            {!isPanelOpen && (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-page/80 border border-line/80 backdrop-blur-md max-w-md">
                <Badge variant="village" village={village} className="shrink-0">
                  <VillageEmblem village={village === 'genel' ? 'all' : village} className="w-3 h-3" />
                  {villageMeta.label}
                </Badge>
                <span className="text-xs font-semibold text-slate-100 truncate">{title}</span>
              </div>
            )}
          </div>

          {!isPanelOpen && (
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => setIsPanelOpen(true)}
                title="Bilgi panelini göster (I)"
                aria-label="Bilgi panelini göster"
                className="h-8 px-2.5 rounded-lg bg-surface/90 hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 backdrop-blur-md transition-colors"
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-slate-400" />
                <span>Bilgi</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                title="Kapat (Esc)"
                className="h-8 w-8 rounded-lg bg-surface/90 hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center backdrop-blur-md transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Media Stage */}
        <div
          className="flex-1 min-h-0 relative flex items-center justify-center p-2 sm:px-14 sm:py-4"
          onMouseDown={handleBackdropMouseDown}
        >
          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label={prevLabel}
              title={`${prevLabel} (←)`}
              className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center backdrop-blur-md shadow-lg transition-all hover:scale-105"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div
            className="relative w-full h-full flex items-center justify-center overflow-hidden [container-type:size]"
            onMouseDown={handleBackdropMouseDown}
          >
            {children}
          </div>

          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label={nextLabel}
              title={`${nextLabel} (→)`}
              className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center backdrop-blur-md shadow-lg transition-all hover:scale-105"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}

          {stageToolbar && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20">
              {stageToolbar}
            </div>
          )}
        </div>

        {/* Optional Bottom Thumbnail Filmstrip */}
        {showFilmstrip && filmstripItems && onSelectId && (
          <div className="px-4 py-2 border-t border-line/70 bg-page/75 backdrop-blur-md shrink-0">
            <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto py-0.5">
              {filmstripItems.map((entry) => {
                const isActive = entry.id === itemId;
                return (
                  <button
                    key={entry.id}
                    ref={isActive ? activeThumbRef : undefined}
                    type="button"
                    onClick={() => onSelectId(entry.id)}
                    title={entry.title}
                    aria-label={entry.title}
                    aria-current={isActive ? 'true' : undefined}
                    className={`relative w-14 h-10 rounded-lg overflow-hidden shrink-0 border bg-surface flex items-center justify-center transition-all ${
                      isActive
                        ? 'ring-2 ring-orange-500 border-orange-400 opacity-100 scale-105'
                        : 'border-line/80 opacity-55 hover:opacity-95'
                    }`}
                  >
                    {entry.thumbnailUrl ? (
                      <img
                        src={entry.thumbnailUrl}
                        alt={entry.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Right Inspector Sidebar (Desktop) / Bottom Sheet (Mobile) */}
      {isPanelOpen && (
        <section
          aria-label="Bilgi paneli"
          className="w-full lg:w-80 xl:w-[340px] shrink-0 bg-surface border-t lg:border-t-0 lg:border-l border-line/80 flex flex-col max-h-[42dvh] lg:max-h-none"
        >
          {/* Desktop Inspector Header */}
          <div className="hidden lg:flex items-center justify-between gap-2 px-4 py-3 border-b border-line/80 bg-page/60 shrink-0">
            <Badge variant="village" village={village} className="shrink-0">
              <VillageEmblem village={village === 'genel' ? 'all' : village} className="w-3 h-3" />
              {villageMeta.label}
            </Badge>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsPanelOpen(false)}
                title="Bilgi panelini gizle (I)"
                aria-label="Bilgi panelini gizle"
                className="h-8 w-8 rounded-lg bg-surface hover:bg-raised border border-line text-slate-400 hover:text-slate-100 inline-flex items-center justify-center transition-colors"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                title="Kapat (Esc)"
                className="h-8 w-8 rounded-lg bg-surface hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Metadata & Actions */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="space-y-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-100 leading-snug break-words">
                {title}
              </h2>
              {statusBadges && (
                <div className="flex flex-wrap items-center gap-1.5">{statusBadges}</div>
              )}
            </div>

            {description && (
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line break-words">
                {description}
              </p>
            )}

            {/* Meta numerals (date, dimensions) */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono">
              <span>{dateText}</span>
              {extraMeta && <span>· {extraMeta}</span>}
            </div>

            {/* Action Buttons (rendered before Creator card links so external original/source anchor stays primary) */}
            <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>

            {/* Creator / Attribution Card */}
            <div className="p-3 rounded-xl bg-page/70 border border-line/80 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-slate-400">{creatorLabel}: </span>
                  <span className="text-slate-100 font-semibold break-words">{creatorName}</span>
                </div>
                {onFilterCreator && (
                  <button
                    type="button"
                    onClick={() => onFilterCreator(creatorName)}
                    title={`${creatorName} içeriklerini filtrele`}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-surface hover:bg-raised border border-line text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
                  >
                    <Filter className="w-3 h-3 text-slate-400" />
                    <span>Filtrele</span>
                  </button>
                )}
              </div>

              {submittedBy && (
                <div className="text-slate-400">
                  Gönderen: <span className="text-slate-200 font-medium">{submittedBy}</span>
                </div>
              )}

              {creatorUrl && (
                <div className="pt-0.5">
                  <a
                    href={creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white underline underline-offset-2"
                  >
                    <span>Profil</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                </div>
              )}
            </div>

            {/* Admin Actions */}
            {adminActions && (
              <div className="pt-3 border-t border-line/80 space-y-2">
                <div className="text-[11px] font-semibold text-slate-400">Yönetici</div>
                <div className="flex flex-wrap items-center gap-2">{adminActions}</div>
              </div>
            )}
          </div>

          {/* Inspector Footer: Stepper & Keyboard Hints */}
          <div className="px-4 py-3 border-t border-line/80 bg-page/60 shrink-0 space-y-2.5">
            {(hasPrev || hasNext) && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!hasPrev}
                  className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised disabled:opacity-35 disabled:pointer-events-none border border-line text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                  <span>Önceki</span>
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!hasNext}
                  className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised disabled:opacity-35 disabled:pointer-events-none border border-line text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Sonraki</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            )}

            <div className="hidden lg:flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <kbd className="font-mono px-1.5 py-0.5 rounded bg-raised border border-line text-slate-300">
                  ←
                </kbd>
                <kbd className="font-mono px-1.5 py-0.5 rounded bg-raised border border-line text-slate-300">
                  →
                </kbd>
                <span>Gez</span>
              </span>
              {extraShortcutHints}
              <span className="inline-flex items-center gap-1">
                <kbd className="font-mono px-1.5 py-0.5 rounded bg-raised border border-line text-slate-300">
                  I
                </kbd>
                <span>Panel</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="font-mono px-1.5 py-0.5 rounded bg-raised border border-line text-slate-300">
                  Esc
                </kbd>
                <span>Kapat</span>
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(dialogContent, document.body);
  }
  return dialogContent;
};
