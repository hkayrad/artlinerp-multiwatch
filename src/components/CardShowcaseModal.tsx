import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  Link2,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { CardItem } from '../types/card';
import { formatFanartDate } from '../utils/fanartMeta';
import {
  buildMediaDeepLinkUrl,
  copyTextToClipboard,
  normalizeCreatorUrl,
} from '../utils/mediaGalleryUtils';
import { VILLAGE_META } from '../utils/villageMeta';
import { isEditableEventTarget, useDialogFocusManagement } from '../utils/dialogFocus';
import { CARD_VILLAGE_THEMES, CollectorCard3D } from './CollectorCard3D';
import { KonohaEmblem, SunaEmblem, VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { LinkifiedText } from './ui/LinkifiedText';

interface CardShowcaseModalProps {
  item: CardItem | null;
  hasPrev: boolean;
  hasNext: boolean;
  preloadUrls?: string[];
  currentIndex?: number;
  totalCount?: number;
  isAdmin: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDelete?: (item: CardItem) => void;
  onFilterCreator?: (creator: string) => void;
  sharePathname?: string;
}

const ShowcaseVillageEmblem: React.FC<{ village: CardItem['village']; className?: string }> = ({
  village,
  className,
}) => {
  if (village === 'konoha') return <KonohaEmblem className={className} />;
  if (village === 'suna') return <SunaEmblem className={className} />;
  return <VillageEmblem village="all" className={className} />;
};

/**
 * Full collector-card showcase dialog matching the EbediGeninModal stage:
 * interactive 3D-tilting, foil-glinting, flippable card on the left and
 * lore/quote, creator metadata, prev/next stepping, share link, and admin
 * actions on the right.
 */
export const CardShowcaseModal: React.FC<CardShowcaseModalProps> = ({
  item,
  hasPrev,
  hasNext,
  preloadUrls,
  currentIndex,
  totalCount,
  isAdmin,
  onClose,
  onPrev,
  onNext,
  onDelete,
  onFilterCreator,
  sharePathname = '/kartlar',
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setIsFlipped(false);
    setCopiedLink(false);
    setConfirmingDelete(false);
  }, [item?.id]);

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

  useDialogFocusManagement(Boolean(item), dialogRef);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableEventTarget(e.target)) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && hasPrev) {
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext) {
        onNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item) return null;

  const theme = CARD_VILLAGE_THEMES[item.village] ?? CARD_VILLAGE_THEMES.genel;
  const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
  const safeCreatorUrl = normalizeCreatorUrl(item.creatorUrl);
  const quoteLines = (item.description ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const hasCustomBack = Boolean(item.backUrl);

  const handleCopyShareLink = async () => {
    const shareUrl = buildMediaDeepLinkUrl(item.id, sharePathname);
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overscroll-contain animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative w-full max-w-6xl bg-page border border-line/80 ring-1 ring-white/10 rounded-3xl shadow-[0_32px_100px_-16px_rgba(0,0,0,0.95)] overflow-hidden max-h-[92dvh] overflow-y-auto md:overflow-hidden flex flex-col md:grid md:grid-cols-[minmax(0,440px)_1fr] lg:grid-cols-[minmax(0,500px)_1fr] outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="absolute top-4 right-4 z-20 p-2 rounded-xl bg-surface/90 border border-line/80 text-slate-400 hover:text-white hover:bg-raised transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left stage: interactive 3D collector card */}
        <div
          className={`relative ${theme.stageGlowClass} border-b md:border-b-0 md:border-r border-line/70 flex flex-col items-center justify-center gap-3.5 px-6 py-6 sm:p-7 lg:p-9 shrink-0`}
        >
          <CollectorCard3D
            frontSrc={item.url}
            frontThumbSrc={item.thumbUrl}
            frontAlt={item.title}
            backSrc={item.backUrl}
            backThumbSrc={item.backThumbUrl}
            backAlt={`${item.title} — arka yüz`}
            title={item.title}
            artist={item.artist}
            village={item.village}
            cardCode={item.cardCode}
            cardLevel={item.cardLevel}
            cardSubtitle={item.cardSubtitle}
            isFlipped={isFlipped}
            onToggleFlip={() => setIsFlipped((prev) => !prev)}
            ariaLabel={
              isFlipped
                ? `${item.title} kartının arka yüzü — ön yüze dönmek için tıklayın`
                : `${item.title} kartı — arka yüzü görmek için tıklayın`
            }
          />

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <RotateCw className={`w-3.5 h-3.5 shrink-0 ${theme.emblemClass}`} aria-hidden="true" />
              <span>
                {isFlipped ? 'Ön yüze dönmek için tıklayın' : 'Kartı çevirmek için tıklayın'}
              </span>
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-slate-400">
              {hasCustomBack ? 'Özel Arka Yüz' : 'Etkileşimli Arka Yüz'}
            </span>
          </div>
        </div>

        {/* Right stage: lore, identity, gallery stepping & actions */}
        <div className="relative flex flex-col justify-between gap-6 p-6 sm:p-9 md:p-11 lg:p-12 md:overflow-y-auto overscroll-contain bg-[radial-gradient(circle_at_85%_15%,rgba(249,115,22,0.06),rgba(11,15,23,0.98)_55%)]">
          <div className="space-y-5 pr-6 md:pr-4 my-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 ${theme.pillClass}`}>
                <ShowcaseVillageEmblem village={item.village} className={`w-4 h-4 shrink-0 ${theme.emblemClass}`} />
                <span className={`font-mono text-xs font-bold tracking-[0.14em] ${theme.pillTextClass}`}>
                  {villageMeta.fullName || villageMeta.label}
                </span>
              </div>
              {item.cardCode && (
                <span className="px-2.5 py-1 rounded-full bg-surface border border-line font-mono text-xs font-bold text-slate-200">
                  {item.cardCode}
                </span>
              )}
              {item.cardLevel && (
                <span className="px-2.5 py-1 rounded-full bg-surface border border-line font-mono text-xs font-bold text-orange-300">
                  {item.cardLevel}
                </span>
              )}
              {item.isAi && (
                <span
                  title={item.aiSource ? `Üstveri algılaması: ${item.aiSource}` : 'Yapay Zeka (AI) ile üretildi'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line text-xs font-semibold text-slate-200"
                >
                  <Bot className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
                  <span>Yapay Zeka</span>
                </span>
              )}
            </div>

            <div className="space-y-1">
              <h2 id={titleId} className="text-2xl sm:text-3xl font-bold text-white naruto-title">
                {item.title}
              </h2>
              {item.cardSubtitle && (
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-slate-400">
                  {item.cardSubtitle}
                </p>
              )}
            </div>

            {quoteLines.length > 0 ? (
              <figure className="relative space-y-5 pt-1">
                <span
                  aria-hidden="true"
                  className={`genin-oath-body pointer-events-none select-none block text-6xl sm:text-7xl leading-[0.55] opacity-20 -mb-2 ${theme.emblemClass}`}
                >
                  &ldquo;
                </span>

                <blockquote className="genin-oath-body relative border-l-2 border-orange-500/45 pl-5 sm:pl-6 space-y-2.5 text-[21px] sm:text-[24px] lg:text-[26px] leading-[1.38] tracking-normal max-w-[36ch]">
                  {quoteLines.map((line, index) => (
                    <p
                      key={`${index}-${line}`}
                      style={{ animationDelay: `${index * 75}ms` }}
                      className={`genin-oath-line ${
                        index === quoteLines.length - 1 ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      <LinkifiedText text={line} />
                    </p>
                  ))}
                </blockquote>

                <figcaption className="pl-5 sm:pl-6 pt-1 space-y-2">
                  <div
                    aria-hidden="true"
                    className="h-px w-24 bg-gradient-to-r from-orange-500/70 to-transparent"
                  />
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {item.cardCode && (
                      <span className="font-mono text-xs sm:text-sm font-bold tracking-[0.14em] text-slate-400">
                        - {item.cardCode}
                      </span>
                    )}
                    <span className="font-mono text-base sm:text-lg font-bold text-white">
                      {item.artist}
                    </span>
                  </div>
                </figcaption>
              </figure>
            ) : (
              <div className="p-4 rounded-2xl bg-surface/60 border border-line/60 space-y-1.5">
                <div className="text-xs text-slate-400">Çizer / Kart Sahibi</div>
                <div className="font-mono text-base font-bold text-orange-300">{item.artist}</div>
              </div>
            )}

            {/* Metadata chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-slate-400 font-mono">
                {formatFanartDate(item.approvedAt || item.createdAt)}
              </span>

              {onFilterCreator && (
                <button
                  type="button"
                  onClick={() => onFilterCreator(item.artist)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-raised border border-line text-slate-200 hover:text-orange-300 transition-colors"
                >
                  <Filter className="w-3 h-3" />
                  <span>{item.artist} kartları</span>
                </button>
              )}

              {safeCreatorUrl && (
                <a
                  href={safeCreatorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface hover:bg-raised border border-line text-slate-200 hover:text-orange-300 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Bağlantı</span>
                </a>
              )}
            </div>
          </div>

          {/* Bottom bar: Prev/Next + Share + Admin Delete */}
          <div className="pt-5 border-t border-line/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                className="h-9 px-3"
                disabled={!hasPrev}
                onClick={onPrev}
                aria-label="Önceki kart"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Önceki</span>
              </Button>
              <Button
                variant="secondary"
                className="h-9 px-3"
                disabled={!hasNext}
                onClick={onNext}
                aria-label="Sonraki kart"
              >
                <span className="hidden sm:inline">Sonraki</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
              {typeof currentIndex === 'number' && typeof totalCount === 'number' && totalCount > 0 && (
                <span className="font-mono text-xs text-slate-400 pl-1">
                  {currentIndex + 1} / {totalCount}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="h-9 px-3"
                onClick={handleCopyShareLink}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Paylaş</span>
                  </>
                )}
              </Button>

              {isAdmin && onDelete && (
                confirmingDelete ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="danger"
                      className="h-9 px-3"
                      onClick={() => onDelete(item)}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Evet, Sil</span>
                    </Button>
                    <Button
                      variant="secondary"
                      className="h-9 px-2.5"
                      onClick={() => setConfirmingDelete(false)}
                    >
                      İptal
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="danger"
                    className="h-9 px-3"
                    onClick={() => setConfirmingDelete(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sil</span>
                  </Button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
