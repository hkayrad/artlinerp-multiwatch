import type {
  AdminModerationDecision,
  AdminNotificationMediaType,
  AdminNotificationsResponse,
} from '../types/adminNotifications';
import { parseApiResponse } from './apiResponse';
import { approveSubmission, deleteFanart } from './fanartService';
import { approveScreenshotSubmission, deleteScreenshot } from './screenshotService';
import { approveAiImageSubmission, deleteAiImage } from './aiImageService';
import { approveCardSubmission, deleteCard } from './cardService';
import { approveVideo, deleteVideo } from './videoService';
import { approveClip, deleteClip } from './clipService';

/** Thrown on HTTP 401 so the poller can clear an expired admin session. */
export class AdminAuthExpiredError extends Error {
  constructor() {
    super('Yönetici oturumu sona erdi.');
    this.name = 'AdminAuthExpiredError';
  }
}

export async function fetchAdminNotifications(): Promise<AdminNotificationsResponse> {
  const response = await fetch('/api/admin-notifications.php', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (response.status === 401) {
    throw new AdminAuthExpiredError();
  }
  const data = await parseApiResponse<AdminNotificationsResponse>(response);
  return { ...data, items: Array.isArray(data.items) ? data.items : [] };
}

/** Approve/reject dispatch per queue — reuses the existing moderation calls. */
const MODERATION: Record<
  AdminNotificationMediaType,
  { approve: (id: string) => Promise<unknown>; reject: (id: string) => Promise<void> }
> = {
  fanart: { approve: (id) => approveSubmission(id), reject: (id) => deleteFanart(id, 'pending') },
  screenshots: {
    approve: (id) => approveScreenshotSubmission(id),
    reject: (id) => deleteScreenshot(id, 'pending'),
  },
  ai: {
    approve: (id) => approveAiImageSubmission(id),
    reject: (id) => deleteAiImage(id, 'pending'),
  },
  cards: { approve: (id) => approveCardSubmission(id), reject: (id) => deleteCard(id, 'pending') },
  videos: { approve: (id) => approveVideo(id), reject: (id) => deleteVideo(id, 'pending') },
  clips: { approve: (id) => approveClip(id), reject: (id) => deleteClip(id, 'pending') },
};

export async function moderatePendingUpload(
  type: AdminNotificationMediaType,
  id: string,
  decision: AdminModerationDecision
): Promise<void> {
  const handler = MODERATION[type];
  if (decision === 'approve') {
    await handler.approve(id);
  } else {
    await handler.reject(id);
  }
}
