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
 * mounted and plays its slide-out animation (180ms, see tailwind.config.js),
 * then unmounts on `animationend`. Consumers never need to return null on
 * close — that is what made the legacy drawers snap.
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

  useEffect(() => {
    if (isOpen) setIsMounted(true);
  }, [isOpen]);

  if (!isMounted) return null;

  const isLeft = side === 'left';
  const enterClass = isLeft ? 'animate-slide-in-left' : 'animate-slide-in-right';
  const exitClass = isLeft ? 'animate-slide-out-left' : 'animate-slide-out-right';

  return (
    <aside
      aria-label={ariaLabel}
      className={[
        'fixed inset-0 z-40 md:relative md:inset-auto md:z-auto w-full',
        'bg-surface flex flex-col shrink-0 select-none overflow-hidden',
        isLeft ? 'border-r border-line/80' : 'border-l border-line/80',
        isClosing ? exitClass : enterClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onAnimationEnd={(e) => {
        // Only this shell's own exit animation ends the lifecycle; ignore
        // animations bubbling up from drawer content.
        if (!isClosing || e.target !== e.currentTarget) return;
        setIsMounted(false);
      }}
    >
      {children}
    </aside>
  );
};
