import type { FanartVillage } from './fanart';

export type AdminNotificationMediaType =
  | 'fanart'
  | 'screenshots'
  | 'ai'
  | 'cards'
  | 'videos'
  | 'clips';

export interface AdminNotificationItem {
  /** `${type}:${id}` — unique across the five queues. */
  key: string;
  id: string;
  type: AdminNotificationMediaType;
  title: string;
  creator: string;
  village: FanartVillage;
  description?: string;
  url?: string | null;
  thumbUrl?: string | null;
  backUrl?: string | null;
  backThumbUrl?: string | null;
  linkUrl?: string | null;
  cardCode?: string;
  cardLevel?: string;
  cardSubtitle?: string;
  isAi?: boolean;
  aiDetected?: boolean;
  createdAt: string;
}

export interface AdminNotificationsResponse {
  items: AdminNotificationItem[];
  counts: Record<AdminNotificationMediaType, number>;
  serverTime: string;
}

export type AdminModerationDecision = 'approve' | 'reject';
