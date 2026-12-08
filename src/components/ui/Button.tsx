import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  /** Visual weight: primary orange accent, neutral secondary, borderless ghost, or rose danger */
  variant?: ButtonVariant;
  /** Native type — defaults to "button" like every hand-rolled button in the app */
  type?: 'button' | 'submit';
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  /** Extra classes, e.g. compact sizing: "h-7 px-2 text-[11px]" */
  className?: string;
  children: React.ReactNode;
}

/**
 * Per-variant colors under the color discipline (§4.3): orange is the single
 * primary accent, rose stays confined to danger actions, secondary/ghost are
 * neutral surface treatments.
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-orange-600 hover:bg-orange-500 text-white font-bold',
  secondary: 'bg-page hover:bg-raised border border-line text-slate-300 font-semibold',
  ghost: 'text-slate-400 hover:text-slate-100 hover:bg-raised',
  danger: 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-semibold',
};

/**
 * Shared button primitive. The global orange :focus-visible outline
 * (index.css) covers it — no focus styling here.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  type = 'button',
  onClick,
  disabled,
  className = '',
  children,
}) => {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs',
        'transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </button>
  );
};
