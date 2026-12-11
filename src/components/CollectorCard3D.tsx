import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Shield, Wind } from 'lucide-react';
import type { FanartVillage } from '../types/fanart';
import { prefersReducedMotion } from '../utils/dialogFocus';
import { VILLAGE_META } from '../utils/villageMeta';
import { KonohaEmblem, SunaEmblem, VillageEmblem } from './VillageEmblems';

const MAX_TILT_DEG = 13;

interface CardBackTheme {
  radialGlow: string;
  ringStroke: string;
  crestWrapClass: string;
  emblemClass: string;
  badgeTextClass: string;
  pillClass: string;
  pillTextClass: string;
  stageGlowClass: string;
}

export const CARD_VILLAGE_THEMES: Record<FanartVillage, CardBackTheme> = {
  konoha: {
    radialGlow: 'rgba(16,185,129,0.22)',
    ringStroke: 'rgba(52,211,153,0.45)',
    crestWrapClass: 'border-konoha/45 bg-[#07100e] shadow-[0_0_50px_rgba(16,185,129,0.28)]',
    emblemClass: 'text-konoha-light',
    badgeTextClass: 'text-konoha-light',
    pillClass: 'border-konoha/35 bg-konoha/10',
    pillTextClass: 'text-konoha-light',
    stageGlowClass: 'bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.14),rgba(4,6,10,0.98)_72%)]',
  },
  suna: {
    radialGlow: 'rgba(245,158,11,0.22)',
    ringStroke: 'rgba(251,191,36,0.45)',
    crestWrapClass: 'border-amber-500/45 bg-[#120d06] shadow-[0_0_50px_rgba(245,158,11,0.28)]',
    emblemClass: 'text-amber-400',
    badgeTextClass: 'text-amber-300',
    pillClass: 'border-amber-500/35 bg-amber-500/10',
    pillTextClass: 'text-amber-300',
    stageGlowClass: 'bg-[radial-gradient(circle_at_50%_45%,rgba(245,158,11,0.14),rgba(4,6,10,0.98)_72%)]',
  },
  genel: {
    radialGlow: 'rgba(249,115,22,0.22)',
    ringStroke: 'rgba(251,146,60,0.45)',
    crestWrapClass: 'border-orange-500/45 bg-[#120b07] shadow-[0_0_50px_rgba(249,115,22,0.28)]',
    emblemClass: 'text-orange-400',
    badgeTextClass: 'text-orange-300',
    pillClass: 'border-orange-500/35 bg-orange-500/10',
    pillTextClass: 'text-orange-300',
    stageGlowClass: 'bg-[radial-gradient(circle_at_50%_45%,rgba(249,115,22,0.14),rgba(4,6,10,0.98)_72%)]',
  },
};

const CardVillageEmblem: React.FC<{ village: FanartVillage; className?: string }> = ({
  village,
  className,
}) => {
  if (village === 'konoha') return <KonohaEmblem className={className} />;
  if (village === 'suna') return <SunaEmblem className={className} />;
  return <VillageEmblem village="all" className={className} />;
};

export interface CollectorCard3DProps {
  frontSrc: string;
  frontThumbSrc?: string | null;
  frontAlt: string;
  backSrc?: string | null;
  backThumbSrc?: string | null;
  backAlt?: string;
  title: string;
  artist: string;
  village: FanartVillage;
  cardCode?: string;
  cardLevel?: string;
  cardSubtitle?: string;
  sealLabel?: string;
  katakanaAccent?: readonly string[];
  isFlipped: boolean;
  onToggleFlip: () => void;
  ariaLabel: string;
  widthClassName?: string;
}

/**
 * Interactive 3D-tilting, foil-glinting, flippable collector card shared by
 * EbediGeninModal and the /kartlar CardShowcaseModal. Renders either an
 * uploaded custom back image or an auto-generated village-themed reverse.
 */
export const CollectorCard3D: React.FC<CollectorCard3DProps> = ({
  frontSrc,
  frontThumbSrc,
  frontAlt,
  backSrc,
  backThumbSrc,
  backAlt,
  title,
  artist,
  village,
  cardCode,
  cardLevel,
  cardSubtitle,
  sealLabel = 'Artline Koleksiyon Mührü',
  katakanaAccent,
  isFlipped,
  onToggleFlip,
  ariaLabel,
  widthClassName = 'w-[min(76vw,270px)] sm:w-[min(70vw,330px)] md:w-[min(44dvh,380px)] lg:w-[min(46dvh,420px)] max-w-full',
}) => {
  const cardTiltRef = useRef<HTMLDivElement>(null);
  const frontImgRef = useRef<HTMLImageElement>(null);
  const [isTilting, setIsTilting] = useState(false);
  const [frontLoaded, setFrontLoaded] = useState(false);
  const [shouldLoadBack, setShouldLoadBack] = useState(isFlipped);
  const [backLoaded, setBackLoaded] = useState(false);
  const theme = CARD_VILLAGE_THEMES[village] ?? CARD_VILLAGE_THEMES.genel;
  const villageMeta = VILLAGE_META[village] ?? VILLAGE_META.genel;
  const resolvedCode = cardCode?.trim() || `${villageMeta.label.toUpperCase()} KARTI`;
  const resolvedLevel = cardLevel?.trim() || villageMeta.label.toUpperCase();
  const resolvedSubtitle =
    cardSubtitle?.trim() || villageMeta.fullName || villageMeta.label;
  const hasFrontThumb = Boolean(frontThumbSrc && frontThumbSrc !== frontSrc);
  const hasBackThumb = Boolean(backThumbSrc && backThumbSrc !== backSrc);

  const resetCardTilt = useCallback(() => {
    setIsTilting(false);
    const el = cardTiltRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--card-scale', '1');
    el.style.setProperty('--glare-opacity', '0');
  }, []);

  useEffect(() => {
    resetCardTilt();
    setFrontLoaded(false);
    setBackLoaded(false);
    setShouldLoadBack(isFlipped);
  }, [frontSrc, backSrc, resetCardTilt]);

  useEffect(() => {
    if (isFlipped) {
      setShouldLoadBack(true);
    }
  }, [isFlipped]);

  useEffect(() => {
    const img = frontImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setFrontLoaded(true);
    }
  }, [frontSrc]);

  const handleCardPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const el = cardTiltRef.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    const tiltX = ((0.5 - py) * 2 * MAX_TILT_DEG).toFixed(2);
    const tiltY = ((px - 0.5) * 2 * MAX_TILT_DEG).toFixed(2);

    setIsTilting(true);
    el.style.setProperty('--tilt-x', `${tiltX}deg`);
    el.style.setProperty('--tilt-y', `${tiltY}deg`);
    el.style.setProperty('--card-scale', '1.03');
    el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '0.42');
  }, []);

  return (
    <div className={widthClassName}>
      <button
        type="button"
        onClick={onToggleFlip}
        onMouseEnter={() => setShouldLoadBack(true)}
        onFocus={() => setShouldLoadBack(true)}
        onPointerMove={handleCardPointerMove}
        onPointerLeave={resetCardTilt}
        onBlur={resetCardTilt}
        aria-pressed={isFlipped}
        aria-label={ariaLabel}
        className="genin-card-scene group relative block w-full aspect-[2/3] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500 cursor-pointer select-none"
      >
        <div
          ref={cardTiltRef}
          data-tilting={isTilting ? 'true' : 'false'}
          className="genin-card-tilt rounded-2xl"
        >
          <div
            data-flipped={isFlipped ? 'true' : 'false'}
            className="genin-card-flipper rounded-2xl"
          >
            {/* Front face */}
            <div className="genin-card-face genin-card-face-front rounded-2xl overflow-hidden border border-white/15 bg-[#05070b] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)]">
              {hasFrontThumb && !frontLoaded && (
                <img
                  src={frontThumbSrc!}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <img
                ref={frontImgRef}
                src={frontSrc}
                alt={frontAlt}
                decoding="async"
                draggable={false}
                onLoad={() => setFrontLoaded(true)}
                className={`relative w-full h-full object-cover transition-opacity duration-200 ${
                  hasFrontThumb && !frontLoaded ? 'opacity-0' : 'opacity-100'
                }`}
              />
              <div
                aria-hidden="true"
                className="genin-card-foil pointer-events-none absolute inset-0 rounded-2xl"
              />
            </div>

            {/* Back face: custom uploaded image or generated interactive collector reverse */}
            {backSrc ? (
              <div className="genin-card-face genin-card-face-back rounded-2xl overflow-hidden border border-white/20 bg-[#05070b] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)]">
                {hasBackThumb && !backLoaded && (
                  <img
                    src={backThumbSrc!}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    draggable={false}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                {shouldLoadBack && (
                  <img
                    src={backSrc}
                    alt={backAlt || `${title} — arka yüz`}
                    decoding="async"
                    draggable={false}
                    onLoad={() => setBackLoaded(true)}
                    className={`relative w-full h-full object-cover transition-opacity duration-200 ${
                      hasBackThumb && !backLoaded ? 'opacity-0' : 'opacity-100'
                    }`}
                  />
                )}
                <div
                  aria-hidden="true"
                  className="genin-card-foil pointer-events-none absolute inset-0 rounded-2xl"
                />
              </div>
            ) : (
              <div className="genin-card-face genin-card-face-back rounded-2xl overflow-hidden border border-white/20 bg-[#05070b] p-5 sm:p-6 flex flex-col justify-between text-center shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)]">
                <div
                  aria-hidden="true"
                  style={{
                    background: `radial-gradient(circle at 50% 46%, ${theme.radialGlow}, rgba(5,7,11,0.96) 70%)`,
                  }}
                  className="pointer-events-none absolute inset-0"
                />
                <svg
                  viewBox="0 0 240 360"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
                >
                  <circle cx="120" cy="175" r="98" stroke="rgba(255,255,255,0.24)" strokeWidth="0.8" strokeDasharray="4 6" />
                  <circle cx="120" cy="175" r="72" stroke={theme.ringStroke} strokeWidth="0.9" />
                  <path d="M120 38v274M26 175h188" stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
                  <path d="M24 24l18 18M216 24l-18 18M24 336l18-18M216 336l-18-18" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                </svg>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/10"
                />

                {/* Top seal header */}
                <div className="relative z-10 w-full flex items-center justify-between text-xs font-mono border-b border-white/15 pb-3">
                  <span className="inline-flex items-center gap-1.5 text-slate-200 font-bold tracking-wider">
                    <CardVillageEmblem village={village} className={`w-3.5 h-3.5 ${theme.emblemClass}`} />
                    <span>{resolvedCode}</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded bg-white/5 border border-white/15 font-bold ${theme.badgeTextClass}`}>
                    {resolvedLevel}
                  </span>
                </div>

                {katakanaAccent && katakanaAccent.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 text-xs font-bold text-white/25 tracking-widest"
                  >
                    {katakanaAccent.map((char, idx) => (
                      <span key={`${char}-${idx}`}>{char}</span>
                    ))}
                  </span>
                )}

                {/* Center crest + identity */}
                <div className="relative z-10 flex flex-col items-center gap-4 my-auto px-3">
                  <div className={`relative w-24 h-24 rounded-full border flex items-center justify-center ${theme.crestWrapClass}`}>
                    <div
                      aria-hidden="true"
                      className="absolute inset-1.5 rounded-full border border-dashed border-white/20"
                    />
                    <CardVillageEmblem village={village} className={`w-11 h-11 ${theme.emblemClass}`} />
                  </div>

                  <div className="space-y-1.5 max-w-full">
                    <p className="font-mono text-xl sm:text-2xl font-extrabold tracking-[0.14em] text-white break-words">
                      {title.toUpperCase()}
                    </p>
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-300 break-words">
                      {resolvedSubtitle}
                    </p>
                  </div>

                  <div className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 max-w-full ${theme.pillClass}`}>
                    <span className={`font-mono text-xs sm:text-sm font-bold tracking-tight truncate ${theme.pillTextClass}`}>
                      {artist}
                    </span>
                  </div>
                </div>

                {/* Bottom trait medallions + seal */}
                <div className="relative z-10 w-full pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-6 h-6 rounded-full border border-white/20 bg-white/5 flex items-center justify-center text-slate-200">
                      <Shield className="w-3 h-3" />
                    </span>
                    <span className="w-6 h-6 rounded-full border border-white/20 bg-white/5 flex items-center justify-center text-slate-200">
                      <Flame className="w-3 h-3" />
                    </span>
                    <span className="w-6 h-6 rounded-full border border-white/20 bg-white/5 flex items-center justify-center text-slate-200">
                      <Wind className="w-3 h-3" />
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tracking-wider text-slate-300">
                    {sealLabel}
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="genin-card-foil pointer-events-none absolute inset-0 rounded-2xl"
                />
              </div>
            )}
          </div>
        </div>
      </button>
    </div>
  );
};
