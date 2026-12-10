import { FanartVillage } from './fanart';

/**
 * Video record (#36/#37, revision 1): metadata-only — link fields, no file,
 * chunk or poster fields. Videos live in their own store (videos-data); the
 * image domains keep the FanartItem shape in types/fanart.ts.
 */
export interface VideoItem {
  id: string;
  title: string;
  /** D8: artist→uploader for the video domain. */
  uploader: string;
  village: FanartVillage;
  description?: string;
  /** The submitted link — stored as-is for direct URLs, kept for embeds. */
  linkUrl: string;
  sourceType: 'embed' | 'direct';
  /** Server-normalized embed URL (platform embeds only). */
  embedUrl?: string;
  createdAt: string;
  approvedAt?: string;
  uploadedBy: 'admin' | 'visitor';
}

export interface VideoLinkPayload {
  linkUrl: string;
  title: string;
  uploader: string;
  village: FanartVillage;
  description?: string;
  website?: string; // honeypot
}

export interface VideoUploadResult {
  status: 'approved' | 'pending';
  item: VideoItem;
}

export interface VideoMetadataUpdate {
  title?: string;
  uploader?: string;
  village?: FanartVillage;
  description?: string;
}
