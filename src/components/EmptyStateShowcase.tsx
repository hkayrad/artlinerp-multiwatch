import React, { useEffect, useState } from 'react';
import { Play, Radio, Sparkles, Users, Plus, Star } from 'lucide-react';
import { Platform, StreamItem, siteConfig } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { fetchGallery } from '../services/fanartService';
import { fetchScreenshotGallery } from '../services/screenshotService';
import { fetchAiImageGallery } from '../services/aiImageService';
import { listVideos } from '../services/videoService';
import { listClips } from '../services/clipService';
import { fetchCardGallery } from '../services/cardService';
import { sortStreamsLiveFirst } from '../utils/streamUtils';
import { VILLAGE_META } from '../utils/villageMeta';
import {
  CommunityUploadItem,
  CommunityUploadSources,
  CommunityUploadsCarousel,
  buildCommunityUploadPool,
} from './CommunityUploadsCarousel';
import { OptimizedImage } from './OptimizedImage';
import { KonohaEmblem, SunaEmblem, VillageEmblem } from './VillageEmblems';

const COMMUNITY_MEDIA_CACHE_TTL_MS = 120_000;
let communityMediaCache: { sources: CommunityUploadSources; fetchedAt: number } | null = null;

interface EmptyStateShowcaseProps {
  rosterStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  isStatusLoading: boolean;
  quickInput: string;
  onQuickInputChange: (value: string) => void;
  quickPlatform: Platform;
  onToggleQuickPlatform: () => void;
  onQuickAdd: (e: React.FormEvent) => void;
  onAddStream: (stream: Omit<StreamItem, 'id'>) => void;
  onAddMultipleStreams: (streams: StreamItem[]) => void;
  onLoadVillage: (villageId: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onOpenSuggestChannel: () => void;
  onOpenRoster: () => void;
  favoriteKeys?: Set<string>;
  onOpenCommunityMedia?: (route: AppRoute, id: string) => void;
  initialCommunityUploads?: CommunityUploadItem[];
}

/**
 * "Şu Anda Canlı Yayında" empty-state showcase: live roster grid,
 * quick custom-channel add bar, and village preset actions.
 * Rendered by StreamGrid when no streams are active.
 *
 * The quick-add form is fully controlled by StreamGrid so the input text and
 * platform selection persist across empty→grid→empty transitions (StreamGrid
 * stays mounted while App renders it unconditionally).
 */
export const EmptyStateShowcase: React.FC<EmptyStateShowcaseProps> = ({
  rosterStreams,
  statuses,
  isStatusLoading,
  quickInput,
  onQuickInputChange,
  quickPlatform,
  onToggleQuickPlatform,
  onQuickAdd,
  onAddStream,
  onAddMultipleStreams,
  onLoadVillage,
  onOpenSuggestChannel,
  onOpenRoster,
  favoriteKeys,
  onOpenCommunityMedia,
  initialCommunityUploads,
}) => {
  const [communityUploads, setCommunityUploads] = useState<CommunityUploadItem[]>(
    () => initialCommunityUploads ?? []
  );

  useEffect(() => {
    if (initialCommunityUploads) {
      setCommunityUploads(initialCommunityUploads);
      return;
    }
    if (!onOpenCommunityMedia) return;
    if (
      communityMediaCache &&
      Date.now() - communityMediaCache.fetchedAt < COMMUNITY_MEDIA_CACHE_TTL_MS
    ) {
      setCommunityUploads(buildCommunityUploadPool(communityMediaCache.sources));
      return;
    }
    let active = true;
    Promise.allSettled([
      fetchGallery('all'),
      fetchScreenshotGallery('all'),
      fetchAiImageGallery('all'),
      listVideos('all'),
      listClips('all'),
      fetchCardGallery('all'),
    ]).then(([fanartRes, ssRes, aiRes, videosRes, clipsRes, cardsRes]) => {
      if (!active) return;
      const sources: CommunityUploadSources = {
        fanarts: fanartRes.status === 'fulfilled' ? fanartRes.value : [],
        screenshots: ssRes.status === 'fulfilled' ? ssRes.value : [],
        aiImages: aiRes.status === 'fulfilled' ? aiRes.value : [],
        videos: videosRes.status === 'fulfilled' ? videosRes.value : [],
        clips: clipsRes.status === 'fulfilled' ? clipsRes.value : [],
        cards: cardsRes.status === 'fulfilled' ? cardsRes.value : [],
      };
      communityMediaCache = { sources, fetchedAt: Date.now() };
      setCommunityUploads(buildCommunityUploadPool(sources));
    });
    return () => {
      active = false;
    };
  }, [initialCommunityUploads, onOpenCommunityMedia]);
  const konohaStreams = rosterStreams.filter(s => s.village === 'konoha');
  const sunaStreams = rosterStreams.filter(s => s.village === 'suna');
  const baseOnlineStreams = sortStreamsLiveFirst(
    rosterStreams.filter(s => statuses[s.id]?.isLive),
    statuses
  );
  const onlineStreams =
    favoriteKeys && favoriteKeys.size > 0
      ? [...baseOnlineStreams].sort((a, b) => {
          const aFav = favoriteKeys.has(`${a.platform}:${a.channel.toLowerCase()}`);
          const bFav = favoriteKeys.has(`${b.platform}:${b.channel.toLowerCase()}`);
          if (aFav !== bFav) return aFav ? -1 : 1;
          return 0;
        })
      : baseOnlineStreams;
  const konohaLiveCount = konohaStreams.filter(s => statuses[s.id]?.isLive).length;
  const sunaLiveCount = sunaStreams.filter(s => statuses[s.id]?.isLive).length;

  return (
    <div className="flex-1 h-full overflow-y-auto p-4 sm:p-6 lg:p-8 select-none">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-6">
        {onlineStreams.length > 0 ? (
          <section className="space-y-4">
            {/* Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line/40">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                  </span>
                  <h1 className="text-lg sm:text-2xl font-bold text-slate-100 naruto-title">
                    Şu Anda Canlı Yayında
                  </h1>
                  <span className="font-mono tabular-nums text-xs px-2 py-0.5 rounded-md bg-raised/80 text-slate-300">
                    {onlineStreams.length} POV
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-400">
                  Aktif sunucu yayıncıları listeleniyor. İzlemek istediğiniz açıları seçin veya tümünü başlatın.
                </p>
              </div>

              {onlineStreams.length > 1 && (
                <button
                  type="button"
                  onClick={() => onAddMultipleStreams(onlineStreams)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs sm:text-sm transition-colors shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Tüm Canlıları İzle ({onlineStreams.length})</span>
                </button>
              )}
            </div>

            {/* Live Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {onlineStreams.map((stream, index) => {
                const status = statuses[stream.id];
                const isKonoha = stream.village === 'konoha';
                const isFavorite = favoriteKeys?.has(
                  `${stream.platform}:${stream.channel.toLowerCase()}`
                );

                return (
                  <button
                    key={stream.id}
                    type="button"
                    onClick={() =>
                      onAddStream({
                        name: stream.name,
                        channel: stream.channel,
                        platform: stream.platform,
                        village: stream.village,
                        roleTag: stream.roleTag,
                      })
                    }
                    className="group text-left bg-surface border border-line/50 hover:border-orange-500/50 rounded-xl overflow-hidden flex flex-col transition-colors focus-visible:ring-2 focus-visible:ring-orange-500"
                  >
                    <div className="relative aspect-video w-full bg-page overflow-hidden">
                      {status?.thumbnail ? (
                        <OptimizedImage
                          src={status.thumbnail}
                          alt={stream.name}
                          width={640}
                          height={360}
                          loading={index < 3 ? 'eager' : 'lazy'}
                          fetchPriority={index < 3 ? 'high' : 'auto'}
                          className="w-full h-full object-cover"
                          fallbackNode={
                            <div className="w-full h-full flex items-center justify-center bg-page">
                              <Radio className="w-7 h-7 text-rose-500/60" />
                            </div>
                          }
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-page">
                          <Radio className="w-7 h-7 text-rose-500/60" />
                        </div>
                      )}

                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors">
                        <span className="opacity-0 group-hover:opacity-100 px-3 py-1.5 rounded-full bg-orange-600 text-white font-bold text-xs flex items-center gap-1.5 transition-opacity">
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Aç</span>
                        </span>
                      </div>

                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold tracking-wider uppercase">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          CANLI
                        </span>
                        {typeof status?.viewers === 'number' && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-slate-200 font-mono tabular-nums text-[10px] font-semibold">
                            <Users className="w-3 h-3 text-slate-400" />
                            {status.viewers.toLocaleString('tr-TR')}
                          </span>
                        )}
                      </div>

                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        {isFavorite && (
                          <span
                            title="Favori yayıncı"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm text-orange-400 text-[10px] font-semibold"
                          >
                            <Star className="w-2.5 h-2.5 fill-orange-400" />
                            <span>Favori</span>
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            stream.platform === 'kick'
                              ? 'bg-kick text-black'
                              : 'bg-twitch text-white'
                          }`}
                        >
                          {stream.platform}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 flex-1 w-full flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={
                            isKonoha
                              ? VILLAGE_META.konoha.accentTextClass
                              : VILLAGE_META.suna.accentTextClass
                          }
                        >
                          <VillageEmblem village={stream.village} className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-bold text-sm text-slate-100 group-hover:text-orange-300 truncate transition-colors">
                          {stream.name}
                        </span>
                        {stream.roleTag && (
                          <span className="text-[11px] text-slate-400 truncate ml-auto">
                            {stream.roleTag}
                          </span>
                        )}
                      </div>

                      {status?.title && (
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {status.title}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <>
            <section className="py-5 sm:py-6 px-4 flex flex-col items-center text-center">
              <div className="flex items-center gap-3 mb-3.5">
                <img
                  src={siteConfig.creatorLogo}
                  alt={siteConfig.creatorName}
                  width={44}
                  height={44}
                  decoding="async"
                  className="w-11 h-11 rounded-xl object-contain"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <span className="text-sm font-medium text-slate-600" aria-hidden="true">
                  ×
                </span>
                <img
                  src={siteConfig.serverLogo}
                  alt={siteConfig.serverName}
                  width={44}
                  height={44}
                  decoding="async"
                  className="w-11 h-11 rounded-xl object-contain"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-100 naruto-title mb-2">
                {isStatusLoading
                  ? 'Yayıncı Durumları Kontrol Ediliyor...'
                  : 'Şu Anda Aktif Canlı Yayın Bulunmuyor'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md leading-relaxed">
                Aşağıdan özel bir kanal linki ekleyebilir, köy listelerini yükleyebilir veya sol kadrodan yayıncı seçebilirsiniz.
              </p>
            </section>

            {/* Big scrolling carousel of random community uploads when no one is streaming */}
            {!isStatusLoading && communityUploads.length > 0 && onOpenCommunityMedia && (
              <CommunityUploadsCarousel
                items={communityUploads}
                variant="large"
                onSelectItem={onOpenCommunityMedia}
              />
            )}
          </>
        )}

        {/* Quick Custom Channel Bar + Village Actions */}
        <div className="space-y-4 pt-5 border-t border-line/40">
          <form
            onSubmit={onQuickAdd}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-1.5 rounded-xl bg-surface/80 border border-line/50"
          >
            <button
              type="button"
              onClick={onToggleQuickPlatform}
              className={`px-2.5 py-2 rounded-lg text-[11px] font-extrabold uppercase shrink-0 transition-colors ${
                quickPlatform === 'kick'
                  ? 'bg-kick text-black'
                  : 'bg-twitch text-white'
              }`}
              title="Varsayılan platformu değiştir (link yapıştırırsanız otomatik algılanır)"
            >
              {quickPlatform}
            </button>
            <input
              type="text"
              value={quickInput}
              onChange={e => onQuickInputChange(e.target.value)}
              placeholder="Özel kanal ekle: kick.com/kanal, twitch.tv/kanal veya @kullanici"
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
            />
            <button
              type="submit"
              disabled={!quickInput.trim()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Kanalı Aç</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onLoadVillage('konoha', konohaLiveCount > 0 ? 'live' : 'all')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border font-medium text-xs transition-colors ${VILLAGE_META.konoha.chipClass} ${VILLAGE_META.konoha.chipHoverClass}`}
              >
                <KonohaEmblem className="w-3.5 h-3.5" />
                <span>
                  {konohaLiveCount > 0
                    ? `${VILLAGE_META.konoha.label} Canlı (${konohaLiveCount})`
                    : `${VILLAGE_META.konoha.label} — çevrimdışı dahil (${konohaStreams.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onLoadVillage('suna', sunaLiveCount > 0 ? 'live' : 'all')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border font-medium text-xs transition-colors ${VILLAGE_META.suna.chipClass} ${VILLAGE_META.suna.chipHoverClass}`}
              >
                <SunaEmblem className="w-3.5 h-3.5" />
                <span>
                  {sunaLiveCount > 0
                    ? `${VILLAGE_META.suna.label} Canlı (${sunaLiveCount})`
                    : `${VILLAGE_META.suna.label} — çevrimdışı dahil (${sunaStreams.length})`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenSuggestChannel}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-orange-300 hover:bg-orange-500/10 font-medium text-xs transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                <span>Kanal Öner</span>
              </button>

              <button
                type="button"
                onClick={onOpenRoster}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-raised font-medium text-xs transition-colors"
              >
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <span>Tüm Yayıncı Kadrosunu Aç</span>
              </button>
            </div>
          </div>
        </div>

        {/* Small scrolling carousel of random community uploads at the bottom when streams are live */}
        {onlineStreams.length > 0 && communityUploads.length > 0 && onOpenCommunityMedia && (
          <CommunityUploadsCarousel
            items={communityUploads}
            variant="small"
            onSelectItem={onOpenCommunityMedia}
          />
        )}
      </div>
    </div>
  );
};
