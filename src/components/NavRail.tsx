import React, { useState } from 'react';
import { Tv, Image as ImageIcon } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import { RailOverflowMenu } from './RailOverflowMenu';
import { Tooltip } from './ui/Tooltip';

interface NavRailProps {
  activeRoute: AppRoute;
  onNavigateRoute: (route: AppRoute) => void;
  onToggleRoster: () => void;
  onOpenSuggestChannel: () => void;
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
  { route: 'fanart', label: 'Fanart', Icon: ImageIcon },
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
 * other routes it navigates as usual.
 * The overflow cluster is `RailOverflowMenu` (repurposed from the old header
 * menu); its open state lives here.
 */
export const NavRail: React.FC<NavRailProps> = ({
  activeRoute,
  onNavigateRoute,
  onToggleRoster,
  onOpenSuggestChannel,
  children,
}) => {
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);

  return (
    <nav
      aria-label="Site gezinmesi"
      className="h-auto min-h-12 md:h-full w-full md:w-14 shrink-0 bg-surface border-b md:border-b-0 md:border-r border-line flex flex-row flex-wrap md:flex-nowrap md:flex-col items-center gap-1 px-2 md:px-0 md:py-2 select-none"
    >
      {/* Brand — Artline × HKD lockup (2026-12-08): two equal square marks at
          the rail's normal button scale with an × between them, per user
          request ("2 square, normal size icons ... not one small icon") —
          column in the md+ rail, row in the mobile bar; navigates to
          multiwatch. Replaces the shrunken 20/16 stack. */}
      <button
        type="button"
        onClick={() => onNavigateRoute('multiwatch')}
        title={`${siteConfig.serverName} — Yayınlara dön`}
        aria-label={siteConfig.serverName}
        className="shrink-0 flex items-center justify-center rounded-lg p-1 hover:bg-raised transition-colors duration-150"
      >
        <span className="flex flex-row md:flex-col items-center gap-1">
          <img
            src={siteConfig.serverLogo}
            alt={siteConfig.serverName}
            width={40}
            height={40}
            decoding="async"
            className="h-10 w-10 object-contain rounded-md"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
          <span aria-hidden="true" className="text-xs leading-none text-slate-500">
            ×
          </span>
          <img
            src={siteConfig.creatorLogo}
            alt={siteConfig.creatorName}
            width={40}
            height={40}
            decoding="async"
            className="h-10 w-10 object-contain rounded-md"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        </span>
      </button>

      {/* Routes */}
      {ROUTES.map(({ route, label, Icon }) => {
        const isActive = activeRoute === route;
        return (
          <Tooltip key={route} label={label}>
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
              aria-label={label}
              className={`h-10 w-10 shrink-0 flex items-center justify-center rounded-lg transition-colors duration-150 ${
                isActive
                  ? 'bg-orange-500/15 text-orange-400'
                  : 'text-slate-500 hover:text-slate-200 hover:bg-raised'
              }`}
            >
              <Icon className="w-5 h-5" />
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

      <RailOverflowMenu
        isOpen={isOverflowOpen}
        onToggle={() => setIsOverflowOpen(prev => !prev)}
        onClose={() => setIsOverflowOpen(false)}
        activeRoute={activeRoute}
        onNavigateRoute={onNavigateRoute}
        onOpenSuggestChannel={onOpenSuggestChannel}
      />
    </nav>
  );
};