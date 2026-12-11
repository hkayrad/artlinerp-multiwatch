import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDialogFocusManagement } from '../../utils/dialogFocus';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Title bar text (Turkish, per site terminology) */
  title: string;
  /** Optional leading title-bar icon, e.g. <Upload className="w-4 h-4 text-orange-400" /> */
  icon?: React.ReactNode;
  /** Card width — 'md' for compact admin forms, 'lg' for content forms */
  size?: 'md' | 'lg';
  children: React.ReactNode;
}

/**
 * Shared modal shell: overlay + centered card + title bar.
 *
 * Closes on Esc and on mousedown on the overlay itself (not the card).
 * The primitive always honors close requests; consumers that must not close
 * mid-submission pass a guarded `onClose` (it gates Esc, backdrop and the
 * title-bar button alike).
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  icon,
  size = 'lg',
  children,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocusManagement(isOpen, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`w-full ${
          size === 'md' ? 'max-w-md' : 'max-w-lg'
        } bg-surface border border-line/70 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden max-h-[92dvh] flex flex-col outline-none`}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line/80 bg-page/60 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {icon}
            <h2 id={titleId} className="text-sm font-bold text-slate-100 naruto-title truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-raised transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
