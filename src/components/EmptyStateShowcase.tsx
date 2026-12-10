import React, { useEffect, useState } from 'react';
import { Play, Radio, Sparkles, Users, Plus, Star } from 'lucide-react';
import { Platform, StreamItem, siteConfig } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { fetchGallery } from '../services/fanartService';
import { fetchScreenshotGallery } from '../services/screenshotService';
import { getVideoThumbnailUrl, listVideos } from '../services/videoService';
import { listClips } from '../services/clipService';
import { sortStreamsLiveFirst } from '../utils/streamUtils';
import { VILLAGE_META } from '../utils/villageMeta';
import { OptimizedImage } from './OptimizedImage';
import { KonohaEmblem, SunaEmblem, VillageEmblem } from './VillageEmblems';

interface FeaturedHighlight {
  id: string;
  route: AppRoute;
  routeLabel: string;
  title: string;
  creator: string;
  thumbnailUrl?: string | null;
}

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
  onOpenFeaturedMedia?: (route: AppRoute, id: string) => void;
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
  onOpenFeaturedMedia,
}) => {
  const [featuredMedia, setFeaturedMedia] = useState<FeaturedHighlight[]>([]);

  useEffect(() => {
    if (!onOpenFeaturedMedia) return;
    let active = true;
    Promise.allSettled([
      fetchGallery('all'),
      fetchScreenshotGallery('all'),
      listVideos('all'),
      listClips('all'),
    ]).then(([fanartRes, ssRes, videosRes, clipsRes]) => {
      if (!active) return;
      const highlights: FeaturedHighlight[] = [];
      if (fanartRes.status === 'fulfilled') {
        for (const item of fanartRes.value.filter(i => i.featured)) {
          highlights.push({
            id: item.id,
            route: 'eserler',
            routeLabel: 'Eserler',
            title: item.title,
            creator: item.artist,
            thumbnailUrl: item.thumbUrl || item.url,
          });
        }
      }
      if (ssRes.status === 'fulfilled') {
        for (const item of ssRes.value.filter(i => i.featured)) {
          highlights.push({
            id: item.id,
            route: 'ekran-goruntuleri',
            routeLabel: 'Ekran Görüntüsü',
            title: item.title,
            creator: item.artist,
            thumbnailUrl: item.thumbUrl || item.url,
          });
        }
      }
      if (videosRes.status === 'fulfilled') {
        for (const item of videosRes.value.filter(i => i.featured)) {
          highlights.push({
            id: item.id,
            route: 'videolar',
            routeLabel: 'Video',
            title: item.title,
            creator: item.uploader,
            thumbnailUrl: getVideoThumbnailUrl(item),
          });
        }
      }
      if (clipsRes.status === 'fulfilled') {
        for (const item of clipsRes.value.filter(i => i.featured)) {
          highlights.push({
            id: item.id,
            route: 'klipler',
            routeLabel: 'Kick Klibi',
            title: item.title,
            creator: item.channelSlug ? `@${item.channelSlug}` : item.uploader,
            thumbnailUrl: item.thumbnailUrl ?? null,
          });
        }
      }
      setFeaturedMedia(highlights.slice(0, 4));
    });
    return () => {
      active = false;
    };
  }, [onOpenFeaturedMedia]);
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
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line/70">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                  </span>
                  <h1 className="text-lg sm:text-2xl font-bold text-slate-100 naruto-title">
                    Şu Anda Canlı Yayında
                  </h1>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-raised text-slate-300 border border-line">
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
                    className="group text-left bg-surface border border-line/80 hover:border-orange-500/70 rounded-xl overflow-hidden flex flex-col transition-colors focus-visible:ring-2 focus-visible:ring-orange-500"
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
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-black/80 text-slate-200 font-mono text-[10px] font-semibold border border-white/10">
                            <Users className="w-3 h-3 text-slate-400" />
                            {status.viewers.toLocaleString('tr-TR')}
                          </span>
                        )}
                      </div>

                      <div className="absolute top-2 right-2 flex items-center gap-1">
                        {isFavorite && (
                          <span
                            title="Favori yayıncı"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/80 text-orange-400 border border-orange-500/40 text-[10px] font-semibold"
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

                    <div className="p-3.5 flex-1 w-full flex flex-col justify-between gap-3">
                      <div className="space-y-1">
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
                          <span className="font-bold text-sm text-slate-100 truncate">
                            {stream.name}
                          </span>
                          {stream.roleTag && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-raised text-slate-400 border border-line font-medium truncate">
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

                      <div className="w-full py-2 px-3 rounded-lg bg-raised group-hover:bg-orange-600 text-slate-100 group-hover:text-white border border-line group-hover:border-orange-500 font-semibold text-xs flex items-center justify-center gap-2 transition-colors">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>İzlemeye Başla</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="py-10 px-4 rounded-2xl bg-surface border border-line/80 flex flex-col items-center text-center">
            <div className="flex items-center gap-2.5 mb-4">
              <img
                src={siteConfig.serverLogo}
                alt={siteConfig.serverName}
                width={44}
                height={44}
                decoding="async"
                className="w-11 h-11 rounded-xl bg-page border border-orange-500/40 p-1 object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <span className="text-sm font-bold text-slate-500" aria-hidden="true">
                ×
              </span>
              <img
                src={siteConfig.creatorLogo}
                alt={siteConfig.creatorName}
                width={44}
                height={44}
                decoding="async"
                className="w-11 h-11 rounded-xl bg-page border border-orange-500/40 p-1 object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-100 naruto-title mb-1.5">
              {isStatusLoading
                ? 'Yayıncı Durumları Kontrol Ediliyor...'
                : 'Şu Anda Aktif Canlı Yayın Bulunmuyor'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md">
              Aşağıdan özel bir kanal linki ekleyebilir, köy listelerini yükleyebilir veya sol kadrodan yayıncı seçebilirsiniz.
            </p>
          </section>
        )}

        {/* Quick Custom Channel Bar + Village Actions */}
        <div className="space-y-4 pt-4 border-t border-line/70">
          <form
            onSubmit={onQuickAdd}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-2.5 rounded-xl bg-surface border border-line/80"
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
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-page border border-line/80 focus:border-orange-500 text-xs text-slate-100 placeholder-slate-500 outline-none transition-colors"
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
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border font-semibold text-xs transition-colors ${VILLAGE_META.konoha.chipClass} ${VILLAGE_META.konoha.chipHoverClass}`}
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
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border font-semibold text-xs transition-colors ${VILLAGE_META.suna.chipClass} ${VILLAGE_META.suna.chipHoverClass}`}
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
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-orange-600/15 hover:bg-orange-600/25 border border-orange-500/40 text-orange-300 font-semibold text-xs transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                <span>Kanal Öner</span>
              </button>

              <button
                type="button"
                onClick={onOpenRoster}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-raised hover:bg-line border border-line text-slate-200 font-semibold text-xs transition-colors"
              >
                <Users className="w-3.5 h-3.5 text-orange-400" />
                <span>Tüm Yayıncı Kadrosunu Aç</span>
              </button>
            </div>
          </div>
        </div>

        {/* Featured Community Media Strip (below live POVs) */}
        {featuredMedia.length > 0 && onOpenFeaturedMedia && (
          <section className="pt-4 border-t border-line/70 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-400">
              <Star className="w-3.5 h-3.5 fill-orange-400" />
              <span>Öne Çıkan Topluluk Medyası</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {featuredMedia.map(item => (
                <button
                  key={`${item.route}-${item.id}`}
                  type="button"
                  onClick={() => onOpenFeaturedMedia(item.route, item.id)}
                  className="group flex items-center gap-3 p-2.5 rounded-xl bg-surface border border-line/80 hover:border-orange-500/70 text-left transition-colors"
                >
                  <div className="w-16 h-12 rounded-lg bg-page overflow-hidden shrink-0 flex items-center justify-center border border-line/70">
                    {item.thumbnailUrl ? (
                      <OptimizedImage
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        fallbackNode={<Star className="w-4 h-4 text-orange-400" />}
                      />
                    ) : (
                      <Play className="w-4 h-4 text-orange-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold text-orange-400 uppercase tracking-wide">
                      {item.routeLabel}
                    </div>
                    <div className="text-xs font-bold text-slate-100 group-hover:text-orange-300 truncate transition-colors">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{item.creator}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
