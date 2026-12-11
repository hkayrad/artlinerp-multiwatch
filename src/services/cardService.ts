import {
  CardItem,
  CardMetadataUpdate,
  CardUploadPayload,
  CardUploadResult,
} from '../types/card';
import { FanartVillage } from '../types/fanart';
import type { AiFilterMode } from '../utils/aiMetadataDetector';
import { validateFanartFile } from './fanartService';
import { bulkMediaModeration, parseApiResponse } from './apiResponse';

export function filterCardItems(
  items: CardItem[],
  village: FanartVillage | 'all',
  query: string,
  aiFilter: AiFilterMode = 'all'
): CardItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (village !== 'all' && item.village !== village) {
      return false;
    }
    if (aiFilter === 'ai' && !item.isAi) {
      return false;
    }
    if (aiFilter === 'human' && item.isAi) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.artist.toLowerCase().includes(q) ||
      (item.description ?? '').toLowerCase().includes(q) ||
      (item.cardCode ?? '').toLowerCase().includes(q) ||
      (item.cardLevel ?? '').toLowerCase().includes(q) ||
      (item.cardSubtitle ?? '').toLowerCase().includes(q)
    );
  });
}

export async function fetchCardGallery(village: FanartVillage | 'all' = 'all'): Promise<CardItem[]> {
  const query = village === 'all' ? '' : `?village=${encodeURIComponent(village)}`;
  const response = await fetch(`/api/cards.php${query}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: CardItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchPendingCards(): Promise<CardItem[]> {
  const response = await fetch('/api/cards.php?scope=pending', {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  const data = await parseApiResponse<{ items: CardItem[] }>(response);
  return Array.isArray(data.items) ? data.items : [];
}

export async function uploadCard(payload: CardUploadPayload): Promise<CardUploadResult> {
  const frontError = validateFanartFile(payload.file);
  if (frontError) {
    throw new Error(frontError);
  }
  if (payload.backFile) {
    const backError = validateFanartFile(payload.backFile);
    if (backError) {
      throw new Error(`Arka yüz görseli: ${backError}`);
    }
  }

  const formData = new FormData();
  formData.append('image', payload.file);
  if (payload.backFile) {
    formData.append('back_image', payload.backFile);
  }
  formData.append('title', payload.title.trim());
  formData.append('artist', payload.artist.trim());
  formData.append('village', payload.village);
  if (payload.description?.trim()) {
    formData.append('description', payload.description.trim());
  }
  if (payload.cardCode?.trim()) {
    formData.append('card_code', payload.cardCode.trim());
  }
  if (payload.cardLevel?.trim()) {
    formData.append('card_level', payload.cardLevel.trim());
  }
  if (payload.cardSubtitle?.trim()) {
    formData.append('card_subtitle', payload.cardSubtitle.trim());
  }
  if (payload.creatorUrl?.trim()) {
    formData.append('creator_url', payload.creatorUrl.trim());
  }
  if (payload.isAi) {
    formData.append('is_ai', '1');
  }
  if (payload.website !== undefined) {
    formData.append('website', payload.website);
  }

  const response = await fetch('/api/cards.php', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return parseApiResponse<CardUploadResult>(response);
}

export async function approveCardSubmission(
  id: string,
  updates: CardMetadataUpdate = {}
): Promise<CardItem> {
  const response = await fetch('/api/cards.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'approve', ...updates }),
  });
  const data = await parseApiResponse<{ item: CardItem }>(response);
  return data.item;
}

export async function updateCard(
  id: string,
  updates: CardMetadataUpdate
): Promise<CardItem> {
  const response = await fetch('/api/cards.php', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, action: 'update', ...updates }),
  });
  const data = await parseApiResponse<{ item: CardItem }>(response);
  return data.item;
}

export async function deleteCard(
  id: string,
  scope: 'approved' | 'pending' = 'approved'
): Promise<void> {
  const response = await fetch(
    `/api/cards.php?id=${encodeURIComponent(id)}&scope=${encodeURIComponent(scope)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }
  );
  await parseApiResponse<{ deleted: string }>(response);
}

export const bulkModerateCards = (
  action: 'bulk_approve' | 'bulk_reject',
  ids: string[]
) => bulkMediaModeration<CardItem>('/api/cards.php', action, ids);
