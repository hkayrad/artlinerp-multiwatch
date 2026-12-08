import React from 'react';
import { Platform } from '../../config/siteConfig';
import { VILLAGE_META, VillageId } from '../../utils/villageMeta';

type BadgeVariant = 'village' | 'platform' | 'neutral';

interface BadgeProps {
  /** Color family per the color discipline (§4.3): village tint, platform solid, or neutral tag */
  variant: BadgeVariant;
  /** Village key for variant="village"; villages without their own tint fall back to the genel orange badge */
  village?: VillageId;
  /** Platform key for variant="platform" */
  platform?: Platform;
  /** Extra classes for size/positioning, e.g. "absolute top-2 left-2 text-[11px]" */
  className?: string;
  children: React.ReactNode;
}

/**
 * Small chip primitive for village, platform and count/tag labels.
 *
 * Color discipline (§4.3): village emerald/amber tints are consumed from
 * VILLAGE_META — never re-declared here — and platform brand colors live
 * only on platform chips. Orange stays the single primary accent (the genel
 * village badge is its tinted outlier). Geometry is a compact default;
 * surfaces tune size/position via `className`.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant,
  village,
  platform,
  className = '',
  children,
}) => {
  let variantClass: string;
  if (variant === 'village') {
    // 'diger'/'all' are filter pseudo-villages without a badge tint of their
    // own; they (and a missing key) fall back to the genel orange badge,
    // matching the FanartPage `?? VILLAGE_META.genel` convention.
    const meta = VILLAGE_META[village ?? 'genel'];
    variantClass = `border font-semibold ${meta.badgeClass ?? VILLAGE_META.genel.badgeClass!}`;
  } else if (variant === 'platform') {
    const platformClass = platform === 'kick' ? 'bg-kick text-black' : 'bg-twitch text-white';
    variantClass = `font-extrabold uppercase ${platformClass}`;
  } else {
    variantClass = 'bg-raised text-slate-400 border border-line font-medium';
  }

  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]',
        variantClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  );
};
