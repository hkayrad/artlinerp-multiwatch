import React from 'react';
import { VideoItem } from '../types/media';

export const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/channel/UCFzYuOy9GdjC1naH3U6kKdg';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function isYouTubeVideo(item: VideoItem): boolean {
  if (item.youtubeVideoId) return true;
  for (const candidate of [item.linkUrl, item.embedUrl]) {
    if (!candidate) continue;
    try {
      const host = new URL(candidate).hostname.toLowerCase();
      if (YOUTUBE_HOSTS.has(host)) return true;
    } catch {
      // ignore invalid URLs
    }
  }
  return false;
}

export function getYouTubeWatchUrl(item: VideoItem): string {
  if (item.youtubeVideoId) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(item.youtubeVideoId)}`;
  }
  try {
    const parsed = new URL(item.linkUrl);
    if (YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
      return item.linkUrl;
    }
  } catch {
    // fallback below
  }
  return YOUTUBE_CHANNEL_URL;
}

/**
 * Unmodified official YouTube play icon (#FF0000 rounded-rect, #FFFFFF triangle)
 * per YouTube API Services Branding Guidelines. Always render inside a link
 * back to YouTube on a solid high-contrast background.
 */
export const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 17"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M23.498 2.686a3.016 3.016 0 0 0-2.122-2.136C19.505.045 12 .045 12 .045s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 2.686C0 4.57 0 8.5 0 8.5s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 12.43 24 8.5 24 8.5s0-3.93-.502-5.814z"
      fill="#FF0000"
    />
    <path
      d="M9.545 12.068V4.932L15.818 8.5l-6.273 3.568z"
      fill="#FFFFFF"
    />
  </svg>
);

interface YouTubeBadgeProps {
  href?: string;
  label?: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Official YouTube branding link: solid dark surface (#0f0f0f), generous clear
 * space, unmodified full-color YouTube icon, and white wordmark linking back
 * to YouTube.
 */
export const YouTubeBadge: React.FC<YouTubeBadgeProps> = ({
  href = 'https://www.youtube.com',
  label = 'YouTube',
  title = 'YouTube üzerinde aç',
  compact = false,
  className = '',
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    title={title}
    className={`inline-flex items-center gap-1.5 rounded-md bg-[#0f0f0f] hover:bg-[#1f1f1f] border border-line text-white font-semibold tracking-tight transition-colors ${
      compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
    } ${className}`}
  >
    <YouTubeIcon className={compact ? 'w-4 h-3 shrink-0' : 'w-[18px] h-[13px] shrink-0'} />
    <span>{label}</span>
  </a>
);
