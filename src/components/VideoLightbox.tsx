import React, { useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { KickClipItem, VideoItem } from '../types/media';
import { formatFanartDate } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Badge } from './ui/Badge';
import { resolveLightboxNavAction } from './FanartLightbox';
import { getYouTubeWatchUrl, isYouTubeVideo, YouTubeBadge } from './YouTubeBadge';
import { HlsVideoPlayer } from './HlsVideoPlayer';

export type PlayableMediaItem = VideoItem | KickClipItem;

interface VideoLightboxProps {
  item: PlayableMediaItem | null;
  hasPrev: boolean;
  hasNext: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

/**
 * Video lightbox (#37, D6): platform embeds play through an iframe with the
 * server-normalized embedUrl; direct URLs play through the HTML5 <video>
 * element. No admin chrome here — D3 excludes videos from move controls and
 * the admin panel (#38) owns pending moderation, so the lightbox stays
 * visitor-shaped.
 *
 * The keyboard contract is the same pure seam FanartLightbox pins
 * (resolveLightboxNavAction — Esc closes, arrows walk, no wrap), so both
 * lightboxes stay consistent without duplicating the mapping.
 */
export const VideoLightbox: React.FC<VideoLightboxProps> = ({
  item,
  hasPrev,
  hasNext,
  onClose,
  onPrev,
  onNext,
}) => {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const action = resolveLightboxNavAction(e.key, hasPrev, hasNext);
      if (action === 'close') onClose();
      else if (action === 'prev') onPrev();
      else if (action === 'next') onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item) return null;

  const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
  const showYouTubeBrand = 'embedUrl' in item || 'youtubeVideoId' in item ? isYouTubeVideo(item as VideoItem) : false;
  const playbackSrc = 'streamUrl' in item && item.streamUrl ? item.streamUrl : item.linkUrl;
  const channelSlug = 'channelSlug' in item ? item.channelSlug : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-line/80 bg-page/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <Badge variant="village" village={item.village} className="shrink-0">
            <VillageEmblem village={item.village === 'genel' ? 'all' : item.village} className="w-3 h-3" />
            {villageMeta.label}
          </Badge>
          <h2 className="text-sm sm:text-base font-bold text-slate-100 truncate">
            {item.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {channelSlug && (
            <span className="h-8 px-2.5 rounded-lg bg-surface border border-line font-mono text-xs text-slate-200 inline-flex items-center">
              @{channelSlug}
            </span>
          )}
          {showYouTubeBrand && (
            <YouTubeBadge
              href={getYouTubeWatchUrl(item)}
              label="YouTube"
              title="YouTube'da izle"
              compact
            />
          )}
          <a
            href={item.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Kaynakta aç"
            className="h-8 px-2.5 rounded-lg bg-surface hover:bg-raised border border-line text-xs text-slate-200 inline-flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Kaynak</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="h-8 w-8 rounded-lg bg-surface hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Playback Stage */}
      <div
        className="flex-1 min-h-0 relative flex items-center justify-center p-4 sm:p-8"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {hasPrev && (
          <button
            type="button"
            onClick={onPrev}
            aria-label="Önceki video"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div className="relative w-full h-full flex items-center justify-center">
          {item.sourceType === 'embed' ? (
            <div className="relative w-full max-w-5xl aspect-video">
              <iframe
                src={item.embedUrl}
                title={item.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 w-full h-full rounded-xl border border-line/80 bg-black"
              />
            </div>
          ) : (
            <HlsVideoPlayer
              src={playbackSrc}
              fallbackUrl={item.linkUrl}
              title={item.title}
              poster={item.thumbnailUrl}
            />
          )}
        </div>

        {hasNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Sonraki video"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-surface/90 hover:bg-raised border border-line text-slate-100 flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-4 py-3 border-t border-line/80 bg-page/80">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5 min-w-0">
            <div className="text-slate-400">
              Yükleyici: <span className="text-slate-200 font-semibold">{item.uploader}</span>
            </div>
            {item.description && (
              <p className="text-slate-400 text-xs leading-relaxed">{item.description}</p>
            )}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {formatFanartDate(item.approvedAt || item.createdAt)}
          </div>
        </div>
      </div>
    </div>
  );
};
