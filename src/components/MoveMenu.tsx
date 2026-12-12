import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';

export interface MoveMenuAction {
  /** Destination category name (tab vocabulary), e.g. "AI Görseller". */
  label: string;
  onSelect: () => void;
}

interface MoveMenuProps {
  actions: MoveMenuAction[];
  /** `icon` = compact square trigger (gallery card), `labeled` = text trigger (lightbox toolbar). */
  variant: 'icon' | 'labeled';
  /** Accessible name prefix for the trigger, e.g. the item title. */
  ariaPrefix?: string;
  className?: string;
}

/**
 * Admin move control: one "Taşı" trigger that opens a dropdown listing every
 * destination category. Closes on outside click, Escape and after a choice.
 */
export const MoveMenu: React.FC<MoveMenuProps> = ({
  actions,
  variant,
  ariaPrefix,
  className = 'relative',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  if (actions.length === 0) return null;

  const triggerLabel = ariaPrefix ? `${ariaPrefix} — Taşı` : 'Taşı';
  const triggerClass =
    variant === 'icon'
      ? 'h-8 w-8 rounded-lg bg-page/85 hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center backdrop-blur-sm transition-colors'
      : 'h-8 px-2.5 rounded-lg bg-surface hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors';

  return (
    <div ref={rootRef} className={className}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerLabel}
        title="Taşı"
        className={triggerClass}
      >
        <ArrowLeftRight className={variant === 'icon' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5 text-slate-400'} />
        {variant === 'labeled' && (
          <>
            <span>Taşı</span>
            <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
          </>
        )}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1 z-30 min-w-40 rounded-lg border border-line bg-surface shadow-lg py-1"
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-raised whitespace-nowrap"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
