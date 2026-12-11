import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

/** Shared auto-dismiss window (§6.3): every toast surface dismisses on this. */
export const TOAST_AUTO_DISMISS_MS = 3500;

/**
 * Arms auto-dismiss for the visible toast and returns a cancel function.
 * The component effect's cleanup is the cancel — a replaced, manually
 * closed or unmounted toast can never fire a stale expiry onto its
 * replacement. Extracted from the effect so the §6.3 window stays
 * testable with fake timers without a DOM (cf. createDiscordCopyFeedback).
 */
export function scheduleToastDismiss(
  onExpire: () => void,
  delayMs: number = TOAST_AUTO_DISMISS_MS
): () => void {
  const timer = setTimeout(onExpire, delayMs);
  return () => clearTimeout(timer);
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onClose }) => {
  // Unified lifecycle (§6.3): this single render site owns the
  // auto-dismiss for every surface (hook, App, onNotify callers). The
  // effect re-keys on `toast`, so a replacement restarts the window and
  // the cleanup cancels on manual close/unmount. `onClose` must stay
  // referentially stable (App memoizes it) so unrelated app re-renders
  // don't re-arm the window.
  useEffect(() => {
    if (!toast) return;
    return scheduleToastDismiss(onClose);
  }, [toast, onClose]);

  if (!toast) return null;

  // §4.3 color discipline: emerald/rose stay semantic for success/error;
  // info moves off sky onto the neutral chrome treatment.
  const borderClass =
    toast.type === 'success'
      ? 'border-emerald-500/40'
      : toast.type === 'error'
      ? 'border-rose-500/40'
      : 'border-line';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 animate-toast-in max-w-[calc(100vw-2rem)]"
    >
      <div className={`flex items-center gap-2.5 px-4 py-3 rounded-xl bg-surface/95 backdrop-blur-sm border ${borderClass} text-slate-100 text-xs sm:text-sm font-medium`}>
        {toast.type === 'success' && (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        {toast.type === 'error' && (
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
        )}
        {toast.type === 'info' && (
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
        )}
        <span className="leading-snug">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onClose();
            }}
            className="ml-1 px-2 py-0.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors shrink-0"
          >
            {toast.action.label}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="ml-1 text-slate-400 hover:text-white hover:bg-raised p-0.5 rounded transition-colors shrink-0"
          aria-label="Bildirimi kapat"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
