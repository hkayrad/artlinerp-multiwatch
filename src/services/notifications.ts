import type { StreamItem } from '../config/siteConfig';
import type { LiveStatusInfo, StreamLiveState } from './streamStatus';
import type {
  AdminNotificationItem,
  AdminNotificationMediaType,
} from '../types/adminNotifications';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification !== 'undefined';
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return getNotificationPermission();
  }
}

export function streamNotificationKey(stream: Pick<StreamItem, 'platform' | 'channel'>): string {
  return `${stream.platform}:${stream.channel.toLowerCase()}`;
}

export interface GoLiveNotificationTarget {
  stream: StreamItem;
  status: LiveStatusInfo;
}

/**
 * Detects streams that transitioned strictly from confirmed `offline` to `live`.
 * Already-live on initial load, `unknown -> live`, and `live -> live` never fire (#31).
 */
export function detectGoLiveTransitions(
  prevStates: Map<string, StreamLiveState>,
  nextStatuses: Record<string, LiveStatusInfo>,
  streams: StreamItem[]
): GoLiveNotificationTarget[] {
  const transitions: GoLiveNotificationTarget[] = [];
  const seenKeys = new Set<string>();

  for (const stream of streams) {
    const key = streamNotificationKey(stream);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const nextStatus =
      nextStatuses[stream.id] ?? nextStatuses[stream.channel.toLowerCase()];
    if (!nextStatus) continue;

    const nextState: StreamLiveState =
      nextStatus.state ?? (nextStatus.isLive ? 'live' : 'unknown');
    const prevState = prevStates.get(key);

    if (prevState === 'offline' && nextState === 'live') {
      transitions.push({ stream, status: nextStatus });
    }
  }

  return transitions;
}

/**
 * Single page-context send seam (#31). Uses tag `artline-live:<platform>:<channel>`
 * so repeat transitions replace rather than stack.
 */
export function sendGoLiveNotification(
  stream: StreamItem,
  status: LiveStatusInfo,
  onSelectStream: (stream: StreamItem) => void
): Notification | null {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return null;
  }

  const notification = new window.Notification(`${stream.name} yayında!`, {
    body: status.title?.trim() || 'Yayın başladı',
    tag: `artline-live:${streamNotificationKey(stream)}`,
  });

  notification.onclick = () => {
    try {
      window.focus();
    } catch {
      // ignore focus restrictions
    }
    onSelectStream(stream);
    notification.close();
  };

  return notification;
}

export const UPLOAD_TYPE_LABELS: Record<AdminNotificationMediaType, string> = {
  fanart: 'Eser',
  screenshots: 'Ekran Görüntüsü',
  ai: 'AI Görsel',
  cards: 'Kart',
  videos: 'Video',
  clips: 'Kick Klibi',
};

/**
 * Desktop notification for a new pending upload (admin, tab in background).
 * Tag `artline-upload:<key>` makes repeats replace rather than stack.
 */
export function sendUploadNotification(
  item: AdminNotificationItem,
  onFocus: () => void
): Notification | null {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return null;
  }

  const icon = item.thumbUrl || item.url || undefined;
  const notification = new window.Notification(
    `Yeni yükleme: ${UPLOAD_TYPE_LABELS[item.type]}`,
    {
      body: `"${item.title}" — ${item.creator} (${item.village})`,
      tag: `artline-upload:${item.key}`,
      ...(icon ? { icon } : {}),
    }
  );

  notification.onclick = () => {
    try {
      window.focus();
    } catch {
      // ignore focus restrictions
    }
    onFocus();
    notification.close();
  };

  return notification;
}
