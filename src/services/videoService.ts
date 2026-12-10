import {
  VideoItem,
  VideoLinkPayload,
  VideoMetadataUpdate,
  VideoUploadResult,
} from '../types/media';
import { FanartVillage } from '../types/fanart';
import { bulkMediaModeration, parseApiResponse } from './apiResponse';

/**
 * Videos service (#37): client mirror of the videos.php contract (revision 1
 * — links only, no file fields anywhere). The allowlist/normalization rules
 * in detectVideoSource mirror bootstrap's parse_video_link 1:1 so the modal
 * can pre-validate and show the playback mode before submit — the server
 * stays authoritative; this gate only spares the round trip.
 */

/** Shared Turkish error — the modal and the service throw the same copy. */
export const VIDEO_LINK_ERROR =
  'Geçerli bir video bağlantısı girin. YouTube, Vimeo veya Streamable bağlantısı ya da doğrudan .mp4/.webm/.ogg video adresi paylaşabilirsiniz.';

const DIRECT_VIDEO_EXTENSIONS = ['mp4', 'webm', 'ogg'];
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const STREAMABLE_PATH_PATTERN = /^\/(?:e\/)?([A-Za-z0-9_-]{4,16})$/;

export function extractYouTubeId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    let host = parsed.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    const path = parsed.pathname;

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      let ytId = '';
      if (path === '/watch') {
        ytId = parsed.searchParams.get('v') ?? '';
      } else {
        const m = path.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})$/);
        if (m) ytId = m[1];
      }
      return YOUTUBE_ID_PATTERN.test(ytId) ? ytId : null;
    }

    if (host === 'youtube-nocookie.com') {
      const m = path.match(/^\/embed\/([A-Za-z0-9_-]{11})$/);
      return m && YOUTUBE_ID_PATTERN.test(m[1]) ? m[1] : null;
    }

    if (host === 'youtu.be') {
      const m = path.match(/^\/([A-Za-z0-9_-]{11})$/);
      return m && YOUTUBE_ID_PATTERN.test(m[1]) ? m[1] : null;
    }

    return null;
  } catch {
    return null;
  }
}

export function getVideoThumbnailUrl(
  item: Pick<VideoItem, 'thumbnailUrl' | 'youtubeVideoId' | 'embedUrl' | 'linkUrl'>
): string | null {
  if (item.youtubeVideoId && YOUTUBE_ID_PATTERN.test(item.youtubeVideoId)) {
    return `https://i.ytimg.com/vi/${item.youtubeVideoId}/hqdefault.jpg`;
  }
  if (item.thumbnailUrl) {
    try {
      const parsed = new URL(item.thumbnailUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return item.thumbnailUrl;
      }
    } catch {
      // fall through to derived check
    }
  }
  const ytId =
    extractYouTubeId(item.embedUrl ?? '') ?? extractYouTubeId(item.linkUrl);
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  }
  return null;
}

export function isStreamableUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    let host = parsed.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    return host === 'streamable.com' && STREAMABLE_PATH_PATTERN.test(parsed.pathname);
  } catch {
    return false;
  }
}

export interface VideoSource {
  sourceType: 'embed' | 'direct';
  /** Normalized embed URL — platform embeds only; null for direct URLs. */
  embedUrl: string | null;
}

/**
 * Mirror of bootstrap's parse_video_link: direct .mp4/.webm/.ogg URLs pass
 * through as-is; YouTube (watch/youtu.be/shorts), Vimeo and Streamable
 * normalize to their privacy-friendly embed URLs; everything else is null.
 * String-shape only — the URL is never fetched (no SSRF surface).
 */
export function detectVideoSource(rawUrl: string): VideoSource | null {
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
  if (host === '') {
    return null;
  }
  const path = parsed.pathname;

  // Direct video URL: the extension must sit in the last path segment
  // (mirrors PHP's pathinfo semantics).
  const lastSlash = path.lastIndexOf('/');
  const lastDot = path.lastIndexOf('.');
  const ext = lastDot > lastSlash ? path.slice(lastDot + 1).toLowerCase() : '';
  if (DIRECT_VIDEO_EXTENSIONS.includes(ext)) {
    return { sourceType: 'direct', embedUrl: null };
  }

  // YouTube: watch?v=<id> and shorts/<id> → nocookie embed.
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    let youtubeId = '';
    if (path === '/watch') {
      youtubeId = parsed.searchParams.get('v') ?? '';
    } else {
      const shorts = path.match(/^\/shorts\/([A-Za-z0-9_-]{11})$/);
      if (shorts) {
        youtubeId = shorts[1];
      }
    }
    if (!YOUTUBE_ID_PATTERN.test(youtubeId)) {
      return null;
    }
    return {
      sourceType: 'embed',
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeId}`,
    };
  }

  // YouTube short link: youtu.be/<id>.
  if (host === 'youtu.be') {
    const short = path.match(/^\/([A-Za-z0-9_-]{11})$/);
    if (!short) {
      return null;
    }
    return {
      sourceType: 'embed',
      embedUrl: `https://www.youtube-nocookie.com/embed/${short[1]}`,
    };
  }

  // Vimeo: vimeo.com/<numeric-id>.
  if (host === 'vimeo.com') {
    const vimeo = path.match(/^\/(\d+)$/);
    if (!vimeo) {
      return null;
    }
    return {
      sourceType: 'embed',
      embedUrl: `https://player.vimeo.com/video/${vimeo[1]}`,
    };
  }

  // Streamable: streamable.com/<id>.
  if (host === 'streamable.com') {
    const streamable = path.match(/^\/([A-Za-z0-9_-]{4,16})$/);
    if (!streamable) {
      return null;
    }
    return {
      sourceType: 'embed',
      embedUrl: `https://streamable.com/e/${streamable[1]}`,
    };
  }

  return null;
}

/**
 * Gallery filter — mirror of filterFanartItems with the D8 field rename
 * (artist→uploader); same village + free-text semantics.
 */
export function filterVideoItems<
  T extends {
    village: FanartVillage;
    title: string;
    uploader: string;
    description?: string;
    submittedBy?: string;
    channelSlug?: string;
  }
>(items: T[], village: FanartVillage | 'all', query: string): T[] {
  const q = query.trim().toLowerCase();
  return items.filter(item => {
    if (village !== 'all' && item.village !== village) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.uploader.toLowerCase().includes(q) ||
      (item.submittedBy ?? '').toLowerCase().includes(q) ||
      (item.channelSlug ?? '').toLowerCase().includes(q) ||
      (item.description ?? '').toLowerCase().includes(q)
    );
  });
}

export async function listVideos(village: FanartVillage | 'all' = 'all'): Promise<VideoItem[]> {
  const query = village === 'all' ? '' : `?village=${encodeURIComponent(village)}`;
  const response = await fetch(`/api/videos.php${query}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: VideoItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function getPendingVideos(): Promise<VideoItem[]> {
  const response = await fetch('/api/videos.php?scope=pending', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: VideoItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function submitVideoLink(payload: VideoLinkPayload): Promise<VideoUploadResult> {
  // Pre-network gate mirrors the server allowlist (the server re-validates).
  if (detectVideoSource(payload.linkUrl) === null) {
    throw new Error(VIDEO_LINK_ERROR);
  }

  // Link-only submission: no file field anywhere (revision 1).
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
  if (payload.submittedBy?.trim()) {
    formData.append('submitted_by', payload.submittedBy.trim());
  }
  if (payload.website !== undefined) {
    formData.append('website', payload.website);
  }

  const response = await fetch('/api/videos.php', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return parseApiResponse<VideoUploadResult>(response);
}

export async function approveVideo(
  id: string,
  updates: VideoMetadataUpdate = {}
): Promise<VideoItem> {
  const response = await fetch('/api/videos.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'approve', ...updates }),
  });
  const data = await parseApiResponse<{ item: VideoItem }>(response);
  return data.item;
}

export async function updateVideo(
  id: string,
  updates: VideoMetadataUpdate
): Promise<VideoItem> {
  const response = await fetch('/api/videos.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'update', ...updates }),
  });
  const data = await parseApiResponse<{ item: VideoItem }>(response);
  return data.item;
}

export async function retryVideoMirror(id: string): Promise<VideoItem> {
  const response = await fetch('/api/videos.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'retry_mirror' }),
  });
  const data = await parseApiResponse<{ item: VideoItem }>(response);
  return data.item;
}

export async function deleteVideo(
  id: string,
  scope: 'approved' | 'pending' = 'approved'
): Promise<void> {
  const response = await fetch(
    `/api/videos.php?id=${encodeURIComponent(id)}&scope=${encodeURIComponent(scope)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  await parseApiResponse<{ deleted: string }>(response);
}

export const bulkModerateVideos = (
  action: 'bulk_approve' | 'bulk_reject',
  ids: string[]
) => bulkMediaModeration<VideoItem>('/api/videos.php', action, ids);
