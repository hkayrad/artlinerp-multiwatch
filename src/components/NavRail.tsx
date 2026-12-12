import React, { useState } from 'react';
import { Tv, Palette, Camera, Video, Clapperboard, IdCard, Bell, Bot } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import { RailOverflowMenu } from './RailOverflowMenu';
import { Tooltip } from './ui/Tooltip';
import { KonohaEmblem } from './VillageEmblems';
import { VILLAGE_META } from '../utils/villageMeta';
import { SERVER_IDS, ServerStatusMap } from '../services/serverStatus';
import { NotificationPermissionState } from '../services/notifications';

interface NavRailProps {
  activeRoute: AppRoute;
  onNavigateRoute: (route: AppRoute) => void;
  onToggleRoster: () => void;
  onOpenSuggestChannel: () => void;
  notificationsEnabled?: boolean;
  notificationPermission?: NotificationPermissionState;
  onToggleNotifications?: () => void;
  onOpenShortcuts?: () => void;
  onOpenEbediGenin?: () => void;
  /** Admin-only upload inbox bell; renders only when authenticated. */
  isAdminAuthenticated?: boolean;
  adminPendingCount?: number;
  onToggleAdminInbox?: () => void;
  /** Live game-server status per village (ozet API via api/ozet.php). One
   *  chip renders per server present; the whole block hides until data
   *  arrives (null = loading or failed — no placeholder, no polling). */
  serverStatuses?: ServerStatusMap | null;
  /** Workspace controls (the multiwatch Toolbar), rendered between the route
   *  buttons and the overflow trigger; App passes them on multiwatch and
   *  keeps them mounted through the fly-out window after leaving (2026-12-09). */
  children?: React.ReactNode;
}

/**
 * The route definitions rendered as rail icons, in order. Admin is a hidden
 * route reached through the overflow popover's lock entry — it has no rail
 * button, so on the admin route neither route button shows as active.
 */
const ROUTES: { route: AppRoute; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { route: 'multiwatch', label: 'Yayınlar', Icon: Tv },
  { route: 'eserler', label: 'Eserler', Icon: Palette },
  { route: 'ekran-goruntuleri', label: 'Ekran Görüntüleri', Icon: Camera },
  { route: 'ai-gorseller', label: 'AI Görseller', Icon: Bot },
  { route: 'videolar', label: 'Videolar', Icon: Video },
  { route: 'klipler', label: 'Kick Klipleri', Icon: Clapperboard },
  { route: 'kartlar', label: 'Kartlar', Icon: IdCard },
];

/**
 * Nav rail — the app's global navigation (spec: docs/redesign-from-scratch.md
 * §3.1), replacing the old top bar on every route including admin:
 *
 * - Desktop (md+): slim vertical rail on the left edge — `w-14`, full height,
 *   brand on top, route buttons below, overflow trigger at the bottom.
 * - Mobile (<768px): the same contents in a slim horizontal top bar (`h-12`)
 *   — brand, route icons, overflow trigger at the far right.
 *
 * Vertical order on desktop: links (brand + routes) pinned on top, the
 * workspace controls (children slot, multiwatch only) vertically centered
 * between them and the overflow trigger at the bottom (2026-12-08 user
 * requests). Below md+ the wrapping bar keeps that order row-wise.
 *
 * Brand click navigates to multiwatch; route buttons carry instant
 * `ui/Tooltip` labels (2026-12-08: native titles replaced — OS delay, and
 * the tooltip used to stick after a click) with an orange-family active
 * tint and a 150ms color transition.
 * The multiwatch (TV) button doubles as the roster entry point while its
 * route is already active: clicking it there toggles the kadro sidebar
 * instead of re-navigating (2026-12-08 user request, toggle semantics
 * confirmed same day, matching the R shortcut and the toolbar toggle); from
 * other routes it navigates as usual. While active, its tooltip/aria-label
 * states the dual role (friction pass C1, finding #3).
 * The overflow cluster is `RailOverflowMenu` (repurposed from the old header
 * menu); its open state lives here.
 */
export const NavRail: React.FC<NavRailProps> = ({
  activeRoute,
  onNavigateRoute,
  onToggleRoster,
  onOpenSuggestChannel,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
  onOpenShortcuts,
  onOpenEbediGenin,
  isAdminAuthenticated,
  adminPendingCount = 0,
  onToggleAdminInbox,
  serverStatuses,
  children,
}) => {
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);

  return (
    <nav
      aria-label="Site gezinmesi"
      className="nav-rail h-auto min-h-12 md:h-full w-full md:w-14 shrink-0 bg-surface border-b md:border-b-0 md:border-r border-line/60 flex flex-row flex-wrap md:flex-nowrap md:flex-col items-center gap-1 px-2 md:px-0 md:py-2.5 select-none"
    >
      {/* Brand — Artline × HKD lockup (2026-12-08): two equal square marks at
          the rail's normal button scale with an × between them, per user
          request ("2 square, normal size icons ... not one small icon") —
          column in the md+ rail, row in the mobile bar; navigates to
          multiwatch. Replaces the shrunken 20/16 stack. */}
      {/* Friction pass C3 (finding #8): the brand is icon-only, so its
          label rides the rail's instant ui/Tooltip like every other rail
          control — the native title's OS delay is gone. The aria-label
          (the accessible name) is unchanged. */}
      <Tooltip label={`${siteConfig.serverName} — Yayınlara dön`}>
        <button
          type="button"
          onClick={() => onNavigateRoute('multiwatch')}
          aria-label={siteConfig.serverName}
          className="shrink-0 flex items-center justify-center rounded-lg p-1 hover:bg-raised transition-colors duration-150"
        >
          <span className="flex flex-row md:flex-col items-center gap-0.5">
            <img
              src={siteConfig.creatorLogo}
              alt={siteConfig.creatorName}
              width={32}
              height={32}
              decoding="async"
              className="h-8 w-8 object-contain rounded-md"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <span aria-hidden="true" className="text-[10px] leading-none text-slate-600">
              ×
            </span>
            <img
              src={siteConfig.serverLogo}
              alt={siteConfig.serverName}
              width={32}
              height={32}
              decoding="async"
              className="h-8 w-8 object-contain rounded-md"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </span>
        </button>
      </Tooltip>

      {/* Server status (feat/server-status): one chip per village with live
          ozet data — village-tinted chip, green/red open-state dot, mono
          player count; the Tooltip carries the full Turkish text. Hidden
          entirely until the API responds (no placeholder; fetch-once on
          load, no polling — refresh on reload). Stacks below the brand at
          md+ and sits inline after it in the mobile top bar. */}
      {serverStatuses && (
        <span className="flex flex-col items-center gap-1 shrink-0">
          {SERVER_IDS.map(id => {
            const status = serverStatuses[id];
            if (!status) return null;
            const meta = VILLAGE_META[id];
            const label = `${meta.label} — ${status.acik ? 'Açık' : 'Kapalı'} · ${status.oyuncu} oyuncu`;
            return (
              <Tooltip key={id} label={label}>
                <span
                  role="img"
                  aria-label={label}
                  className={`flex h-5 w-10 items-center justify-center gap-1 rounded-md border ${meta.chipClass ?? ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.acik ? 'bg-emerald-400' : 'bg-red-400'}`}
                  />
                  <span className="font-mono text-[10px] font-bold leading-none text-slate-200">
                    {status.oyuncu}
                  </span>
                </span>
              </Tooltip>
            );
          })}
        </span>
      )}

      <span className="nav-rail-divider hidden md:block w-6 h-px bg-line/50 my-0.5 shrink-0" aria-hidden="true" />

      {/* Routes */}
      {ROUTES.map(({ route, label, Icon }) => {
        const isActive = activeRoute === route;
        // Friction pass C1 (finding #3): while multiwatch is active this
        // button toggles the roster instead of navigating (settled
        // 2026-12-08, spec §3.1) — the label states the dual role so the
        // silent role-switch stops being silent. Label-only; the click
        // behavior below is unchanged.
        const routeLabel =
          isActive && route === 'multiwatch' ? `${label} — Kadro'yu aç/kapat` : label;
        return (
          <Tooltip key={route} label={routeLabel}>
            <button
              type="button"
              onClick={() => {
                // Active multiwatch button toggles the roster instead of
                // re-navigating (see docstring). Other routes navigate plainly.
                if (isActive && route === 'multiwatch') {
                  onToggleRoster();
                  return;
                }
                onNavigateRoute(route);
              }}
              aria-current={isActive ? 'page' : undefined}
              aria-label={routeLabel}
              className={`nav-rail-route h-9 w-9 shrink-0 flex items-center justify-center rounded-lg transition-colors duration-150 ${
                isActive
                  ? 'bg-orange-500/15 text-orange-400'
                  : 'text-slate-500 hover:text-slate-200 hover:bg-raised'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
            </button>
          </Tooltip>
        );
      })}

      {/* Spacer — pins the links (brand + routes) to the top of the rail
          (2026-12-08 user request: links stay on top). */}
      <div className="flex-1" />

      {/* Workspace controls (multiwatch + fly-out window, via children)
          merge into the rail and sit vertically centered between the links
          and the overflow trigger (same-day request). */}
      {children}

      {/* Spacer — pushes the overflow trigger to the bottom of the desktop
          rail and the far right of the mobile top bar. */}
      <div className="flex-1" />

      {onOpenEbediGenin && (
        <Tooltip label="Ebedi Genin">
          <button
            type="button"
            onClick={onOpenEbediGenin}
            aria-label="Ebedi Genin"
            className="nav-rail-route h-9 w-9 shrink-0 flex items-center justify-center rounded-lg text-konoha-light hover:bg-konoha/15 transition-colors duration-150"
          >
            <KonohaEmblem className="w-[18px] h-[18px]" />
          </button>
        </Tooltip>
      )}

      {isAdminAuthenticated && (
        <Tooltip
          label={
            adminPendingCount > 0
              ? `Bekleyen yüklemeler (${adminPendingCount})`
              : 'Bekleyen yüklemeler'
          }
        >
          <button
            type="button"
            onClick={onToggleAdminInbox}
            aria-label={
              adminPendingCount > 0
                ? `Bekleyen yüklemeler (${adminPendingCount})`
                : 'Bekleyen yüklemeler'
            }
            className="nav-rail-route relative h-9 w-9 shrink-0 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-200 hover:bg-raised transition-colors duration-150"
          >
            <Bell className="w-[18px] h-[18px]" />
            {adminPendingCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-black text-[10px] font-bold leading-4 text-center">
                {adminPendingCount > 99 ? '99+' : adminPendingCount}
              </span>
            )}
          </button>
        </Tooltip>
      )}

      <RailOverflowMenu
        isOpen={isOverflowOpen}
        onToggle={() => setIsOverflowOpen(prev => !prev)}
        onClose={() => setIsOverflowOpen(false)}
        activeRoute={activeRoute}
        onNavigateRoute={onNavigateRoute}
        onOpenSuggestChannel={onOpenSuggestChannel}
        notificationsEnabled={notificationsEnabled}
        notificationPermission={notificationPermission}
        onToggleNotifications={onToggleNotifications}
        onOpenShortcuts={onOpenShortcuts}
      />
    </nav>
  );
};