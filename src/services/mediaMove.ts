import { FanartItem } from '../types/fanart';
import { MedyaImageSource } from '../utils/medyaSourceMeta';

/**
 * Cross-store category move (#35, D2/D3): relocates an approved image
 * between the fanart and screenshots stores. The server (media-move.php)
 * owns the destination logic — it is always the opposite store — and
 * preserves id/createdAt/uploadedBy while rewriting the URL fields; the
 * client just sends {id, from} and trusts the response item. Admin-only:
 * a missing session surfaces as the server's error message (require_admin),
 * which the caller toasts.
 */
export async function moveMediaItem(id: string, from: MedyaImageSource): Promise<FanartItem> {
  const response = await fetch('/api/media-move.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ id, from }),
  });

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

  if (!payload || typeof payload !== 'object' || !('item' in payload)) {
    throw new Error('Sunucudan geçersiz yanıt alındı (PHP API çalışıyor mu?).');
  }

  return (payload as { item: FanartItem }).item;
}