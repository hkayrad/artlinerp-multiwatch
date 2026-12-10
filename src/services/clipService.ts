import {
  KickClipItem,
  KickClipLookup,
  KickClipPayload,
  KickClipUploadResult,
  VideoMetadataUpdate,
} from '../types/media';
import { FanartVillage } from '../types/fanart';
import { bulkMediaModeration, parseApiResponse } from './apiResponse';
import { filterVideoItems } from './videoService';

export const KICK_CLIP_LINK_ERROR =
  'Geçerli bir Kick klip bağlantısı girin (örn: https://kick.com/kanal/clips/clip_...).';

export interface ParsedKickClipLink {
  clipId: string;
  channelSlug: string | null;
  linkUrl: string;
}

const CLIP_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

/**
 * Mirror of bootstrap's parse_kick_clip_link:
 *   https://kick.com/<channel>/clips/<clip_id>
 *   https://kick.com/clips/<clip_id>
 *   https://kick.com/<channel>?clip=<clip_id>
 */
export function detectKickClipLink(rawUrl: string): ParsedKickClipLink | null {
  const url = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  let host = parsed.hostname.toLowerCase();
  if (host.startsWith('www.')) {
    host = host.slice(4);
  }
  if (host !== 'kick.com') {
    return null;
  }

  const path = parsed.pathname;
  let channelSlug: string | null = null;
  let clipId: string | null = null;

  const channelClip = path.match(/^\/([A-Za-z0-9_-]{2,40})\/clips\/([A-Za-z0-9_-]{6,64})\/?$/);
  if (channelClip) {
    channelSlug = channelClip[1].toLowerCase();
    clipId = channelClip[2];
  } else {
    const directClip = path.match(/^\/clips\/([A-Za-z0-9_-]{6,64})\/?$/);
    if (directClip) {
      clipId = directClip[1];
    } else {
      const channelQuery = path.match(/^\/([A-Za-z0-9_-]{2,40})\/?$/);
      const queryClip = parsed.searchParams.get('clip')?.trim() ?? '';
      if (channelQuery && CLIP_ID_PATTERN.test(queryClip)) {
        channelSlug = channelQuery[1].toLowerCase();
        clipId = queryClip;
      }
    }
  }

  if (!clipId) {
    return null;
  }

  const normalizedUrl = channelSlug
    ? `https://kick.com/${channelSlug}/clips/${clipId}`
    : `https://kick.com/clips/${clipId}`;

  return {
    clipId,
    channelSlug,
    linkUrl: normalizedUrl,
  };
}

export function filterClipItems(
  items: KickClipItem[],
  village: FanartVillage | 'all',
  query: string
): KickClipItem[] {
  return filterVideoItems(items, village, query);
}

export async function lookupKickClip(rawUrl: string): Promise<KickClipLookup> {
  if (detectKickClipLink(rawUrl) === null) {
    throw new Error(KICK_CLIP_LINK_ERROR);
  }
  const response = await fetch(`/api/clips.php?lookup=${encodeURIComponent(rawUrl.trim())}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ clip: KickClipLookup }>(response);
  return data.clip;
}

export async function listClips(village: FanartVillage | 'all' = 'all'): Promise<KickClipItem[]> {
  const query = village === 'all' ? '' : `?village=${encodeURIComponent(village)}`;
  const response = await fetch(`/api/clips.php${query}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: KickClipItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function getPendingClips(): Promise<KickClipItem[]> {
  const response = await fetch('/api/clips.php?scope=pending', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: KickClipItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function submitClipLink(payload: KickClipPayload): Promise<KickClipUploadResult> {
  if (detectKickClipLink(payload.linkUrl) === null) {
    throw new Error(KICK_CLIP_LINK_ERROR);
  }

  const formData = new FormData();
  formData.append('link_url', payload.linkUrl.trim());
  formData.append('title', payload.title.trim());
  formData.append('uploader', payload.uploader.trim());
  formData.append('village', payload.village);
  if (payload.description?.trim()) {
    formData.append('description', payload.description.trim());
  }
  if (payload.creatorUrl?.trim()) {
    formData.append('creator_url', payload.creatorUrl.trim());
  }
  if (payload.website !== undefined) {
    formData.append('website', payload.website);
  }

  const response = await fetch('/api/clips.php', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return parseApiResponse<KickClipUploadResult>(response);
}

export async function approveClip(
  id: string,
  updates: VideoMetadataUpdate = {}
): Promise<KickClipItem> {
  const response = await fetch('/api/clips.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'approve', ...updates }),
  });
  const data = await parseApiResponse<{ item: KickClipItem }>(response);
  return data.item;
}

export async function updateClip(
  id: string,
  updates: VideoMetadataUpdate
): Promise<KickClipItem> {
  const response = await fetch('/api/clips.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'update', ...updates }),
  });
  const data = await parseApiResponse<{ item: KickClipItem }>(response);
  return data.item;
}

export async function deleteClip(
  id: string,
  scope: 'approved' | 'pending' = 'approved'
): Promise<void> {
  const response = await fetch(
    `/api/clips.php?id=${encodeURIComponent(id)}&scope=${encodeURIComponent(scope)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  await parseApiResponse<{ deleted: string }>(response);
}

export const bulkModerateClips = (
  action: 'bulk_approve' | 'bulk_reject',
  ids: string[]
) => bulkMediaModeration<KickClipItem>('/api/clips.php', action, ids);
