import {
  FanartItem,
  FanartMetadataUpdate,
  FanartUploadPayload,
  FanartUploadResult,
  FanartVillage,
} from '../types/fanart';
import { filterFanartItems, validateFanartFile } from './fanartService';
import { bulkMediaModeration, parseApiResponse } from './apiResponse';

/**
 * AI Görseller service: the mirror of screenshotService against
 * /api/ai-images.php. AI image items reuse the FanartItem shape — the
 * two domains share field semantics 1:1 (village, moderation flow, 8 MB
 * cap), only the endpoint, store and URL aliases differ.
 *
 * The pure helpers are NOT duplicated: the file-validation and filter rules
 * are identical across image domains by decision, so the fanartService
 * implementations are the single source, re-exported under AI image names
 * (if the rules ever diverge, unwrap here — one place). The response parser
 * likewise comes from the shared apiResponse module.
 */
export const validateAiImageFile = validateFanartFile;
export const filterAiImageItems = filterFanartItems;

export async function fetchAiImageGallery(
  village: FanartVillage | 'all' = 'all'
): Promise<FanartItem[]> {
  const query = village === 'all' ? '' : `?village=${encodeURIComponent(village)}`;
  const response = await fetch(`/api/ai-images.php${query}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: FanartItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchPendingAiImages(): Promise<FanartItem[]> {
  const response = await fetch('/api/ai-images.php?scope=pending', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: FanartItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function uploadAiImage(payload: FanartUploadPayload): Promise<FanartUploadResult> {
  const fileError = validateAiImageFile(payload.file);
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
  if (payload.creatorUrl?.trim()) {
    formData.append('creator_url', payload.creatorUrl.trim());
  }
  if (payload.website !== undefined) {
    formData.append('website', payload.website);
  }

  const response = await fetch('/api/ai-images.php', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return parseApiResponse<FanartUploadResult>(response);
}

export async function approveAiImageSubmission(
  id: string,
  updates: FanartMetadataUpdate = {}
): Promise<FanartItem> {
  const response = await fetch('/api/ai-images.php', {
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

export async function updateAiImage(
  id: string,
  updates: FanartMetadataUpdate
): Promise<FanartItem> {
  const response = await fetch('/api/ai-images.php', {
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

export async function deleteAiImage(
  id: string,
  scope: 'approved' | 'pending' = 'approved'
): Promise<void> {
  const response = await fetch(
    `/api/ai-images.php?id=${encodeURIComponent(id)}&scope=${encodeURIComponent(scope)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  await parseApiResponse<{ deleted: string }>(response);
}

export const bulkModerateAiImages = (
  action: 'bulk_approve' | 'bulk_reject',
  ids: string[]
) => bulkMediaModeration<FanartItem>('/api/ai-images.php', action, ids);