import { Platform, StreamItem } from '../config/siteConfig';
import {
  normalizeStreamerList,
  parseStreamerChannelInput,
  StreamerVillage,
} from './streamerService';

export interface ChannelSuggestion {
  id: string;
  name: string;
  channel: string;
  platform: Platform;
  village: StreamerVillage;
  roleTag?: string;
  note?: string;
  createdAt: string;
}

export interface ChannelSuggestionInput {
  name: string;
  channel: string;
  platform: Platform;
  village: StreamerVillage;
  roleTag?: string;
  note?: string;
  website?: string; // honeypot
}

export interface ChannelSuggestionApproveInput {
  name?: string;
  channel?: string;
  platform?: Platform;
  village?: StreamerVillage;
  roleTag?: string;
  isDefaultActive?: boolean;
}

export interface ChannelSuggestionApproveResult {
  item: StreamItem;
  streams: StreamItem[];
  suggestionId: string;
}

async function parseJsonOrNull(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function requestSuggestions<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
  query?: string
): Promise<T> {
  const url = query ? `/api/suggestions.php?${query}` : '/api/suggestions.php';
  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await parseJsonOrNull(response);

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

export function validateChannelSuggestionInput(input: {
  name: string;
  channel: string;
  platform: Platform;
}): { error: string | null; channel: string; platform: Platform } {
  const name = input.name.trim();
  const parsed = parseStreamerChannelInput(input.channel, input.platform);

  if (!name) {
    return {
      error: 'Lütfen karakter veya yayıncı adını girin.',
      channel: parsed.channel,
      platform: parsed.platform,
    };
  }
  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(parsed.channel)) {
    return {
      error: 'Lütfen geçerli bir kanal adı veya Twitch/Kick bağlantısı girin.',
      channel: parsed.channel,
      platform: parsed.platform,
    };
  }

  return {
    error: null,
    channel: parsed.channel,
    platform: parsed.platform,
  };
}

export async function fetchChannelSuggestions(): Promise<ChannelSuggestion[]> {
  const data = await requestSuggestions<{ items: ChannelSuggestion[] }>('GET');
  return Array.isArray(data.items) ? data.items : [];
}

export async function submitChannelSuggestion(
  input: ChannelSuggestionInput
): Promise<ChannelSuggestion> {
  const validated = validateChannelSuggestionInput({
    name: input.name,
    channel: input.channel,
    platform: input.platform,
  });
  if (validated.error) {
    throw new Error(validated.error);
  }

  const data = await requestSuggestions<{ status: 'pending'; item: ChannelSuggestion }>('POST', {
    name: input.name.trim(),
    channel: validated.channel,
    platform: validated.platform,
    village: input.village,
    roleTag: input.roleTag?.trim() || undefined,
    note: input.note?.trim() || undefined,
    website: input.website ?? '',
  });
  return data.item;
}

export async function approveChannelSuggestion(
  id: string,
  edits: ChannelSuggestionApproveInput = {}
): Promise<ChannelSuggestionApproveResult> {
  const data = await requestSuggestions<{
    item: StreamItem;
    streams: unknown;
    suggestionId: string;
  }>('PATCH', { id, ...edits });

  return {
    item: data.item,
    streams: normalizeStreamerList(data.streams),
    suggestionId: data.suggestionId,
  };
}

export async function rejectChannelSuggestion(id: string): Promise<void> {
  await requestSuggestions<{ deleted: string }>('DELETE', { id }, `id=${encodeURIComponent(id)}`);
}
