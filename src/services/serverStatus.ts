/**
 * Game server status from the Artline ozet API (relayed by api/ozet.php —
 * the upstream sends no CORS headers). Only the `sunucular` section matters:
 * `acik` (open/closed) and `oyuncu` (player count) per village server; `max`
 * and the top-level fields are dropped. Any failure or malformed payload
 * resolves to `null` so surfaces hide instead of showing fake status.
 */

export const SERVER_IDS = ['konoha', 'suna'] as const;

export type ServerId = (typeof SERVER_IDS)[number];

export interface ServerStatus {
  acik: boolean;
  oyuncu: number;
}

export type ServerStatusMap = Partial<Record<ServerId, ServerStatus>>;

function parseServerEntry(raw: unknown): ServerStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.acik !== 'boolean' || typeof rec.oyuncu !== 'number' || !Number.isFinite(rec.oyuncu)) {
    return null;
  }
  return { acik: rec.acik, oyuncu: rec.oyuncu };
}

export async function fetchServerStatuses(): Promise<ServerStatusMap | null> {
  try {
    const response = await fetch('/api/ozet.php', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return null;
    }
    if (!payload || typeof payload !== 'object') return null;

    const sunucular = (payload as { sunucular?: unknown }).sunucular;
    if (!sunucular || typeof sunucular !== 'object') return null;

    const result: ServerStatusMap = {};
    for (const id of SERVER_IDS) {
      const entry = parseServerEntry((sunucular as Record<string, unknown>)[id]);
      if (entry) result[id] = entry;
    }

    return Object.keys(result).length > 0 ? result : null;
  } catch {
    return null;
  }
}