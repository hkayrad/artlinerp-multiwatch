import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AdminSession } from '../types/fanart';
import type {
  AdminModerationDecision,
  AdminNotificationItem,
} from '../types/adminNotifications';
import {
  AdminAuthExpiredError,
  fetchAdminNotifications,
  moderatePendingUpload,
} from '../services/adminNotificationService';
import { sendUploadNotification } from '../services/notifications';
import type { ToastMessage } from '../components/Toast';

export const ADMIN_NOTIFICATION_POLL_MS = 15_000;
export const ADMIN_NOTIFICATION_FOCUS_THROTTLE_MS = 3_000;
/** Max floating cards shown at once; the rest wait in the inbox. */
export const MAX_FLOATING_CARDS = 3;

/**
 * Splits a poll result against the keys already seen. The first poll after
 * login seeds `seen` silently (backlog goes to the inbox, no popup storm);
 * later polls surface only keys never seen before.
 */
export function diffNotificationKeys(
  seen: ReadonlySet<string> | null,
  items: readonly AdminNotificationItem[]
): { fresh: AdminNotificationItem[]; seen: Set<string> } {
  const next = new Set(items.map((item) => item.key));
  if (seen === null) return { fresh: [], seen: next };
  return { fresh: items.filter((item) => !seen.has(item.key)), seen: next };
}

interface UseAdminNotificationsOptions {
  adminSession: AdminSession;
  notificationsEnabled: boolean;
  onSessionExpired: () => void;
  /** Fired after a successful accept/reject so open admin lists can resync. */
  onModerationApplied?: (item: AdminNotificationItem, decision: AdminModerationDecision) => void;
  onToast: (toast: ToastMessage) => void;
}

export function useAdminNotifications({
  adminSession,
  notificationsEnabled,
  onSessionExpired,
  onModerationApplied,
  onToast,
}: UseAdminNotificationsOptions) {
  const isAdmin = adminSession.authenticated;
  const [pendingItems, setPendingItems] = useState<AdminNotificationItem[]>([]);
  const [floatingKeys, setFloatingKeys] = useState<string[]>([]);
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());
  const [isInboxOpen, setIsInboxOpen] = useState(false);

  const seenRef = useRef<Set<string> | null>(null);
  const lastPollRef = useRef(0);
  const inFlightRef = useRef(false);
  const callbacksRef = useRef({ onSessionExpired, onModerationApplied, onToast, notificationsEnabled });
  callbacksRef.current = { onSessionExpired, onModerationApplied, onToast, notificationsEnabled };

  const refreshNow = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    lastPollRef.current = Date.now();
    try {
      const { items } = await fetchAdminNotifications();
      const { fresh, seen } = diffNotificationKeys(seenRef.current, items);
      seenRef.current = seen;
      setPendingItems(items);
      setFloatingKeys((prev) => {
        const alive = prev.filter((key) => seen.has(key));
        return [...fresh.map((item) => item.key), ...alive];
      });
      if (fresh.length > 0 && document.hidden && callbacksRef.current.notificationsEnabled) {
        for (const item of fresh) {
          sendUploadNotification(item, () => setIsInboxOpen(true));
        }
      }
    } catch (err) {
      if (err instanceof AdminAuthExpiredError) {
        callbacksRef.current.onSessionExpired();
      }
      // Transient network errors: keep the last state, retry on the next tick.
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      seenRef.current = null;
      setPendingItems([]);
      setFloatingKeys([]);
      setIsInboxOpen(false);
      return;
    }

    void refreshNow();

    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') void refreshNow();
    };
    const pollOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastPollRef.current < ADMIN_NOTIFICATION_FOCUS_THROTTLE_MS) return;
      void refreshNow();
    };

    const interval = window.setInterval(pollIfVisible, ADMIN_NOTIFICATION_POLL_MS);
    document.addEventListener('visibilitychange', pollOnReturn);
    window.addEventListener('focus', pollOnReturn);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', pollOnReturn);
      window.removeEventListener('focus', pollOnReturn);
    };
  }, [isAdmin, refreshNow]);

  const dismissToast = useCallback((key: string) => {
    setFloatingKeys((prev) => prev.filter((k) => k !== key));
  }, []);

  const moderate = useCallback(
    async (item: AdminNotificationItem, decision: AdminModerationDecision) => {
      setBusyKeys((prev) => new Set(prev).add(item.key));
      try {
        await moderatePendingUpload(item.type, item.id, decision);
        seenRef.current?.delete(item.key);
        setPendingItems((prev) => prev.filter((p) => p.key !== item.key));
        setFloatingKeys((prev) => prev.filter((k) => k !== item.key));
        callbacksRef.current.onToast({
          id: `upload-${decision}-${item.key}-${Date.now()}`,
          type: 'success',
          message:
            decision === 'approve'
              ? `"${item.title}" onaylandı.`
              : `"${item.title}" reddedildi.`,
        });
        callbacksRef.current.onModerationApplied?.(item, decision);
      } catch (err) {
        if (err instanceof AdminAuthExpiredError) {
          callbacksRef.current.onSessionExpired();
        } else {
          callbacksRef.current.onToast({
            id: `upload-error-${item.key}-${Date.now()}`,
            type: 'error',
            message: err instanceof Error ? err.message : 'İşlem tamamlanamadı.',
          });
        }
      } finally {
        setBusyKeys((prev) => {
          const next = new Set(prev);
          next.delete(item.key);
          return next;
        });
      }
    },
    []
  );

  const acceptItem = useCallback((item: AdminNotificationItem) => moderate(item, 'approve'), [moderate]);
  const rejectItem = useCallback((item: AdminNotificationItem) => moderate(item, 'reject'), [moderate]);

  const floatingToasts = useMemo(
    () => pendingItems.filter((item) => floatingKeys.includes(item.key)),
    [pendingItems, floatingKeys]
  );

  return {
    pendingItems,
    floatingToasts,
    busyKeys,
    isInboxOpen,
    setIsInboxOpen,
    dismissToast,
    acceptItem,
    rejectItem,
    refreshNow,
  };
}
