import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Clapperboard,
  Image as ImageIcon,
  Maximize2,
  Play,
  RefreshCw,
  Search,
  Star,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { FanartItem, FanartUploadResult, FanartVillage } from '../types/fanart';
import { KickClipItem, KickClipUploadResult, VideoItem, VideoUploadResult } from '../types/media';
import { AppRoute } from '../hooks/useAppRoute';
import { fetchGallery, filterFanartItems, getAdminSession } from '../services/fanartService';
import { fetchScreenshotGallery } from '../services/screenshotService';
import { deleteVideo, filterVideoItems, getVideoThumbnailUrl, listVideos } from '../services/videoService';
import { deleteClip, filterClipItems, listClips } from '../services/clipService';
import { moveMediaItem } from '../services/mediaMove';
import { FANART_VILLAGES, formatFanartDate } from '../utils/fanartMeta';
import {
  MEDIA_SORT_OPTIONS,
  MediaSortMode,
  formatClipDuration,
  readMediaDeepLinkId,
  sortMediaItems,
  syncMediaDeepLink,
} from '../utils/mediaGalleryUtils';
import { MEDYA_SOURCES, MedyaImageSource } from '../utils/medyaSourceMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { ToastMessage } from './Toast';
import { VillageEmblem } from './VillageEmblems';
import { FanartUploadModal } from './FanartUploadModal';
import { FanartLightbox } from './FanartLightbox';
import { VideoUploadModal } from './VideoUploadModal';
import { ClipUploadModal } from './ClipUploadModal';
import { VideoLightbox } from './VideoLightbox';
import { OptimizedImage } from './OptimizedImage';
import { getYouTubeWatchUrl, isYouTubeVideo, YOUTUBE_CHANNEL_URL, YouTubeBadge, YouTubeIcon } from './YouTubeBadge';

/**
 * Videolar tab copy (#37): the SSR-reachable config surface for the video
 * section — same parameterization precedent as MEDYA_SOURCES for the image
 * tabs. The section itself is only DOM-reachable behind a tab switch, so
 * the strings live here where the logic-only tests can pin them.
 */
export const CLIP_SECTION_COPY = {
  title: 'Artline Kick Klipleri',
  intro:
    'Topluluğun Kick yayınlarından öne çıkan kısa klipler. Kendi klip bağlantını gönder veya klipleri keşfet.',
  submitLabel: 'Klip Gönder',
  searchPlaceholder: 'Başlık, kanal veya klipçi ara...',
  emptyTitle: 'Henüz yayınlanmış Kick klibi yok',
  emptyHint: 'İlk Kick klip bağlantısını göndermek için yukarıdaki Klip Gönder butonunu kullanın.',
  pendingToast: 'Kick klibi gönderiniz alındı! Yönetici onayından sonra klipler sayfasında görünecektir.',
  loadErrorFallback: 'Kick klipleri yüklenirken hata oluştu.',
} as const;

export const VIDEO_SECTION_COPY = {
  title: 'Artline Video Galerisi',
  intro:
    'Topluluğun oyun videoları ve highlight montajları. Kendi bağlantını gönder veya galeriyi keşfet.',
  submitLabel: 'Video Gönder',
  searchPlaceholder: 'Başlık veya yükleyici ara...',
  emptyTitle: 'Henüz yayınlanmış video yok',
  emptyHint: 'İlk video bağlantısını göndermek için yukarıdaki Video Gönder butonunu kullanın.',
  pendingToast: 'Video gönderiniz alındı! Yönetici onayından sonra galeride görünecektir.',
  loadErrorFallback: 'Video galerisi yüklenirken hata oluştu.',
} as const;

function useDeepLinkedLightbox<T extends { id: string }>(
  items: T[],
  isLoading: boolean,
  notify: (type: ToastMessage['type'], message: string) => void,
  sharePathname?: string
) {
  const [lightboxId, setLightboxIdState] = useState<string | null>(null);
  const handledInitialRef = useRef(false);

  const setLightboxId = useCallback(
    (next: string | null | ((prev: string | null) => string | null)) => {
      setLightboxIdState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        syncMediaDeepLink(resolved, sharePathname);
        return resolved;
      });
    },
    [sharePathname]
  );

  useEffect(() => {
    if (isLoading || handledInitialRef.current) return;
    handledInitialRef.current = true;
    if (typeof window === 'undefined') return;
    const requestedId = readMediaDeepLinkId(window.location.search);
    if (!requestedId) return;
    if (items.some((i) => i.id === requestedId)) {
      setLightboxIdState(requestedId);
    } else {
      syncMediaDeepLink(null, sharePathname);
      notify('info', 'Bu içerik bulunamadı veya kaldırılmış.');
    }
  }, [isLoading, items, notify, sharePathname]);

  return [lightboxId, setLightboxId] as const;
}

interface FeaturedStripCard {
  id: string;
  title: string;
  creator: string;
  thumbnailUrl?: string | null;
}

const FeaturedMediaStrip: React.FC<{
  cards: FeaturedStripCard[];
  onOpenItem: (id: string) => void;
}> = ({ cards, onOpenItem }) => {
  if (cards.length === 0) return null;
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
        <Star className="w-3.5 h-3.5 fill-orange-400 text-orange-400" />
        <span>Öne Çıkanlar</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.slice(0, 4).map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onOpenItem(card.id)}
            className="group flex items-center gap-3 p-2 rounded-xl bg-surface/80 border border-line/50 hover:border-orange-500/50 text-left transition-colors"
          >
            <div className="w-16 h-12 rounded-lg bg-page overflow-hidden shrink-0 flex items-center justify-center">
              {card.thumbnailUrl ? (
                <OptimizedImage
                  src={card.thumbnailUrl}
                  alt={card.title}
                  className="w-full h-full object-cover"
                  fallbackNode={<Star className="w-4 h-4 text-orange-400" />}
                />
              ) : (
                <Play className="w-4 h-4 text-orange-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-100 group-hover:text-orange-300 truncate transition-colors">
                {card.title}
              </div>
              <div className="text-[11px] text-orange-400 truncate mt-0.5">{card.creator}</div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

interface MediaSectionHeaderProps {
  icon: React.ReactNode;
  title: string;
  intro: string;
  isLoading: boolean;
  onRefresh: () => void;
  submitLabel: string;
  onOpenSubmit: () => void;
  extraAction?: React.ReactNode;
}

const MediaSectionHeader: React.FC<MediaSectionHeaderProps> = ({
  icon,
  title,
  intro,
  isLoading,
  onRefresh,
  submitLabel,
  onOpenSubmit,
  extraAction,
}) => (
  <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-line/40">
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        {icon}
        <h1 className="text-xl sm:text-2xl font-bold text-slate-100 naruto-title">{title}</h1>
      </div>
      <p className="text-sm text-slate-400">{intro}</p>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      {extraAction}
      <button
        type="button"
        onClick={onRefresh}
        aria-label="Galeriyi yenile"
        title="Galeriyi yenile"
        className="h-10 w-10 rounded-lg bg-surface/80 hover:bg-raised border border-line/50 text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
      >
        <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
      </button>

      <Button variant="primary" className="h-10" onClick={onOpenSubmit}>
        <Upload className="w-4 h-4" />
        <span>{submitLabel}</span>
      </Button>
    </div>
  </section>
);

const MediaCardSkeleton: React.FC<{ variant: 'image' | 'video' }> = ({ variant }) => (
  <div
    className={`rounded-2xl bg-surface/70 border border-line/30 overflow-hidden flex flex-col animate-pulse ${
      variant === 'image' ? 'h-72' : ''
    }`}
  >
    <div
      className={`w-full bg-raised/60 ${
        variant === 'image' ? 'flex-1 min-h-0' : 'aspect-video'
      }`}
    />
    <div className="p-3 space-y-2 shrink-0">
      <div className="h-3.5 w-3/4 rounded bg-raised/80" />
      <div className="flex items-center justify-between gap-2">
        <div className="h-3 w-1/3 rounded bg-raised/60" />
        <div className="h-3 w-1/4 rounded bg-raised/50" />
      </div>
    </div>
  </div>
);

interface FanartGalleryProps {
  isLoading: boolean;
  loadError: string | null;
  /** Full gallery — distinguishes the two empty-state messages. */
  items: FanartItem[];
  /** Filtered items — what the grid renders. */
  filteredItems: FanartItem[];
  /** Source-specific empty-state copy (MEDYA_SOURCES). */
  emptyTitle: string;
  emptyHint: string;
  submitLabel?: string;
  onOpenSubmit?: () => void;
  onResetFilters?: () => void;
  /**
   * Admin move control (#35, D3): presence gates rendering — visitors never
   * see the button. The label names the destination category ("Taşı: ...").
   */
  moveControl?: { label: string; onMove: (item: FanartItem) => void };
  onFilterCreator?: (creator: string) => void;
  onOpenItem: (id: string) => void;
}

/**
 * Gallery body: the four kept states (error / skeleton / empty / grid) as a
 * pure presentational seam. The data fetch lives in the page's effect, so
 * extracting the states here keeps them drivable without a DOM — the repo's
 * logic-only test convention. Village badges come from the shared Badge
 * primitive (§6.4); village colors stay confined to badges (§4.3).
 *
 * Moved from FanartPage.tsx, which #34 dissolved into MedyaPage — the seam
 * and its pins carried over 1:1, except the empty-state copy, which is now
 * per-source (the fanart strings remain verbatim in MEDYA_SOURCES).
 */
export const FanartGallery: React.FC<FanartGalleryProps> = ({
  isLoading,
  loadError,
  items,
  filteredItems,
  emptyTitle,
  emptyHint,
  submitLabel,
  onOpenSubmit,
  onResetFilters,
  moveControl,
  onFilterCreator,
  onOpenItem,
}) => {
  const featuredCards = useMemo(
    () =>
      items
        .filter((i) => i.featured)
        .map((i) => ({
          id: i.id,
          title: i.title,
          creator: i.artist,
          thumbnailUrl: i.thumbUrl || i.url,
        })),
    [items]
  );

  return (
    <>
      {!loadError && !isLoading && (
        <FeaturedMediaStrip cards={featuredCards} onOpenItem={onOpenItem} />
      )}
      {loadError ? (
        <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-3">
          <p className="text-base font-semibold text-rose-300">{loadError}</p>
          <p className="text-sm text-slate-400">
            Yerel geliştirme için Docker Apache (<code className="text-slate-200">npm run preview:apache</code>) veya cPanel PHP sunucusunun çalıştığından emin olun.
          </p>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <MediaCardSkeleton key={i} variant="image" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-20 px-6 text-center space-y-4">
          <ImageIcon className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-200">
              {items.length === 0 ? emptyTitle : 'Aramayla eşleşen eser bulunamadı'}
            </h3>
            <p className="text-sm text-slate-400">
              {items.length === 0 ? emptyHint : 'Farklı bir köy filtresi veya arama kelimesi deneyin.'}
            </p>
          </div>
          {items.length === 0 && onOpenSubmit && submitLabel && (
            <Button variant="primary" className="h-9" onClick={onOpenSubmit}>
              <Upload className="w-3.5 h-3.5" />
              <span>{submitLabel}</span>
            </Button>
          )}
          {items.length > 0 && onResetFilters && (
            <Button variant="secondary" className="h-9" onClick={onResetFilters}>
              Filtreleri Sıfırla
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {filteredItems.map((item, index) => {
            const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
            return (
              <article
                key={item.id}
                className="group fanart-card-cv flex flex-col"
              >
                <div className="relative aspect-[4/3] bg-surface rounded-xl overflow-hidden border border-line/40 group-hover:border-orange-500/50 transition-colors">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="w-full h-full block"
                    aria-label={`${item.title} eserini büyüt`}
                  >
                    <div className="relative w-full h-full group-hover:scale-105 transition-transform duration-300">
                      <OptimizedImage
                        src={item.thumbUrl || item.url}
                        fallbackSrc={item.thumbUrl ? item.url : null}
                        alt={item.title}
                        width={item.width ?? undefined}
                        height={item.height ?? undefined}
                        loading={index < 4 ? 'eager' : 'lazy'}
                        fetchPriority={index < 2 ? 'high' : 'auto'}
                        className="w-full h-full object-cover"
                        fallbackNode={
                          <div className="w-full h-full flex items-center justify-center bg-page">
                            <ImageIcon className="w-7 h-7 text-slate-600" />
                          </div>
                        }
                      />
                    </div>
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center pointer-events-none">
                      <span className="opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all duration-150 w-10 h-10 rounded-full bg-black/65 border border-white/20 flex items-center justify-center backdrop-blur-sm">
                        <Maximize2 className="w-4 h-4 text-white" />
                      </span>
                    </div>
                  </button>

                  <Badge
                    variant="village"
                    village={item.village}
                    className="absolute top-2.5 left-2.5 backdrop-blur-sm opacity-90 group-hover:opacity-100 transition-opacity"
                  >
                    <VillageEmblem
                      village={item.village === 'genel' ? 'all' : item.village}
                      className="w-3 h-3"
                    />
                    {villageMeta.label}
                  </Badge>

                  {/* Admin move control (#35): sibling of the lightbox
                      trigger (nested buttons are invalid), top-right — the
                      village badge owns the top-left. Neutral chrome: move
                      is not a danger action (rose stays delete-only). */}
                  {moveControl && (
                    <button
                      type="button"
                      onClick={() => moveControl.onMove(item)}
                      title={moveControl.label}
                      aria-label={`${item.title} — ${moveControl.label}`}
                      className="absolute top-2.5 right-2.5 h-8 w-8 rounded-lg bg-page/85 hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center backdrop-blur-sm transition-colors"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="pt-3 px-0.5 space-y-1 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                      <button
                        type="button"
                        onClick={() => onOpenItem(item.id)}
                        className="text-left hover:text-orange-300 transition-colors truncate max-w-full block"
                      >
                        {item.title}
                      </button>
                    </h3>
                    {item.featured && (
                      <span
                        title="Öne çıkan içerik"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[10px] font-semibold shrink-0"
                      >
                        <Star className="w-2.5 h-2.5 fill-orange-400 text-orange-400" />
                        <span>Öne Çıkan</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    {onFilterCreator ? (
                      <button
                        type="button"
                        onClick={() => onFilterCreator(item.artist)}
                        title={`${item.artist} içeriklerini filtrele`}
                        className="text-orange-400 hover:text-orange-300 hover:underline font-semibold truncate text-left"
                      >
                        {item.artist}
                      </button>
                    ) : (
                      <span className="text-orange-400 font-semibold truncate">{item.artist}</span>
                    )}
                    <span className="text-slate-500 font-mono shrink-0">
                      {formatFanartDate(item.approvedAt || item.createdAt)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 pt-1">
                      {item.description}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};

interface VillageFilterBarProps {
  selectedVillage: FanartVillage | 'all';
  onSelectVillage: (village: FanartVillage | 'all') => void;
  villageCounts: Record<FanartVillage | 'all', number>;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchPlaceholder: string;
  sortMode?: MediaSortMode;
  onSortChange?: (mode: MediaSortMode) => void;
  creatorFilter?: string | null;
  onClearCreatorFilter?: () => void;
}

/**
 * Village pills + search bar (#34 pattern, reused by #37): one markup, two
 * consumers — the image sections and the video section — so the video tab's
 * "same pattern as the image tabs" acceptance is structural, not duplicated.
 * Labels come from VILLAGE_META and counts ride the pills (§6.4).
 */
const VillageFilterBar: React.FC<VillageFilterBarProps> = ({
  selectedVillage,
  onSelectVillage,
  villageCounts,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  sortMode = 'newest',
  onSortChange,
  creatorFilter,
  onClearCreatorFilter,
}) => {
  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectVillage('all')}
            className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              selectedVillage === 'all'
                ? VILLAGE_META.all.activeClass
                : `bg-surface/80 border-line/50 text-slate-300 ${VILLAGE_META.all.hoverTextClass} hover:bg-raised`
            }`}
          >
            <span>{VILLAGE_META.all.label}</span>
            <span className="font-mono text-[10px] opacity-80">{villageCounts.all}</span>
          </button>

          {FANART_VILLAGES.map((v) => {
            const villageMeta = VILLAGE_META[v];
            const active = selectedVillage === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => onSelectVillage(v)}
                className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? villageMeta.activeClass
                    : `bg-surface/80 border-line/50 text-slate-300 ${villageMeta.hoverTextClass ?? ''} hover:bg-raised`
                }`}
              >
                <VillageEmblem village={v === 'genel' ? 'all' : v} className="w-3.5 h-3.5" />
                <span>{villageMeta.label}</span>
                <span className="font-mono text-[10px] opacity-80">{villageCounts[v]}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onSortChange && (
            <select
              aria-label="Sıralama"
              value={sortMode}
              onChange={(e) => onSortChange(e.target.value as MediaSortMode)}
              className="h-10 px-3 rounded-lg bg-surface/80 border border-line/50 focus:border-orange-500 text-xs font-medium text-slate-200 outline-none shrink-0 transition-colors"
            >
              {MEDIA_SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface/80 border border-line/50 focus:border-orange-500 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {creatorFilter && onClearCreatorFilter && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Filtre:</span>
          <button
            type="button"
            onClick={onClearCreatorFilter}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/40 text-orange-300 hover:bg-orange-500/25 font-semibold transition-colors"
          >
            <span>{creatorFilter}</span>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </section>
  );
};

interface ImageGallerySectionProps {
  source: MedyaImageSource;
  isAdmin: boolean;
  onNotify: (toast: ToastMessage) => void;
}

/**
 * The shared image-tab gallery section (#34): one body parameterized by
 * source — village pills + counts, search, FanartGallery grid, upload
 * button, lightbox. This is the dissolved FanartPage body; the data fetch
 * keys off the source, the upload modal + toasts read MEDYA_SOURCES[source],
 * and isAdmin (real session now, no longer hardcoded false) gates the
 * admin surfaces. Keyed by source in MedyaPage, so each tab mounts fresh
 * and fetches its own store.
 */
const ImageGallerySection: React.FC<ImageGallerySectionProps> = ({
  source,
  isAdmin,
  onNotify,
}) => {
  const meta = MEDYA_SOURCES[source];
  const [items, setItems] = useState<FanartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedVillage, setSelectedVillage] = useState<FanartVillage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [randomSeed, setRandomSeed] = useState(1);
  const [creatorFilter, setCreatorFilter] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `${source}-${Date.now()}`, type, message });
    },
    [onNotify, source]
  );

  const sharePathname = source === 'screenshots' ? '/ekran-goruntuleri' : '/eserler';
  const [lightboxId, setLightboxId] = useDeepLinkedLightbox(
    items,
    isLoading,
    notify,
    sharePathname
  );

  const handleSortChange = useCallback((mode: MediaSortMode) => {
    setSortMode(mode);
    if (mode === 'random') {
      setRandomSeed(Date.now());
    }
  }, []);

  const refreshGallery = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const gallery =
        source === 'fanart' ? await fetchGallery('all') : await fetchScreenshotGallery('all');
      setItems(gallery);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : meta.loadErrorFallback);
    } finally {
      setIsLoading(false);
    }
  }, [source, meta.loadErrorFallback]);

  useEffect(() => {
    refreshGallery();
  }, [refreshGallery]);

  const filteredItems = useMemo(() => {
    const base = filterFanartItems(items, selectedVillage, searchQuery).filter((item) =>
      creatorFilter ? item.artist.toLowerCase() === creatorFilter.toLowerCase() : true
    );
    return sortMediaItems(base, sortMode, randomSeed);
  }, [items, selectedVillage, searchQuery, creatorFilter, sortMode, randomSeed]);

  const villageCounts = useMemo(() => {
    const counts: Record<FanartVillage | 'all', number> = {
      all: items.length,
      konoha: 0,
      suna: 0,
      genel: 0,
    };
    for (const item of items) {
      counts[item.village] = (counts[item.village] || 0) + 1;
    }
    return counts;
  }, [items]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? filteredItems.findIndex((i) => i.id === lightboxId) : -1),
    [filteredItems, lightboxId]
  );
  const lightboxItem = lightboxIndex >= 0 ? filteredItems[lightboxIndex] : null;
  const lightboxPreloadUrls = useMemo(() => {
    if (lightboxIndex < 0) return [];
    const urls: string[] = [];
    if (lightboxIndex > 0) urls.push(filteredItems[lightboxIndex - 1].url);
    if (lightboxIndex < filteredItems.length - 1) urls.push(filteredItems[lightboxIndex + 1].url);
    return urls;
  }, [filteredItems, lightboxIndex]);
  const filmstripItems = useMemo(
    () =>
      filteredItems.map((i) => ({
        id: i.id,
        title: i.title,
        thumbnailUrl: i.thumbUrl || i.url,
      })),
    [filteredItems]
  );

  const handleUploaded = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    if (result.status === 'approved') {
      setItems((prev) => [result.item, ...prev]);
      notify('success', `"${result.item.title}" galeriye yayınlandı.`);
    } else {
      notify('success', meta.pendingToast);
    }
  };

  // Admin category move (#35, D3): on success the item leaves the current
  // list (counts derive from it, so they refresh too) and the lightbox
  // closes if it was open on the moved item; on failure the item stays and
  // the server message toasts. The movingId guard makes double-clicks inert.
  const handleMove = useCallback(
    async (item: FanartItem) => {
      if (movingId) return;
      setMovingId(item.id);
      try {
        await moveMediaItem(item.id, source);
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setLightboxId((prev) => (prev === item.id ? null : prev));
        notify('success', `"${item.title}" ${meta.moveDestinationLabel} galerisine taşındı.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Eser taşınamadı.');
      } finally {
        setMovingId(null);
      }
    },
    [movingId, source, meta.moveDestinationLabel, notify]
  );

  const moveControl = isAdmin
    ? { label: `Taşı: ${meta.moveDestinationLabel}`, onMove: handleMove }
    : undefined;

  const resetFilters = () => {
    setSelectedVillage('all');
    setSearchQuery('');
    setCreatorFilter(null);
  };

  return (
    <>
      <MediaSectionHeader
        icon={<ImageIcon className="w-6 h-6 text-orange-400" />}
        title={meta.title}
        intro={meta.intro}
        isLoading={isLoading}
        onRefresh={refreshGallery}
        submitLabel={meta.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
      />

      {/* Filter Pills & Search — shared bar (#37 extraction, markup verbatim) */}
      <VillageFilterBar
        selectedVillage={selectedVillage}
        onSelectVillage={setSelectedVillage}
        villageCounts={villageCounts}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={source === 'screenshots' ? 'Başlık veya çeken ara...' : 'Başlık veya çizer ara...'}
        sortMode={sortMode}
        onSortChange={handleSortChange}
        creatorFilter={creatorFilter}
        onClearCreatorFilter={() => setCreatorFilter(null)}
      />

      {/* Gallery Content */}
      <FanartGallery
        isLoading={isLoading}
        loadError={loadError}
        items={items}
        filteredItems={filteredItems}
        emptyTitle={meta.emptyTitle}
        emptyHint={meta.emptyHint}
        submitLabel={meta.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
        onResetFilters={resetFilters}
        moveControl={moveControl}
        onFilterCreator={setCreatorFilter}
        onOpenItem={setLightboxId}
      />

      {/* Modals */}
      <FanartUploadModal
        isOpen={isUploadOpen}
        isAdmin={isAdmin}
        source={source}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <FanartLightbox
        item={lightboxItem}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1}
        currentIndex={lightboxIndex}
        totalCount={filteredItems.length}
        filmstripItems={filmstripItems}
        onSelectId={setLightboxId}
        onFilterCreator={(creator) => {
          setCreatorFilter(creator);
          setLightboxId(null);
        }}
        sharePathname={sharePathname}
        preloadUrls={lightboxPreloadUrls}
        isAdmin={isAdmin}
        creatorLabel={meta.creatorLabel}
        moveLabel={moveControl?.label}
        onMove={moveControl?.onMove}
        onClose={() => setLightboxId(null)}
        onPrev={() => {
          if (lightboxIndex > 0) setLightboxId(filteredItems[lightboxIndex - 1].id);
        }}
        onNext={() => {
          if (lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1) {
            setLightboxId(filteredItems[lightboxIndex + 1].id);
          }
        }}
      />
    </>
  );
};

interface VideoGalleryProps {
  isLoading: boolean;
  loadError: string | null;
  /** Full gallery — distinguishes the two empty-state messages. */
  items: VideoItem[];
  /** Filtered items — what the grid renders. */
  filteredItems: VideoItem[];
  /** Section-specific empty-state copy (VIDEO_SECTION_COPY). */
  emptyTitle: string;
  emptyHint: string;
  submitLabel?: string;
  onOpenSubmit?: () => void;
  onResetFilters?: () => void;
  onFilterCreator?: (creator: string) => void;
  onOpenItem: (id: string) => void;
}

/**
 * Video grid (#37, revision 1): the same four kept states as FanartGallery,
 * but every tile is a pure placeholder — revision 1 dropped poster capture,
 * so the tile renders a play overlay over a flat page background and makes
 * no image request at all. No move control here (D3 excludes videos from
 * category moves).
 */
export const VideoGallery: React.FC<VideoGalleryProps> = ({
  isLoading,
  loadError,
  items,
  filteredItems,
  emptyTitle,
  emptyHint,
  submitLabel,
  onOpenSubmit,
  onResetFilters,
  onFilterCreator,
  onOpenItem,
}) => {
  const featuredCards = useMemo(
    () =>
      items
        .filter((i) => i.featured)
        .map((i) => ({
          id: i.id,
          title: i.title,
          creator: i.uploader,
          thumbnailUrl: getVideoThumbnailUrl(i),
        })),
    [items]
  );

  return (
    <>
      {!loadError && !isLoading && (
        <FeaturedMediaStrip cards={featuredCards} onOpenItem={onOpenItem} />
      )}
      {loadError ? (
        <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-3">
          <p className="text-base font-semibold text-rose-300">{loadError}</p>
          <p className="text-sm text-slate-400">
            Yerel geliştirme için Docker Apache (<code className="text-slate-200">npm run preview:apache</code>) veya cPanel PHP sunucusunun çalıştığından emin olun.
          </p>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <MediaCardSkeleton key={i} variant="video" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-20 px-6 text-center space-y-4">
          <Play className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-200">
              {items.length === 0 ? emptyTitle : 'Aramayla eşleşen video bulunamadı'}
            </h3>
            <p className="text-sm text-slate-400">
              {items.length === 0 ? emptyHint : 'Farklı bir köy filtresi veya arama kelimesi deneyin.'}
            </p>
          </div>
          {items.length === 0 && onOpenSubmit && submitLabel && (
            <Button variant="primary" className="h-9" onClick={onOpenSubmit}>
              <Upload className="w-3.5 h-3.5" />
              <span>{submitLabel}</span>
            </Button>
          )}
          {items.length > 0 && onResetFilters && (
            <Button variant="secondary" className="h-9" onClick={onResetFilters}>
              Filtreleri Sıfırla
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {filteredItems.map((item, index) => {
            const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
            const thumbnailUrl = getVideoThumbnailUrl(item);
            return (
              <article
                key={item.id}
                className="group fanart-card-cv flex flex-col"
              >
                <div className="relative aspect-video bg-surface rounded-xl overflow-hidden border border-line/40 group-hover:border-orange-500/50 transition-colors">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="w-full h-full block relative"
                    aria-label={`${item.title} videosunu oynat`}
                  >
                    {thumbnailUrl ? (
                      <>
                        <OptimizedImage
                          src={thumbnailUrl}
                          alt={item.title}
                          loading={index < 4 ? 'eager' : 'lazy'}
                          fetchPriority={index < 2 ? 'high' : 'auto'}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          fallbackNode={
                            <div className="w-full h-full flex items-center justify-center bg-page">
                              <Play className="w-10 h-10 text-slate-600 group-hover:text-orange-400 transition-colors" />
                            </div>
                          }
                        />
                        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/35 transition-colors flex items-center justify-center pointer-events-none">
                          <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 flex items-center justify-center backdrop-blur-sm group-hover:border-orange-400/70 transition-colors">
                            <Play className="w-5 h-5 text-white group-hover:text-orange-400 fill-current ml-0.5 transition-colors" />
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Play className="w-10 h-10 text-slate-600 group-hover:text-orange-400 transition-colors" />
                      </div>
                    )}
                  </button>

                  <Badge
                    variant="village"
                    village={item.village}
                    className="absolute top-2.5 left-2.5 backdrop-blur-sm opacity-90 group-hover:opacity-100 transition-opacity"
                  >
                    <VillageEmblem
                      village={item.village === 'genel' ? 'all' : item.village}
                      className="w-3 h-3"
                    />
                    {villageMeta.label}
                  </Badge>

                  {isYouTubeVideo(item) && (
                    <a
                      href={getYouTubeWatchUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="YouTube'da izle"
                      aria-label={`${item.title} — YouTube'da izle`}
                      className="absolute bottom-2.5 right-2.5 px-2 py-1 rounded-md bg-[#0f0f0f] hover:bg-[#1f1f1f] border border-line inline-flex items-center gap-1 text-[11px] font-semibold text-white transition-colors"
                    >
                      <YouTubeIcon className="w-4 h-3 shrink-0" />
                      <span>YouTube</span>
                    </a>
                  )}
                </div>

                <div className="pt-3 px-0.5 space-y-1 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                      <button
                        type="button"
                        onClick={() => onOpenItem(item.id)}
                        className="text-left hover:text-orange-300 transition-colors truncate max-w-full block"
                      >
                        {item.title}
                      </button>
                    </h3>
                    {item.featured && (
                      <span
                        title="Öne çıkan video"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[10px] font-semibold shrink-0"
                      >
                        <Star className="w-2.5 h-2.5 fill-orange-400 text-orange-400" />
                        <span>Öne Çıkan</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    {onFilterCreator ? (
                      <button
                        type="button"
                        onClick={() => onFilterCreator(item.uploader)}
                        title={`${item.uploader} videolarını filtrele`}
                        className="text-orange-400 hover:text-orange-300 hover:underline font-semibold truncate text-left"
                      >
                        {item.uploader}
                      </button>
                    ) : (
                      <span className="text-orange-400 font-semibold truncate">{item.uploader}</span>
                    )}
                    <span className="text-slate-500 font-mono shrink-0">
                      {formatFanartDate(item.approvedAt || item.createdAt)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 pt-1">
                      {item.description}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};

interface VideoSectionProps {
  isAdmin: boolean;
  onNotify: (toast: ToastMessage) => void;
}

/**
 * The Videolar section (#37): the image section's body shape — fetch,
 * village pills + search, grid, upload modal, lightbox — wired to the
 * videos.php contract (revision 1: links only, no file fields anywhere).
 * No move control (D3); admin submissions auto-approve server-side, so the
 * approved toast is the only publish path. Keyed off the tab in MedyaPage,
 * so it mounts fresh like the image sections.
 */
export const VideoSection: React.FC<VideoSectionProps> = ({ isAdmin, onNotify }) => {
  const [items, setItems] = useState<VideoItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedVillage, setSelectedVillage] = useState<FanartVillage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [randomSeed, setRandomSeed] = useState(1);
  const [creatorFilter, setCreatorFilter] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `videos-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const sharePathname = '/videolar';
  const [lightboxId, setLightboxId] = useDeepLinkedLightbox(
    items,
    isLoading,
    notify,
    sharePathname
  );

  const handleSortChange = useCallback((mode: MediaSortMode) => {
    setSortMode(mode);
    if (mode === 'random') {
      setRandomSeed(Date.now());
    }
  }, []);

  const refreshGallery = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setItems(await listVideos('all'));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : VIDEO_SECTION_COPY.loadErrorFallback);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshGallery();
  }, [refreshGallery]);

  const filteredItems = useMemo(() => {
    const base = filterVideoItems(items, selectedVillage, searchQuery).filter((item) =>
      creatorFilter ? item.uploader.toLowerCase() === creatorFilter.toLowerCase() : true
    );
    return sortMediaItems(base, sortMode, randomSeed);
  }, [items, selectedVillage, searchQuery, creatorFilter, sortMode, randomSeed]);

  const villageCounts = useMemo(() => {
    const counts: Record<FanartVillage | 'all', number> = {
      all: items.length,
      konoha: 0,
      suna: 0,
      genel: 0,
    };
    for (const item of items) {
      counts[item.village] = (counts[item.village] || 0) + 1;
    }
    return counts;
  }, [items]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? filteredItems.findIndex((i) => i.id === lightboxId) : -1),
    [filteredItems, lightboxId]
  );
  const lightboxItem = lightboxIndex >= 0 ? filteredItems[lightboxIndex] : null;
  const videoFilmstripItems = useMemo(
    () =>
      filteredItems.map((i) => ({
        id: i.id,
        title: i.title,
        thumbnailUrl: getVideoThumbnailUrl(i),
      })),
    [filteredItems]
  );

  const handleUploaded = (result: VideoUploadResult) => {
    setIsUploadOpen(false);
    if (result.status === 'approved') {
      setItems((prev) => [result.item, ...prev]);
      notify('success', `"${result.item.title}" galeriye yayınlandı.`);
    } else {
      notify('success', VIDEO_SECTION_COPY.pendingToast);
    }
  };

  const handleDeleteVideo = useCallback(
    async (item: VideoItem) => {
      if (!isAdmin) return;
      try {
        await deleteVideo(item.id, 'approved');
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setLightboxId((prev) => (prev === item.id ? null : prev));
        notify('info', `"${item.title}" silindi.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Video silinemedi.');
      }
    },
    [isAdmin, notify, setLightboxId]
  );

  const resetFilters = () => {
    setSelectedVillage('all');
    setSearchQuery('');
    setCreatorFilter(null);
  };

  return (
    <>
      <MediaSectionHeader
        icon={<VideoIcon className="w-6 h-6 text-orange-400" />}
        title={VIDEO_SECTION_COPY.title}
        intro={VIDEO_SECTION_COPY.intro}
        isLoading={isLoading}
        onRefresh={refreshGallery}
        submitLabel={VIDEO_SECTION_COPY.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
        extraAction={
          <YouTubeBadge
            href={YOUTUBE_CHANNEL_URL}
            label="YouTube"
            title="Artline YouTube Kanalı"
            className="h-10 px-3"
          />
        }
      />

      <VillageFilterBar
        selectedVillage={selectedVillage}
        onSelectVillage={setSelectedVillage}
        villageCounts={villageCounts}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={VIDEO_SECTION_COPY.searchPlaceholder}
        sortMode={sortMode}
        onSortChange={handleSortChange}
        creatorFilter={creatorFilter}
        onClearCreatorFilter={() => setCreatorFilter(null)}
      />

      {/* Gallery Content */}
      <VideoGallery
        isLoading={isLoading}
        loadError={loadError}
        items={items}
        filteredItems={filteredItems}
        emptyTitle={VIDEO_SECTION_COPY.emptyTitle}
        emptyHint={VIDEO_SECTION_COPY.emptyHint}
        submitLabel={VIDEO_SECTION_COPY.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
        onResetFilters={resetFilters}
        onFilterCreator={setCreatorFilter}
        onOpenItem={setLightboxId}
      />

      {/* Modals */}
      <VideoUploadModal
        isOpen={isUploadOpen}
        isAdmin={isAdmin}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <VideoLightbox
        item={lightboxItem}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1}
        currentIndex={lightboxIndex}
        totalCount={filteredItems.length}
        filmstripItems={videoFilmstripItems}
        onSelectId={setLightboxId}
        onFilterCreator={(creator) => {
          setCreatorFilter(creator);
          setLightboxId(null);
        }}
        sharePathname={sharePathname}
        isAdmin={isAdmin}
        onDelete={isAdmin ? (target) => handleDeleteVideo(target as VideoItem) : undefined}
        onClose={() => setLightboxId(null)}
        onPrev={() => {
          if (lightboxIndex > 0) setLightboxId(filteredItems[lightboxIndex - 1].id);
        }}
        onNext={() => {
          if (lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1) {
            setLightboxId(filteredItems[lightboxIndex + 1].id);
          }
        }}
      />
    </>
  );
};

interface ClipGalleryProps {
  isLoading: boolean;
  loadError: string | null;
  items: KickClipItem[];
  filteredItems: KickClipItem[];
  emptyTitle: string;
  emptyHint: string;
  submitLabel?: string;
  onOpenSubmit?: () => void;
  onResetFilters?: () => void;
  onFilterCreator?: (creator: string) => void;
  onOpenItem: (id: string) => void;
}

export const ClipGallery: React.FC<ClipGalleryProps> = ({
  isLoading,
  loadError,
  items,
  filteredItems,
  emptyTitle,
  emptyHint,
  submitLabel,
  onOpenSubmit,
  onResetFilters,
  onFilterCreator,
  onOpenItem,
}) => {
  const featuredCards = useMemo(
    () =>
      items
        .filter((i) => i.featured)
        .map((i) => ({
          id: i.id,
          title: i.title,
          creator: i.channelSlug ? `@${i.channelSlug} · ${i.uploader}` : i.uploader,
          thumbnailUrl: i.thumbnailUrl ?? null,
        })),
    [items]
  );

  return (
    <>
      {!loadError && !isLoading && (
        <FeaturedMediaStrip cards={featuredCards} onOpenItem={onOpenItem} />
      )}
      {loadError ? (
        <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-3">
          <p className="text-base font-semibold text-rose-300">{loadError}</p>
          <p className="text-sm text-slate-400">
            Yerel geliştirme için Docker Apache (<code className="text-slate-200">npm run preview:apache</code>) veya cPanel PHP sunucusunun çalıştığından emin olun.
          </p>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <MediaCardSkeleton key={i} variant="video" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-20 px-6 text-center space-y-4">
          <Clapperboard className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-200">
              {items.length === 0 ? emptyTitle : 'Aramayla eşleşen klip bulunamadı'}
            </h3>
            <p className="text-sm text-slate-400">
              {items.length === 0 ? emptyHint : 'Farklı bir köy filtresi veya arama kelimesi deneyin.'}
            </p>
          </div>
          {items.length === 0 && onOpenSubmit && submitLabel && (
            <Button variant="primary" className="h-9" onClick={onOpenSubmit}>
              <Upload className="w-3.5 h-3.5" />
              <span>{submitLabel}</span>
            </Button>
          )}
          {items.length > 0 && onResetFilters && (
            <Button variant="secondary" className="h-9" onClick={onResetFilters}>
              Filtreleri Sıfırla
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {filteredItems.map((item, index) => {
            const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
            const durationText = formatClipDuration(item.duration);
            return (
              <article
                key={item.id}
                className="group fanart-card-cv flex flex-col"
              >
                <div className="relative aspect-video bg-surface rounded-xl overflow-hidden border border-line/40 group-hover:border-orange-500/50 transition-colors">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="w-full h-full block relative"
                    aria-label={`${item.title} klibini oynat`}
                  >
                    {item.thumbnailUrl ? (
                      <>
                        <OptimizedImage
                          src={item.thumbnailUrl}
                          alt={item.title}
                          loading={index < 4 ? 'eager' : 'lazy'}
                          fetchPriority={index < 2 ? 'high' : 'auto'}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          fallbackNode={
                            <div className="w-full h-full flex items-center justify-center bg-page">
                              <Play className="w-10 h-10 text-slate-600 group-hover:text-orange-400 transition-colors" />
                            </div>
                          }
                        />
                        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/35 transition-colors flex items-center justify-center pointer-events-none">
                          <span className="w-11 h-11 rounded-full bg-black/65 border border-white/20 flex items-center justify-center backdrop-blur-sm group-hover:border-orange-400/70 transition-colors">
                            <Play className="w-5 h-5 text-white group-hover:text-orange-400 fill-current ml-0.5 transition-colors" />
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Play className="w-10 h-10 text-slate-600 group-hover:text-orange-400 transition-colors" />
                      </div>
                    )}
                  </button>

                  <Badge
                    variant="village"
                    village={item.village}
                    className="absolute top-2.5 left-2.5 backdrop-blur-sm opacity-90 group-hover:opacity-100 transition-opacity"
                  >
                    <VillageEmblem
                      village={item.village === 'genel' ? 'all' : item.village}
                      className="w-3 h-3"
                    />
                    {villageMeta.label}
                  </Badge>

                  {durationText && (
                    <span className="absolute bottom-2.5 left-2.5 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-sm font-mono text-[10px] font-semibold text-slate-100">
                      {durationText}
                    </span>
                  )}

                  {item.channelSlug &&
                    (onFilterCreator ? (
                      <button
                        type="button"
                        onClick={() => onFilterCreator(`@${item.channelSlug}`)}
                        title={`@${item.channelSlug} kliplerini filtrele`}
                        className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 hover:bg-raised backdrop-blur-sm font-mono text-[10px] font-semibold text-slate-200 transition-colors"
                      >
                        @{item.channelSlug}
                      </button>
                    ) : (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm font-mono text-[10px] font-semibold text-slate-200">
                        @{item.channelSlug}
                      </span>
                    ))}
                </div>

                <div className="pt-3 px-0.5 space-y-1 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                      <button
                        type="button"
                        onClick={() => onOpenItem(item.id)}
                        className="text-left hover:text-orange-300 transition-colors truncate max-w-full block"
                      >
                        {item.title}
                      </button>
                    </h3>
                    {item.featured && (
                      <span
                        title="Öne çıkan klip"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-300 text-[10px] font-semibold shrink-0"
                      >
                        <Star className="w-2.5 h-2.5 fill-orange-400 text-orange-400" />
                        <span>Öne Çıkan</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    {onFilterCreator ? (
                      <button
                        type="button"
                        onClick={() => onFilterCreator(item.uploader)}
                        title={`${item.uploader} kliplerini filtrele`}
                        className="text-orange-400 hover:text-orange-300 hover:underline font-semibold truncate text-left"
                      >
                        {item.uploader}
                      </button>
                    ) : (
                      <span className="text-orange-400 font-semibold truncate">{item.uploader}</span>
                    )}
                    <span className="text-slate-500 font-mono shrink-0">
                      {formatFanartDate(item.approvedAt || item.createdAt)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-400 line-clamp-2 pt-1">
                      {item.description}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
};

export const ClipSection: React.FC<VideoSectionProps> = ({ isAdmin, onNotify }) => {
  const [items, setItems] = useState<KickClipItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedVillage, setSelectedVillage] = useState<FanartVillage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [randomSeed, setRandomSeed] = useState(1);
  const [creatorFilter, setCreatorFilter] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `clips-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const sharePathname = '/klipler';
  const [lightboxId, setLightboxId] = useDeepLinkedLightbox(
    items,
    isLoading,
    notify,
    sharePathname
  );

  const handleSortChange = useCallback((mode: MediaSortMode) => {
    setSortMode(mode);
    if (mode === 'random') {
      setRandomSeed(Date.now());
    }
  }, []);

  const refreshGallery = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setItems(await listClips('all'));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : CLIP_SECTION_COPY.loadErrorFallback);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshGallery();
  }, [refreshGallery]);

  const filteredItems = useMemo(() => {
    const base = filterClipItems(items, selectedVillage, searchQuery);
    const q = searchQuery.trim().toLowerCase();
    const searched = !q
      ? base
      : (() => {
          const seen = new Set(base.map((i) => i.id));
          const extra = items.filter(
            (item) =>
              !seen.has(item.id) &&
              (selectedVillage === 'all' || item.village === selectedVillage) &&
              (item.channelSlug ?? '').toLowerCase().includes(q)
          );
          return extra.length > 0 ? [...base, ...extra] : base;
        })();
    const byCreator = creatorFilter
      ? searched.filter((item) => {
          if (creatorFilter.startsWith('@')) {
            return (
              (item.channelSlug ?? '').toLowerCase() === creatorFilter.slice(1).toLowerCase() ||
              item.uploader.toLowerCase() === creatorFilter.toLowerCase()
            );
          }
          return item.uploader.toLowerCase() === creatorFilter.toLowerCase();
        })
      : searched;
    return sortMediaItems(byCreator, sortMode, randomSeed);
  }, [items, selectedVillage, searchQuery, creatorFilter, sortMode, randomSeed]);

  const villageCounts = useMemo(() => {
    const counts: Record<FanartVillage | 'all', number> = {
      all: items.length,
      konoha: 0,
      suna: 0,
      genel: 0,
    };
    for (const item of items) {
      counts[item.village] = (counts[item.village] || 0) + 1;
    }
    return counts;
  }, [items]);

  const lightboxIndex = useMemo(
    () => (lightboxId ? filteredItems.findIndex((i) => i.id === lightboxId) : -1),
    [filteredItems, lightboxId]
  );
  const lightboxItem = lightboxIndex >= 0 ? filteredItems[lightboxIndex] : null;
  const clipFilmstripItems = useMemo(
    () =>
      filteredItems.map((i) => ({
        id: i.id,
        title: i.title,
        thumbnailUrl: i.thumbnailUrl ?? null,
      })),
    [filteredItems]
  );

  const handleUploaded = (result: KickClipUploadResult) => {
    setIsUploadOpen(false);
    if (result.status === 'approved') {
      setItems((prev) => [result.item, ...prev]);
      notify('success', `"${result.item.title}" klipler sayfasına yayınlandı.`);
    } else {
      notify('success', CLIP_SECTION_COPY.pendingToast);
    }
  };

  const handleDeleteClip = useCallback(
    async (item: KickClipItem) => {
      if (!isAdmin) return;
      try {
        await deleteClip(item.id, 'approved');
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setLightboxId((prev) => (prev === item.id ? null : prev));
        notify('info', `"${item.title}" silindi.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Klip silinemedi.');
      }
    },
    [isAdmin, notify, setLightboxId]
  );

  const resetFilters = () => {
    setSelectedVillage('all');
    setSearchQuery('');
    setCreatorFilter(null);
  };

  return (
    <>
      <MediaSectionHeader
        icon={<Clapperboard className="w-6 h-6 text-orange-400" />}
        title={CLIP_SECTION_COPY.title}
        intro={CLIP_SECTION_COPY.intro}
        isLoading={isLoading}
        onRefresh={refreshGallery}
        submitLabel={CLIP_SECTION_COPY.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
      />

      <VillageFilterBar
        selectedVillage={selectedVillage}
        onSelectVillage={setSelectedVillage}
        villageCounts={villageCounts}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={CLIP_SECTION_COPY.searchPlaceholder}
        sortMode={sortMode}
        onSortChange={handleSortChange}
        creatorFilter={creatorFilter}
        onClearCreatorFilter={() => setCreatorFilter(null)}
      />

      <ClipGallery
        isLoading={isLoading}
        loadError={loadError}
        items={items}
        filteredItems={filteredItems}
        emptyTitle={CLIP_SECTION_COPY.emptyTitle}
        emptyHint={CLIP_SECTION_COPY.emptyHint}
        submitLabel={CLIP_SECTION_COPY.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
        onResetFilters={resetFilters}
        onFilterCreator={setCreatorFilter}
        onOpenItem={setLightboxId}
      />

      <ClipUploadModal
        isOpen={isUploadOpen}
        isAdmin={isAdmin}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <VideoLightbox
        item={lightboxItem}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1}
        currentIndex={lightboxIndex}
        totalCount={filteredItems.length}
        filmstripItems={clipFilmstripItems}
        onSelectId={setLightboxId}
        onFilterCreator={(creator) => {
          setCreatorFilter(creator);
          setLightboxId(null);
        }}
        sharePathname={sharePathname}
        isAdmin={isAdmin}
        onDelete={isAdmin ? (target) => handleDeleteClip(target as KickClipItem) : undefined}
        onClose={() => setLightboxId(null)}
        onPrev={() => {
          if (lightboxIndex > 0) setLightboxId(filteredItems[lightboxIndex - 1].id);
        }}
        onNext={() => {
          if (lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1) {
            setLightboxId(filteredItems[lightboxIndex + 1].id);
          }
        }}
      />
    </>
  );
};

function useIsAdminSession(): boolean {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((session) => {
        if (active) setIsAdmin(session.authenticated);
      })
      .catch(() => {
        if (active) setIsAdmin(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return isAdmin;
}

const MEDIA_NAV_ITEMS: { route: AppRoute; label: string }[] = [
  { route: 'eserler', label: 'Eserler' },
  { route: 'ekran-goruntuleri', label: 'Ekran Görüntüleri' },
  { route: 'videolar', label: 'Videolar' },
  { route: 'klipler', label: 'Kick Klipleri' },
];

const MediaSiblingNav: React.FC<{
  activeRoute: AppRoute;
  onNavigateRoute?: (route: AppRoute) => void;
}> = ({ activeRoute, onNavigateRoute }) => {
  if (!onNavigateRoute) return null;
  return (
    <nav aria-label="Medya kategorileri" className="flex flex-wrap items-center gap-1.5">
      {MEDIA_NAV_ITEMS.map(({ route, label }) => {
        const isActive = activeRoute === route;
        return (
          <button
            key={route}
            type="button"
            onClick={() => onNavigateRoute(route)}
            aria-current={isActive ? 'page' : undefined}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              isActive
                ? 'bg-orange-500/15 text-orange-300'
                : 'text-slate-400 hover:text-slate-100 hover:bg-raised/70'
            }`}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
};

export const StandaloneImagePage: React.FC<{
  source: MedyaImageSource;
  onNotify: (toast: ToastMessage) => void;
  onNavigateRoute?: (route: AppRoute) => void;
}> = ({ source, onNotify, onNavigateRoute }) => {
  const isAdmin = useIsAdminSession();
  const activeRoute: AppRoute = source === 'screenshots' ? 'ekran-goruntuleri' : 'eserler';
  return (
    <main className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <MediaSiblingNav activeRoute={activeRoute} onNavigateRoute={onNavigateRoute} />
        <ImageGallerySection key={source} source={source} isAdmin={isAdmin} onNotify={onNotify} />
      </div>
    </main>
  );
};

export const StandaloneVideoPage: React.FC<{
  onNotify: (toast: ToastMessage) => void;
  onNavigateRoute?: (route: AppRoute) => void;
}> = ({ onNotify, onNavigateRoute }) => {
  const isAdmin = useIsAdminSession();
  return (
    <main className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <MediaSiblingNav activeRoute="videolar" onNavigateRoute={onNavigateRoute} />
        <VideoSection isAdmin={isAdmin} onNotify={onNotify} />
      </div>
    </main>
  );
};

export const StandaloneClipPage: React.FC<{
  onNotify: (toast: ToastMessage) => void;
  onNavigateRoute?: (route: AppRoute) => void;
}> = ({ onNotify, onNavigateRoute }) => {
  const isAdmin = useIsAdminSession();
  return (
    <main className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <MediaSiblingNav activeRoute="klipler" onNavigateRoute={onNavigateRoute} />
        <ClipSection isAdmin={isAdmin} onNotify={onNotify} />
      </div>
    </main>
  );
};
