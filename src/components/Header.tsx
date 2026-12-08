import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Share2,
  LayoutGrid,
  LayoutTemplate,
  Users,
  Volume2,
  VolumeX,
  Trash2,
  ChevronDown,
  Tv,
  Image as ImageIcon,
} from 'lucide-react';
import { StreamItem, siteConfig } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { AppRoute } from '../hooks/useAppRoute';
import { LayoutMode } from './StreamGrid';
import { VILLAGE_META } from '../utils/villageMeta';
import { KonohaEmblem, SunaEmblem, AllVillagesEmblem } from './VillageEmblems';
import { LiveQuickSwitch } from './LiveQuickSwitch';
import { HeaderOverflowMenu } from './HeaderOverflowMenu';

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

  const presetMenuRef = useRef<HTMLDivElement>(null);

  // Zone gating: everything except the brand/route-switcher left zone and the
  // route-agnostic overflow trigger belongs to the multiwatch workspace.
  const isMultiwatch = activeRoute === 'multiwatch';

  const streamCount = streams.length;
  const is2x2Disabled = streamCount > 4;
  const konohaStreams = allConfigStreams.filter(s => s.village === 'konoha');
  const sunaStreams = allConfigStreams.filter(s => s.village === 'suna');
  const konohaLiveCount = konohaStreams.filter(s => statuses[s.id]?.isLive).length;
  const sunaLiveCount = sunaStreams.filter(s => statuses[s.id]?.isLive).length;
  const totalLiveCount = allConfigStreams.filter(s => statuses[s.id]?.isLive).length;

  useEffect(() => {
    // Closes the village preset menu only — the overflow menu
    // (HeaderOverflowMenu) owns its own outside-click/Escape lifecycle.
    const handleOutside = (e: MouseEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setIsPresetMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPresetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <header className="h-12 bg-surface border-b border-line/80 sticky top-0 z-30 select-none shrink-0">
      {/* Narrow-width reachability (spec §2): the single-sourced bar's
          min-content (~800px+ at 360–414px) exceeds the viewport and
          body/App clip overflow, so the row doubles as a width-agnostic
          scroll net — zones are shrink-0 and excess width scrolls instead
          of clipping. Dropdown panels anchor to this <header> (sticky =
          positioned, outside the scroller): overflow-x-auto would clip any
          panel whose containing block sits inside the row. */}
      <div className="h-full max-w-[1920px] mx-auto px-2.5 sm:px-3.5 flex items-center justify-between gap-2 overflow-x-auto">
        {/* Left: Brand, Route Switcher & Live Quick-Switch */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isMultiwatch) {
                onNavigateRoute('multiwatch');
              } else if (streamCount > 0) {
                onClearAll();
              }
            }}
            title={
              !isMultiwatch
                ? `${siteConfig.serverName} × ${siteConfig.creatorName} — Yayınlara dön`
                : streamCount > 0
                ? `${siteConfig.serverName} × ${siteConfig.creatorName} — Ana ekrana dön`
                : `${siteConfig.serverName} × ${siteConfig.creatorName}`
            }
            className={`flex items-center gap-1.5 sm:gap-2 shrink-0 rounded-lg transition-opacity ${
              !isMultiwatch || streamCount > 0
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
                isMultiwatch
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

          {isMultiwatch && (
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
        {isMultiwatch && (
        <div ref={presetMenuRef} className="flex items-center shrink-0">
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
              <span>{VILLAGE_META.konoha.label}</span>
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
              <span>{VILLAGE_META.suna.label}</span>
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
          {isMultiwatch && (
          <>
          {/* Unified 3-way Layout Switcher — single source, rendered at all
              widths; the mobile-menu duplicate is gone. */}
          <div className="flex items-center bg-page p-0.5 rounded-lg border border-line/80">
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
              className={`inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors ${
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
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-page border border-line/80 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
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
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold bg-page hover:bg-raised text-slate-300 border border-line/80 hover:text-white transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden lg:inline">Paylaş</span>
          </button>
          </>
          )}

          {/* Overflow Menu — secondary items consolidated in HeaderOverflowMenu */}
          <HeaderOverflowMenu
            isOpen={isMoreOpen}
            onToggle={() => setIsMoreOpen(prev => !prev)}
            onClose={() => setIsMoreOpen(false)}
            activeRoute={activeRoute}
            onNavigateRoute={onNavigateRoute}
            onOpenSuggestChannel={onOpenSuggestChannel}
          />
        </div>
      </div>
    </header>
  );
};
