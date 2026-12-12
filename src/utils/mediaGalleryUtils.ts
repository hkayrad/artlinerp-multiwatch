export type MediaSortMode = 'newest' | 'oldest' | 'random';

export const MEDIA_SORT_OPTIONS: { id: MediaSortMode; label: string }[] = [
  { id: 'newest', label: 'En Yeni' },
  { id: 'oldest', label: 'En Eski' },
  { id: 'random', label: 'Rastgele' },
];

function seededHash(str: string, seed: number): number {
  let h = seed ^ 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function sortMediaItems<
  T extends { id: string; createdAt: string; approvedAt?: string }
>(items: T[], mode: MediaSortMode, randomSeed = 1): T[] {
  if (items.length <= 1) return items;
  const copy = [...items];
  if (mode === 'random') {
    copy.sort((a, b) => seededHash(a.id, randomSeed) - seededHash(b.id, randomSeed));
    return copy;
  }
  copy.sort((a, b) => {
    const aDate = a.approvedAt || a.createdAt || '';
    const bDate = b.approvedAt || b.createdAt || '';
    return mode === 'oldest' ? aDate.localeCompare(bDate) : bDate.localeCompare(aDate);
  });
  return copy;
}

export function readMediaDeepLinkId(search: string): string | null {
  const id = new URLSearchParams(search).get('id')?.trim() ?? '';
  return id || null;
}

export function readSearchParam(search: string): string | null {
  const q = new URLSearchParams(search).get('q')?.trim() ?? '';
  return q || null;
}

export function buildSearchString(name: string): string {
  return `?q=${encodeURIComponent(name)}`;
}

export function buildMediaDeepLinkUrl(pathname: string, id: string, origin = ''): string {
  const cleanPath = pathname.split('?')[0] || '/';
  return `${origin}${cleanPath}?id=${encodeURIComponent(id)}`;
}

/**
 * Writes `?id=` (or clears it) while preserving `?q=` — the gallery search
 * seeded from the credits page must survive lightbox open/close.
 */
export function syncMediaDeepLink(id: string | null, pathname?: string): void {
  if (typeof window === 'undefined') return;
  const basePath = (pathname || window.location.pathname).split('?')[0] || '/';
  const params = new URLSearchParams();
  const q = readSearchParam(window.location.search);
  if (q) params.set('q', q);
  if (id) params.set('id', id);
  const url = `${basePath}${params.toString() ? `?${params}` : ''}`;
  if (window.location.pathname + window.location.search !== url) {
    window.history.replaceState(null, '', url);
  }
}

/**
 * Keeps `?q=` in sync with the gallery search box (written on input,
 * removed on clear) while preserving `?id=`. No-op when the param already
 * matches the state, so legacy URLs are never rewritten without a change.
 */
export function syncSearchParam(searchQuery: string, pathname?: string): void {
  if (typeof window === 'undefined') return;
  const current = searchQuery.trim();
  if (current === (readSearchParam(window.location.search) ?? '')) return;
  const basePath = (pathname || window.location.pathname).split('?')[0] || '/';
  const params = new URLSearchParams();
  if (current) params.set('q', current);
  const id = readMediaDeepLinkId(window.location.search);
  if (id) params.set('id', id);
  const url = `${basePath}${params.toString() ? `?${params}` : ''}`;
  if (window.location.pathname + window.location.search !== url) {
    window.history.replaceState(null, '', url);
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatClipDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function normalizeCreatorUrl(raw?: string): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
