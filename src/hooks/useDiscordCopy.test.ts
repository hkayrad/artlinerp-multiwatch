import { describe, it, expect, vi, afterEach } from 'vitest';
import { createDiscordCopyFeedback } from './useDiscordCopy';
import { siteConfig } from '../config/siteConfig';

/**
 * Contract shared by the rail overflow and RosterDrawer Discord-copy buttons:
 * copy the creator handle, show feedback for 2000ms, restart the window on
 * re-click (legacy stacked timers hid the checkmark early), cancel on dispose.
 */
describe('createDiscordCopyFeedback', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function stubClipboard() {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    return writeText;
  }

  it('copies the configured creator Discord handle to the clipboard', () => {
    const writeText = stubClipboard();
    vi.useFakeTimers();

    createDiscordCopyFeedback(vi.fn()).trigger();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(siteConfig.creatorDiscord);
  });

  it('shows feedback immediately and clears it after exactly 2000ms', () => {
    stubClipboard();
    vi.useFakeTimers();
    const onFeedbackChange = vi.fn();

    createDiscordCopyFeedback(onFeedbackChange).trigger();

    expect(onFeedbackChange).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(1999);
    expect(onFeedbackChange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(onFeedbackChange).toHaveBeenLastCalledWith(false);
    expect(onFeedbackChange).toHaveBeenCalledTimes(2);
  });

  it('restarting mid-window cancels the pending reset instead of stacking timers', () => {
    stubClipboard();
    vi.useFakeTimers();
    const onFeedbackChange = vi.fn();
    const feedback = createDiscordCopyFeedback(onFeedbackChange);

    feedback.trigger();
    vi.advanceTimersByTime(1500);
    feedback.trigger(); // second click while the first feedback window is open

    // Legacy bug: the first timer survived and fired at t=2000, hiding the
    // checkmark 500ms before the restarted window was due.
    vi.advanceTimersByTime(500); // t=2000 — original window would have ended here
    expect(onFeedbackChange).toHaveBeenCalledTimes(2); // true, true — no early false

    vi.advanceTimersByTime(1500); // t=3500 — restarted window ends here
    expect(onFeedbackChange).toHaveBeenLastCalledWith(false);
    expect(onFeedbackChange).toHaveBeenCalledTimes(3);
  });

  it('dispose cancels a pending reset', () => {
    stubClipboard();
    vi.useFakeTimers();
    const onFeedbackChange = vi.fn();
    const feedback = createDiscordCopyFeedback(onFeedbackChange);

    feedback.trigger();
    vi.advanceTimersByTime(1000);
    feedback.dispose();
    vi.advanceTimersByTime(5000);

    expect(onFeedbackChange).toHaveBeenCalledTimes(1); // only the initial true
  });

  it('still shows feedback when the clipboard API is unavailable', () => {
    // Non-secure contexts expose no clipboard; the write is a silent no-op
    // but the checkmark still shows (matches the legacy optional chaining).
    vi.stubGlobal('navigator', {});
    vi.useFakeTimers();
    const onFeedbackChange = vi.fn();

    createDiscordCopyFeedback(onFeedbackChange).trigger();

    expect(onFeedbackChange).toHaveBeenLastCalledWith(true);
  });
});
