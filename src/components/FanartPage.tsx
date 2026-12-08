import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, RefreshCw, Search, Upload } from 'lucide-react';
import { FanartItem, FanartUploadResult, FanartVillage } from '../types/fanart';
import { fetchGallery, filterFanartItems } from '../services/fanartService';
import { FANART_VILLAGES, formatFanartDate } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { ToastMessage } from './Toast';
import { VillageEmblem } from './VillageEmblems';
import { FanartUploadModal } from './FanartUploadModal';
import { FanartLightbox } from './FanartLightbox';
import { OptimizedImage } from './OptimizedImage';

interface FanartPageProps {
  onNotify: (toast: ToastMessage) => void;
}

interface FanartGalleryProps {
  isLoading: boolean;
  loadError: string | null;
  /** Full gallery — distinguishes the two empty-state messages. */
  items: FanartItem[];
  /** Filtered items — what the grid renders. */
  filteredItems: FanartItem[];
  onOpenItem: (id: string) => void;
}

/**
 * Gallery body: the four kept states (error / skeleton / empty / grid) as a
 * pure presentational seam. The data fetch lives in FanartPage's effect, so
 * extracting the states here keeps them drivable without a DOM — the repo's
 * logic-only test convention. Village badges come from the shared Badge
 * primitive (§6.4); village colors stay confined to badges (§4.3).
 */
export const FanartGallery: React.FC<FanartGalleryProps> = ({
  isLoading,
  loadError,
  items,
  filteredItems,
  onOpenItem,
}) => {
  return (
    <>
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
            <div
              key={i}
              className="h-72 rounded-2xl bg-surface border border-raised animate-pulse"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-20 px-6 rounded-2xl bg-surface/60 border border-dashed border-line text-center space-y-4">
          <ImageIcon className="w-12 h-12 text-slate-500 mx-auto" />
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-200">
              {items.length === 0 ? 'Henüz yayınlanmış fanart yok' : 'Aramayla eşleşen eser bulunamadı'}
            </h3>
            <p className="text-sm text-slate-400">
              {items.length === 0
                ? 'İlk çalışmayı göndermek için yukarıdaki Fanart Gönder butonunu kullanın.'
                : 'Farklı bir köy filtresi veya arama kelimesi deneyin.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {filteredItems.map((item, index) => {
            const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
            return (
              <article
                key={item.id}
                className="group fanart-card-cv bg-surface border border-line/80 hover:border-orange-500/50 rounded-2xl overflow-hidden flex flex-col transition-colors"
              >
                <div className="relative aspect-[4/3] bg-page overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onOpenItem(item.id)}
                    className="w-full h-full block focus:outline-none"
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
                  </button>

                  <Badge
                    variant="village"
                    village={item.village}
                    className="absolute top-2.5 left-2.5 backdrop-blur-sm"
                  >
                    <VillageEmblem
                      village={item.village === 'genel' ? 'all' : item.village}
                      className="w-3 h-3"
                    />
                    {villageMeta.label}
                  </Badge>
                </div>

                <div className="p-4 space-y-1.5 flex-1 flex flex-col">
                  <h3 className="text-sm sm:text-base font-bold text-slate-100 truncate">
                    {item.title}
                  </h3>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-orange-400 font-semibold truncate">{item.artist}</span>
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

export const FanartPage: React.FC<FanartPageProps> = ({ onNotify }) => {
  const [items, setItems] = useState<FanartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedVillage, setSelectedVillage] = useState<FanartVillage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `fanart-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const refreshGallery = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const gallery = await fetchGallery('all');
      setItems(gallery);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Fanart galerisi yüklenirken hata oluştu.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshGallery();
  }, [refreshGallery]);

  const filteredItems = useMemo(
    () => filterFanartItems(items, selectedVillage, searchQuery),
    [items, selectedVillage, searchQuery]
  );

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

  const handleUploaded = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    if (result.status === 'approved') {
      setItems((prev) => [result.item, ...prev]);
      notify('success', `"${result.item.title}" galeriye yayınlandı.`);
    } else {
      notify('success', 'Fanart gönderiniz alındı! Yönetici onayından sonra galeride görünecektir.');
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Action & Filter Bar */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-line/70">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-6 h-6 text-orange-400" />
              <h1 className="text-xl sm:text-2xl font-bold text-slate-100 naruto-title">
                Artline Fanart Galerisi
              </h1>
            </div>
            <p className="text-sm text-slate-400">
              Topluluğun çizimleri ve RP sahne çalışmaları. Kendi eserini gönder veya galeriyi keşfet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshGallery}
              title="Galeriyi yenile"
              className="h-10 w-10 rounded-lg bg-surface hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <Button variant="primary" className="h-10" onClick={() => setIsUploadOpen(true)}>
              <Upload className="w-4 h-4" />
              <span>Fanart Gönder</span>
            </Button>
          </div>
        </section>

        {/* Filter Pills & Search */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedVillage('all')}
              className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                selectedVillage === 'all'
                  ? VILLAGE_META.all.activeClass
                  : `bg-surface border-line text-slate-300 ${VILLAGE_META.all.hoverTextClass} hover:bg-raised`
              }`}
            >
              <span>{VILLAGE_META.all.label}</span>
              <span className="font-mono text-[10px] opacity-80">{villageCounts.all}</span>
            </button>

            {FANART_VILLAGES.map((v) => {
              const meta = VILLAGE_META[v];
              const active = selectedVillage === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setSelectedVillage(v)}
                  className={`h-9 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? meta.activeClass
                      : `bg-surface border-line text-slate-300 ${meta.hoverTextClass ?? ''} hover:bg-raised`
                  }`}
                >
                  <VillageEmblem village={v === 'genel' ? 'all' : v} className="w-3.5 h-3.5" />
                  <span>{meta.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{villageCounts[v]}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Başlık veya çizer ara..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-surface border border-line text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </section>

        {/* Gallery Content */}
        <FanartGallery
          isLoading={isLoading}
          loadError={loadError}
          items={items}
          filteredItems={filteredItems}
          onOpenItem={setLightboxId}
        />
      </div>

      {/* Modals */}
      <FanartUploadModal
        isOpen={isUploadOpen}
        isAdmin={false}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <FanartLightbox
        item={lightboxItem}
        hasPrev={lightboxIndex > 0}
        hasNext={lightboxIndex >= 0 && lightboxIndex < filteredItems.length - 1}
        preloadUrls={lightboxPreloadUrls}
        isAdmin={false}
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
    </div>
  );
};
