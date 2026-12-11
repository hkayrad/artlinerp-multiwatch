import type { FanartVillage } from './fanart';

export interface CardItem {
  id: string;
  filename: string;
  url: string;
  thumbUrl?: string | null;
  backFilename?: string | null;
  backUrl?: string | null;
  backThumbUrl?: string | null;
  title: string;
  artist: string;
  village: FanartVillage;
  description?: string;
  cardCode?: string;
  cardLevel?: string;
  cardSubtitle?: string;
  width?: number | null;
  height?: number | null;
  createdAt: string;
  approvedAt?: string;
  uploadedBy: 'admin' | 'visitor';
  creatorUrl?: string;
}

export interface CardUploadPayload {
  file: File;
  backFile?: File | null;
  title: string;
  artist: string;
  village: FanartVillage;
  description?: string;
  cardCode?: string;
  cardLevel?: string;
  cardSubtitle?: string;
  creatorUrl?: string;
  website?: string; // honeypot
}

export interface CardUploadResult {
  status: 'approved' | 'pending';
  item: CardItem;
}

export interface CardMetadataUpdate {
  title?: string;
  artist?: string;
  village?: FanartVillage;
  description?: string;
  cardCode?: string;
  cardLevel?: string;
  cardSubtitle?: string;
  creatorUrl?: string;
}
