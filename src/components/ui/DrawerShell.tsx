import React, { useEffect, useState } from 'react';

interface DrawerShellProps {
  isOpen: boolean;
  side: 'left' | 'right';
  /** Landmark label for the drawer, e.g. "Yayıncı Kadrosu" */
  ariaLabel?: string;
  /** Extra panel classes, e.g. md+ width: "md:w-[360px] lg:w-[400px]" */
  className?: string;
  /** md+ in-flow width override in px (consumer-driven resize, 2026-12-09);
   * null/undefined keeps the className width. */
  customWidth?: number | null;
  /** md+ docked height in px (top-anchored panel, gap below); null/undefined
   * keeps the full-height stretch. Ignored below md (overlay stays full-screen). */
  customHeight?: number | null;
  /** Suppress the width transition while a resize drag is in flight, so the
   * panel tracks the pointer 1:1 instead of lagging on the open/close curve. */
  suppressWidthTransition?: boolean;
  children: React.ReactNode;
}

/**
 * Shared side-drawer shell.
 *
 * Responsive split mirroring the legacy drawer pattern: fixed full-screen
 * overlay below `md`, in-flow `relative` panel at `md`+ (width via `className`).
 *
 * Owns the enter/exit lifecycle: when `isOpen` flips to false the panel stays
 * mounted and plays its slide-out animation (300ms ease-in-out, see
 * tailwind.config.js), then hides (visibility:hidden) — since 2026-12-09 it
 * is never unloaded after its first open, because unloading forced the next
 * open through the cold fresh-mount path while reopening a live panel was the
 * smooth one. Hidden panels sit at width 0, out of the a11y tree and tab
 * order. Consumers never need to return null on close — that is what made
 * the legacy drawers snap.
 *
 * At md+ the panel is an in-flow flex child, so its width appearing or
 * vanishing used to reflow the tile grid in a single jump. Since 2026-12-09
 * the shell collapses/expands the panel's own width over 300ms (double-rAF
 * gate on enter, inline width 0 on exit), so the streams resize smoothly in
 * step with the drawer; the md+ exit ends (hides) on the width
 * `transitionend` instead of the slide's `animationend`. The width move and the drawer slide
 * keyframes share one curve — symmetric ease-in-out at 300ms (2026-12-09
 * retune): the house expo-out curve spends half its distance in the first
 * ~60ms, which read as a snap on a 300-400px move and popped the enter
 * opacity leg to full visibility (and emptied the exit leg early) while the
 * panel was still mid-collapse. The curve stays on the toast/fade family.
 * Below md the overlay lifecycle (slide keyframes, animationend hide) is
 * untouched apart from the retuned timing. The global
 * prefers-reduced-motion kill switch (index.css) zeroes animation/transition
 * durations, so the collapse degrades to a snap there.
 *
 * The panel's width animation must not squish its content: children live in
 * an inner wrapper that carries the same responsive width classes and is
 * absolutely positioned, so the content stays laid out at its final width
 * from the first frame while the panel clips around it (2026-12-09).
 *
 * Consumer-driven geometry (2026-12-09, chat resize): `customWidth`/
 * `customHeight` let a consumer resize the md+ panel (ChatDrawer's edge
 * separators); the shell still owns the collapse lifecycle and applies the
 * values inline at md+ only — the mobile overlay geometry is untouched.
 * `suppressWidthTransition` drops the width transition during a drag so the
 * panel tracks the pointer 1:1.
 */
export const DrawerShell: React.FC<DrawerShellProps> = ({
  isOpen,
  side,
  ariaLabel,
  className = '',
  customWidth = null,
  customHeight = null,
  suppressWidthTransition = false,
  children,
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  // Settled-closed state: mounted but invisible. Since 2026-12-09 the panel
  // is never unloaded after its first open — unloading made the next open
  // take the fresh-mount path (double-rAF width gate from a cold panel),
  // while reopening a live panel was the smooth path the user kept hitting
  // with the toggle. Hidden instead: visibility:hidden drops the panel from
  // the a11y tree and tab order without tearing down DOM or layout state.
  const [isHidden, setIsHidden] = useState(false);
  // Closing = prop says closed, still mounted and not yet hidden: playing the
  // exit animation.
  const isClosing = !isOpen && isMounted && !isHidden;

  // md+ split detection; SSR-safe (no window under renderToStaticMarkup).
  const [mdUp, setMdUp] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setMdUp(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Width-expansion gate for the md+ collapse: false on the first frame (the
  // panel renders at width 0), true after two painted frames so the computed
  // width change runs as a transition; reset on close so the exit collapses
  // back to 0.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!mdUp) return;
    if (!isOpen) {
      setExpanded(false);
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setExpanded(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [mdUp, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setIsMounted(true);
      setIsHidden(false);
    }
  }, [isOpen]);

  if (!isMounted) return null;

  const isLeft = side === 'left';
  const enterClass = isLeft ? 'animate-slide-in-left' : 'animate-slide-in-right';
  const exitClass = isLeft ? 'animate-slide-out-left' : 'animate-slide-out-right';
  // Class rides the prop, not the exit lifecycle: a hidden panel must carry
  // the exit class (forwards fill, opacity held at 0) so that reopening swaps
  // back to the enter class and restarts its animation from a cold keyframe.
  const slideClass = isOpen ? enterClass : exitClass;
  const collapsed = mdUp && !expanded;
  // Consumer-driven geometry (2026-12-09): the shell keeps ownership of the
  // collapse lifecycle, the consumer owns the values. Inline widths only at
  // md+ — below md the panel is the full-screen overlay and the mobile
  // geometry is untouched.
  const hasCustomWidth = mdUp && customWidth != null;
  const hasCustomHeight = mdUp && customHeight != null;

  const panelStyle: React.CSSProperties = {};
  if (collapsed) {
    panelStyle.width = 0;
    if (isLeft) panelStyle.borderRightWidth = 0;
    else panelStyle.borderLeftWidth = 0;
  } else if (hasCustomWidth) {
    panelStyle.width = customWidth;
  }
  if (hasCustomHeight) {
    // min() backstops viewport shrinks: the stored height never overflows the
    // workspace row.
    panelStyle.height = `min(${customHeight}px, 100%)`;
  }

  return (
    <aside
      aria-label={ariaLabel}
      className={[
        'fixed inset-0 z-40 md:relative md:inset-auto md:z-auto w-full',
        'bg-surface flex flex-col shrink-0 select-none overflow-hidden',
        // During a resize drag the width tracks the pointer 1:1, not the
        // 300ms open/close curve.
        suppressWidthTransition
          ? ''
          : 'md:transition-[width] md:duration-300 md:ease-in-out',
        isLeft ? 'border-r border-line/80' : 'border-l border-line/80',
        slideClass,
        isHidden ? 'invisible' : '',
        // Docked height: top-anchored panel, gap below (default is stretch).
        hasCustomHeight ? 'md:self-start' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={Object.keys(panelStyle).length > 0 ? panelStyle : undefined}
      onAnimationEnd={(e) => {
        // Only this shell's own exit animation ends the exit; ignore
        // animations bubbling up from drawer content. At md+ the width
        // collapse owns the exit, so the slide keyframe must not cut it.
        // The end of the exit hides the panel (never unmounts it).
        if (!isClosing || e.target !== e.currentTarget) return;
        if (mdUp) return;
        setIsHidden(true);
      }}
      onTransitionEnd={(e) => {
        // md+ exit: the width collapse ending is what ends the exit and
        // hides the panel (never unmounts it).
        if (e.propertyName !== 'width' || !isClosing || !mdUp) return;
        if (e.target !== e.currentTarget) return;
        setIsHidden(true);
      }}
    >
      {/* Inner layout wrapper (2026-12-09): same responsive width as the
          panel (which owns the in-flow space), absolutely positioned so the
          content is laid out at its final width from the first frame and the
          collapsing panel clips around it instead of squishing rows. A
          consumer-driven width overrides the classes inline (md+ only), so
          the content still lays out at the user's width mid-collapse.
          Full-width overlay below md, where the width classes are md-scoped. */}
      <div
        className={[
          'absolute inset-y-0 left-0 w-full md:w-auto flex flex-col min-h-0',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={hasCustomWidth ? { width: customWidth } : undefined}
      >
        {children}
      </div>
    </aside>
  );
};
