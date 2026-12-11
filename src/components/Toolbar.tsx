import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  Share2,
  LayoutGrid,
  LayoutTemplate,
  Users,
  ChevronDown,
  Trash2,
  Bookmark,
  Plus,
  Check,
  X,
} from 'lucide-react';
import { StreamItem } from '../config/siteConfig';
import { LiveStatusInfo } from '../services/streamStatus';
import { CustomPreset, VillagePresetMode } from '../hooks/useMultiwatch';
import { LayoutMode } from './StreamGrid';
import { VILLAGE_META } from '../utils/villageMeta';
import { KonohaEmblem, SunaEmblem, AllVillagesEmblem } from './VillageEmblems';
import { Tooltip } from './ui/Tooltip';

/**
 * The cluster's single count-chip language (2026-12-08): an 18px round
 * chip with mono numerals, corner overlay at md+ / inline below md+.
 * Tone per state (2026-12-08/09 refinements): village chips wear a
 * solid village color with dark numerals while the preset is idle
 * (readable at 10px on the dark button) and flip to white-on-black
 * once selected; the roster chip stays white on every state.
 */
function CountChip({
  count,
  selected = false,
  idleClass,
}: {
  count: number;
  selected?: boolean;
  idleClass?: string;
}) {
  const tone = selected ? 'bg-black text-white' : idleClass ?? 'bg-white text-slate-900';
  return (
    <span
      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full ${tone} font-mono tabular-nums text-[10px] font-bold leading-none md:absolute md:-top-1 md:-right-1`}
    >
      {count}
    </span>
  );
}

interface ToolbarProps {
  activeVillage: 'konoha' | 'suna' | 'all' | 'custom';
  streams: StreamItem[];
  allConfigStreams: StreamItem[];
  statuses: Record<string, LiveStatusInfo>;
  layoutMode: LayoutMode;
  isChatOpen: boolean;
  isRosterOpen: boolean;
  onSelectVillage: (village: 'konoha' | 'suna' | 'all', mode?: VillagePresetMode) => void;
  onChangeLayout: (layout: LayoutMode) => void;
  onToggleChat: () => void;
  onToggleRoster: () => void;
  onShareLink: () => void;
  onClearAll: () => void;
  customPresets?: CustomPreset[];
  onSaveCustomPreset?: (name: string) => boolean;
  onLoadCustomPreset?: (id: string) => void;
  onDeleteCustomPreset?: (id: string) => void;
  /** Rail stagger state (2026-12-09): App keeps the cluster mounted through
   *  its fly-out window when the route leaves multiwatch; `exiting` switches
   *  the root's stagger class from enter to exit (LIFO fly-out, index.css)
   *  and marks the subtree inert while the controls fly. */
  exiting?: boolean;
}

/**
 * Multiwatch workspace controls (spec: docs/redesign-from-scratch.md §3.2) —
 * rendered on the multiwatch route only, as children of the NavRail (App
 * passes them through the rail's children slot), so fanart/admin never see
 * them. Rail-integrated (2026-12-08 user requests: move the top bar to the
 * side, then merge it with the main sidebar): the controls flow as direct
 * children of the rail flex box — a vertical icon-only stack at md+ (live
 * and roster counts as corner overlays), a wrapping extra row below md+ —
 * instead of a floating column or strip. At md+ the control squares are
 * 32px against the nav links' 40px (2026-12-08 follow-up: tighter padding
 * so the centered cluster does not read as page links). Every control
 * carries an instant-on-hover `ui/Tooltip` (same-day request: the native
 * `title` only appears after an OS delay); the rail's nav links keep their
 * native titles. The stream-tile controls and the chat drawer are untouched.
 *
 * Ticket 2 moved the workspace controls 1:1 out of Header (deleted with
 * this ticket): left zone = village presets (live-first chips with
 * live-count badges + the offline-inclusive load-all dropdown), right
 * zone = layout switcher, roster/chat toggles,
 * share. LiveQuickSwitch moved to the roster panel top; clear-all also
 * has a rail-cluster entry now (2026-12-08 user request) while staying in
 * the roster header — same handler, same gate. The cluster staggers in on
 * mount (first load / route entry onto multiwatch): the preset box pops
 * first, then the stack's units one-by-one from the left — index.css
 * rail-control choreography, user direction 2026-12-09; the exit flies out
 * LIFO through the same keep-mounted window (App's railControlsState) before
 * the unmount collapses the rail — the root carries the stagger state class
 * (enter/exit) and goes inert while flying.
 */
export const Toolbar: React.FC<ToolbarProps> = ({
  activeVillage,
  streams,
  allConfigStreams,
  statuses,
  layoutMode,
  isChatOpen,
  isRosterOpen,
  onSelectVillage,
  onChangeLayout,
  onToggleChat,
  onToggleRoster,
  onShareLink,
  onClearAll,
  customPresets = [],
  onSaveCustomPreset,
  onLoadCustomPreset,
  onDeleteCustomPreset,
  exiting = false,
}) => {
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false);
  const [isGroupsMenuOpen, setIsGroupsMenuOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [confirmDeletePresetId, setConfirmDeletePresetId] = useState<string | null>(null);

  // React 18's DOM types predate the inert attribute (React 19 adds it as a
  // first-class prop); the empty-string form is the canonical pre-19 markup.
  // A typed variable spread keeps tsc happy without a cast.
  const exitAttrs: { inert?: string } = exiting ? { inert: '' } : {};

  const presetMenuRef = useRef<HTMLDivElement>(null);
  const groupsMenuRef = useRef<HTMLDivElement>(null);
  const showWatchGroups = Boolean(onSaveCustomPreset || customPresets.length > 0);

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
      if (groupsMenuRef.current && !groupsMenuRef.current.contains(e.target as Node)) {
        setIsGroupsMenuOpen(false);
        setConfirmDeletePresetId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPresetMenuOpen(false);
        setIsGroupsMenuOpen(false);
        setConfirmDeletePresetId(null);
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
    /* Rail-integrated controls (2026-12-08): no container chrome of its own —
       `contents` lets the two control units flow as direct children of the
       NavRail flex box (vertical column at md+, wrapping row below md+), so
       the controls merge into the main sidebar instead of floating as a
       separate column or strip. Narrow-width reachability is the rail's
       flex-wrap (units stay shrink-0); the preset dropdown anchors to the
       positioned unit wrapper, never to a scroller. */
    <div
      className={`contents ${exiting ? 'rail-controls-exit' : 'rail-controls-enter'}`}
      {...exitAttrs}
    >
      {/* Smart Village Presets */}
      <div ref={presetMenuRef} className="rail-controls-presets flex items-center shrink-0 relative">
        <div className="rail-control flex items-center gap-0.5 bg-page/40 p-0.5 rounded-lg md:flex-col">
          <Tooltip label="Konohagakure canlı POV yayınlarını aç">
            <button
              type="button"
              onClick={() => onSelectVillage('konoha', 'live')}
              aria-label="Konohagakure canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 ${
                activeVillage === 'konoha'
                  ? VILLAGE_META.konoha.activeClass
                  : `text-slate-300 ${VILLAGE_META.konoha.hoverTextClass} hover:bg-raised`
              }`}
            >
              <KonohaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="md:hidden">{VILLAGE_META.konoha.label}</span>
              {konohaLiveCount > 0 && (
                <CountChip
                  count={konohaLiveCount}
                  selected={activeVillage === 'konoha'}
                  idleClass={VILLAGE_META.konoha.countClass}
                />
              )}
            </button>
          </Tooltip>

          <Tooltip label="Sunagakure canlı POV yayınlarını aç">
            <button
              type="button"
              onClick={() => onSelectVillage('suna', 'live')}
              aria-label="Sunagakure canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 ${
                activeVillage === 'suna'
                  ? VILLAGE_META.suna.activeClass
                  : `text-slate-300 ${VILLAGE_META.suna.hoverTextClass} hover:bg-raised`
              }`}
            >
              <SunaEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="md:hidden">{VILLAGE_META.suna.label}</span>
              {sunaLiveCount > 0 && (
                <CountChip
                  count={sunaLiveCount}
                  selected={activeVillage === 'suna'}
                  idleClass={VILLAGE_META.suna.countClass}
                />
              )}
            </button>
          </Tooltip>

          <Tooltip label="Her iki köyün canlı POV yayınlarını aç">
            <button
              type="button"
              onClick={() => onSelectVillage('all', 'live')}
              aria-label="Her iki köyün canlı POV yayınlarını aç"
              className={`flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-md text-xs font-semibold transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 ${
                activeVillage === 'all'
                  ? VILLAGE_META.all.activeClass
                  : `text-slate-300 ${VILLAGE_META.all.hoverTextClass} hover:bg-raised`
              }`}
            >
              <AllVillagesEmblem className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline md:hidden">{VILLAGE_META.all.label}</span>
              {totalLiveCount > 0 && (
                <CountChip
                  count={totalLiveCount}
                  selected={activeVillage === 'all'}
                  idleClass={VILLAGE_META.all.countClass}
                />
              )}
            </button>
          </Tooltip>

          <Tooltip label="Çevrimdışı kanallar dahil tüm köy listesini yükle">
            <button
              type="button"
              onClick={() => {
                setIsPresetMenuOpen(prev => !prev);
                setIsGroupsMenuOpen(false);
              }}
              aria-expanded={isPresetMenuOpen}
              aria-label="Tüm köy listesi seçenekleri"
              className="h-7 px-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-raised transition-colors md:flex md:h-8 md:w-8 md:items-center md:justify-center md:px-0"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPresetMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </Tooltip>
        </div>

        {isPresetMenuOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-60 bg-surface border border-line/70 rounded-xl p-1.5 z-50 shadow-xl shadow-black/40 animate-fade-in md:left-full md:ml-2">
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400 border-b border-line/50 mb-1">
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
                {VILLAGE_META.konoha.label}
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
                {VILLAGE_META.suna.label}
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
                Tüm Köyler
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {allConfigStreams.length}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Right: Unified Controls (vertical stack inside the rail at md+) */}
      <div className="rail-controls-stack flex items-center gap-1.5 shrink-0 md:flex-col md:gap-1">
        <span className="nav-rail-divider hidden md:block w-5 h-px bg-line/50 my-0.5 shrink-0" aria-hidden="true" />
        {/* Unified 3-way Layout Switcher — single source, rendered at all
            widths; the mobile-menu duplicate is gone. */}
        <div className="flex items-center bg-page/40 p-0.5 rounded-lg md:flex-col">
          <Tooltip label="Otomatik Izgara">
            <button
              type="button"
              onClick={() => onChangeLayout('auto')}
              aria-label="Otomatik Izgara düzeni"
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0 ${
                layoutMode === 'auto'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            </button>
          </Tooltip>
          <Tooltip label={is2x2Disabled ? "4'ten fazla yayın açıkken 2x2 kullanılamaz" : '2x2 Izgara'}>
            <button
              type="button"
              disabled={is2x2Disabled}
              onClick={() => onChangeLayout('2x2')}
              aria-label="2x2 Izgara düzeni"
              className={`flex items-center h-7 px-2 rounded-md font-mono text-[11px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed md:h-8 md:w-8 md:justify-center md:px-0 ${
                layoutMode === '2x2'
                  ? 'bg-raised text-orange-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              2x2
            </button>
          </Tooltip>
          <Tooltip label="Tiyatro / Odak Modu">
            <button
              type="button"
              onClick={() => onChangeLayout('theatre')}
              aria-label="Tiyatro düzeni"
              className={`flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] transition-colors md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0 ${
                layoutMode === 'theatre'
                  ? 'bg-raised text-orange-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
            </button>
          </Tooltip>
        </div>

        {/* Roster Drawer Toggle */}
        <Tooltip label="Yayıncı kadrosunu aç / kapat (R)">
          <button
            type="button"
            onClick={onToggleRoster}
            aria-expanded={isRosterOpen}
            aria-label="Yayıncı kadrosunu aç / kapat (R)"
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0 ${
              isRosterOpen
                ? 'bg-orange-600 text-white border-orange-500'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-raised'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline md:hidden">Kadro</span>
            {/* Open-stream count — the shared CountChip, white on every
                state (2026-12-08: the old bg-black/25 rounded rect read
                as mud on the orange button). */}
            {streamCount > 0 && <CountChip count={streamCount} />}
          </button>
        </Tooltip>

        {/* Chat Drawer Toggle */}
        <Tooltip label={isChatOpen ? 'Sohbeti gizle (C)' : 'Sohbeti göster (C)'}>
          <button
            type="button"
            onClick={onToggleChat}
            aria-expanded={isChatOpen}
            aria-label={isChatOpen ? 'Sohbeti gizle' : 'Sohbeti göster'}
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0 ${
              isChatOpen
                ? 'bg-orange-600 text-white border-orange-500'
                : 'border-transparent text-slate-400 hover:text-white hover:bg-raised'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
        </Tooltip>

        {/* Dedicated Watch Groups (İzleme Grupları) trigger */}
        {showWatchGroups && (
          <div ref={groupsMenuRef} className="relative">
            <Tooltip label="İzleme gruplarını kaydet veya yükle">
              <button
                type="button"
                onClick={() => {
                  setIsGroupsMenuOpen(prev => !prev);
                  setIsPresetMenuOpen(false);
                }}
                aria-expanded={isGroupsMenuOpen}
                aria-label="İzleme grupları"
                className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors md:relative md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0 ${
                  isGroupsMenuOpen
                    ? 'bg-orange-600 text-white border-orange-500'
                    : 'border-transparent text-slate-400 hover:text-white hover:bg-raised'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                {customPresets.length > 0 && (
                  <CountChip count={customPresets.length} selected={isGroupsMenuOpen} />
                )}
              </button>
            </Tooltip>

            {isGroupsMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-surface border border-line/70 rounded-xl p-2 z-50 shadow-xl shadow-black/40 animate-fade-in md:left-full md:top-auto md:bottom-0 md:ml-2 space-y-2">
                <div className="px-1.5 py-0.5 text-xs font-semibold text-slate-200 flex items-center gap-1.5 border-b border-line/50 pb-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-orange-400" />
                  <span>İzleme Grupları</span>
                </div>

                {onSaveCustomPreset && streamCount > 0 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (onSaveCustomPreset(newPresetName)) {
                        setNewPresetName('');
                      }
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={newPresetName}
                      onChange={(e) => setNewPresetName(e.target.value)}
                      placeholder="Grup adı..."
                      maxLength={40}
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-page/70 border border-line/50 focus:border-orange-500 text-xs text-slate-100 placeholder-slate-500 outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="İzleme grubunu kaydet"
                      className="h-8 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Kaydet</span>
                    </button>
                  </form>
                )}

                {customPresets.length === 0 ? (
                  <p className="px-1.5 py-1 text-xs text-slate-400">
                    {streamCount > 0
                      ? 'Açık düzeni adlandırıp kaydedebilirsiniz.'
                      : 'Önce yayın ekleyin, sonra düzeni kaydedin.'}
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {customPresets.map((preset) => (
                      <div
                        key={preset.id}
                        className="flex items-center justify-between gap-1 rounded-lg hover:bg-raised pr-1 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onLoadCustomPreset?.(preset.id);
                            setIsGroupsMenuOpen(false);
                          }}
                          className="flex-1 min-w-0 flex items-center justify-between px-2 py-1.5 text-xs text-slate-200 text-left"
                        >
                          <span className="truncate">{preset.name}</span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">
                            {preset.channels.length} POV
                          </span>
                        </button>
                        {onDeleteCustomPreset &&
                          (confirmDeletePresetId === preset.id ? (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCustomPreset(preset.id);
                                  setConfirmDeletePresetId(null);
                                }}
                                aria-label={`${preset.name} grubunu kalıcı sil`}
                                className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold inline-flex items-center gap-0.5 transition-colors"
                              >
                                <Check className="w-2.5 h-2.5" />
                                <span>Sil</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePresetId(null)}
                                aria-label="Silmeyi iptal et"
                                className="p-1 rounded bg-raised text-slate-300 hover:text-white transition-colors"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePresetId(preset.id)}
                              aria-label={`${preset.name} grubunu sil`}
                              className="p-1 rounded text-slate-400 hover:text-rose-400 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Share URL */}
        <Tooltip label="Yayın düzeni URL bağlantısını kopyala">
          <button
            type="button"
            onClick={onShareLink}
            aria-label="Yayın düzeni URL bağlantısını kopyala"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-slate-400 hover:bg-raised hover:text-white transition-colors md:h-8 md:w-8 md:justify-center md:px-0 md:gap-0"
          >
            <Share2 className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </Tooltip>

        {/* Remove-all (2026-12-08 user request): the rail cluster's entry to
            the same clear-all the roster header trash fires — same handler,
            same gate (non-empty screen), immediate + info toast. */}
        {streamCount > 0 && (
          <Tooltip label="Ekrandaki tüm yayınları temizle">
            <button
              type="button"
              onClick={onClearAll}
              aria-label="Ekrandaki tüm yayınları temizle"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors md:h-8 md:w-8"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
};