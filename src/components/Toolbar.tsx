import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Share2,
  LayoutGrid,
  LayoutTemplate,
  Users,
  Volume2,
  VolumeX,
  ChevronDown,
} from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { VillagePresetMode } from '../hooks/useMultiwatch';
import { LayoutMode } from './StreamGrid';
import { VILLAGE_META } from '../utils/villageMeta';
import { KonohaEmblem, SunaEmblem, AllVillagesEmblem } from './VillageEmblems';

interface ToolbarProps {
  activeVillage: 'konoha' | 'suna' | 'all' | 'custom';
  streams: StreamItem[];
  allConfigStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  layoutMode: LayoutMode;
  isChatOpen: boolean;
  isRosterOpen: boolean;
  isAllMuted: boolean;
  onSelectVillage: (village: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onChangeLayout: (layout: LayoutMode) => void;
  onMuteAll: () => void;
  onUnmuteAll: () => void;
  onToggleChat: () => void;
  onToggleRoster: () => void;
  onShareLink: () => void;
}

/**
 * Multiwatch workspace controls (spec: docs/redesign-from-scratch.md §3.2) —
 * rendered on the multiwatch route only (App places it inside <main>, so
 * fanart/admin never see it). Dual orientation (2026-12-08 user request:
 * "move all top bar controls to the side"): on desktop (md+) the bar
 * dissolves and the same controls stack vertically as a slim side column
 * (w-14) on the grid's left edge — icon-only with the Turkish title
 * tooltips, live-count badges as corner overlays; below md+ the component
 * keeps its historical horizontal strip above the grid (scroll net intact).
 * The stream-tile controls and the chat drawer are untouched by the move.
 *
 * Ticket 2 moved the workspace controls 1:1 out of Header (deleted with
 * this ticket): left zone = village presets (live-first chips with
 * live-count badges + the offline-inclusive load-all dropdown), right
 * zone = layout switcher, roster/chat toggles, mute-all/unmute-all,
 * share. LiveQuickSwitch moved to the roster panel top; clear-all stays
 * in the roster header (it was never in the §3.2 toolbar list).
 */
export const Toolbar: React.FC<ToolbarProps> = ({
  activeVillage,
  streams,
  allConfigStreams,
  statuses,
  layoutMode,
  isChatOpen,
  isRosterOpen,
  isAllMuted,
  onSelectVillage,
  onChangeLayout,
  onMuteAll,
  onUnmuteAll,
  onToggleChat,
  onToggleRoster,
  onShareLink,
}) => {
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false);

  const presetMenuRef = useRef<HTMLDivElement>(null);

  const streamCount = streams.length;
  const is2x2Disabled = streamCount > 4;
  const konohaStreams = allConfigStreams.filter(s => s.village === 'konoha');
  const sunaStreams = allConfigStreams.filter(s => s.village === 'suna');
  const konohaLiveCount = konohaStreams.filter(s => statuses[s.id]?.isLive).length;
  const sunaLiveCount = sunaStreams.filter(s => statuses[s.id]?.isLive).length;
  const totalLiveCount = allConfigStreams.filter(s => statuses[s.id]?.isLive).length;

  useEffect(() => {
    // Closes the village preset menu only — the rail overflow popover
    // (RailOverflowMenu) owns its own outside-click/Escape lifecycle.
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
    <div className="h-12 bg-surface border-b border-line/80 relative select-none shrink-0 md:h-full md:w-14 md:border-b-0 md:border-r">
      {/* Narrow-width reachability (spec §2): the mobile strip's min-content
          (~500px+) exceeds a 360–414px viewport and the App column clips
          overflow, so the row doubles as a width-agnostic scroll net —
          zones are shrink-0 and excess width scrolls instead of clipping.
          The preset dropdown anchors to this positioned root (outside the
          scroller): overflow-x-auto would clip any panel whose containing
          block sits inside the row. At md+ the row turns into the vertical
          side column instead (flex-col, icon-only), so the scroll net only
          ever applies to the mobile strip. */}
      <div className="h-full px-2.5 sm:px-3.5 flex items-center justify-between gap-2 overflow-x-auto md:flex-col md:items-center md:justify-start md:gap-2 md:px-1.5 md:py-2 md:overflow-y-auto">
        {/* Left: Smart Village Presets */}
        <div ref={presetMenuRef} className="flex items-center shrink-0 md:relative">
          <div className="flex items-center gap-0.5 bg-page p-0.5 rounded-lg border border-line/80 md:flex-col">
            <button
              type="button"
              onClick={() => onSelectVillage('konoha', 'live')}
              title="Konohagakure canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-10 md:w-10 md:justify-center md:px-0 ${
                activeVillage === 'konoha'
                  ? VILLAGE_META.konoha.activeClass
                  : `text-slate-300 ${VILLAGE_META.konoha.hoverTextClass} hover:bg-raised`
              }`}
            >
              <KonohaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="md:hidden">{VILLAGE_META.konoha.label}</span>
              {konohaLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded md:absolute md:-top-1 md:-right-1 ${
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
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-10 md:w-10 md:justify-center md:px-0 ${
                activeVillage === 'suna'
                  ? VILLAGE_META.suna.activeClass
                  : `text-slate-300 ${VILLAGE_META.suna.hoverTextClass} hover:bg-raised`
              }`}
            >
              <SunaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="md:hidden">{VILLAGE_META.suna.label}</span>
              {sunaLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded md:absolute md:-top-1 md:-right-1 ${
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
              className={`hidden sm:flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-10 md:w-10 md:justify-center md:px-0 ${
                activeVillage === 'all'
                  ? VILLAGE_META.all.activeClass
                  : `text-slate-300 ${VILLAGE_META.all.hoverTextClass} hover:bg-raised`
              }`}
            >
              <AllVillagesEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="md:hidden">{VILLAGE_META.all.label}</span>
              {totalLiveCount > 0 && (
                <span
                  className={`font-mono text-[10px] px-1 rounded md:absolute md:-top-1 md:-right-1 ${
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
              className="h-7 px-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-raised transition-colors md:flex md:h-10 md:w-10 md:items-center md:justify-center md:px-0"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPresetMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {isPresetMenuOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-60 bg-surface border border-line rounded-xl p-1.5 z-50 animate-fade-in md:left-full md:translate-x-0">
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

        {/* Right: Unified Controls (vertical stack in the desktop column) */}
        <div className="flex items-center gap-1.5 shrink-0 md:flex-col md:gap-1.5">
          {/* Unified 3-way Layout Switcher — single source, rendered at all
              widths; the mobile-menu duplicate is gone. */}
          <div className="flex items-center bg-page p-0.5 rounded-lg border border-line/80 md:flex-col">
            <button
              type="button"
              onClick={() => onChangeLayout('auto')}
              title="Otomatik Izgara"
              aria-label="Otomatik Izgara düzeni"
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors md:h-10 md:w-10 md:justify-center md:px-0 md:gap-0 ${
                layoutMode === 'auto'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              disabled={is2x2Disabled}
              onClick={() => onChangeLayout('2x2')}
              title={is2x2Disabled ? "4'ten fazla yayın açıkken 2x2 kullanılamaz" : '2x2 Izgara'}
              aria-label="2x2 Izgara düzeni"
              className={`flex items-center h-7 px-2 rounded-md font-mono text-[11px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed md:h-10 md:w-10 md:justify-center md:px-0 ${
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
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors md:h-10 md:w-10 md:justify-center md:px-0 md:gap-0 ${
                layoutMode === 'theatre'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {/* Global Mute / Unmute */}
          {streamCount > 0 && (
            <button
              type="button"
              onClick={isAllMuted ? onUnmuteAll : onMuteAll}
              title={isAllMuted ? 'Tüm yayınların sesini aç (M)' : 'Tüm yayınları sustur (M)'}
              aria-label={isAllMuted ? 'Tüm yayınların sesini aç' : 'Tüm yayınları sustur'}
              className={`inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors md:h-10 md:w-10 ${
                isAllMuted
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                  : 'bg-page border-line/80 text-slate-400 hover:text-rose-400 hover:border-rose-500/40'
              }`}
            >
              {isAllMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          {/* Roster Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleRoster}
            aria-expanded={isRosterOpen}
            title="Yayıncı kadrosunu aç / kapat"
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors md:relative md:h-10 md:w-10 md:justify-center md:px-0 md:gap-0 ${
              isRosterOpen
                ? 'bg-orange-600 text-white border-orange-500'
                : 'bg-orange-600/90 hover:bg-orange-500 text-white border-orange-500/60'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline md:hidden">Kadro</span>
            {streamCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25 md:absolute md:-top-1 md:-right-1">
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
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors md:relative md:h-10 md:w-10 md:justify-center md:px-0 md:gap-0 ${
              isChatOpen
                ? 'bg-orange-600 text-white border-orange-500'
                : 'bg-page text-slate-300 border-line/80 hover:text-white hover:bg-raised'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>

          {/* Share URL */}
          <button
            type="button"
            onClick={onShareLink}
            title="Yayın düzeni URL bağlantısını kopyala"
            aria-label="Yayın düzeni URL bağlantısını kopyala"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold bg-page hover:bg-raised text-slate-300 border border-line/80 hover:text-white transition-colors md:h-10 md:w-10 md:justify-center md:px-0 md:gap-0"
          >
            <Share2 className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </div>
    </div>
  );
};