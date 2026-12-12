import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bot,
  Camera,
  Clapperboard,
  IdCard,
  Palette,
  RefreshCw,
  Search,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AppRoute } from '../hooks/useAppRoute';
import { CreditEntry, fetchCredits } from '../services/creditsService';
import { buildSearchString } from '../utils/mediaGalleryUtils';
import { Badge } from './ui/Badge';

const CATEGORY_META: {
  route: AppRoute;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { route: 'eserler', label: 'Eserler', Icon: Palette },
  { route: 'ekran-goruntuleri', label: 'Ekran Görüntüleri', Icon: Camera },
  { route: 'ai-gorseller', label: 'AI Görseller', Icon: Bot },
  { route: 'videolar', label: 'Videolar', Icon: Video },
  { route: 'klipler', label: 'Kick Klipleri', Icon: Clapperboard },
  { route: 'kartlar', label: 'Kartlar', Icon: IdCard },
];

const CreditSkeleton: React.FC = () => (
  <div className="rounded-2xl bg-surface/70 border border-line/30 p-4 space-y-3 animate-pulse">
    <div className="flex items-center justify-between gap-2">
      <div className="h-4 w-32 rounded bg-raised/80" />
      <div className="h-5 w-14 rounded-full bg-raised/60" />
    </div>
    <div className="flex flex-wrap gap-1.5">
      <div className="h-6 w-20 rounded-lg bg-raised/60" />
      <div className="h-6 w-24 rounded-lg bg-raised/50" />
    </div>
  </div>
);

interface CreditsContentProps {
  credits: CreditEntry[];
  isLoading: boolean;
  loadError: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  onRefresh: () => void;
  onNavigateRoute: (route: AppRoute, search?: string) => void;
}

export const CreditsContent: React.FC<CreditsContentProps> = ({
  credits,
  isLoading,
  loadError,
  search,
  onSearchChange,
  onRefresh,
  onNavigateRoute,
}) => {
  const filteredCredits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return credits;
    return credits.filter((entry) => entry.name.toLowerCase().includes(q));
  }, [credits, search]);

  const totalUploads = useMemo(
    () => credits.reduce((sum, entry) => sum + entry.total, 0),
    [credits]
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-line/40">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-orange-400" />
              <h1 className="text-xl sm:text-2xl font-bold text-slate-100 naruto-title">
                Katkıda Bulunanlar
              </h1>
            </div>
            <p className="text-sm text-slate-400">
              Galerilere onaylı içerik yükleyen tüm topluluk üyeleri.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLoading && !loadError && (
              <div className="flex items-center gap-2 text-xs text-slate-300 bg-surface/80 border border-line/50 rounded-lg px-3 h-10">
                <Users className="w-3.5 h-3.5 text-orange-400" />
                <span>
                  <span className="font-mono font-semibold text-slate-100">{credits.length}</span>{' '}
                  kişi
                </span>
                <span className="text-slate-600">·</span>
                <span>
                  <span className="font-mono font-semibold text-slate-100">{totalUploads}</span>{' '}
                  paylaşım
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onRefresh}
              aria-label="Listeyi yenile"
              title="Listeyi yenile"
              className="h-10 w-10 rounded-lg bg-surface/80 hover:bg-raised border border-line/50 text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </section>

        {!isLoading && !loadError && credits.length > 0 && (
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="İsme göre ara..."
              aria-label="Katkıda bulunanlarda ara"
              className="w-full h-10 pl-9 pr-8 rounded-lg bg-surface/80 border border-line/50 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500/70"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {loadError ? (
          <div className="p-8 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center space-y-2">
            <p className="text-base font-semibold text-rose-300">{loadError}</p>
            <p className="text-sm text-slate-400">
              Lütfen daha sonra tekrar deneyin veya listeyi yenileyin.
            </p>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <CreditSkeleton key={i} />
            ))}
          </div>
        ) : credits.length === 0 ? (
          <div className="p-10 rounded-2xl bg-surface/60 border border-line/40 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-base font-semibold text-slate-200">
              Henüz onaylı paylaşım bulunmuyor
            </p>
            <p className="text-sm text-slate-400">
              Eserler, Ekran Görüntüleri, Videolar, Klipler veya Kartlar galerilerine yükleme
              yapıldığında katkıda bulunanlar burada listelenir.
            </p>
          </div>
        ) : filteredCredits.length === 0 ? (
          <div className="p-8 rounded-2xl bg-surface/60 border border-line/40 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">
              &ldquo;{search.trim()}&rdquo; için eşleşen kişi bulunamadı.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCredits.map((entry) => (
              <div
                key={entry.name}
                className="rounded-2xl bg-surface/75 border border-line/40 hover:border-line/70 p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-100 break-words min-w-0">
                    {entry.name}
                  </h2>
                  <Badge variant="neutral" className="shrink-0 font-mono text-orange-300 border-orange-500/30 bg-orange-500/10">
                    {entry.total}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_META.map(({ route, label, Icon }) => {
                    const count = entry.counts[route] ?? 0;
                    if (count <= 0) return null;
                    return (
                      <button
                        key={route}
                        type="button"
                        onClick={() => onNavigateRoute(route, buildSearchString(entry.name))}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-raised/70 hover:bg-raised border border-line/40 text-xs text-slate-300 hover:text-white transition-colors"
                      >
                        <Icon className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                        <span>{label}</span>
                        <span className="font-mono text-[11px] text-slate-400">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface CreditsPageProps {
  onNavigateRoute: (route: AppRoute, search?: string) => void;
}

export const CreditsPage: React.FC<CreditsPageProps> = ({ onNavigateRoute }) => {
  const [credits, setCredits] = useState<CreditEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadCredits = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const list = await fetchCredits();
      setCredits(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Katkıda bulunanlar listesi yüklenemedi.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCredits();
  }, [loadCredits]);

  return (
    <CreditsContent
      credits={credits}
      isLoading={isLoading}
      loadError={loadError}
      search={search}
      onSearchChange={setSearch}
      onRefresh={loadCredits}
      onNavigateRoute={onNavigateRoute}
    />
  );
};
