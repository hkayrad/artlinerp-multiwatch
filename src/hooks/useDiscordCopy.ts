import { useCallback, useEffect, useRef, useState } from 'react';
import { siteConfig } from '../config/siteConfig';

/** How long the "Kopyalandı" checkmark stays visible. */
const COPIED_FEEDBACK_MS = 2000;

export interface DiscordCopyFeedback {
  /** Copy the creator handle and (re)start the feedback window. */
  trigger(): void;
  /** Cancel any pending reset — call on unmount. */
  dispose(): void;
}

/**
 * Clipboard + feedback-timer machinery behind `useDiscordCopy`, kept free of
 * React state so the timer lifecycle is testable on its own.
 */
export function createDiscordCopyFeedback(
  onFeedbackChange: (copied: boolean) => void,
): DiscordCopyFeedback {
  let timer: number | undefined;

  return {
    trigger() {
      // Non-secure contexts have no clipboard API; the write is a silent
      // no-op there but the checkmark still shows (legacy behavior).
      navigator.clipboard?.writeText(siteConfig.creatorDiscord);
      onFeedbackChange(true);
      // A re-click restarts the window instead of stacking a second timer
      // (the legacy sites left the old timer running and flipped the
      // checkmark off early).
      clearTimeout(timer);
      timer = setTimeout(() => onFeedbackChange(false), COPIED_FEEDBACK_MS);
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}

/**
 * Shared "copy creator Discord" behavior for the rail overflow popover and
 * RosterDrawer credit buttons: copies `siteConfig.creatorDiscord` and flips
 * `copied` for 2s so the caller can swap Copy/"Kopyala" for Check/"Kopyalandı".
 */
export function useDiscordCopy() {
  const [copied, setCopied] = useState(false);
  const feedbackRef = useRef<DiscordCopyFeedback | null>(null);
  if (feedbackRef.current === null) {
    feedbackRef.current = createDiscordCopyFeedback(setCopied);
  }

  useEffect(() => () => feedbackRef.current?.dispose(), []);

  const copy = useCallback(() => feedbackRef.current?.trigger(), []);

  return { copied, copy };
}
