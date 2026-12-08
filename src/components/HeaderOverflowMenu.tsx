import React, { useEffect, useRef } from 'react';
import {
  MoreHorizontal,
  Sparkles,
  Disc as DiscordIcon,
  ExternalLink,
  Copy,
  Check,
  Lock,
} from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import { useDiscordCopy } from '../hooks/useDiscordCopy';

interface HeaderOverflowMenuProps {
  /** Whether the dropdown panel is visible — the open state belongs to the caller */
  isOpen: boolean;
  /** Trigger button click — toggles the panel */
  onToggle: () => void;
  /** Close the panel — item click, outside mousedown, Escape */
  onClose: () => void;
  /** Current route — the keyboard-shortcut reference renders on multiwatch only */
  activeRoute: AppRoute;
  onNavigateRoute: (route: AppRoute) => void;
  onOpenSuggestChannel: () => void;
}

/**
 * Header overflow menu: the consolidated secondary items that used to live
 * inline in Header's "more" menu — channel suggest, community Discord link,
 * keyboard-shortcut reference (multiwatch only), creator credit, and the
 * hidden admin entry. Open state is owned by the caller so the header rezone
 * can place the menu with its existing `isMoreOpen` state; items close the
 * menu on click, and outside-mousedown + Escape close it too (same lifecycle
 * as the header menus). Discord copy goes through the shared `useDiscordCopy`
 * hook.
 */
export const HeaderOverflowMenu: React.FC<HeaderOverflowMenuProps> = ({
  isOpen,
  onToggle,
  onClose,
  activeRoute,
  onNavigateRoute,
  onOpenSuggestChannel,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const { copied: copiedDiscord, copy: handleCopyDiscord } = useDiscordCopy();

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  // Static wrapper (no `relative`): the header row is a scroll container at
  // narrow widths; without `relative` the panel's containing block is the
  // sticky <header>, outside that scroller, so the panel is never clipped.
  return (
    <div ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label="Diğer seçenekler ve kısayollar"
        title="Diğer seçenekler ve kısayollar"
        className={`flex items-center justify-center h-8 w-8 rounded-lg border transition-colors ${
          isOpen
            ? 'bg-raised border-line-soft text-white'
            : 'bg-page border-line/80 text-slate-400 hover:text-white hover:bg-raised'
        }`}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 w-72 bg-surface border border-line rounded-xl shadow-2xl p-2 z-50 animate-fade-in space-y-2">
          {/* Suggest Channel */}
          <button
            type="button"
            onClick={() => {
              onOpenSuggestChannel();
              onClose();
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-orange-600/15 hover:bg-orange-600/25 text-orange-300 border border-orange-500/35 text-xs font-semibold transition-colors"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-400" />
              <span>Kadroya Kanal Öner</span>
            </span>
          </button>

          {/* Community Discord — neutral surface treatment: the color discipline
              (§4.3) reserves brand colors for platform chips, so the Discord
              row drops the old blurple tint and keeps its icon identity. */}
          <a
            href={siteConfig.discordUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-page hover:bg-raised text-slate-200 border border-line/70 text-xs font-semibold transition-colors"
          >
            <span className="flex items-center gap-2">
              <DiscordIcon className="w-4 h-4" />
              <span>Artline Discord</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>

          {/* Keyboard Shortcuts (multiwatch only) */}
          {activeRoute === 'multiwatch' && (
            <div className="p-2 rounded-lg bg-page border border-line/70 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Klavye Kısayolları
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-300">
                <div className="flex items-center justify-between gap-1">
                  <span>Kadro</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[10px] text-slate-200">R</kbd>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>Sohbet</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[10px] text-slate-200">C</kbd>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>Sessiz</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[10px] text-slate-200">M</kbd>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>Odak</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[10px] text-slate-200">1-9</kbd>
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
                    onClose();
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
  );
};
