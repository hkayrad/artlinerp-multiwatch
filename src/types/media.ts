import { FanartVillage } from './fanart';

export type VideoMirrorStatus = 'pending' | 'processing' | 'completed' | 'failed';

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
  /** The submitted link — stored as-is for direct URLs, updated to YouTube once mirrored. */
  linkUrl: string;
  sourceType: 'embed' | 'direct';
  /** Server-normalized embed URL (platform embeds only). */
  embedUrl?: string;
  /** Resolved thumbnail image URL (YouTube i.ytimg.com or oEmbed thumbnail). */
  thumbnailUrl?: string;
  createdAt: string;
  approvedAt?: string;
  uploadedBy: 'admin' | 'visitor';
  creatorUrl?: string;
  submittedBy?: string;
  featured?: boolean;
  /** Streamable -> YouTube mirror lifecycle fields (optional for non-Streamable records). */
  originalLinkUrl?: string;
  mirrorStatus?: VideoMirrorStatus;
  youtubeVideoId?: string;
  mirroredAt?: string;
  mirrorError?: string;
  mirrorPermanent?: boolean;
  /** Metadata sync lifecycle for mirrored YouTube videos after admin edits. */
  youtubeSyncStatus?: 'pending' | 'synced' | 'failed';
  youtubeSyncRequestedAt?: string;
  youtubeSyncedAt?: string;
  youtubeSyncError?: string;
  youtubeSyncPermanent?: boolean;
}

export interface VideoLinkPayload {
  linkUrl: string;
  title: string;
  uploader: string;
  village: FanartVillage;
  description?: string;
  creatorUrl?: string;
  submittedBy?: string;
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
  creatorUrl?: string;
  submittedBy?: string;
  featured?: boolean;
}

export interface KickClipItem {
  id: string;
  clipId: string;
  title: string;
  uploader: string;
  village: FanartVillage;
  description?: string;
  linkUrl: string;
  sourceType: 'direct';
  channelSlug?: string;
  streamUrl?: string;
  thumbnailUrl?: string;
  duration?: number;
  createdAt: string;
  approvedAt?: string;
  uploadedBy: 'admin' | 'visitor';
  creatorUrl?: string;
  featured?: boolean;
}

export interface KickClipLookup {
  clipId: string;
  linkUrl: string;
  channelSlug: string | null;
  title: string | null;
  channelName: string | null;
  creatorName: string | null;
  thumbnailUrl: string | null;
  streamUrl: string | null;
  duration: number | null;
}

export interface KickClipPayload {
  linkUrl: string;
  title: string;
  uploader: string;
  village: FanartVillage;
  description?: string;
  creatorUrl?: string;
  website?: string;
}

export interface KickClipUploadResult {
  status: 'approved' | 'pending';
  item: KickClipItem;
}
