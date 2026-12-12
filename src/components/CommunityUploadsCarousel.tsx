import React, { useMemo, useState } from 'react';
import { Film, Images, Pause, Play, Shuffle, Sparkles } from 'lucide-react';
import { AppRoute } from '../hooks/useAppRoute';
import { CardItem } from '../types/card';
import { FanartItem } from '../types/fanart';
import { KickClipItem, VideoItem } from '../types/media';
import { getVideoThumbnailUrl } from '../services/videoService';
import { OptimizedImage } from './OptimizedImage';

export interface CommunityUploadItem {
  id: string;
  route: AppRoute;
  routeLabel: string;
  title: string;
  creator: string;
  thumbnailUrl?: string | null;
  kind: 'image' | 'video';
}

export interface CommunityUploadSources {
  fanarts?: FanartItem[];
  screenshots?: FanartItem[];
  aiImages?: FanartItem[];
  videos?: VideoItem[];
  clips?: KickClipItem[];
  cards?: CardItem[];
}

export const MAX_CAROUSEL_UPLOADS = 24;
const MIN_LOOP_STRIP_ITEMS = 6;

/**
 * Fisher-Yates shuffle returning a new array without mutating the input.
 */
export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/**
 * Normalizes all approved community uploads (fanart, screenshots, videos,
 * Kick clips) across all categories, then returns a randomly shuffled list
 * capped for marquee rendering.
 */
export function buildCommunityUploadPool(
  sources: CommunityUploadSources,
  rng: () => number = Math.random
): CommunityUploadItem[] {
  const pool: CommunityUploadItem[] = [];

  for (const item of sources.fanarts ?? []) {
    pool.push({
      id: item.id,
      route: 'eserler',
      routeLabel: 'Eserler',
      title: item.title,
      creator: item.artist,
      thumbnailUrl: item.thumbUrl || item.url,
      kind: 'image',
    });
  }

  for (const item of sources.screenshots ?? []) {
    pool.push({
      id: item.id,
      route: 'ekran-goruntuleri',
      routeLabel: 'Ekran Görüntüsü',
      title: item.title,
      creator: item.artist,
      thumbnailUrl: item.thumbUrl || item.url,
      kind: 'image',
    });
  }

  for (const item of sources.aiImages ?? []) {
    pool.push({
      id: item.id,
      route: 'ai-gorseller',
      routeLabel: 'AI Görsel',
      title: item.title,
      creator: item.artist,
      thumbnailUrl: item.thumbUrl || item.url,
      kind: 'image',
    });
  }

  for (const item of sources.videos ?? []) {
    pool.push({
      id: item.id,
      route: 'videolar',
      routeLabel: 'Video',
      title: item.title,
      creator: item.uploader,
      thumbnailUrl: getVideoThumbnailUrl(item),
      kind: 'video',
    });
  }

  for (const item of sources.clips ?? []) {
    pool.push({
      id: item.id,
      route: 'klipler',
      routeLabel: 'Kick Klibi',
      title: item.title,
      creator: item.channelSlug ? `@${item.channelSlug}` : item.uploader,
      thumbnailUrl: item.thumbnailUrl ?? null,
      kind: 'video',
    });
  }

  for (const item of sources.cards ?? []) {
    pool.push({
      id: item.id,
      route: 'kartlar',
      routeLabel: 'Kartlar',
      title: item.title,
      creator: item.artist,
      thumbnailUrl: item.thumbUrl || item.url,
      kind: 'image',
    });
  }

  return shuffleArray(pool, rng).slice(0, MAX_CAROUSEL_UPLOADS);
}

/**
 * Repeats items when 2..minItems-1 exist so one marquee half is wide enough
 * for a seamless -50% infinite loop without empty trailing space.
 */
export function buildMarqueeStrip(
  items: readonly CommunityUploadItem[],
  minItems: number = MIN_LOOP_STRIP_ITEMS
): CommunityUploadItem[] {
  if (items.length <= 1 || items.length >= minItems) {
    return [...items];
  }
  const strip: CommunityUploadItem[] = [];
  while (strip.length < minItems) {
    strip.push(...items);
  }
  return strip;
}

interface CommunityUploadsCarouselProps {
  items: CommunityUploadItem[];
  variant: 'large' | 'small';
  onSelectItem: (route: AppRoute, id: string) => void;
}

const renderCard = (
  item: CommunityUploadItem,
  variant: 'large' | 'small',
  onSelectItem: (route: AppRoute, id: string) => void,
  isDuplicate: boolean
) => {
  const isLarge = variant === 'large';

  if (isLarge) {
    return (
      <button
        type="button"
        onClick={() => onSelectItem(item.route, item.id)}
        tabIndex={isDuplicate ? -1 : undefined}
        className="group w-64 sm:w-72 shrink-0 rounded-xl bg-surface/90 border border-line/60 hover:border-orange-500/50 overflow-hidden text-left flex flex-col transition-colors"
      >
        <div className="relative aspect-video w-full bg-page overflow-hidden">
          {item.thumbnailUrl ? (
            <OptimizedImage
              src={item.thumbnailUrl}
              alt={isDuplicate ? '' : item.title}
              width={320}
              height={180}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              fallbackNode={
                <div className="w-full h-full flex items-center justify-center bg-page">
                  {item.kind === 'video' ? (
                    <Film className="w-7 h-7 text-orange-400/70" />
                  ) : (
                    <Images className="w-7 h-7 text-orange-400/70" />
                  )}
                </div>
              }
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-page">
              {item.kind === 'video' ? (
                <Play className="w-7 h-7 text-orange-400/70" />
              ) : (
                <Images className="w-7 h-7 text-orange-400/70" />
              )}
            </div>
          )}

          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-semibold text-orange-300">
            {item.routeLabel}
          </span>

          {item.kind === 'video' && (
            <span
              aria-hidden="true"
              className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-black/75 backdrop-blur-sm border border-white/10 flex items-center justify-center text-orange-400 group-hover:bg-orange-600 group-hover:text-white transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </span>
          )}
        </div>

        <div className="p-3 flex flex-col gap-0.5 min-w-0">
          <div className="text-sm font-semibold text-slate-100 group-hover:text-orange-300 truncate transition-colors">
            {item.title}
          </div>
          <div className="text-xs text-slate-400 truncate">{item.creator}</div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelectItem(item.route, item.id)}
      tabIndex={isDuplicate ? -1 : undefined}
      className="group w-52 sm:w-56 shrink-0 flex items-center gap-2.5 p-2 rounded-xl bg-surface/80 border border-line/50 hover:border-orange-500/50 text-left transition-colors"
    >
      <div className="relative w-14 h-10 rounded-lg bg-page overflow-hidden shrink-0 flex items-center justify-center">
        {item.thumbnailUrl ? (
          <OptimizedImage
            src={item.thumbnailUrl}
            alt={isDuplicate ? '' : item.title}
            width={112}
            height={80}
            loading="lazy"
            className="w-full h-full object-cover"
            fallbackNode={
              item.kind === 'video' ? (
                <Play className="w-3.5 h-3.5 text-orange-400" />
              ) : (
                <Images className="w-3.5 h-3.5 text-orange-400" />
              )
            }
          />
        ) : (
          <Play className="w-3.5 h-3.5 text-orange-400" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-medium text-orange-400 truncate">{item.routeLabel}</div>
        <div className="text-xs font-semibold text-slate-100 group-hover:text-orange-300 truncate transition-colors">
          {item.title}
        </div>
        <div className="text-[11px] text-slate-400 truncate">{item.creator}</div>
      </div>
    </button>
  );
};

export const CommunityUploadsCarousel: React.FC<CommunityUploadsCarouselProps> = ({
  items,
  variant,
  onSelectItem,
}) => {
  const [isPaused, setIsPaused] = useState(false);

  const strip = useMemo(() => buildMarqueeStrip(items), [items]);
  const isScrolling = items.length > 1;
  const durationSec = Math.max(24, strip.length * (variant === 'large' ? 5.5 : 4.5));

  if (items.length === 0) {
    return null;
  }

  const isLarge = variant === 'large';

  return (
    <section
      aria-label="Topluluk paylaşımları"
      data-carousel-variant={variant}
      className={isLarge ? 'space-y-3' : 'pt-4 border-t border-line/40 space-y-2.5'}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span
            className={
              isLarge
                ? 'text-sm font-bold text-slate-100 truncate'
                : 'text-xs font-semibold text-slate-300 truncate'
            }
          >
            Topluluk Paylaşımları
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-raised/80 text-[10px] text-slate-400 font-mono tabular-nums shrink-0">
            <Shuffle className="w-2.5 h-2.5 text-orange-400" />
            {items.length}
          </span>
        </div>

        {isScrolling && (
          <button
            type="button"
            onClick={() => setIsPaused(prev => !prev)}
            aria-label={isPaused ? 'Akışı devam ettir' : 'Akışı duraklat'}
            title={isPaused ? 'Akışı devam ettir' : 'Akışı duraklat'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface/80 border border-line/50 hover:border-orange-500/50 text-[11px] font-medium text-slate-300 hover:text-white transition-colors shrink-0"
          >
            {isPaused ? (
              <>
                <Play className="w-3 h-3 text-orange-400 fill-current" />
                <span>Devam Et</span>
              </>
            ) : (
              <>
                <Pause className="w-3 h-3 text-orange-400" />
                <span>Duraklat</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="community-marquee-viewport relative overflow-hidden py-1">
        <div
          className="community-marquee-track flex w-max"
          data-scrolling={isScrolling ? 'true' : 'false'}
          data-paused={isPaused ? 'true' : 'false'}
          style={
            isScrolling
              ? ({ '--marquee-duration': `${durationSec}s` } as React.CSSProperties)
              : undefined
          }
        >
          <div className={`flex shrink-0 ${isLarge ? 'gap-3.5 pr-3.5' : 'gap-2.5 pr-2.5'}`}>
            {strip.map((item, idx) => (
              <React.Fragment key={`${item.route}-${item.id}-${idx}`}>
                {renderCard(item, variant, onSelectItem, false)}
              </React.Fragment>
            ))}
          </div>

          {isScrolling && (
            <div
              aria-hidden="true"
              className={`community-marquee-duplicate flex shrink-0 ${
                isLarge ? 'gap-3.5 pr-3.5' : 'gap-2.5 pr-2.5'
              }`}
            >
              {strip.map((item, idx) => (
                <React.Fragment key={`dup-${item.route}-${item.id}-${idx}`}>
                  {renderCard(item, variant, onSelectItem, true)}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* Soft edge fades match page background without clipping card focus rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-page to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-page to-transparent"
        />
      </div>
    </section>
  );
};
