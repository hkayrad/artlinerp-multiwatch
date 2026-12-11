export type FanartVillage = 'konoha' | 'suna' | 'genel';

export interface FanartItem {
  id: string;
  filename: string;
  url: string;
  thumbUrl?: string | null;
  title: string;
  artist: string;
  village: FanartVillage;
  description?: string;
  width?: number | null;
  height?: number | null;
  createdAt: string;
  approvedAt?: string;
  uploadedBy: 'admin' | 'visitor';
  creatorUrl?: string;
  isAi?: boolean;
  aiDetected?: boolean;
  aiSource?: string;
}

export interface AdminSession {
  authenticated: boolean;
  username?: string | null;
  configured: boolean;
}

export interface FanartUploadPayload {
  file: File;
  title: string;
  artist: string;
  village: FanartVillage;
  description?: string;
  creatorUrl?: string;
  isAi?: boolean;
  website?: string; // honeypot
}

export interface FanartUploadResult {
  status: 'approved' | 'pending';
  item: FanartItem;
}

export interface FanartMetadataUpdate {
  title?: string;
  artist?: string;
  village?: FanartVillage;
  description?: string;
  creatorUrl?: string;
  isAi?: boolean;
}
