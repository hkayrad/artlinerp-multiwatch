/**
 * Shared response parser for the zero-dependency PHP API — extracted from
 * fanartService, where it lived as a private helper (#32 code review).
 * The screenshots/videos/media-move services had carried verbatim copies
 * of it; one parser, one place, matching the single-source convention the
 * screenshot service header documents for the pure helpers.
 *
 * Behavior contract (unchanged from the fanart original): a non-OK
 * response throws the server's `error` string when present, else the
 * Turkish status fallback; an unparseable body throws the invalid-response
 * message. Domain-specific response shapes (e.g., media-move's `item`)
 * validate on top of this parser at the call site.
 */
export async function parseApiResponse<T>(response: Response): Promise<T> {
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

export interface BulkModerationResult<T> {
  approved?: T[];
  deleted?: string[];
  failed?: { id: string; error: string }[];
}

export async function bulkMediaModeration<T>(
  endpoint: string,
  action: 'bulk_approve' | 'bulk_reject',
  ids: string[]
): Promise<BulkModerationResult<T>> {
  const response = await fetch(endpoint, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ action, ids }),
  });
  return parseApiResponse<BulkModerationResult<T>>(response);
}
