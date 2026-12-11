import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCw, X } from 'lucide-react';
import type { AppRoute } from '../hooks/useAppRoute';
import { useDialogFocusManagement } from '../utils/dialogFocus';
import { Button } from './ui/Button';
import { CollectorCard3D } from './CollectorCard3D';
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

const KATAKANA_ACCENT = ['ア', 'カ', 'ネ'] as const;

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

  const [neverShowAgain, setNeverShowAgain] = useState(initialNeverShowAgain);
  const [isFlipped, setIsFlipped] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNeverShowAgain(initialNeverShowAgain);
      setIsFlipped(false);
    }
  }, [isOpen, initialNeverShowAgain]);

  const handleDismiss = useCallback(() => {
    onClose(neverShowAgain);
  }, [onClose, neverShowAgain]);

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
          <CollectorCard3D
            frontSrc="/Genin4ever.webp"
            frontAlt="Ebedi Genin — Akane Usui"
            title="AKANE USUI"
            artist="@Corvilen"
            village="konoha"
            cardCode="GENIN #01"
            cardLevel="LV 55"
            cardSubtitle="Klansız, Konohagakure"
            sealLabel="Ebedi Genin Mührü"
            katakanaAccent={KATAKANA_ACCENT}
            isFlipped={isFlipped}
            onToggleFlip={() => setIsFlipped((prev) => !prev)}
            ariaLabel={
              isFlipped
                ? 'Ebedi Genin kartının arka yüzü — ön yüze dönmek için tıklayın'
                : 'Ebedi Genin kartı — arka yüzü görmek için tıklayın'
            }
          />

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
