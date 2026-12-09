import React from 'react';

interface TooltipProps {
  /** The tooltip text; consumers mirror it on the trigger's aria-label. */
  label: string;
  /** The trigger (button) the tooltip describes. */
  children: React.ReactNode;
  /** md+ placement relative to the trigger. 'right' (default) opens into
   *  the workspace — the rail/toolbar geometry. 'left' serves the
   *  drawers' edge icon clusters (friction pass C3), where right placement
   *  would run off the overflow-hidden panel edge. Below md both drop
   *  below the trigger, centered. */
  placement?: 'right' | 'left';
}

/**
 * Instant-on-hover tooltip primitive (2026-12-08 user request: "the tooltip
 * shows the moment user hovers over it"). Hand-rolled instead of shadcn/ui:
 * the repo carries no Radix dependency and no components.json, and pulling
 * a runtime dep + provider in for one surface costs more lifecycle than a
 * CSS-hover span. `hidden` -> `group-hover:block` is delay-free by
 * definition; the 150ms fade-in matches the repo's popover motion
 * (tailwind.config.js).
 *
 * Placement mirrors the preset dropdown: below the trigger, centered, at
 * <md (the rail is a wrapping top bar); to the right of the trigger at md+
 * (the rail is the left chrome column — `ml-3` clears the 56px rail edge
 * for the 32px centered control squares). `placement="left"` mirrors the
 * md+ side for the drawers' edge icon clusters, whose panels are
 * overflow-hidden — right placement would clip there (friction pass C3).
 * `pointer-events-none` keeps the tooltip from stealing the hover;
 * `group-focus-visible` (not focus-within) shows it for keyboard users — a
 * mouse click leaves the button focused but not focus-visible, which is
 * what made the old focus-within variant stick the tooltip open after
 * clicking (2026-12-08 user report).
 */
export const Tooltip: React.FC<TooltipProps> = ({ label, children, placement = 'right' }) => (
  <span className="relative inline-flex group">
    {children}
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-50 hidden left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-medium text-slate-200 shadow-lg animate-fade-in group-hover:block group-focus-visible:block md:top-1/2 md:mt-0 md:-translate-y-1/2 md:translate-x-0 ${
        placement === 'left' ? 'md:left-auto md:right-full md:mr-3' : 'md:left-full md:ml-3'
      }`}
    >
      {label}
    </span>
  </span>
);