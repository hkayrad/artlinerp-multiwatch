import React, { useEffect, useState } from 'react';

interface DrawerShellProps {
  isOpen: boolean;
  side: 'left' | 'right';
  /** Landmark label for the drawer, e.g. "Yayıncı Kadrosu" */
  ariaLabel?: string;
  /** Extra panel classes, e.g. md+ width: "md:w-[360px] lg:w-[400px]" */
  className?: string;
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
 * tailwind.config.js), then unmounts. Consumers never need to return null on
 * close — that is what made the legacy drawers snap.
 *
 * At md+ the panel is an in-flow flex child, so its width appearing or
 * vanishing used to reflow the tile grid in a single jump. Since 2026-12-09
 * the shell collapses/expands the panel's own width over 300ms (double-rAF
 * gate on enter, inline width 0 on exit), so the streams resize smoothly in
 * step with the drawer; the md+ exit unmounts on the width `transitionend`
 * instead of the slide's `animationend`. The width move and the drawer slide
 * keyframes share one curve — symmetric ease-in-out at 300ms (2026-12-09
 * retune): the house expo-out curve spends half its distance in the first
 * ~60ms, which read as a snap on a 300-400px move and popped the enter
 * opacity leg to full visibility (and emptied the exit leg early) while the
 * panel was still mid-collapse. The curve stays on the toast/fade family.
 * Below md the overlay lifecycle (slide keyframes, animationend unmount) is
 * untouched apart from the retuned timing. The global
 * prefers-reduced-motion kill switch (index.css) zeroes animation/transition
 * durations, so the collapse degrades to a snap there.
 *
 * The panel's width animation must not squish its content: children live in
 * an inner wrapper that carries the same responsive width classes and is
 * absolutely positioned, so the content stays laid out at its final width
 * from the first frame while the panel clips around it (2026-12-09).
 */
export const DrawerShell: React.FC<DrawerShellProps> = ({
  isOpen,
  side,
  ariaLabel,
  className = '',
  children,
}) => {
  const [isMounted, setIsMounted] = useState(isOpen);
  // Closing = prop says closed, but we are still mounted to play the exit animation.
  const isClosing = !isOpen && isMounted;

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
    if (isOpen) setIsMounted(true);
  }, [isOpen]);

  if (!isMounted) return null;

  const isLeft = side === 'left';
  const enterClass = isLeft ? 'animate-slide-in-left' : 'animate-slide-in-right';
  const exitClass = isLeft ? 'animate-slide-out-left' : 'animate-slide-out-right';
  const collapsed = mdUp && !expanded;

  return (
    <aside
      aria-label={ariaLabel}
      className={[
        'fixed inset-0 z-40 md:relative md:inset-auto md:z-auto w-full',
        'bg-surface flex flex-col shrink-0 select-none overflow-hidden',
        'md:transition-[width] md:duration-300 md:ease-in-out',
        isLeft ? 'border-r border-line/80' : 'border-l border-line/80',
        isClosing ? exitClass : enterClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        collapsed
          ? isLeft
            ? { width: 0, borderRightWidth: 0 }
            : { width: 0, borderLeftWidth: 0 }
          : undefined
      }
      onAnimationEnd={(e) => {
        // Only this shell's own exit animation ends the lifecycle; ignore
        // animations bubbling up from drawer content. At md+ the width
        // collapse owns the exit, so the slide keyframe must not cut it.
        if (!isClosing || e.target !== e.currentTarget) return;
        if (mdUp) return;
        setIsMounted(false);
      }}
      onTransitionEnd={(e) => {
        // md+ exit: the width collapse ending is what unmounts the panel.
        if (e.propertyName !== 'width' || !isClosing || !mdUp) return;
        if (e.target !== e.currentTarget) return;
        setIsMounted(false);
      }}
    >
      {/* Inner layout wrapper (2026-12-09): same responsive width classes as
          the panel (which owns the in-flow space), absolutely positioned so
          the content is laid out at its final width from the first frame and
          the collapsing panel clips around it instead of squishing rows.
          Full-width overlay below md, where the width classes are md-scoped. */}
      <div
        className={[
          'absolute inset-y-0 left-0 w-full md:w-auto flex flex-col min-h-0',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </aside>
  );
};
