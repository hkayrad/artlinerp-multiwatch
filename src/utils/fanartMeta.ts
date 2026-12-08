import { FanartVillage } from '../types/fanart';

// Village labels and badge/active classes live in utils/villageMeta (single source).

export const FANART_VILLAGES: FanartVillage[] = ['konoha', 'suna', 'genel'];

export function formatFanartDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
