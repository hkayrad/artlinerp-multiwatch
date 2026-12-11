import React, { useEffect, useState } from 'react';
import { ExternalLink, Link2, Check, Trash2, Star, Clock } from 'lucide-react';
import { KickClipItem, VideoItem } from '../types/media';
import { formatFanartDate } from '../utils/fanartMeta';
import {
  buildMediaDeepLinkUrl,
  copyTextToClipboard,
  formatClipDuration,
  normalizeCreatorUrl,
} from '../utils/mediaGalleryUtils';
import { resolveLightboxNavAction } from './FanartLightbox';
import { getYouTubeWatchUrl, isYouTubeVideo, YouTubeBadge } from './YouTubeBadge';
import { HlsVideoPlayer } from './HlsVideoPlayer';
import { LightboxFilmstripItem, MediaLightboxShell } from './MediaLightboxShell';
import { isEditableEventTarget } from '../utils/dialogFocus';

export type PlayableMediaItem = VideoItem | KickClipItem;

interface VideoLightboxProps {
  item: PlayableMediaItem | null;
  hasPrev: boolean;
  hasNext: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDelete?: (item: PlayableMediaItem) => void;
  currentIndex?: number;
  totalCount?: number;
  filmstripItems?: LightboxFilmstripItem[];
  onSelectId?: (id: string) => void;
  onFilterCreator?: (creator: string) => void;
  sharePathname?: string;
}

/**
 * Video lightbox (#37, D6): platform embeds play through an iframe with the
 * server-normalized embedUrl; direct URLs play through the HTML5 <video>
 * element. No move controls here — D3 excludes videos from move controls and
 * the admin panel (#38) owns pending moderation.
 *
 * The keyboard contract is the same pure seam FanartLightbox pins
 * (resolveLightboxNavAction — Esc closes, arrows walk, no wrap), so both
 * lightboxes stay consistent without duplicating the mapping.
 */
export const VideoLightbox: React.FC<VideoLightboxProps> = ({
  item,
  hasPrev,
  hasNext,
  isAdmin = false,
  onClose,
  onPrev,
  onNext,
  onDelete,
  currentIndex,
  totalCount,
  filmstripItems,
  onSelectId,
  onFilterCreator,
  sharePathname,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setCopiedLink(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableEventTarget(e.target)) return;
      const action = resolveLightboxNavAction(e.key, hasPrev, hasNext);
      if (action === 'close') onClose();
      else if (action === 'prev') onPrev();
      else if (action === 'next') onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, hasPrev, hasNext, onClose, onPrev, onNext]);

  if (!item) return null;

  const showYouTubeBrand =
    'embedUrl' in item || 'youtubeVideoId' in item ? isYouTubeVideo(item as VideoItem) : false;
  const playbackSrc = 'streamUrl' in item && item.streamUrl ? item.streamUrl : item.linkUrl;
  const channelSlug = 'channelSlug' in item ? item.channelSlug : undefined;
  const durationText = 'duration' in item ? formatClipDuration(item.duration) : null;
  const safeCreatorUrl = normalizeCreatorUrl(item.creatorUrl);
  const submittedBy = 'submittedBy' in item ? item.submittedBy : undefined;
  const isClip = 'clipId' in item;

  const handleCopyDeepLink = () => {
    if (typeof window === 'undefined') return;
    const link = buildMediaDeepLinkUrl(
      sharePathname || window.location.pathname,
      item.id,
      window.location.origin
    );
    copyTextToClipboard(link).then((ok) => {
      if (!ok) return;
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const hasBadges = Boolean(item.featured || channelSlug || durationText);
  const statusBadges = hasBadges ? (
    <>
      {item.featured && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-300 border border-orange-500/40 text-[11px] font-semibold">
          <Star className="w-3 h-3 fill-current" />
          <span>Öne Çıkan</span>
        </span>
      )}
      {channelSlug && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-page border border-line font-mono text-[11px] text-slate-200">
          @{channelSlug}
        </span>
      )}
      {durationText && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-page border border-line font-mono text-[11px] text-slate-300">
          <Clock className="w-3 h-3 text-slate-400" />
          <span>{durationText}</span>
        </span>
      )}
    </>
  ) : null;

  const actions = (
    <>
      <button
        type="button"
        onClick={handleCopyDeepLink}
        title="Bağlantıyı kopyala"
        aria-label="Bağlantıyı kopyala"
        className="h-9 px-3 rounded-lg bg-page hover:bg-raised border border-line text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
      >
        {copiedLink ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-emerald-400">Kopyalandı</span>
          </>
        ) : (
          <>
            <Link2 className="w-3.5 h-3.5 text-slate-400" />
            <span>Bağlantıyı kopyala</span>
          </>
        )}
      </button>

      {showYouTubeBrand && (
        <YouTubeBadge
          href={getYouTubeWatchUrl(item)}
          label="YouTube"
          title="YouTube'da izle"
          className="h-9 px-3"
        />
      )}

      <a
        href={item.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Kaynakta aç"
        className="h-9 px-3 rounded-lg bg-page hover:bg-raised border border-line text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        <span>Kaynak</span>
      </a>
    </>
  );

  const adminActions =
    isAdmin && onDelete ? (
      <button
        type="button"
        onClick={() => onDelete(item)}
        title="İçeriği sil"
        className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Sil</span>
      </button>
    ) : undefined;

  return (
    <MediaLightboxShell
      itemId={item.id}
      title={item.title}
      village={item.village}
      hasPrev={hasPrev}
      hasNext={hasNext}
      prevLabel="Önceki video"
      nextLabel="Sonraki video"
      onClose={onClose}
      onPrev={onPrev}
      onNext={onNext}
      currentIndex={currentIndex}
      totalCount={totalCount}
      filmstripItems={filmstripItems}
      onSelectId={onSelectId}
      statusBadges={statusBadges}
      creatorLabel={isClip ? 'Klipçi' : 'İçerik sahibi'}
      creatorName={item.uploader}
      submittedBy={submittedBy}
      creatorUrl={safeCreatorUrl}
      onFilterCreator={onFilterCreator}
      description={item.description}
      dateText={formatFanartDate(item.approvedAt || item.createdAt)}
      actions={actions}
      adminActions={adminActions}
    >
      {item.sourceType === 'embed' ? (
        <div
          className="relative w-full aspect-video shadow-2xl"
          style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
        >
          <iframe
            key={item.id}
            src={item.embedUrl}
            title={item.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 w-full h-full rounded-xl border border-line/80 bg-black"
          />
        </div>
      ) : (
        <HlsVideoPlayer
          key={item.id}
          src={playbackSrc}
          fallbackUrl={item.linkUrl}
          title={item.title}
          poster={item.thumbnailUrl}
        />
      )}
    </MediaLightboxShell>
  );
};
