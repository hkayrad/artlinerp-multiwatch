import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, IdCard, Layers, Sparkles, Upload } from 'lucide-react';
import { AppRoute } from '../hooks/useAppRoute';
import { useSearchParamSync } from '../hooks/useSearchParamSync';
import { CardItem, CardUploadResult } from '../types/card';
import { FanartVillage } from '../types/fanart';
import type { AiFilterMode } from '../utils/aiMetadataDetector';
import { deleteCard, fetchCardGallery, filterCardItems } from '../services/cardService';
import { formatFanartDate } from '../utils/fanartMeta';
import { MediaSortMode, readSearchParam, sortMediaItems } from '../utils/mediaGalleryUtils';
import { VILLAGE_META } from '../utils/villageMeta';
import {
  MediaSectionHeader,
  MediaSiblingNav,
  VillageFilterBar,
  useDeepLinkedLightbox,
  useIsAdminSession,
} from './MedyaPage';
import { CardShowcaseModal } from './CardShowcaseModal';
import { CARD_SECTION_COPY, CardUploadModal } from './CardUploadModal';
import { OptimizedImage } from './OptimizedImage';
import { ToastMessage } from './Toast';
import { VillageEmblem } from './VillageEmblems';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

const CardSkeleton: React.FC = () => (
  <div className="rounded-2xl bg-surface/70 border border-line/30 overflow-hidden flex flex-col animate-pulse">
    <div className="w-full aspect-[2/3] bg-raised/60" />
    <div className="p-3 space-y-2 shrink-0">
      <div className="h-3.5 w-3/4 rounded bg-raised/80" />
      <div className="flex items-center justify-between gap-2">
        <div className="h-3 w-1/3 rounded bg-raised/60" />
        <div className="h-3 w-1/4 rounded bg-raised/50" />
      </div>
    </div>
  </div>
);

interface CardGalleryProps {
  isLoading: boolean;
  loadError: string | null;
  items: CardItem[];
  filteredItems: CardItem[];
  emptyTitle?: string;
  emptyHint?: string;
  submitLabel?: string;
  onOpenSubmit?: () => void;
  onResetFilters?: () => void;
  onFilterCreator?: (creator: string) => void;
  onOpenItem: (id: string) => void;
}

export const CardGallery: React.FC<CardGalleryProps> = ({
  isLoading,
  loadError,
  items,
  filteredItems,
  emptyTitle = CARD_SECTION_COPY.emptyTitle,
  emptyHint = CARD_SECTION_COPY.emptyHint,
  submitLabel = CARD_SECTION_COPY.submitLabel,
  onOpenSubmit,
  onResetFilters,
  onFilterCreator,
  onOpenItem,
}) => {
  if (loadError) {
    return (
      <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-3">
        <p className="text-base font-semibold text-rose-300">{loadError}</p>
        <p className="text-sm text-slate-400">
          Yerel geliştirme için Docker Apache (<code className="text-slate-200">npm run preview:apache</code>) veya cPanel PHP sunucusunun çalıştığından emin olun.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (filteredItems.length === 0) {
    return (
      <div className="py-20 px-6 text-center space-y-4">
        <IdCard className="w-10 h-10 text-slate-600 mx-auto" />
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-slate-200">
            {items.length === 0 ? emptyTitle : 'Aramayla eşleşen kart bulunamadı'}
          </h3>
          <p className="text-sm text-slate-400">
            {items.length === 0 ? emptyHint : 'Farklı bir köy filtresi veya arama kelimesi deneyin.'}
          </p>
        </div>
        {items.length === 0 && onOpenSubmit && (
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
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
      {filteredItems.map((item, index) => {
        const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
        return (
          <article key={item.id} className="group fanart-card-cv flex flex-col">
            <div className="relative aspect-[2/3] bg-surface rounded-2xl overflow-hidden border border-line/50 group-hover:border-orange-500/60 shadow-lg shadow-black/30 transition-all duration-200 group-hover:-translate-y-0.5">
              <button
                type="button"
                onClick={() => onOpenItem(item.id)}
                className="w-full h-full block"
                aria-label={`${item.title} kartını vitrinde aç`}
              >
                <div className="relative w-full h-full group-hover:scale-[1.03] transition-transform duration-300">
                  <OptimizedImage
                    src={item.thumbUrl || item.url}
                    fallbackSrc={item.thumbUrl ? item.url : null}
                    alt={item.title}
                    width={item.width ?? undefined}
                    height={item.height ?? undefined}
                    loading={index < 5 ? 'eager' : 'lazy'}
                    fetchPriority={index < 2 ? 'high' : 'auto'}
                    className="w-full h-full object-cover"
                    fallbackNode={
                      <div className="w-full h-full flex items-center justify-center bg-page">
                        <IdCard className="w-8 h-8 text-slate-600" />
                      </div>
                    }
                  />
                </div>

                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center p-3 pointer-events-none">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 border border-white/20 text-[11px] font-semibold text-white backdrop-blur-sm">
                    <Sparkles className="w-3 h-3 text-orange-400" />
                    <span>3D Vitrinde Aç</span>
                  </span>
                </div>
              </button>

              <Badge
                variant="village"
                village={item.village}
                className="absolute top-2.5 left-2.5 backdrop-blur-sm opacity-95"
              >
                <VillageEmblem
                  village={item.village === 'genel' ? 'all' : item.village}
                  className="w-3 h-3"
                />
                {villageMeta.label}
              </Badge>

              {item.backUrl && (
                <span
                  title="Özel arka yüz içerir"
                  className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-page/85 border border-white/15 text-[10px] font-semibold text-slate-200 inline-flex items-center gap-1 backdrop-blur-sm"
                >
                  <Layers className="w-3 h-3 text-orange-400" />
                  <span>2 Yüz</span>
                </span>
              )}

              {item.isAi && (
                <span
                  title={item.aiSource ? `Yapay Zeka (${item.aiSource})` : 'Yapay Zeka (AI) ile üretildi'}
                  className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-page/85 border border-white/20 text-[10px] font-bold text-slate-200 inline-flex items-center gap-1 backdrop-blur-sm pointer-events-none"
                >
                  <Bot className="w-3 h-3 text-orange-400" aria-hidden="true" />
                  <span>AI</span>
                </span>
              )}
            </div>

            <div className="pt-3 px-0.5 space-y-1 flex-1 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-100 truncate">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="text-left hover:text-orange-300 transition-colors truncate max-w-full block"
                  >
                    {item.title}
                  </button>
                </h3>
                {item.cardCode && (
                  <span className="font-mono text-[10px] font-semibold text-slate-400 shrink-0">
                    {item.cardCode}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                {onFilterCreator ? (
                  <button
                    type="button"
                    onClick={() => onFilterCreator(item.artist)}
                    title={`${item.artist} kartlarını filtrele`}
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

              {item.cardSubtitle && (
                <p className="text-[11px] text-slate-400 truncate">{item.cardSubtitle}</p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
};

export const CardSection: React.FC<{
  isAdmin: boolean;
  onNotify: (toast: ToastMessage) => void;
}> = ({ isAdmin, onNotify }) => {
  const [items, setItems] = useState<CardItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedVillage, setSelectedVillage] = useState<FanartVillage | 'all'>('all');
  const [aiFilter, setAiFilter] = useState<AiFilterMode>('all');
  // Seed the search bar from `?q=` (credits page chip navigation).
  const [searchQuery, setSearchQuery] = useState(() =>
    typeof window === 'undefined' ? '' : readSearchParam(window.location.search) ?? ''
  );
  const [sortMode, setSortMode] = useState<MediaSortMode>('newest');
  const [randomSeed, setRandomSeed] = useState(1);
  const [creatorFilter, setCreatorFilter] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `cards-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const [showcaseId, setShowcaseId] = useDeepLinkedLightbox(
    items,
    isLoading,
    notify,
    '/kartlar'
  );

  useSearchParamSync(searchQuery, '/kartlar');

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
      const gallery = await fetchCardGallery('all');
      setItems(gallery);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : CARD_SECTION_COPY.loadErrorFallback);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshGallery();
  }, [refreshGallery]);

  const filteredItems = useMemo(() => {
    const base = filterCardItems(items, selectedVillage, searchQuery, aiFilter).filter((item) =>
      creatorFilter ? item.artist.toLowerCase() === creatorFilter.toLowerCase() : true
    );
    return sortMediaItems(base, sortMode, randomSeed);
  }, [items, selectedVillage, searchQuery, aiFilter, creatorFilter, sortMode, randomSeed]);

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

  const showcaseIndex = useMemo(
    () => (showcaseId ? filteredItems.findIndex((i) => i.id === showcaseId) : -1),
    [filteredItems, showcaseId]
  );
  const showcaseItem = showcaseIndex >= 0 ? filteredItems[showcaseIndex] : null;
  const showcasePreloadUrls = useMemo(() => {
    if (showcaseIndex < 0) return [];
    const urls: string[] = [];
    if (showcaseIndex > 0) urls.push(filteredItems[showcaseIndex - 1].url);
    if (showcaseIndex < filteredItems.length - 1) urls.push(filteredItems[showcaseIndex + 1].url);
    return urls;
  }, [filteredItems, showcaseIndex]);

  const handleUploaded = (result: CardUploadResult) => {
    setIsUploadOpen(false);
    if (result.status === 'approved') {
      setItems((prev) => [result.item, ...prev]);
      notify('success', `"${result.item.title}" kart galerisine yayınlandı.`);
    } else {
      notify('success', CARD_SECTION_COPY.pendingToast);
    }
  };

  const handleDeleteCard = useCallback(
    async (item: CardItem) => {
      if (!isAdmin) return;
      try {
        await deleteCard(item.id, 'approved');
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setShowcaseId((prev) => (prev === item.id ? null : prev));
        notify('info', `"${item.title}" kartı silindi.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Kart silinemedi.');
      }
    },
    [isAdmin, notify, setShowcaseId]
  );

  const resetFilters = () => {
    setSelectedVillage('all');
    setAiFilter('all');
    setSearchQuery('');
    setCreatorFilter(null);
  };

  return (
    <>
      <MediaSectionHeader
        icon={<IdCard className="w-6 h-6 text-orange-400" />}
        title={CARD_SECTION_COPY.title}
        intro={CARD_SECTION_COPY.intro}
        isLoading={isLoading}
        onRefresh={refreshGallery}
        submitLabel={CARD_SECTION_COPY.submitLabel}
        onOpenSubmit={() => setIsUploadOpen(true)}
      />

      <VillageFilterBar
        selectedVillage={selectedVillage}
        onSelectVillage={setSelectedVillage}
        villageCounts={villageCounts}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={CARD_SECTION_COPY.searchPlaceholder}
        sortMode={sortMode}
        onSortChange={handleSortChange}
        aiFilter={aiFilter}
        onAiFilterChange={setAiFilter}
        creatorFilter={creatorFilter}
        onClearCreatorFilter={() => setCreatorFilter(null)}
      />

      <CardGallery
        isLoading={isLoading}
        loadError={loadError}
        items={items}
        filteredItems={filteredItems}
        onOpenSubmit={() => setIsUploadOpen(true)}
        onResetFilters={resetFilters}
        onFilterCreator={setCreatorFilter}
        onOpenItem={setShowcaseId}
      />

      <CardUploadModal
        isOpen={isUploadOpen}
        isAdmin={isAdmin}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <CardShowcaseModal
        item={showcaseItem}
        hasPrev={showcaseIndex > 0}
        hasNext={showcaseIndex >= 0 && showcaseIndex < filteredItems.length - 1}
        preloadUrls={showcasePreloadUrls}
        currentIndex={showcaseIndex}
        totalCount={filteredItems.length}
        isAdmin={isAdmin}
        onDelete={isAdmin ? handleDeleteCard : undefined}
        onFilterCreator={(creator) => {
          setCreatorFilter(creator);
          setShowcaseId(null);
        }}
        onClose={() => setShowcaseId(null)}
        onPrev={() => {
          if (showcaseIndex > 0) setShowcaseId(filteredItems[showcaseIndex - 1].id);
        }}
        onNext={() => {
          if (showcaseIndex >= 0 && showcaseIndex < filteredItems.length - 1) {
            setShowcaseId(filteredItems[showcaseIndex + 1].id);
          }
        }}
      />
    </>
  );
};

export const StandaloneCardPage: React.FC<{
  onNotify: (toast: ToastMessage) => void;
  onNavigateRoute?: (route: AppRoute) => void;
}> = ({ onNotify, onNavigateRoute }) => {
  const isAdmin = useIsAdminSession();
  return (
    <main className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <MediaSiblingNav activeRoute="kartlar" onNavigateRoute={onNavigateRoute} />
        <CardSection isAdmin={isAdmin} onNotify={onNotify} />
      </div>
    </main>
  );
};
