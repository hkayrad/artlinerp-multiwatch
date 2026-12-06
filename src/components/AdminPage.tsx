import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Image as ImageIcon,
  LogOut,
  Pencil,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Platform, StreamItem } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import { AdminSession, FanartItem, FanartUploadResult, FanartVillage } from '../types/fanart';
import {
  approveSubmission,
  deleteFanart,
  fetchGallery,
  fetchPendingSubmissions,
  getAdminSession,
  logoutAdmin,
  updateFanart,
} from '../services/fanartService';
import { StreamerVillage } from '../services/streamerService';
import { OptimizedImage } from './OptimizedImage';
import {
  approveChannelSuggestion,
  ChannelSuggestion,
  fetchChannelSuggestions,
  rejectChannelSuggestion,
} from '../services/suggestionService';
import { FANART_VILLAGES, FANART_VILLAGE_META, formatFanartDate } from '../utils/fanartMeta';
import { AdminAuthForm } from './AdminAuthModal';
import { FanartUploadModal } from './FanartUploadModal';
import { StreamerAdminPanel } from './StreamerAdminPanel';
import { ToastMessage } from './Toast';
import { VillageEmblem } from './VillageEmblems';

interface AdminPageProps {
  rosterStreams: StreamItem[];
  onStreamersChange: (streams: StreamItem[]) => void;
  onNavigate: (route: AppRoute) => void;
  onNotify: (toast: ToastMessage) => void;
}

type AdminTab = 'streamers' | 'suggestions' | 'fanart';

interface PendingFanartCardProps {
  item: FanartItem;
  busyId: string | null;
  onApprove: (id: string, edits: { title: string; artist: string; village: FanartVillage }) => void;
  onReject: (item: FanartItem) => void;
}

const PendingFanartCard: React.FC<PendingFanartCardProps> = ({
  item,
  busyId,
  onApprove,
  onReject,
}) => {
  const [title, setTitle] = useState(item.title);
  const [artist, setArtist] = useState(item.artist);
  const [village, setVillage] = useState<FanartVillage>(item.village);
  const isBusy = busyId === item.id;

  return (
    <div className="bg-ninja-950 border border-ninja-700/80 rounded-xl overflow-hidden flex flex-col">
      <div className="relative aspect-[4/3] bg-ninja-900 overflow-hidden">
        <OptimizedImage
          src={item.thumbUrl || item.url}
          fallbackSrc={item.thumbUrl ? item.url : null}
          alt={item.title}
          width={item.width ?? undefined}
          height={item.height ?? undefined}
          className="w-full h-full object-contain"
          loading="lazy"
          fallbackNode={
            <div className="w-full h-full flex items-center justify-center bg-ninja-900">
              <ImageIcon className="w-6 h-6 text-slate-600" />
            </div>
          }
        />
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-[10px] font-semibold text-amber-300">
          Onay Bekliyor
        </span>
      </div>

      <div className="p-3 space-y-2 flex-1 flex flex-col">
        <input
          type="text"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Eser başlığı"
          className="w-full h-8 px-2.5 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={artist}
            maxLength={50}
            onChange={(e) => setArtist(e.target.value)}
            aria-label="Sanatçı"
            className="h-8 px-2.5 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
          />
          <select
            value={village}
            onChange={(e) => setVillage(e.target.value as FanartVillage)}
            aria-label="Köy"
            className="h-8 px-2 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
          >
            {FANART_VILLAGES.map((v) => (
              <option key={v} value={v}>
                {FANART_VILLAGE_META[v].label}
              </option>
            ))}
          </select>
        </div>

        {item.description && (
          <p className="text-[11px] text-slate-400 line-clamp-2">{item.description}</p>
        )}

        <div className="text-[10px] text-slate-500 font-mono">
          {formatFanartDate(item.createdAt)}
        </div>

        <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isBusy || !title.trim() || !artist.trim()}
            onClick={() => onApprove(item.id, { title: title.trim(), artist: artist.trim(), village })}
            className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Onayla</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onReject(item)}
            className="h-8 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reddet</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface SuggestionCardProps {
  suggestion: ChannelSuggestion;
  busyId: string | null;
  onApprove: (
    id: string,
    edits: {
      name: string;
      channel: string;
      platform: Platform;
      village: StreamerVillage;
      roleTag: string;
      isDefaultActive: boolean;
    }
  ) => void;
  onReject: (id: string) => void;
}

const SuggestionReviewCard: React.FC<SuggestionCardProps> = ({
  suggestion,
  busyId,
  onApprove,
  onReject,
}) => {
  const [name, setName] = useState(suggestion.name);
  const [channel, setChannel] = useState(suggestion.channel);
  const [platform, setPlatform] = useState<Platform>(suggestion.platform);
  const [village, setVillage] = useState<StreamerVillage>(suggestion.village);
  const [roleTag, setRoleTag] = useState(suggestion.roleTag ?? '');
  const [isDefaultActive, setIsDefaultActive] = useState(false);
  const isBusy = busyId === suggestion.id;

  return (
    <div className="bg-ninja-950 border border-ninja-700/80 rounded-xl p-3.5 space-y-2.5 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-[10px] font-semibold text-amber-300">
          <Sparkles className="w-3 h-3" />
          Kanal Önerisi
        </span>
        <span className="text-[10px] text-slate-500 font-mono">
          {formatFanartDate(suggestion.createdAt)}
        </span>
      </div>

      <div className="space-y-2">
        <input
          type="text"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="Karakter / İsim"
          aria-label="Karakter veya görünen ad"
          className="w-full h-8 px-2.5 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
        />

        <div className="grid grid-cols-3 gap-1.5">
          <input
            type="text"
            value={channel}
            maxLength={120}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="Kanal"
            aria-label="Kanal adı"
            className="col-span-2 h-8 px-2.5 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100 font-mono"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
            aria-label="Platform"
            className="h-8 px-2 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
          >
            <option value="kick">Kick</option>
            <option value="twitch">Twitch</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={village}
            onChange={(e) => setVillage(e.target.value as StreamerVillage)}
            aria-label="Köy"
            className="h-8 px-2 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
          >
            <option value="konoha">Konohagakure</option>
            <option value="suna">Sunagakure</option>
            <option value="diger">Diğer</option>
          </select>
          <input
            type="text"
            value={roleTag}
            maxLength={40}
            onChange={(e) => setRoleTag(e.target.value)}
            placeholder="Rol (isteğe bağlı)"
            aria-label="Rol etiketi"
            className="h-8 px-2.5 rounded-lg bg-ninja-900 border border-ninja-700 text-xs text-slate-100"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isDefaultActive}
            onChange={(e) => setIsDefaultActive(e.target.checked)}
            className="rounded border-ninja-600 bg-ninja-900 text-orange-500 focus:ring-orange-500"
          />
          <span>Varsayılan olarak açık gelsin</span>
        </label>
      </div>

      {suggestion.note && (
        <p className="text-[11px] text-slate-400 bg-ninja-900/70 border border-ninja-800 rounded-lg px-2.5 py-1.5 leading-relaxed">
          {suggestion.note}
        </p>
      )}

      <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={isBusy || !name.trim() || !channel.trim()}
          onClick={() =>
            onApprove(suggestion.id, {
              name: name.trim(),
              channel: channel.trim(),
              platform,
              village,
              roleTag: roleTag.trim(),
              isDefaultActive,
            })
          }
          className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Kadroya Ekle</span>
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onReject(suggestion.id)}
          className="h-8 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Reddet</span>
        </button>
      </div>
    </div>
  );
};

export const AdminPage: React.FC<AdminPageProps> = ({
  rosterStreams,
  onStreamersChange,
  onNavigate,
  onNotify,
}) => {
  const [session, setSession] = useState<AdminSession>({
    authenticated: false,
    configured: true,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('streamers');

  const [suggestions, setSuggestions] = useState<ChannelSuggestion[]>([]);
  const [pendingFanart, setPendingFanart] = useState<FanartItem[]>([]);
  const [galleryItems, setGalleryItems] = useState<FanartItem[]>([]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FanartItem | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `admin-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const loadAdminData = useCallback(async () => {
    const [nextSuggestions, nextPending, nextGallery] = await Promise.all([
      fetchChannelSuggestions(),
      fetchPendingSubmissions(),
      fetchGallery('all'),
    ]);
    setSuggestions(nextSuggestions);
    setPendingFanart(nextPending);
    setGalleryItems(nextGallery);
  }, []);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const auth = await getAdminSession();
      setSession(auth);
      if (auth.authenticated) {
        await loadAdminData();
      } else {
        setSuggestions([]);
        setPendingFanart([]);
        setGalleryItems([]);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Yönetim verileri yüklenemedi.');
    } finally {
      setIsLoading(false);
    }
  }, [loadAdminData, notify]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleAuthSuccess = async (nextSession: AdminSession) => {
    setSession(nextSession);
    notify('success', `Yönetici girişi başarılı (${nextSession.username || 'admin'}).`);
    try {
      await loadAdminData();
    } catch {
      // ignore initial background errors
    }
  };

  const handleLogout = async () => {
    try {
      const next = await logoutAdmin();
      setSession(next);
      setSuggestions([]);
      setPendingFanart([]);
      setGalleryItems([]);
      notify('info', 'Yönetici oturumu kapatıldı.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Çıkış yapılamadı.');
    }
  };

  const handleApproveSuggestion = async (
    id: string,
    edits: {
      name: string;
      channel: string;
      platform: Platform;
      village: StreamerVillage;
      roleTag: string;
      isDefaultActive: boolean;
    }
  ) => {
    setBusyId(id);
    try {
      const res = await approveChannelSuggestion(id, edits);
      onStreamersChange(res.streams);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
      notify('success', `"${res.item.name}" onaylandı ve kadroya eklendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Kanal önerisi onaylanamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSuggestion = async (id: string) => {
    setBusyId(id);
    try {
      await rejectChannelSuggestion(id);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
      notify('info', 'Kanal önerisi reddedildi ve silindi.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Öneri silinemedi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadedFanart = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    setGalleryItems((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan galeriye yayınlandı.`);
  };

  const handleApproveFanart = async (
    id: string,
    edits: { title: string; artist: string; village: FanartVillage }
  ) => {
    setBusyId(id);
    try {
      const approved = await approveSubmission(id, edits);
      setPendingFanart((prev) => prev.filter((p) => p.id !== id));
      setGalleryItems((prev) => [approved, ...prev]);
      notify('success', `"${approved.title}" onaylandı ve galeriye eklendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Onaylama başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFanart = async (item: FanartItem, scope: 'approved' | 'pending') => {
    setBusyId(item.id);
    try {
      await deleteFanart(item.id, scope);
      if (scope === 'pending') {
        setPendingFanart((prev) => prev.filter((p) => p.id !== item.id));
        notify('info', 'Fanart gönderimi reddedildi ve silindi.');
      } else {
        setGalleryItems((prev) => prev.filter((g) => g.id !== item.id));
        notify('info', `"${item.title}" galeriden kaldırıldı.`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Silme işlemi başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveFanartEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setBusyId(editingItem.id);
    try {
      const updated = await updateFanart(editingItem.id, {
        title: editingItem.title,
        artist: editingItem.artist,
        village: editingItem.village,
        description: editingItem.description ?? '',
      });
      setGalleryItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingItem(null);
      notify('success', `"${updated.title}" güncellendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Güncelleme başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-400">
        Yönetim paneli yükleniyor...
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-md bg-ninja-900 border border-ninja-700 rounded-2xl shadow-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-orange-400" />
              <h1 className="text-base font-bold text-slate-100 naruto-title">
                Artline Yönetim Paneli
              </h1>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('multiwatch')}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-orange-400 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Siteye Dön</span>
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Yayıncı kadrosunu düzenlemek, kanal önerilerini onaylamak ve fanart galerisini yönetmek için giriş yapın.
          </p>
          <AdminAuthForm configured={session.configured} onSuccess={handleAuthSuccess} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-ninja-950">
      {/* Dedicated Admin Top Bar */}
      <header className="h-12 bg-ninja-900 border-b border-ninja-700/80 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield className="w-4 h-4 text-orange-400 shrink-0" />
          <h1 className="text-sm font-bold text-slate-100 naruto-title truncate">
            Artline Yönetim Paneli
          </h1>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300">
            {session.username}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('multiwatch')}
            className="h-8 px-2.5 rounded-lg bg-ninja-950 hover:bg-ninja-800 border border-ninja-700 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Yayınlar</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fanart')}
            className="h-8 px-2.5 rounded-lg bg-ninja-950 hover:bg-ninja-800 border border-ninja-700 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5 text-orange-400" />
            <span className="hidden sm:inline">Fanart</span>
          </button>
          <button
            type="button"
            onClick={refreshAll}
            title="Yenile"
            aria-label="Verileri yenile"
            className="h-8 w-8 rounded-lg bg-ninja-950 hover:bg-ninja-800 border border-ninja-700 text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-8 px-2.5 rounded-lg bg-ninja-950 hover:bg-rose-500/15 border border-ninja-700 hover:border-rose-500/40 text-xs font-semibold text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Çıkış</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-ninja-700/70">
            <div className="flex flex-wrap items-center gap-1.5 bg-ninja-900 p-1 rounded-xl border border-ninja-700/80">
              <button
                type="button"
                onClick={() => setActiveTab('streamers')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'streamers'
                    ? 'bg-orange-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-ninja-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Yayıncı Kadrosu</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
                  {rosterStreams.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('suggestions')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'suggestions'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-ninja-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Kanal Önerileri</span>
                {suggestions.length > 0 && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      activeTab === 'suggestions'
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-amber-500 text-slate-950 font-bold'
                    }`}
                  >
                    {suggestions.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('fanart')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === 'fanart'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-ninja-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Fanart Yönetimi</span>
                {pendingFanart.length > 0 && (
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      activeTab === 'fanart'
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-amber-500 text-slate-950 font-bold'
                    }`}
                  >
                    {pendingFanart.length}
                  </span>
                )}
              </button>
            </div>

            {activeTab === 'fanart' && (
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Doğrudan Fanart Yükle</span>
              </button>
            )}
          </div>

          {activeTab === 'streamers' && (
            <div className="p-4 rounded-2xl bg-ninja-900/90 border border-ninja-700/80">
              <StreamerAdminPanel
                rosterStreams={rosterStreams}
                onStreamersChange={onStreamersChange}
                onNotify={onNotify}
              />
            </div>
          )}

          {activeTab === 'suggestions' && (
            <section className="p-4 rounded-2xl bg-ninja-900/90 border border-ninja-700/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-100">
                  Onay Bekleyen Kanal Önerileri ({suggestions.length})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Onaylanan kanallar doğrudan streamers.json kadrosuna eklenir.
                </span>
              </div>

              {suggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-ninja-700 rounded-xl">
                  Şu anda onay bekleyen kanal önerisi bulunmuyor.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {suggestions.map((suggestion) => (
                    <SuggestionReviewCard
                      key={suggestion.id}
                      suggestion={suggestion}
                      busyId={busyId}
                      onApprove={handleApproveSuggestion}
                      onReject={handleRejectSuggestion}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'fanart' && (
            <div className="space-y-5">
              {/* Pending Fanart Queue */}
              <section className="p-4 rounded-2xl bg-ninja-900/90 border border-amber-500/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-100">
                    Onay Bekleyen Fanartlar ({pendingFanart.length})
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    Onaylanan görseller artline_data/uploads/fanart/ klasörüne taşınır.
                  </span>
                </div>

                {pendingFanart.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-ninja-700 rounded-xl">
                    Şu anda onay bekleyen fanart bulunmuyor.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {pendingFanart.map((item) => (
                      <PendingFanartCard
                        key={item.id}
                        item={item}
                        busyId={busyId}
                        onApprove={handleApproveFanart}
                        onReject={(target) => handleDeleteFanart(target, 'pending')}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Published Fanart Management */}
              <section className="p-4 rounded-2xl bg-ninja-900/90 border border-ninja-700/80 space-y-3">
                <h2 className="text-sm font-bold text-slate-100">
                  Yayındaki Fanartlar ({galleryItems.length})
                </h2>

                {galleryItems.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-ninja-700 rounded-xl">
                    Henüz yayınlanmış fanart yok.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {galleryItems.map((item) => {
                      const villageMeta = FANART_VILLAGE_META[item.village] ?? FANART_VILLAGE_META.genel;
                      return (
                        <article
                          key={item.id}
                          className="bg-ninja-950 border border-ninja-700/80 rounded-xl overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/3] bg-ninja-900 overflow-hidden">
                            <OptimizedImage
                              src={item.thumbUrl || item.url}
                              fallbackSrc={item.thumbUrl ? item.url : null}
                              alt={item.title}
                              width={item.width ?? undefined}
                              height={item.height ?? undefined}
                              loading="lazy"
                              className="w-full h-full object-cover"
                              fallbackNode={
                                <div className="w-full h-full flex items-center justify-center bg-ninja-900">
                                  <ImageIcon className="w-6 h-6 text-slate-600" />
                                </div>
                              }
                            />
                            <span
                              className={`absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold backdrop-blur-sm ${villageMeta.badgeClass}`}
                            >
                              <VillageEmblem
                                village={item.village === 'genel' ? 'all' : item.village}
                                className="w-3 h-3"
                              />
                              {villageMeta.label}
                            </span>
                            <div className="absolute top-2 right-2 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingItem({ ...item })}
                                title="Bilgileri düzenle"
                                className="h-7 w-7 rounded-lg bg-ninja-950/90 hover:bg-ninja-800 border border-ninja-700 text-slate-200 inline-flex items-center justify-center"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleDeleteFanart(item, 'approved')}
                                title="Eseri sil"
                                className="h-7 w-7 rounded-lg bg-ninja-950/90 hover:bg-rose-600 border border-ninja-700 hover:border-rose-500 text-rose-300 hover:text-white inline-flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="p-2.5 space-y-0.5">
                            <div className="text-xs font-bold text-slate-100 truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-orange-400 truncate">{item.artist}</div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>

      <FanartUploadModal
        isOpen={isUploadOpen}
        isAdmin={true}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploadedFanart}
      />

      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditingItem(null);
          }}
        >
          <div className="w-full max-w-md bg-ninja-900 border border-ninja-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ninja-700/80 bg-ninja-950/60">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-orange-400" />
                <h2 className="text-sm font-bold text-slate-100 naruto-title">
                  Eser Bilgilerini Düzenle
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Kapat"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-ninja-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFanartEdit} className="p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Başlık
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={editingItem.title}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg bg-ninja-950 border border-ninja-700 text-xs text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Çizer
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={editingItem.artist}
                    onChange={(e) => setEditingItem({ ...editingItem, artist: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg bg-ninja-950 border border-ninja-700 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Köy
                  </label>
                  <select
                    value={editingItem.village}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, village: e.target.value as FanartVillage })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-ninja-950 border border-ninja-700 text-xs text-slate-100"
                  >
                    {FANART_VILLAGES.map((v) => (
                      <option key={v} value={v}>
                        {FANART_VILLAGE_META[v].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Açıklama
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editingItem.description ?? ''}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, description: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg bg-ninja-950 border border-ninja-700 text-xs text-slate-100 resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="h-9 px-3.5 rounded-lg bg-ninja-950 border border-ninja-700 text-xs font-semibold text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingItem.id}
                  className="h-9 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
