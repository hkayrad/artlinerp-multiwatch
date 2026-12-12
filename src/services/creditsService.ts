import { parseApiResponse } from './apiResponse';

export interface CreditEntry {
  name: string;
  total: number;
  /** Approved upload count per media route (eserler, videolar, …). */
  counts: Record<string, number>;
}

export async function fetchCredits(): Promise<CreditEntry[]> {
  const res = await fetch('/api/credits.php', { headers: { Accept: 'application/json' } });
  const data = await parseApiResponse<{ credits: CreditEntry[] }>(res);
  return Array.isArray(data.credits) ? data.credits : [];
}
