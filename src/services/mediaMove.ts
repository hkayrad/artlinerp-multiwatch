import { FanartItem } from '../types/fanart';
import { MedyaImageSource } from '../utils/medyaSourceMeta';
import { parseApiResponse } from './apiResponse';

/**
 * Cross-store category move (#35, D2/D3): relocates an approved image
 * between the fanart, screenshots and ai stores. The server (media-move.php)
 * preserves id/createdAt/uploadedBy while rewriting the URL fields; the
 * client sends {id, from, to} and trusts the response item. Admin-only:
 * a missing session surfaces as the server's error message (require_admin),
 * which the caller toasts.
 */
export async function moveMediaItem(
  id: string,
  from: MedyaImageSource,
  to: MedyaImageSource
): Promise<FanartItem> {
  const response = await fetch('/api/media-move.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, from, to }),
  });

  const payload = await parseApiResponse<{ item: FanartItem }>(response);

  // Domain-specific shape check on top of the shared parser: the move
  // response must carry the migrated item.
  if (!payload || typeof payload !== 'object' || !('item' in payload)) {
    throw new Error('Sunucudan geçersiz yanıt alındı (PHP API çalışıyor mu?).');
  }

  return payload.item;
}

/**
 * One-time migration helper: moves every AI-flagged item of `from` into the
 * AI Görseller store. Returns how many moved and how many failed.
 */
export async function moveAllAiItems(
  from: MedyaImageSource
): Promise<{ items: FanartItem[]; failed: number }> {
  const response = await fetch('/api/media-move.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ from, to: 'ai', onlyAi: true }),
  });
  const payload = await parseApiResponse<{ items: FanartItem[]; failed: number }>(response);
  return { items: Array.isArray(payload.items) ? payload.items : [], failed: payload.failed ?? 0 };
}
