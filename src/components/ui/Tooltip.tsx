import React from 'react';

interface TooltipProps {
  /** The tooltip text; consumers mirror it on the trigger's aria-label. */
  label: string;
  /** The trigger (button) the tooltip describes. */
  children: React.ReactNode;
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
 * for the 32px centered control squares). `pointer-events-none` keeps the
 * tooltip from stealing the hover; `group-focus-visible` (not focus-within)
 * shows it for keyboard users — a mouse click leaves the button focused but
 * not focus-visible, which is what made the old focus-within variant stick
 * the tooltip open after clicking (2026-12-08 user report).
 */
export const Tooltip: React.FC<TooltipProps> = ({ label, children }) => (
  <span className="relative inline-flex group">
    {children}
    <span
      aria-hidden="true"
      className="pointer-events-none absolute z-50 hidden left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-medium text-slate-200 shadow-lg animate-fade-in group-hover:block group-focus-visible:block md:left-full md:top-1/2 md:mt-0 md:ml-3 md:-translate-y-1/2 md:translate-x-0"
    >
      {label}
    </span>
  </span>
);