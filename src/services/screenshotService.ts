import {
  FanartItem,
  FanartMetadataUpdate,
  FanartUploadPayload,
  FanartUploadResult,
  FanartVillage,
} from '../types/fanart';
import { filterFanartItems, validateFanartFile } from './fanartService';

/**
 * Screenshots service (#34, D4): the mirror of fanartService against
 * /api/screenshots.php. Screenshot items reuse the FanartItem shape — the
 * two domains share field semantics 1:1 (village, moderation flow, 8 MB
 * cap), only the endpoint, store and URL aliases differ.
 *
 * The pure helpers are NOT duplicated: the file-validation and filter rules
 * are identical across image domains by decision, so the fanartService
 * implementations are the single source, re-exported under screenshot names
 * (if the rules ever diverge, unwrap here — one place).
 */
export const validateScreenshotFile = validateFanartFile;
export const filterScreenshotItems = filterFanartItems;

async function parseApiResponse<T>(response: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-JSON response (e.g., 500 HTML page or PHP unavailable)
  }

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Sunucu hatası (${response.status})`;
    throw new Error(serverMessage);
  }

  if (payload === null) {
    throw new Error('Sunucudan geçersiz yanıt alındı (PHP API çalışıyor mu?).');
  }

  return payload as T;
}

export async function fetchScreenshotGallery(
  village: FanartVillage | 'all' = 'all'
): Promise<FanartItem[]> {
  const query = village === 'all' ? '' : `?village=${encodeURIComponent(village)}`;
  const response = await fetch(`/api/screenshots.php${query}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: FanartItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchPendingScreenshots(): Promise<FanartItem[]> {
  const response = await fetch('/api/screenshots.php?scope=pending', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: FanartItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function uploadScreenshot(payload: FanartUploadPayload): Promise<FanartUploadResult> {
  const fileError = validateScreenshotFile(payload.file);
  if (fileError) {
    throw new Error(fileError);
  }

  const formData = new FormData();
  formData.append('image', payload.file);
  formData.append('title', payload.title.trim());
  formData.append('artist', payload.artist.trim());
  formData.append('village', payload.village);
  if (payload.description?.trim()) {
    formData.append('description', payload.description.trim());
  }
  if (payload.website !== undefined) {
    formData.append('website', payload.website);
  }

  const response = await fetch('/api/screenshots.php', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return parseApiResponse<FanartUploadResult>(response);
}

export async function approveScreenshotSubmission(
  id: string,
  updates: FanartMetadataUpdate = {}
): Promise<FanartItem> {
  const response = await fetch('/api/screenshots.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'approve', ...updates }),
  });
  const data = await parseApiResponse<{ item: FanartItem }>(response);
  return data.item;
}

export async function updateScreenshot(
  id: string,
  updates: FanartMetadataUpdate
): Promise<FanartItem> {
  const response = await fetch('/api/screenshots.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'update', ...updates }),
  });
  const data = await parseApiResponse<{ item: FanartItem }>(response);
  return data.item;
}

export async function deleteScreenshot(
  id: string,
  scope: 'approved' | 'pending' = 'approved'
): Promise<void> {
  const response = await fetch(
    `/api/screenshots.php?id=${encodeURIComponent(id)}&scope=${encodeURIComponent(scope)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  await parseApiResponse<{ deleted: string }>(response);
}