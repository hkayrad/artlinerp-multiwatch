import React, { useEffect, useRef } from 'react';
import {
  MoreHorizontal,
  Sparkles,
  Disc as DiscordIcon,
  ExternalLink,
  Copy,
  Check,
  Lock,
  ShieldCheck,
  FileText,
  Bell,
  BellOff,
  Award,
} from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import { useDiscordCopy } from '../hooks/useDiscordCopy';
import {
  isNotificationSupported,
  NotificationPermissionState,
} from '../services/notifications';
import { Tooltip } from './ui/Tooltip';

interface RailOverflowMenuProps {
  /** Whether the popover panel is visible — the open state belongs to the caller */
  isOpen: boolean;
  /** Trigger button click — toggles the panel */
  onToggle: () => void;
  /** Close the panel — item click, outside mousedown, Escape */
  onClose: () => void;
  /** Current route — the keyboard-shortcut reference renders on multiwatch only */
  activeRoute: AppRoute;
  onNavigateRoute: (route: AppRoute) => void;
  onOpenSuggestChannel: () => void;
  notificationsEnabled?: boolean;
  notificationPermission?: NotificationPermissionState;
  notificationSupported?: boolean;
  onToggleNotifications?: () => void;
  onOpenShortcuts?: () => void;
}

/**
 * Nav-rail overflow popover: the consolidated secondary items that used to
 * live inline in Header's "more" menu — channel suggest, community Discord
 * link, keyboard-shortcut reference (multiwatch only), creator credit, and
 * the hidden admin entry. Repurposed 1:1 from `HeaderOverflowMenu` when the
 * rail replaced the top bar (spec: docs/redesign-from-scratch.md §3.1):
 * the trigger sits at the bottom of the desktop rail (far right of the
 * mobile top bar) and the popover anchors to the right of the rail on
 * desktop, below the trigger on mobile. Open state is owned by the caller
 * (NavRail); items close the popover on click, and outside-mousedown +
 * Escape close it too (same lifecycle as the old header menus). Discord
 * copy goes through the shared `useDiscordCopy` hook.
 */
export const RailOverflowMenu: React.FC<RailOverflowMenuProps> = ({
  isOpen,
  onToggle,
  onClose,
  activeRoute,
  onNavigateRoute,
  onOpenSuggestChannel,
  notificationsEnabled = false,
  notificationPermission = 'default',
  notificationSupported,
  onToggleNotifications,
  onOpenShortcuts,
}) => {
  const showNotificationToggle =
    (notificationSupported ?? isNotificationSupported()) &&
    notificationPermission !== 'unsupported' &&
    Boolean(onToggleNotifications);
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

  // Positioned wrapper: the rail is a plain flex column/row (no scroll
  // container), so the panel anchors to the trigger itself — right of the
  // rail on desktop (`md:left-full`), below the trigger on the mobile top
  // bar (`right-0 top-full`). On desktop the trigger sits at the bottom of
  // the rail and the app root clips overflow at 100dvh, so the panel opens
  // upward from the trigger (`md:bottom-0`) instead of hanging below the
  // viewport where it would be clipped.
  return (
    <div ref={menuRef} className="relative shrink-0">
      {/* Instant tooltip label on the trigger (2026-12-08); the native title
          is gone — OS delay, and it stuck open after a click. */}
      <Tooltip label="Diğer seçenekler ve kısayollar">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-label="Diğer seçenekler ve kısayollar"
          className={`nav-rail-overflow flex items-center justify-center h-9 w-9 rounded-lg transition-colors duration-150 ${
            isOpen
              ? 'bg-raised text-slate-100'
              : 'text-slate-500 hover:text-slate-200 hover:bg-raised'
          }`}
        >
          <MoreHorizontal className="w-[18px] h-[18px]" />
        </button>
      </Tooltip>

      {isOpen && (
        <div className="absolute z-50 right-0 top-full mt-1.5 md:left-full md:right-auto md:top-auto md:bottom-0 md:mt-0 md:ml-1.5 w-72 bg-surface border border-line/70 rounded-xl p-2 shadow-xl shadow-black/40 animate-fade-in space-y-1.5">
          {/* Suggest Channel */}
          <button
            type="button"
            onClick={() => {
              onOpenSuggestChannel();
              onClose();
            }}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg bg-orange-600/15 hover:bg-orange-600/25 text-orange-300 text-xs font-semibold transition-colors"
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
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-200 hover:bg-raised text-xs font-medium transition-colors"
          >
            <span className="flex items-center gap-2">
              <DiscordIcon className="w-4 h-4 text-slate-400" />
              <span>Artline Discord</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
          </a>

          {/* Credits / Contributors page */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateRoute('credits');
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeRoute === 'credits'
                ? 'bg-orange-500/15 text-orange-300'
                : 'text-slate-200 hover:bg-raised'
            }`}
          >
            <span className="flex items-center gap-2">
              <Award className="w-4 h-4 text-orange-400" />
              <span>Katkıda Bulunanlar</span>
            </span>
          </button>

          {/* Legal pages (static /privacy and /terms for visitors & YouTube API audit) */}
          <div className="grid grid-cols-2 gap-1 pt-1 border-t border-line/50">
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-raised text-[11px] font-medium transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Gizlilik</span>
            </a>
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-raised text-[11px] font-medium transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Şartlar</span>
            </a>
          </div>

          {/* Go-live notifications (#31) */}
          {showNotificationToggle && (
            <div className="px-2.5 py-2 pt-2 border-t border-line/50 space-y-1">
              <button
                type="button"
                role="switch"
                aria-checked={notificationsEnabled && notificationPermission !== 'denied'}
                onClick={onToggleNotifications}
                className="w-full flex items-center justify-between gap-2 text-xs font-medium text-slate-200 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2">
                  {notificationPermission === 'denied' ? (
                    <BellOff className="w-4 h-4 text-slate-500" />
                  ) : (
                    <Bell
                      className={`w-4 h-4 ${
                        notificationsEnabled ? 'text-orange-400' : 'text-slate-400'
                      }`}
                    />
                  )}
                  <span>Yayın bildirimi</span>
                </span>
                <span
                  className={`inline-flex items-center w-8 h-4 rounded-full p-0.5 transition-colors ${
                    notificationsEnabled && notificationPermission !== 'denied'
                      ? 'bg-orange-600 justify-end'
                      : 'bg-raised border border-line/80 justify-start'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-white" />
                </span>
              </button>
              {notificationPermission === 'denied' && (
                <p className="text-[10px] leading-snug text-slate-400">
                  Tarayıcı bildirimleri kapalı — site ayarlarından açabilirsiniz.
                </p>
              )}
            </div>
          )}

          {/* Keyboard Shortcuts (multiwatch only) */}
          {activeRoute === 'multiwatch' && (
            <div className="px-2.5 py-2 border-t border-line/50 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-400">
                  Klavye Kısayolları
                </span>
                {onOpenShortcuts && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShortcuts();
                    }}
                    className="text-[11px] font-medium text-orange-400 hover:text-orange-300 transition-colors"
                  >
                    Tümü (?)
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-300">
                <div className="flex items-center justify-between gap-1">
                  <span>Kadro</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised/80 border border-line/60 font-mono text-[10px] text-slate-200">R</kbd>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>Sohbet</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised/80 border border-line/60 font-mono text-[10px] text-slate-200">C</kbd>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>Odak</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-raised/80 border border-line/60 font-mono text-[10px] text-slate-200">1-9</kbd>
                </div>
              </div>
            </div>
          )}

          {/* Streamer request & Creator credit */}
          <div className="px-2.5 pt-2 pb-1 border-t border-line/50 space-y-2">
            <p className="text-[11px] leading-relaxed text-slate-400">
              {siteConfig.requestStreamerNotice}
            </p>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={siteConfig.creatorLogo}
                  alt={siteConfig.creatorName}
                  width={24}
                  height={24}
                  loading="lazy"
                  decoding="async"
                  className="w-6 h-6 rounded-md object-contain shrink-0"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-200 truncate">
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
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-slate-300 hover:text-white hover:bg-raised transition-colors"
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
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-raised transition-colors"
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
