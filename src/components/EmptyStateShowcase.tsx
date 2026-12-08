import React, { useState } from 'react';
import { Play, Radio, Sparkles, Users, Plus } from 'lucide-react';
import { Platform, StreamItem, siteConfig } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { parseChannelInput, sortStreamsLiveFirst } from '../utils/streamUtils';
import { VILLAGE_META } from '../utils/villageMeta';
import { OptimizedImage } from './OptimizedImage';
import { KonohaEmblem, SunaEmblem, VillageEmblem } from './VillageEmblems';

interface EmptyStateShowcaseProps {
  rosterStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  isStatusLoading: boolean;
  onAddStream: (stream: Omit<StreamItem, 'id'>) => void;
  onAddMultipleStreams: (streams: StreamItem[]) => void;
  onLoadVillage: (villageId: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onOpenSuggestChannel: () => void;
  onOpenRoster: () => void;
}

/**
 * "Şu Anda Canlı Yayında" empty-state showcase: live roster grid,
 * quick custom-channel add bar, and village preset actions.
 * Rendered by StreamGrid when no streams are active.
 */
export const EmptyStateShowcase: React.FC<EmptyStateShowcaseProps> = ({
  rosterStreams,
  statuses,
  isStatusLoading,
  onAddStream,
  onAddMultipleStreams,
  onLoadVillage,
  onOpenSuggestChannel,
  onOpenRoster,
}) => {
  const [quickInput, setQuickInput] = useState('');
  const [quickPlatform, setQuickPlatform] = useState<Platform>('kick');

  const konohaStreams = rosterStreams.filter(s => s.village === 'konoha');
  const sunaStreams = rosterStreams.filter(s => s.village === 'suna');
  const onlineStreams = sortStreamsLiveFirst(
    rosterStreams.filter(s => statuses[s.id]?.isLive),
    statuses
  );
  const konohaLiveCount = konohaStreams.filter(s => statuses[s.id]?.isLive).length;
  const sunaLiveCount = sunaStreams.filter(s => statuses[s.id]?.isLive).length;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseChannelInput(quickInput, quickPlatform);
    if (!parsed.channel) return;
    onAddStream({
      name: parsed.channel,
      channel: parsed.channel,
      platform: parsed.platform,
      village: 'diger',
      roleTag: 'Özel Kanal',
    });
    setQuickInput('');
  };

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
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-orange-600/20 transition-colors shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Tüm Canlıları İzle ({onlineStreams.length})</span>
                </button>
              )}
            </div>

            {/* Live Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {onlineStreams.map((stream, index) => {
                const status = statuses[stream.id];
                const isKonoha = stream.village === 'konoha';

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
                        <span className="opacity-0 group-hover:opacity-100 px-3 py-1.5 rounded-full bg-orange-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg transition-opacity">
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

                      <div className="absolute top-2 right-2">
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
            onSubmit={handleQuickAdd}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl bg-surface border border-line/80"
          >
            <button
              type="button"
              onClick={() => setQuickPlatform(prev => (prev === 'kick' ? 'twitch' : 'kick'))}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase shrink-0 transition-colors ${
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
              onChange={e => setQuickInput(e.target.value)}
              placeholder="Özel kanal ekle: kick.com/kanal, twitch.tv/kanal veya @kullanici"
              className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-page border border-line/80 focus:border-orange-500 text-xs text-slate-100 placeholder-slate-500 outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={!quickInput.trim()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-bold shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Kanalı Aç</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onLoadVillage('konoha', konohaLiveCount > 0 ? 'live' : 'all')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border font-semibold text-xs transition-colors ${VILLAGE_META.konoha.chipClass} ${VILLAGE_META.konoha.chipHoverClass}`}
              >
                <KonohaEmblem className="w-3.5 h-3.5" />
                <span>
                  {konohaLiveCount > 0
                    ? `${VILLAGE_META.konoha.label} Canlı (${konohaLiveCount})`
                    : `${VILLAGE_META.konoha.label} ${VILLAGE_META.all.label} (${konohaStreams.length})`}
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
                    : `${VILLAGE_META.suna.label} ${VILLAGE_META.all.label} (${sunaStreams.length})`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
      </div>
    </div>
  );
};
