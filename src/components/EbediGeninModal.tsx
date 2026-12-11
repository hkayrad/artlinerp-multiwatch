import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, RotateCw, Shield, Wind, X } from 'lucide-react';
import type { AppRoute } from '../hooks/useAppRoute';
import { prefersReducedMotion, useDialogFocusManagement } from '../utils/dialogFocus';
import { Button } from './ui/Button';
import { KonohaEmblem } from './VillageEmblems';

export const EBEDI_GENIN_STORAGE_KEY = 'artline_ebedi_genin_popup';
export const EBEDI_GENIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface EbediGeninPrefs {
  dismissedAt?: number;
  neverShowAgain?: boolean;
}

const QUOTE_LINES = [
  {
    text: "Konoha'nın milyonlarca genini varsa ben de onlardan biriyim.",
    toneClass: 'text-slate-300/90',
  },
  {
    text: "Konoha'nın on genini varsa ben de onlardan biriyim.",
    toneClass: 'text-slate-200',
  },
  {
    text: "Konoha'nın sadece bir genini varsa o benim.",
    toneClass: 'text-slate-100',
  },
  {
    text: "Konoha'nın genini yoksa, bu; artık dünyada olmadığım anlamına gelir.",
    toneClass: 'pt-1 text-white drop-shadow-[0_0_18px_rgba(255,255,255,0.18)]',
  },
] as const;

const MAX_TILT_DEG = 13;

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem'>;

function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readEbediGeninPrefs(storage: StorageReader | null = getBrowserStorage()): EbediGeninPrefs {
  if (!storage) return {};
  try {
    const raw = storage.getItem(EBEDI_GENIN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const record = parsed as Record<string, unknown>;
    const prefs: EbediGeninPrefs = {};
    if (typeof record.dismissedAt === 'number' && Number.isFinite(record.dismissedAt) && record.dismissedAt > 0) {
      prefs.dismissedAt = record.dismissedAt;
    }
    if (record.neverShowAgain === true) {
      prefs.neverShowAgain = true;
    }
    return prefs;
  } catch {
    return {};
  }
}

export function writeEbediGeninPrefs(
  prefs: EbediGeninPrefs,
  storage: StorageWriter | null = getBrowserStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(EBEDI_GENIN_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy-mode errors so dismissal never blocks UI.
  }
}

export function shouldAutoOpenEbediGenin(
  route: AppRoute,
  prefs: EbediGeninPrefs,
  now = Date.now()
): boolean {
  if (route === 'admin') return false;
  if (prefs.neverShowAgain) return false;
  if (typeof prefs.dismissedAt === 'number' && Number.isFinite(prefs.dismissedAt)) {
    const elapsed = now - prefs.dismissedAt;
    if (elapsed >= 0 && elapsed < EBEDI_GENIN_COOLDOWN_MS) {
      return false;
    }
  }
  return true;
}

export function dismissEbediGeninPopup(
  neverShowAgain: boolean,
  storage: StorageWriter | null = getBrowserStorage(),
  now = Date.now()
): EbediGeninPrefs {
  const nextPrefs: EbediGeninPrefs = {
    dismissedAt: now,
    neverShowAgain,
  };
  writeEbediGeninPrefs(nextPrefs, storage);
  return nextPrefs;
}

interface EbediGeninModalProps {
  isOpen: boolean;
  initialNeverShowAgain?: boolean;
  onClose: (neverShowAgain: boolean) => void;
}

/**
 * Epic collector-card entry tribute modal featuring an interactive 3D-tilting,
 * foil-glinting, flippable Genin4ever card and @Corvilen's Ebedi Genin quote.
 * Supports 24-hour cooldown and permanent opt-out.
 */
export const EbediGeninModal: React.FC<EbediGeninModalProps> = ({
  isOpen,
  initialNeverShowAgain = false,
  onClose,
}) => {
  const titleId = useId();
  const checkboxId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cardTiltRef = useRef<HTMLDivElement>(null);

  const [neverShowAgain, setNeverShowAgain] = useState(initialNeverShowAgain);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isTilting, setIsTilting] = useState(false);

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
    if (isOpen) {
      setNeverShowAgain(initialNeverShowAgain);
      setIsFlipped(false);
      resetCardTilt();
    }
  }, [isOpen, initialNeverShowAgain, resetCardTilt]);

  const handleDismiss = useCallback(() => {
    onClose(neverShowAgain);
  }, [onClose, neverShowAgain]);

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

  useDialogFocusManagement(isOpen, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleDismiss]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overscroll-contain animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative w-full max-w-6xl bg-page border border-line/80 ring-1 ring-white/10 rounded-3xl shadow-[0_32px_100px_-16px_rgba(0,0,0,0.95)] overflow-hidden max-h-[92dvh] overflow-y-auto md:overflow-hidden flex flex-col md:grid md:grid-cols-[minmax(0,440px)_1fr] lg:grid-cols-[minmax(0,500px)_1fr] outline-none"
      >
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Kapat"
          className="absolute top-4 right-4 z-20 p-2 rounded-xl bg-surface/90 border border-line/80 text-slate-400 hover:text-white hover:bg-raised transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left stage: interactive 3D collector card */}
        <div className="relative bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.14),rgba(4,6,10,0.98)_72%)] border-b md:border-b-0 md:border-r border-line/70 flex flex-col items-center justify-center gap-3.5 px-6 py-6 sm:p-7 lg:p-9 shrink-0">
          <div className="w-[min(76vw,270px)] sm:w-[min(70vw,330px)] md:w-[min(44dvh,380px)] lg:w-[min(46dvh,420px)] max-w-full">
            <button
              type="button"
              onClick={() => setIsFlipped((prev) => !prev)}
              onPointerMove={handleCardPointerMove}
              onPointerLeave={resetCardTilt}
              onBlur={resetCardTilt}
              aria-pressed={isFlipped}
              aria-label={
                isFlipped
                  ? 'Ebedi Genin kartının arka yüzü — ön yüze dönmek için tıklayın'
                  : 'Ebedi Genin kartı — arka yüzü görmek için tıklayın'
              }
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
                  {/* Front face: Genin4ever.webp */}
                  <div className="genin-card-face genin-card-face-front rounded-2xl overflow-hidden border border-white/15 bg-[#05070b] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)]">
                    <img
                      src="/Genin4ever.webp"
                      alt="Ebedi Genin — Akane Usui"
                      decoding="async"
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="genin-card-foil pointer-events-none absolute inset-0 rounded-2xl"
                    />
                  </div>

                  {/* Back face: Collector-edition Konohagakure Genin #01 reverse */}
                  <div className="genin-card-face genin-card-face-back rounded-2xl overflow-hidden border border-white/20 bg-[#05070b] p-5 sm:p-6 flex flex-col justify-between text-center shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)]">
                    {/* Atmospheric chakra wash + engraved SVG geometry */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(16,185,129,0.22),rgba(5,7,11,0.96)_70%)]"
                    />
                    <svg
                      viewBox="0 0 240 360"
                      fill="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
                    >
                      <circle cx="120" cy="175" r="98" stroke="rgba(255,255,255,0.24)" strokeWidth="0.8" strokeDasharray="4 6" />
                      <circle cx="120" cy="175" r="72" stroke="rgba(52,211,153,0.45)" strokeWidth="0.9" />
                      <path d="M120 38v274M26 175h188" stroke="rgba(255,255,255,0.12)" strokeWidth="0.7" />
                      <path d="M24 24l18 18M216 24l-18 18M24 336l18-18M216 336l-18-18" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                    </svg>
                    {/* Inner foil frame */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/10"
                    />

                    {/* Top seal header */}
                    <div className="relative z-10 w-full flex items-center justify-between text-xs font-mono border-b border-white/15 pb-3">
                      <span className="inline-flex items-center gap-1.5 text-slate-200 font-bold tracking-wider">
                        <KonohaEmblem className="w-3.5 h-3.5 text-konoha-light" />
                        <span>GENIN #01</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 border border-white/15 text-konoha-light font-bold">
                        LV 55
                      </span>
                    </div>

                    {/* Vertical katakana accent matching front card */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 text-xs font-bold text-white/25 tracking-widest"
                    >
                      <span>ア</span>
                      <span>カ</span>
                      <span>ネ</span>
                    </span>

                    {/* Center chakra crest + identity */}
                    <div className="relative z-10 flex flex-col items-center gap-4 my-auto px-3">
                      <div className="relative w-24 h-24 rounded-full border border-konoha/45 bg-[#07100e] flex items-center justify-center shadow-[0_0_50px_rgba(16,185,129,0.28)]">
                        <div
                          aria-hidden="true"
                          className="absolute inset-1.5 rounded-full border border-dashed border-white/20"
                        />
                        <KonohaEmblem className="w-11 h-11 text-konoha-light" />
                      </div>

                      <div className="space-y-1.5">
                        <p className="font-mono text-xl sm:text-2xl font-extrabold tracking-[0.18em] text-white">
                          AKANE USUI
                        </p>
                        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-300">
                          Klansız, Konohagakure
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-2 rounded-full border border-konoha/35 bg-konoha/10 px-3.5 py-1">
                        <span className="font-mono text-xs sm:text-sm font-bold tracking-tight text-konoha-light">
                          @Corvilen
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
                        Ebedi Genin Mührü
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="genin-card-foil pointer-events-none absolute inset-0 rounded-2xl"
                    />
                  </div>
                </div>
              </div>
            </button>
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <RotateCw className="w-3.5 h-3.5 text-konoha-light shrink-0" aria-hidden="true" />
            <span>
              {isFlipped ? 'Ön yüze dönmek için tıklayın' : 'Kartı çevirmek için tıklayın'}
            </span>
          </p>
        </div>

        {/* Right stage: oath & controls */}
        <div className="relative flex flex-col justify-between gap-7 p-6 sm:p-9 md:p-11 lg:p-12 md:overflow-y-auto overscroll-contain bg-[radial-gradient(circle_at_85%_15%,rgba(16,185,129,0.08),rgba(11,15,23,0.98)_55%)]">
          <div className="space-y-6 pr-6 md:pr-4 my-auto">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-konoha/35 bg-konoha/10 px-3.5 py-1.5">
              <KonohaEmblem className="w-4 h-4 text-konoha-light shrink-0" />
              <h2
                id={titleId}
                className="font-mono text-xs sm:text-sm font-bold tracking-[0.16em] text-konoha-light"
              >
                Ebedi Genin
              </h2>
            </div>

            <figure className="relative space-y-6">
              <span
                aria-hidden="true"
                className="genin-oath-body pointer-events-none select-none block text-6xl sm:text-7xl leading-[0.55] text-konoha-light/20 -mb-2"
              >
                &ldquo;
              </span>

              <blockquote className="genin-oath-body relative border-l-2 border-konoha/50 pl-5 sm:pl-6 space-y-3 text-[22px] sm:text-[26px] lg:text-[29px] leading-[1.38] tracking-normal max-w-[34ch]">
                {QUOTE_LINES.map((line, index) => (
                  <p
                    key={line.text}
                    style={{ animationDelay: `${index * 75}ms` }}
                    className={`genin-oath-line ${line.toneClass}`}
                  >
                    {line.text}
                  </p>
                ))}
              </blockquote>

              <figcaption
                style={{ animationDelay: '320ms' }}
                className="genin-oath-line pl-5 sm:pl-6 pt-1 space-y-2.5"
              >
                <div
                  aria-hidden="true"
                  className="h-px w-24 bg-gradient-to-r from-konoha/70 to-transparent"
                />
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono text-xs sm:text-sm font-bold tracking-[0.16em] text-slate-400">
                    - EBEDİ GENİN
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-bold leading-none tracking-tight text-white drop-shadow-[0_0_24px_rgba(16,185,129,0.35)]">
                    @Corvilen
                  </span>
                </div>
              </figcaption>
            </figure>
          </div>

          <div className="pt-5 border-t border-line/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <label
              htmlFor={checkboxId}
              className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-slate-400 hover:text-slate-200 transition-colors cursor-pointer select-none shrink-0"
            >
              <input
                id={checkboxId}
                type="checkbox"
                checked={neverShowAgain}
                onChange={(e) => setNeverShowAgain(e.target.checked)}
                className="w-4 h-4 rounded border-line bg-page accent-orange-500 cursor-pointer"
              />
              <span>Bir daha gösterme</span>
            </label>

            <Button
              variant="primary"
              onClick={handleDismiss}
              className="w-full sm:w-auto px-6 py-3 text-sm"
            >
              Ebedi Genin&apos;e Saygılar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
