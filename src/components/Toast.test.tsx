import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { Toast, TOAST_AUTO_DISMISS_MS, scheduleToastDismiss } from './Toast';
import type { ToastMessage } from './Toast';

/**
 * Characterization of the unified toast lifecycle + restyle (spec:
 * docs/ui-redesign.md §4.3/§6.3, ticket #11).
 *
 * WHY these pins: before this ticket only useMultiwatch.showToast
 * auto-dismissed; toasts raised directly from App (shortcut reference,
 * suggest-modal success), FanartPage, AdminPage and StreamerAdminPanel
 * stayed on screen forever. The lifecycle now belongs to the single <Toast>
 * render site — every surface routes through it — so "every toast
 * auto-dismisses in ~3.5–4s + manual close everywhere" holds by
 * construction. The repo's logic-only (server-rendered) setup cannot run
 * the component's effect, so the pins follow the createDiscordCopyFeedback
 * precedent (useDiscordCopy.test.ts): the scheduling seam is tested
 * directly with fake timers, and the markup pins the chrome contract —
 * one status container (single toast, no queue), the manual-close button on
 * every type, the kept toast-in motion, and the §4.3 color discipline
 * (sky removed, emerald/rose stay semantic). The effect wiring itself is a
 * few lines of glue that needs a DOM to observe — the same documented gap
 * as DrawerShell's exit transition in ChatDrawer.test.tsx.
 */

type ToastProps = ComponentProps<typeof Toast>;

const noop = () => {};

function makeToast(type: ToastMessage['type'], message = 'Test bildirimi'): ToastMessage {
  return { id: 't1', type, message };
}

function renderToast(overrides: Partial<ToastProps> = {}) {
  const props: ToastProps = {
    toast: makeToast('info'),
    onClose: noop,
    ...overrides,
  };
  return renderToStaticMarkup(<Toast {...props} />);
}

describe('toast auto-dismiss window (§6.3)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the shared auto-dismiss window inside ~3.5–4s', () => {
    // The ticket unifies every surface on one window; the spec bounds it
    // at ~3.5–4s. A regression outside either bound changes UX for every
    // surface at once, so pin the band, not just the current value.
    expect(TOAST_AUTO_DISMISS_MS).toBeGreaterThanOrEqual(3500);
    expect(TOAST_AUTO_DISMISS_MS).toBeLessThanOrEqual(4000);
  });

  it('dismisses at the window — not before — via the shared scheduler', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();

    scheduleToastDismiss(onExpire);

    vi.advanceTimersByTime(TOAST_AUTO_DISMISS_MS - 1);
    expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('cancel stops a pending dismiss (manual close and toast replacement)', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();

    const cancel = scheduleToastDismiss(onExpire);
    vi.advanceTimersByTime(1000);
    cancel();
    vi.advanceTimersByTime(TOAST_AUTO_DISMISS_MS + 1000);

    // The legacy hook cleared its timer on replacement/close; the
    // render-site effect cleanup must keep that guarantee — a stale
    // expiry would close the NEXT toast.
    expect(onExpire).not.toHaveBeenCalled();
  });
});

describe('single toast + manual close (markup contract)', () => {
  it('renders exactly one status container for the current toast — no queue', () => {
    const html = renderToast();
    // Single-toast invariant: one live region per render. A queue would
    // multiply these containers.
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain('aria-live="polite"');
  });

  it('renders nothing when there is no toast', () => {
    expect(renderToast({ toast: null })).toBe('');
  });

  it('keeps the manual close button on every toast type', () => {
    // Manual close must work everywhere — the button is the only escape
    // hatch before the auto-dismiss window, and the label stays Turkish.
    for (const type of ['success', 'error', 'info'] as const) {
      const html = renderToast({ toast: makeToast(type) });
      expect(html).toContain('aria-label="Bildirimi kapat"');
    }
  });
});

describe('toast restyle (§4.3 color discipline + chrome language)', () => {
  it('moves the info type off sky onto the neutral chrome treatment', () => {
    const html = renderToast(); // info
    // §4.3: sky is not a standing semantic color anymore.
    expect(html).not.toContain('sky-');
    // Neutral treatment: line token border + slate icon (Badge-neutral
    // vocabulary), not an accent.
    expect(html).toContain('border-line');
    expect(html).toMatch(/<svg[^>]*text-slate-400[^>]*>/);
  });

  it('keeps success/error semantic tints (§4.3)', () => {
    // Emerald/rose stay semantic for success/error — the type→style
    // mapping must survive the restyle.
    const ok = renderToast({ toast: makeToast('success') });
    expect(ok).toContain('border-emerald-500/40');
    expect(ok).toMatch(/<svg[^>]*text-emerald-400[^>]*>/);

    const err = renderToast({ toast: makeToast('error') });
    expect(err).toContain('border-rose-500/40');
    expect(err).toMatch(/<svg[^>]*text-rose-400[^>]*>/);
  });

  it('keeps the token chrome and the toast-in motion', () => {
    const html = renderToast();
    // animate-toast-in is the global prefers-reduced-motion kill switch's
    // target (index.css) — dropping it would opt the toast out of the
    // motion system.
    expect(html).toContain('animate-toast-in');
    expect(html).toContain('bg-surface');
    // Close-button hover rides the Modal close vocabulary (raised chip).
    expect(html).toContain('hover:bg-raised');
  });

  it('renders an optional action button when toast.action is provided', () => {
    const withAction = renderToast({
      toast: { id: 'undo-1', type: 'info', message: 'Temizlendi', action: { label: 'Geri Al', onClick: noop } },
    });
    expect(withAction).toContain('>Geri Al<');
    expect(renderToast()).not.toContain('Geri Al');
  });
});
