import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Share2,
  LayoutGrid,
  LayoutTemplate,
  Disc as DiscordIcon,
  ExternalLink,
  Users,
  Volume2,
  VolumeX,
  Trash2,
  MoreHorizontal,
  ChevronDown,
  Copy,
  Check,
  Tv,
  Image as ImageIcon,
  Sparkles,
  Lock,
} from 'lucide-react';
import { StreamItem, siteConfig } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { LayoutMode } from './StreamGrid';
import { VILLAGE_META } from '../utils/villageMeta';
import { KonohaEmblem, SunaEmblem, AllVillagesEmblem } from './VillageEmblems';
import { LiveQuickSwitch } from './LiveQuickSwitch';

interface HeaderProps {
  activeRoute: AppRoute;
  onNavigateRoute: (route: AppRoute) => void;
  activeVillage: 'konoha' | 'suna' | 'all' | 'custom';
  streams: StreamItem[];
  allConfigStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  isStatusLoading: boolean;
  layoutMode: LayoutMode;
  isChatOpen: boolean;
  isRosterOpen: boolean;
  isAllMuted: boolean;
  onRefreshStatuses: () => void;
  onSelectVillage: (village: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onAddStream: (stream: Omit<StreamItem, 'id'>) => void;
  onRemoveStream: (id: string) => void;
  onAddMultipleStreams: (streams: StreamItem[]) => void;
  onChangeLayout: (layout: LayoutMode) => void;
  onMuteAll: () => void;
  onUnmuteAll: () => void;
  onClearAll: () => void;
  onToggleChat: () => void;
  onToggleRoster: () => void;
  onShareLink: () => void;
  onOpenSuggestChannel: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeRoute,
  onNavigateRoute,
  activeVillage,
  streams,
  allConfigStreams,
  statuses,
  isStatusLoading,
  layoutMode,
  isChatOpen,
  isRosterOpen,
  isAllMuted,
  onRefreshStatuses,
  onSelectVillage,
  onAddStream,
  onRemoveStream,
  onAddMultipleStreams,
  onChangeLayout,
  onMuteAll,
  onUnmuteAll,
  onClearAll,
  onToggleChat,
  onToggleRoster,
  onShareLink,
  onOpenSuggestChannel,
}) => {
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [copiedDiscord, setCopiedDiscord] = useState(false);

  const presetMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const streamCount = streams.length;
  const is2x2Disabled = streamCount > 4;
  const konohaStreams = allConfigStreams.filter(s => s.village === 'konoha');
  const sunaStreams = allConfigStreams.filter(s => s.village === 'suna');
  const konohaLiveCount = konohaStreams.filter(s => statuses[s.id]?.isLive).length;
  const sunaLiveCount = sunaStreams.filter(s => statuses[s.id]?.isLive).length;
  const totalLiveCount = allConfigStreams.filter(s => statuses[s.id]?.isLive).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setIsPresetMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPresetMenuOpen(false);
        setIsMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleCopyDiscord = () => {
    navigator.clipboard?.writeText(siteConfig.creatorDiscord);
    setCopiedDiscord(true);
    window.setTimeout(() => setCopiedDiscord(false), 2000);
  };

  return (
    <header className="h-12 bg-surface border-b border-line/80 sticky top-0 z-30 select-none shrink-0">
      <div className="h-full max-w-[1920px] mx-auto px-2.5 sm:px-3.5 flex items-center justify-between gap-2">
        {/* Left: Brand, Route Switcher & Live Quick-Switch */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (activeRoute !== 'multiwatch') {
                onNavigateRoute('multiwatch');
              } else if (streamCount > 0) {
                onClearAll();
              }
            }}
            title={
              activeRoute !== 'multiwatch'
                ? `${siteConfig.serverName} × ${siteConfig.creatorName} — Yayınlara dön`
                : streamCount > 0
                ? `${siteConfig.serverName} × ${siteConfig.creatorName} — Ana ekrana dön`
                : `${siteConfig.serverName} × ${siteConfig.creatorName}`
            }
            className={`flex items-center gap-1.5 sm:gap-2 shrink-0 rounded-lg transition-opacity ${
              activeRoute !== 'multiwatch' || streamCount > 0
                ? 'hover:opacity-80 cursor-pointer'
                : 'cursor-default'
            }`}
          >
            <div className="flex items-center gap-1 shrink-0">
              <img
                src={siteConfig.serverLogo}
                alt={siteConfig.serverName}
                width={28}
                height={28}
                decoding="async"
                className="w-7 h-7 object-contain rounded-lg bg-page border border-orange-500/40 p-0.5"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <span className="text-[10px] font-bold text-slate-500" aria-hidden="true">
                ×
              </span>
              <img
                src={siteConfig.creatorLogo}
                alt={siteConfig.creatorName}
                width={28}
                height={28}
                decoding="async"
                className="w-7 h-7 object-contain rounded-lg bg-page border border-orange-500/40 p-0.5"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <span className="hidden sm:inline font-bold text-sm text-slate-100 naruto-title tracking-wide">
              Artline
              <span className="hidden xl:inline text-orange-400">
                {' '}× {siteConfig.creatorName}
              </span>
            </span>
          </button>

          <nav
            aria-label="Sayfa seçimi"
            className="flex items-center gap-0.5 bg-page p-0.5 rounded-lg border border-line/80 shrink-0"
          >
            <button
              type="button"
              onClick={() => onNavigateRoute('multiwatch')}
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-xs font-semibold transition-colors ${
                activeRoute === 'multiwatch'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-raised'
              }`}
            >
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Yayınlar</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateRoute('fanart')}
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-xs font-semibold transition-colors ${
                activeRoute === 'fanart'
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-raised'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Fanart</span>
            </button>
          </nav>

          {activeRoute === 'multiwatch' && (
            <>
              <div className="h-4 w-px bg-line/70 hidden sm:block" />

              <LiveQuickSwitch
                allConfigStreams={allConfigStreams}
                activeStreams={streams}
                statuses={statuses}
                isLoading={isStatusLoading}
                onRefresh={onRefreshStatuses}
                onAddStream={onAddStream}
                onRemoveStream={onRemoveStream}
                onAddMultipleStreams={onAddMultipleStreams}
                onOpenRoster={onToggleRoster}
              />
            </>
          )}
        </div>

        {/* Center: Smart Village Presets (Multiwatch only) */}
        {activeRoute === 'multiwatch' && (
        <div ref={presetMenuRef} className="relative flex items-center">
          <div className="flex items-center gap-0.5 bg-page p-0.5 rounded-lg border border-line/80">
            <button
              type="button"
              onClick={() => onSelectVillage('konoha', 'live')}
              title="Konohagakure canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors ${
                activeVillage === 'konoha'
                  ? VILLAGE_META.konoha.activeClass
                  : `text-slate-300 ${VILLAGE_META.konoha.hoverTextClass} hover:bg-raised`
              }`}
            >
              <KonohaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline">{VILLAGE_META.konoha.label}</span>
              {konohaLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded ${
                    activeVillage === 'konoha'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {konohaLiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectVillage('suna', 'live')}
              title="Sunagakure canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors ${
                activeVillage === 'suna'
                  ? VILLAGE_META.suna.activeClass
                  : `text-slate-300 ${VILLAGE_META.suna.hoverTextClass} hover:bg-raised`
              }`}
            >
              <SunaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline">{VILLAGE_META.suna.label}</span>
              {sunaLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded ${
                    activeVillage === 'suna'
                      ? 'bg-slate-950/20 text-slate-950'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {sunaLiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectVillage('all', 'live')}
              title="Her iki köyün canlı POV yayınlarını aç"
              className={`hidden sm:flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                activeVillage === 'all'
                  ? VILLAGE_META.all.activeClass
                  : `text-slate-300 ${VILLAGE_META.all.hoverTextClass} hover:bg-raised`
              }`}
            >
              <AllVillagesEmblem className="w-3.5 h-3.5 shrink-0" />
              <span>{VILLAGE_META.all.label}</span>
              {totalLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded ${
                    activeVillage === 'all'
                      ? 'bg-black/25 text-white'
                      : 'bg-orange-500/15 text-orange-400'
                  }`}
                >
                  {totalLiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsPresetMenuOpen(prev => !prev)}
              aria-expanded={isPresetMenuOpen}
              aria-label="Tüm köy listesi seçenekleri"
              title="Çevrimdışı kanallar dahil tüm köy listesini yükle"
              className="h-7 px-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-raised transition-colors"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPresetMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {isPresetMenuOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-60 bg-surface border border-line rounded-xl shadow-2xl p-1.5 z-50 animate-fade-in">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-line/60 mb-1">
                Çevrimdışı Dahil Tümünü Yükle
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectVillage('konoha', 'all');
                  setIsPresetMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-raised transition-colors"
              >
                <span className="flex items-center gap-2">
                  <KonohaEmblem className={`w-3.5 h-3.5 ${VILLAGE_META.konoha.accentTextClass}`} />
                  {VILLAGE_META.konoha.label} ({VILLAGE_META.all.label})
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {konohaStreams.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectVillage('suna', 'all');
                  setIsPresetMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-raised transition-colors"
              >
                <span className="flex items-center gap-2">
                  <SunaEmblem className={`w-3.5 h-3.5 ${VILLAGE_META.suna.accentTextClass}`} />
                  {VILLAGE_META.suna.label} ({VILLAGE_META.all.label})
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {sunaStreams.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectVillage('all', 'all');
                  setIsPresetMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-raised transition-colors"
              >
                <span className="flex items-center gap-2">
                  <AllVillagesEmblem className="w-3.5 h-3.5 text-orange-400" />
                  Tüm Köyler ({VILLAGE_META.all.label})
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {allConfigStreams.length}
                </span>
              </button>
            </div>
          )}
        </div>
        )}

        {/* Right: Unified Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeRoute === 'multiwatch' && (
          <>
          {/* Unified 3-way Layout Switcher */}
          <div className="hidden lg:flex items-center bg-page p-0.5 rounded-lg border border-line/80">
            <button
              type="button"
              onClick={() => onChangeLayout('auto')}
              title="Otomatik Izgara"
              aria-label="Otomatik Izgara düzeni"
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors ${
                layoutMode === 'auto'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Izgara</span>
            </button>
            <button
              type="button"
              disabled={is2x2Disabled}
              onClick={() => onChangeLayout('2x2')}
              title={is2x2Disabled ? "4'ten fazla yayın açıkken 2x2 kullanılamaz" : '2x2 Izgara'}
              aria-label="2x2 Izgara düzeni"
              className={`flex items-center h-7 px-2 rounded-md font-mono text-[11px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                layoutMode === '2x2'
                  ? 'bg-raised text-orange-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              2x2
            </button>
            <button
              type="button"
              onClick={() => onChangeLayout('theatre')}
              title="Tiyatro / Odak Modu"
              aria-label="Tiyatro düzeni"
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors ${
                layoutMode === 'theatre'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Tiyatro</span>
            </button>
          </div>

          {/* Global Mute / Unmute */}
          {streamCount > 0 && (
            <button
              type="button"
              onClick={isAllMuted ? onUnmuteAll : onMuteAll}
              title={isAllMuted ? 'Tüm yayınların sesini aç (M)' : 'Tüm yayınları sustur (M)'}
              aria-label={isAllMuted ? 'Tüm yayınların sesini aç' : 'Tüm yayınları sustur'}
              className={`hidden md:inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors ${
                isAllMuted
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                  : 'bg-page border-line/80 text-emerald-400 hover:text-rose-400 hover:border-rose-500/40'
              }`}
            >
              {isAllMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          {/* Clear All */}
          {streamCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Tüm yayınları ekrandan kaldır"
              aria-label="Tüm yayınları ekrandan kaldır"
              className="hidden md:inline-flex items-center justify-center h-8 w-8 rounded-lg bg-page border border-line/80 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {/* Roster Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleRoster}
            aria-expanded={isRosterOpen}
            title="Yayıncı kadrosunu aç / kapat"
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
              isRosterOpen
                ? 'bg-orange-600 text-white border-orange-500'
                : 'bg-orange-600/90 hover:bg-orange-500 text-white border-orange-500/60'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kadro</span>
            {streamCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
                {streamCount}
              </span>
            )}
          </button>

          {/* Chat Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleChat}
            aria-expanded={isChatOpen}
            title={isChatOpen ? 'Sohbeti gizle (C)' : 'Sohbeti göster (C)'}
            aria-label={isChatOpen ? 'Sohbeti gizle' : 'Sohbeti göster'}
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
              isChatOpen
                ? 'bg-raised text-purple-300 border-purple-500/50'
                : 'bg-page text-slate-300 border-line/80 hover:text-white hover:bg-raised'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Sohbet</span>
          </button>

          {/* Share URL */}
          <button
            type="button"
            onClick={onShareLink}
            title="Yayın düzeni URL bağlantısını kopyala"
            aria-label="Yayın düzeni URL bağlantısını kopyala"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold bg-page hover:bg-raised text-slate-300 border border-line/80 hover:text-white transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden lg:inline">Paylaş</span>
          </button>
          </>
          )}

          {/* Overflow Menu (Mobile controls + Community & Creator info) */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsMoreOpen(prev => !prev)}
              aria-expanded={isMoreOpen}
              aria-label="Diğer seçenekler ve kısayollar"
              title="Diğer seçenekler ve kısayollar"
              className={`flex items-center justify-center h-8 w-8 rounded-lg border transition-colors ${
                isMoreOpen
                  ? 'bg-raised border-line-soft text-white'
                  : 'bg-page border-line/80 text-slate-400 hover:text-white hover:bg-raised'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {isMoreOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-72 bg-surface border border-line rounded-xl shadow-2xl p-2 z-50 animate-fade-in space-y-2">
                {activeRoute === 'multiwatch' && (
                <>
                {/* Layout controls on smaller viewports */}
                <div className="lg:hidden pb-2 border-b border-line/70">
                  <div className="px-2 pb-1.5 text-[11px] font-semibold text-slate-400">
                    Ekran Düzeni
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['auto', '2x2', 'theatre'] as LayoutMode[]).map(mode => {
                      const modeDisabled = mode === '2x2' && is2x2Disabled;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={modeDisabled}
                          title={modeDisabled ? "4'ten fazla yayın açıkken 2x2 kullanılamaz" : undefined}
                          onClick={() => {
                            onChangeLayout(mode);
                            setIsMoreOpen(false);
                          }}
                          className={`py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            layoutMode === mode
                              ? 'bg-orange-600 text-white'
                              : 'bg-page text-slate-300 hover:bg-raised'
                          }`}
                        >
                          {mode === 'auto' ? 'Otomatik' : mode === '2x2' ? '2x2' : 'Tiyatro'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Audio / Clear / Share on smaller viewports */}
                <div className="md:hidden space-y-1 pb-2 border-b border-line/70">
                  {streamCount > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          isAllMuted ? onUnmuteAll() : onMuteAll();
                          setIsMoreOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-raised"
                      >
                        {isAllMuted ? (
                          <>
                            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Tüm Sesleri Aç</span>
                          </>
                        ) : (
                          <>
                            <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                            <span>Tümünü Sustur</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAll();
                          setIsMoreOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Tümünü Temizle</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onShareLink();
                      setIsMoreOpen(false);
                    }}
                    className="sm:hidden w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-raised"
                  >
                    <Share2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>URL Paylaş</span>
                  </button>
                </div>
                </>
                )}

                {/* Suggest Channel */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenSuggestChannel();
                    setIsMoreOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-orange-600/15 hover:bg-orange-600/25 text-orange-300 border border-orange-500/35 text-xs font-semibold transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-orange-400" />
                    <span>Kadroya Kanal Öner</span>
                  </span>
                </button>

                {/* Community Discord */}
                <a
                  href={siteConfig.discordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#5865F2]/10 hover:bg-[#5865F2]/20 text-[#7289da] border border-[#5865F2]/30 text-xs font-semibold transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <DiscordIcon className="w-4 h-4" />
                    <span>Artline Discord</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>

                {/* Keyboard Shortcuts */}
                {activeRoute === 'multiwatch' && (
                <div className="p-2 rounded-lg bg-page border border-line/70 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Klavye Kısayolları
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-300">
                    <div className="flex items-center justify-between gap-1">
                      <span>Kadro</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line text-[10px] text-slate-200">R</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Sohbet</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line text-[10px] text-slate-200">C</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Sessiz</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line text-[10px] text-slate-200">M</kbd>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span>Odak</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line text-[10px] text-slate-200">1-9</kbd>
                    </div>
                  </div>
                </div>
                )}

                {/* Streamer request & Creator credit */}
                <div className="p-2.5 rounded-lg bg-page border border-line/70 space-y-2">
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {siteConfig.requestStreamerNotice}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={siteConfig.creatorLogo}
                        alt={siteConfig.creatorName}
                        width={28}
                        height={28}
                        loading="lazy"
                        decoding="async"
                        className="w-7 h-7 rounded-lg bg-surface border border-orange-500/30 p-0.5 object-contain shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-100 truncate">
                          {siteConfig.creatorName}
                        </div>
                        <div className="text-[11px] font-mono text-orange-400 truncate">
                          {siteConfig.creatorDiscord}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyDiscord}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-raised hover:bg-line text-[11px] text-slate-200 transition-colors"
                      >
                        {copiedDiscord ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span>Kopyala</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreOpen(false);
                          onNavigateRoute('admin');
                        }}
                        aria-label="Yönetici Paneli"
                        title="Yönetici Paneli"
                        className="p-1.5 rounded text-slate-600 hover:text-slate-300 hover:bg-raised transition-colors"
                      >
                        <Lock className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
