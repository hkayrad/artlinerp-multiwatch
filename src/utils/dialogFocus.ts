import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Returns true when the user has enabled reduced motion at the OS/browser level.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Returns true when a keyboard event originates from an editable control where
 * single-character or arrow shortcuts should not hijack typing.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

/**
 * Collects visible, non-inert focusable elements inside a dialog container.
 */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * Keeps Tab / Shift+Tab cycling inside `container` when a modal or lightbox is open.
 */
export function trapFocusInContainer(container: HTMLElement | null, e: KeyboardEvent): void {
  if (!container || e.key !== 'Tab') return;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    container.focus({ preventScroll: true });
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (e.shiftKey) {
    if (!active || active === first || !container.contains(active)) {
      e.preventDefault();
      last.focus({ preventScroll: true });
    }
    return;
  }

  if (!active || active === last || !container.contains(active)) {
    e.preventDefault();
    first.focus({ preventScroll: true });
  }
}

/**
 * Manages modal/lightbox focus lifecycle: marks `#root` inert while open,
 * moves initial focus into the dialog, traps Tab navigation, and restores focus
 * to the previously focused element on close/unmount.
 */
export function useDialogFocusManagement(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
  options: { focusContainerFirst?: boolean } = {}
): void {
  const { focusContainerFirst = false } = options;

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const rootEl = document.getElementById('root');
    const prevInert = rootEl?.hasAttribute('inert') ?? false;
    if (rootEl && !prevInert) {
      rootEl.setAttribute('inert', '');
    }

    const container = containerRef.current;
    if (container) {
      if (focusContainerFirst) {
        container.focus({ preventScroll: true });
      } else {
        const focusables = getFocusableElements(container);
        (focusables[0] ?? container).focus({ preventScroll: true });
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        trapFocusInContainer(containerRef.current, e);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (rootEl && !prevInert) {
        rootEl.removeAttribute('inert');
      }
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [isOpen, containerRef, focusContainerFirst]);
}
