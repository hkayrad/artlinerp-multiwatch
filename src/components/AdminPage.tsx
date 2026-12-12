import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  LogOut,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { Platform, StreamItem } from '../config/siteConfig';
import { AppRoute } from '../hooks/useAppRoute';
import {
  AdminSession,
  FanartItem,
  FanartMetadataUpdate,
  FanartUploadResult,
  FanartVillage,
} from '../types/fanart';
import {
  CardItem,
  CardMetadataUpdate,
  CardUploadResult,
} from '../types/card';
import {
  KickClipItem,
  KickClipUploadResult,
  VideoItem,
  VideoMetadataUpdate,
  VideoUploadResult,
} from '../types/media';
import {
  approveSubmission,
  bulkModerateFanart,
  deleteFanart,
  fetchGallery,
  fetchPendingSubmissions,
  getAdminSession,
  logoutAdmin,
  updateFanart,
} from '../services/fanartService';
import {
  approveScreenshotSubmission,
  bulkModerateScreenshots,
  deleteScreenshot,
  fetchPendingScreenshots,
  fetchScreenshotGallery,
  updateScreenshot,
} from '../services/screenshotService';
import {
  approveAiImageSubmission,
  bulkModerateAiImages,
  deleteAiImage,
  fetchAiImageGallery,
  fetchPendingAiImages,
  updateAiImage,
} from '../services/aiImageService';
import {
  approveCardSubmission,
  bulkModerateCards,
  deleteCard,
  fetchCardGallery,
  fetchPendingCards,
  updateCard,
} from '../services/cardService';
import {
  approveVideo,
  bulkModerateVideos,
  deleteVideo,
  getPendingVideos,
  getVideoThumbnailUrl,
  isStreamableUrl,
  listVideos,
  retryVideoMirror,
  updateVideo,
} from '../services/videoService';
import {
  approveClip,
  bulkModerateClips,
  deleteClip,
  getPendingClips,
  listClips,
  updateClip,
} from '../services/clipService';
import { StreamerVillage } from '../services/streamerService';
import { OptimizedImage } from './OptimizedImage';
import {
  approveChannelSuggestion,
  ChannelSuggestion,
  fetchChannelSuggestions,
  rejectChannelSuggestion,
} from '../services/suggestionService';
import { FANART_VILLAGES, formatFanartDate } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { AdminAuthForm } from './AdminAuthModal';
import { FanartUploadModal } from './FanartUploadModal';
import { CardUploadModal } from './CardUploadModal';
import { VideoUploadModal } from './VideoUploadModal';
import { ClipUploadModal } from './ClipUploadModal';
import { StreamerAdminPanel } from './StreamerAdminPanel';
import { ToastMessage } from './Toast';
import { VillageEmblem } from './VillageEmblems';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { LinkifiedText } from './ui/LinkifiedText';
import { Modal } from './ui/Modal';

interface AdminPageProps {
  rosterStreams: StreamItem[];
  onStreamersChange: (streams: StreamItem[]) => void;
  onNavigate: (route: AppRoute) => void;
  onNotify: (toast: ToastMessage) => void;
  /** Reports session changes (login, logout, initial check) to the app shell. */
  onSessionChange?: (session: AdminSession) => void;
  /** Bumped by the app when a pending upload was moderated elsewhere (notification card). */
  externalRefreshKey?: number;
  /** Fired when the pending-queue total changes here, so the upload bell stays in sync. */
  onPendingMutated?: () => void;
}

type AdminTab = 'streamers' | 'suggestions' | 'medya';

/**
 * The Medya tab's three queues (#38, D10): Eserler rides fanart.php,
 * Ekran Görüntüleri screenshots.php, Videolar videos.php — one type filter,
 * three pending stores. The fanart queue keeps its verbatim vocabulary
 * (§12); the other two mirror the sentence structure.
 */
export type AdminMediaType = 'fanart' | 'screenshots' | 'ai' | 'videos' | 'clips' | 'cards';

interface MedyaAdminTypeMeta {
  id: AdminMediaType;
  /** Type-filter pill + section vocabulary (tab names from D1). */
  label: string;
  /** Pending queue section heading (count appended by the body). */
  pendingTitle: string;
  /** Pending queue hint line under the heading. */
  pendingHint: string;
  /** Pending queue empty state. */
  pendingEmpty: string;
  /** Published management section heading. */
  publishedTitle: string;
  /** Published section empty state. */
  publishedEmpty: string;
  /** Toast when a pending submission is rejected (deleted). */
  rejectedToast: string;
  /** Direct-upload button label for this type. */
  uploadLabel: string;
}

export const MEDYA_ADMIN_TYPES: Record<AdminMediaType, MedyaAdminTypeMeta> = {
  fanart: {
    id: 'fanart',
    label: 'Eserler',
    pendingTitle: 'Onay Bekleyen Fanartlar',
    pendingHint: 'Onaylanan görseller artline_data/uploads/fanart/ klasörüne taşınır.',
    pendingEmpty: 'Şu anda onay bekleyen fanart bulunmuyor.',
    publishedTitle: 'Yayındaki Fanartlar',
    publishedEmpty: 'Henüz yayınlanmış fanart yok.',
    rejectedToast: 'Fanart gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan Fanart Yükle',
  },
  screenshots: {
    id: 'screenshots',
    label: 'Ekran Görüntüleri',
    pendingTitle: 'Onay Bekleyen Ekran Görüntüleri',
    pendingHint: 'Onaylanan görseller artline_data/uploads/screenshots/ klasörüne taşınır.',
    pendingEmpty: 'Şu anda onay bekleyen ekran görüntüsü bulunmuyor.',
    publishedTitle: 'Yayındaki Ekran Görüntüleri',
    publishedEmpty: 'Henüz yayınlanmış ekran görüntüsü yok.',
    rejectedToast: 'Ekran görüntüsü gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan Ekran Görüntüsü Yükle',
  },
  ai: {
    id: 'ai',
    label: 'AI Görseller',
    pendingTitle: 'Onay Bekleyen AI Görseller',
    pendingHint: 'Onaylanan görseller artline_data/uploads/ai/ klasörüne taşınır.',
    pendingEmpty: 'Şu anda onay bekleyen AI görsel bulunmuyor.',
    publishedTitle: 'Yayındaki AI Görseller',
    publishedEmpty: 'Henüz yayınlanmış AI görsel yok.',
    rejectedToast: 'AI görsel gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan AI Görsel Yükle',
  },
  videos: {
    id: 'videos',
    label: 'Videolar',
    pendingTitle: 'Onay Bekleyen Videolar',
    // Revision 1: videos are links — approving never moves a file.
    pendingHint: 'Videolar bağlantı olarak onaylanır; dosya sunucuya yüklenmez.',
    pendingEmpty: 'Şu anda onay bekleyen video bulunmuyor.',
    publishedTitle: 'Yayındaki Videolar',
    publishedEmpty: 'Henüz yayınlanmış video yok.',
    rejectedToast: 'Video gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan Video Yükle',
  },
  clips: {
    id: 'clips',
    label: 'Kick Klipleri',
    pendingTitle: 'Onay Bekleyen Kick Klipleri',
    pendingHint: 'Klipler bağlantı olarak onaylanır; Kick CDN üzerinden oynatılır.',
    pendingEmpty: 'Şu anda onay bekleyen Kick klibi bulunmuyor.',
    publishedTitle: 'Yayındaki Kick Klipleri',
    publishedEmpty: 'Henüz yayınlanmış Kick klibi yok.',
    rejectedToast: 'Kick klibi gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan Kick Klibi Ekle',
  },
  cards: {
    id: 'cards',
    label: 'Kartlar',
    pendingTitle: 'Onay Bekleyen Kartlar',
    pendingHint: 'Onaylanan kart görselleri artline_data/uploads/cards/ klasörüne taşınır.',
    pendingEmpty: 'Şu anda onay bekleyen kart bulunmuyor.',
    publishedTitle: 'Yayındaki Kartlar',
    publishedEmpty: 'Henüz yayınlanmış kart yok.',
    rejectedToast: 'Kart gönderimi reddedildi ve silindi.',
    uploadLabel: 'Doğrudan Kart Yükle',
  },
};

/** Type-filter order matching NavRail page order. */
export const MEDYA_ADMIN_TYPE_ORDER: AdminMediaType[] = [
  'fanart',
  'screenshots',
  'ai',
  'videos',
  'clips',
  'cards',
];

/**
 * Per-queue service bindings (#38): one table, three domains — the pending
 * fetch, approve, update and remove calls the Medya tab dispatches through.
 * Exported so the endpoint wiring per type is pinnable without a DOM (the
 * tab surface itself is effect-gated). The edit save rides the table too:
 * the image edit modal is shared by the two image types, so the domain must
 * come from the type captured when the modal opened.
 */
export const MEDYA_QUEUE_SERVICES = {
  fanart: {
    fetchPending: fetchPendingSubmissions,
    approve: approveSubmission,
    update: updateFanart,
    remove: deleteFanart,
    bulkModerate: bulkModerateFanart,
  },
  screenshots: {
    fetchPending: fetchPendingScreenshots,
    approve: approveScreenshotSubmission,
    update: updateScreenshot,
    remove: deleteScreenshot,
    bulkModerate: bulkModerateScreenshots,
  },
  ai: {
    fetchPending: fetchPendingAiImages,
    approve: approveAiImageSubmission,
    update: updateAiImage,
    remove: deleteAiImage,
    bulkModerate: bulkModerateAiImages,
  },
  videos: {
    fetchPending: getPendingVideos,
    approve: approveVideo,
    update: updateVideo,
    remove: deleteVideo,
    bulkModerate: bulkModerateVideos,
    retryMirror: retryVideoMirror,
  },
  clips: {
    fetchPending: getPendingClips,
    approve: approveClip,
    update: updateClip,
    remove: deleteClip,
    bulkModerate: bulkModerateClips,
  },
  cards: {
    fetchPending: fetchPendingCards,
    approve: approveCardSubmission,
    update: updateCard,
    remove: deleteCard,
    bulkModerate: bulkModerateCards,
  },
} as const;

interface AdminTabBarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  rosterCount: number;
  suggestionsCount: number;
  /** Total pending across the three Medya queues (badge hides at zero). */
  medyaPendingCount: number;
}

/**
 * The admin tab switcher (#38): extracted from AdminPage so the tab list is
 * SSR-pinnable — the page's authenticated surface is effect-gated, and this
 * ticket replaces the 'Fanart' tab with 'Medya', which is exactly the
 * change the tests must see.
 */
export const AdminTabBar: React.FC<AdminTabBarProps> = ({
  activeTab,
  onSelectTab,
  rosterCount,
  suggestionsCount,
  medyaPendingCount,
}) => (
  <div className="flex flex-wrap items-center gap-1.5 bg-surface p-1 rounded-xl border border-line/80">
    <button
      type="button"
      onClick={() => onSelectTab('streamers')}
      className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
        activeTab === 'streamers'
          ? 'bg-orange-600 text-white'
          : 'text-slate-300 hover:text-white hover:bg-raised'
      }`}
    >
      <Users className="w-3.5 h-3.5" />
      <span>Yayıncı Kadrosu</span>
      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
        {rosterCount}
      </span>
    </button>

    <button
      type="button"
      onClick={() => onSelectTab('suggestions')}
      className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
        activeTab === 'suggestions'
          ? 'bg-orange-600 text-white'
          : 'text-slate-300 hover:text-white hover:bg-raised'
      }`}
    >
      <Sparkles className="w-3.5 h-3.5" />
      <span>Kanal Önerileri</span>
      {suggestionsCount > 0 && (
        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
          {suggestionsCount}
        </span>
      )}
    </button>

    <button
      type="button"
      onClick={() => onSelectTab('medya')}
      className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
        activeTab === 'medya'
          ? 'bg-orange-600 text-white'
          : 'text-slate-300 hover:text-white hover:bg-raised'
      }`}
    >
      <Clock className="w-3.5 h-3.5" />
      <span>Medya Yönetimi</span>
      {medyaPendingCount > 0 && (
        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
          {medyaPendingCount}
        </span>
      )}
    </button>
  </div>
);

interface PendingFanartCardProps {
  item: FanartItem | CardItem;
  busyId: string | null;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onApprove: (
    id: string,
    edits: { title: string; artist: string; village: FanartVillage; isAi: boolean }
  ) => void;
  onReject: (item: FanartItem | CardItem) => void;
  /** The AI disclosure toggle only applies to Kartlar; image types use the AI Görseller category. */
  isCard?: boolean;
}

const PendingFanartCard: React.FC<PendingFanartCardProps> = ({
  item,
  busyId,
  isSelected = false,
  onToggleSelect,
  onApprove,
  onReject,
  isCard = false,
}) => {
  const [title, setTitle] = useState(item.title);
  const [artist, setArtist] = useState(item.artist);
  const [village, setVillage] = useState<FanartVillage>(item.village);
  const [isAi, setIsAi] = useState(Boolean(item.isAi));
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const isBusy = busyId === item.id;

  return (
    <div
      className={`bg-page border rounded-xl overflow-hidden flex flex-col transition-colors ${
        isSelected ? 'border-orange-500 ring-1 ring-orange-500/40' : 'border-line/80'
      }`}
    >
      <div className="relative aspect-[4/3] bg-surface overflow-hidden">
        {'backUrl' in item && item.backUrl ? (
          <div className="w-full h-full grid grid-cols-2 gap-0.5 bg-page">
            <OptimizedImage
              src={item.thumbUrl || item.url}
              fallbackSrc={item.thumbUrl ? item.url : null}
              alt={`${item.title} (ön)`}
              className="w-full h-full object-contain bg-surface"
              loading="lazy"
            />
            <OptimizedImage
              src={item.backThumbUrl || item.backUrl}
              fallbackSrc={item.backThumbUrl ? item.backUrl : null}
              alt={`${item.title} (arka)`}
              className="w-full h-full object-contain bg-surface"
              loading="lazy"
            />
          </div>
        ) : (
          <OptimizedImage
            src={item.thumbUrl || item.url}
            fallbackSrc={item.thumbUrl ? item.url : null}
            alt={item.title}
            width={item.width ?? undefined}
            height={item.height ?? undefined}
            className="w-full h-full object-contain"
            loading="lazy"
            fallbackNode={
              <div className="w-full h-full flex items-center justify-center bg-surface">
                <ImageIcon className="w-6 h-6 text-slate-600" />
              </div>
            }
          />
        )}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-[10px] font-semibold text-orange-300">
          Onay Bekliyor
        </span>
        {onToggleSelect && (
          <label className="absolute top-2 right-2 h-6 w-6 rounded-md bg-page/90 border border-line flex items-center justify-center cursor-pointer">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(item.id)}
              aria-label={`${item.title} seç`}
              className="rounded border-line-soft bg-surface text-orange-500 focus:ring-orange-500"
            />
          </label>
        )}
      </div>

      <div className="p-3 space-y-2 flex-1 flex flex-col">
        <input
          type="text"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Eser başlığı"
          className="w-full h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={artist}
            maxLength={50}
            onChange={(e) => setArtist(e.target.value)}
            aria-label="Sanatçı"
            className="h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
          />
          <select
            value={village}
            onChange={(e) => setVillage(e.target.value as FanartVillage)}
            aria-label="Köy"
            className="h-8 px-2 rounded-lg bg-surface border border-line text-xs text-slate-100"
          >
            {FANART_VILLAGES.map((v) => (
              <option key={v} value={v}>
                {VILLAGE_META[v].label}
              </option>
            ))}
          </select>
        </div>

        {item.description && (
          <p className="text-xs text-slate-400 line-clamp-2">
            <LinkifiedText text={item.description} />
          </p>
        )}

        {isCard && (
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isAi}
              onChange={(e) => setIsAi(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-line-soft bg-surface accent-orange-500 cursor-pointer"
            />
            <Bot className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
            <span>Yapay Zeka (AI)</span>
            {item.aiDetected && item.aiSource && (
              <span className="text-[10px] text-orange-300 font-mono">({item.aiSource})</span>
            )}
          </label>
        )}

        <div className="text-[10px] text-slate-400 font-mono tabular-nums">
          {formatFanartDate(item.createdAt)}
        </div>

        <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
          {isConfirmingReject ? (
            <>
              <Button
                variant="danger"
                className="h-8"
                disabled={isBusy}
                onClick={() => onReject(item)}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Evet, Reddet</span>
              </Button>
              <Button
                variant="secondary"
                className="h-8"
                disabled={isBusy}
                onClick={() => setIsConfirmingReject(false)}
              >
                <X className="w-3.5 h-3.5" />
                <span>İptal</span>
              </Button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy || !title.trim() || !artist.trim()}
                onClick={() => onApprove(item.id, { title: title.trim(), artist: artist.trim(), village, isAi })}
                className="h-8 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Onayla</span>
              </button>
              <Button
                variant="danger"
                className="h-8"
                disabled={isBusy}
                onClick={() => setIsConfirmingReject(true)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reddet</span>
              </Button>
            </>
          )}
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
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const isBusy = busyId === suggestion.id;

  return (
    <div className="bg-page border border-line/80 rounded-xl p-3.5 space-y-2.5 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-[10px] font-semibold text-orange-300">
          <Sparkles className="w-3 h-3" />
          Kanal Önerisi
        </span>
        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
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
          className="w-full h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
        />

        <div className="grid grid-cols-3 gap-1.5">
          <input
            type="text"
            value={channel}
            maxLength={120}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="Kanal"
            aria-label="Kanal adı"
            className="col-span-2 h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100 font-mono"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
            aria-label="Platform"
            className="h-8 px-2 rounded-lg bg-surface border border-line text-xs text-slate-100"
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
            className="h-8 px-2 rounded-lg bg-surface border border-line text-xs text-slate-100"
          >
            <option value="konoha">{VILLAGE_META.konoha.fullName}</option>
            <option value="suna">{VILLAGE_META.suna.fullName}</option>
            <option value="diger">{VILLAGE_META.diger.label}</option>
          </select>
          <input
            type="text"
            value={roleTag}
            maxLength={40}
            onChange={(e) => setRoleTag(e.target.value)}
            placeholder="Rol (isteğe bağlı)"
            aria-label="Rol etiketi"
            className="h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isDefaultActive}
            onChange={(e) => setIsDefaultActive(e.target.checked)}
            className="rounded border-line-soft bg-surface text-orange-500 focus:ring-orange-500"
          />
          <span>Varsayılan olarak açık gelsin</span>
        </label>
      </div>

      {suggestion.note && (
        <p className="text-xs text-slate-400 bg-surface/70 border border-raised rounded-lg px-2.5 py-1.5 leading-relaxed">
          {suggestion.note}
        </p>
      )}

      <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
        {isConfirmingReject ? (
          <>
            <Button
              variant="danger"
              className="h-8"
              disabled={isBusy}
              onClick={() => onReject(suggestion.id)}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Evet, Reddet</span>
            </Button>
            <Button
              variant="secondary"
              className="h-8"
              disabled={isBusy}
              onClick={() => setIsConfirmingReject(false)}
            >
              <X className="w-3.5 h-3.5" />
              <span>İptal</span>
            </Button>
          </>
        ) : (
          <>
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
              className="h-8 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Kadroya Ekle</span>
            </button>
            <Button
              variant="danger"
              className="h-8"
              disabled={isBusy}
              onClick={() => setIsConfirmingReject(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reddet</span>
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

interface FanartEditModalProps {
  item: FanartItem | CardItem;
  isCard?: boolean;
  isBusy: boolean;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
  onItemChange: (next: FanartItem | CardItem) => void;
}

/**
 * Fanart edit dialog on the shared Modal primitive (ticket #15, spec
 * §5.2/§6.5). Exported for the acceptance pin tests (AdminPage.test.tsx):
 * the parent gates the dialog on its own editingItem state, which the
 * repo's logic-only (server-rendered) setup cannot reach. The parent still
 * owns the state and the save handler — only the shell moved, so the CRUD
 * behavior is unchanged.
 */
export const FanartEditModal: React.FC<FanartEditModalProps> = ({
  item,
  isCard = false,
  isBusy,
  onClose,
  onSave,
  onItemChange,
}) => {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const artistId = `${baseId}-artist`;
  const villageId = `${baseId}-village`;
  const descId = `${baseId}-desc`;
  const urlId = `${baseId}-url`;
  const codeId = `${baseId}-code`;
  const levelId = `${baseId}-level`;
  const subtitleId = `${baseId}-subtitle`;
  const aiId = `${baseId}-ai`;

  return (
  <Modal
    isOpen
    onClose={onClose}
    title={isCard ? 'Kart Bilgilerini Düzenle' : 'Eser Bilgilerini Düzenle'}
    icon={<Pencil className="w-4 h-4 text-orange-400" />}
    size="md"
  >
    <form onSubmit={onSave} className="p-4 space-y-3">
      <div>
        <label htmlFor={titleId} className="block text-xs font-semibold text-slate-300 mb-1">
          Başlık
        </label>
        <input
          id={titleId}
          type="text"
          required
          maxLength={80}
          value={item.title}
          onChange={(e) => onItemChange({ ...item, title: e.target.value })}
          className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={artistId} className="block text-xs font-semibold text-slate-300 mb-1">
            Çizer
          </label>
          <input
            id={artistId}
            type="text"
            required
            maxLength={50}
            value={item.artist}
            onChange={(e) => onItemChange({ ...item, artist: e.target.value })}
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={villageId} className="block text-xs font-semibold text-slate-300 mb-1">
            Köy
          </label>
          <select
            id={villageId}
            value={item.village}
            onChange={(e) =>
              onItemChange({ ...item, village: e.target.value as FanartVillage })
            }
            className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
          >
            {FANART_VILLAGES.map((v) => (
              <option key={v} value={v}>
                {VILLAGE_META[v].label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={descId} className="block text-xs font-semibold text-slate-300 mb-1">
          {isCard ? 'Söz / Hikaye' : 'Açıklama'}
        </label>
        <textarea
          id={descId}
          rows={isCard ? 3 : 2}
          maxLength={isCard ? 600 : 300}
          value={item.description ?? ''}
          onChange={(e) => onItemChange({ ...item, description: e.target.value })}
          className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 resize-none"
        />
      </div>
      {isCard && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label htmlFor={codeId} className="block text-xs font-semibold text-slate-300 mb-1">
              Kart Kodu
            </label>
            <input
              id={codeId}
              type="text"
              maxLength={24}
              value={(item as CardItem).cardCode ?? ''}
              onChange={(e) => onItemChange({ ...(item as CardItem), cardCode: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs font-mono text-slate-100"
            />
          </div>
          <div>
            <label htmlFor={levelId} className="block text-xs font-semibold text-slate-300 mb-1">
              Seviye / Etiket
            </label>
            <input
              id={levelId}
              type="text"
              maxLength={16}
              value={(item as CardItem).cardLevel ?? ''}
              onChange={(e) => onItemChange({ ...(item as CardItem), cardLevel: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs font-mono text-slate-100"
            />
          </div>
          <div>
            <label htmlFor={subtitleId} className="block text-xs font-semibold text-slate-300 mb-1">
              Klan / Alt Başlık
            </label>
            <input
              id={subtitleId}
              type="text"
              maxLength={60}
              value={(item as CardItem).cardSubtitle ?? ''}
              onChange={(e) => onItemChange({ ...(item as CardItem), cardSubtitle: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
            />
          </div>
        </div>
      )}
      <div>
        <label htmlFor={urlId} className="block text-xs font-semibold text-slate-300 mb-1">
          Bağlantı (İsteğe Bağlı)
        </label>
        <input
          id={urlId}
          type="url"
          maxLength={300}
          value={item.creatorUrl ?? ''}
          onChange={(e) => onItemChange({ ...item, creatorUrl: e.target.value })}
          placeholder="https://..."
          className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
        />
      </div>
      {isCard && (
        <label
          htmlFor={aiId}
          className="flex items-center gap-2 rounded-lg border border-line bg-page/70 px-3 py-2 text-xs text-slate-200 cursor-pointer select-none"
        >
          <input
            id={aiId}
            type="checkbox"
            checked={Boolean(item.isAi)}
            onChange={(e) => onItemChange({ ...item, isAi: e.target.checked })}
            className="h-4 w-4 rounded border-line bg-surface accent-orange-500 cursor-pointer"
          />
          <Bot className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
          <span>Yapay Zeka (AI) ile üretildi</span>
        </label>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" className="h-9" onClick={onClose}>
          İptal
        </Button>
        <Button variant="primary" type="submit" className="h-9 px-4" disabled={isBusy}>
          Kaydet
        </Button>
      </div>
    </form>
  </Modal>
  );
};

interface PendingVideoCardProps {
  item: VideoItem | KickClipItem;
  busyId: string | null;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onApprove: (id: string, edits: { title: string; uploader: string; village: FanartVillage }) => void;
  onReject: (item: VideoItem | KickClipItem) => void;
}

/**
 * Pending video card (#38, revision 1): the pending fanart card's shape with
 * the video domain's fields — title/uploader/village inline edits (D8
 * rename) applied on approve — and the link preview in place of the image:
 * all videos are links, nothing streams server-side, so the preview opens
 * the stored link in a new tab (no ?pending_video= endpoint exists).
 */
export const PendingVideoCard: React.FC<PendingVideoCardProps> = ({
  item,
  busyId,
  isSelected = false,
  onToggleSelect,
  onApprove,
  onReject,
}) => {
  const [title, setTitle] = useState(item.title);
  const [uploader, setUploader] = useState(item.uploader);
  const [village, setVillage] = useState<FanartVillage>(item.village);
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const isBusy = busyId === item.id;
  const thumbnailUrl = getVideoThumbnailUrl(item);

  return (
    <div
      className={`bg-page border rounded-xl overflow-hidden flex flex-col transition-colors ${
        isSelected ? 'border-orange-500 ring-1 ring-orange-500/40' : 'border-line/80'
      }`}
    >
      {/* Link preview — thumbnail when available, new tab only, no server-side playback */}
      <div className="relative aspect-video bg-surface overflow-hidden flex flex-col items-center justify-center gap-2 p-3">
        {thumbnailUrl && (
          <>
            <OptimizedImage
              src={thumbnailUrl}
              alt={item.title}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/55 pointer-events-none" />
          </>
        )}
        <div className="relative z-10 w-full flex items-center justify-between mb-auto">
          <span className="px-2 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-[10px] font-semibold text-orange-300 backdrop-blur-sm">
            Onay Bekliyor
          </span>
          {onToggleSelect && (
            <label className="h-6 w-6 rounded-md bg-page/90 border border-line flex items-center justify-center cursor-pointer">
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSelect(item.id)}
                aria-label={`${item.title} seç`}
                className="rounded border-line-soft bg-surface text-orange-500 focus:ring-orange-500"
              />
            </label>
          )}
        </div>
        <Play className="relative z-10 w-8 h-8 text-slate-200/80" />
        <a
          href={item.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Bağlantıyı yeni sekmede aç"
          className="relative z-10 max-w-full text-xs text-orange-400 hover:text-orange-300 inline-flex items-center gap-1 transition-colors mb-auto"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{item.linkUrl}</span>
        </a>
      </div>

      <div className="p-3 space-y-2 flex-1 flex flex-col">
        <input
          type="text"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Video başlığı"
          className="w-full h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <input
            type="text"
            value={uploader}
            maxLength={50}
            onChange={(e) => setUploader(e.target.value)}
            aria-label="Yükleyici"
            className="h-8 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
          />
          <select
            value={village}
            onChange={(e) => setVillage(e.target.value as FanartVillage)}
            aria-label="Köy"
            className="h-8 px-2 rounded-lg bg-surface border border-line text-xs text-slate-100"
          >
            {FANART_VILLAGES.map((v) => (
              <option key={v} value={v}>
                {VILLAGE_META[v].label}
              </option>
            ))}
          </select>
        </div>

        {item.description && (
          <p className="text-xs text-slate-400 line-clamp-2">
            <LinkifiedText text={item.description} />
          </p>
        )}

        <div className="text-[10px] text-slate-400 font-mono tabular-nums">
          {formatFanartDate(item.createdAt)}
        </div>

        <div className="mt-auto pt-1 grid grid-cols-2 gap-1.5">
          {isConfirmingReject ? (
            <>
              <Button
                variant="danger"
                className="h-8"
                disabled={isBusy}
                onClick={() => onReject(item)}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Evet, Reddet</span>
              </Button>
              <Button
                variant="secondary"
                className="h-8"
                disabled={isBusy}
                onClick={() => setIsConfirmingReject(false)}
              >
                <X className="w-3.5 h-3.5" />
                <span>İptal</span>
              </Button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy || !title.trim() || !uploader.trim()}
                onClick={() => onApprove(item.id, { title: title.trim(), uploader: uploader.trim(), village })}
                className="h-8 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Onayla</span>
              </button>
              <Button
                variant="danger"
                className="h-8"
                disabled={isBusy}
                onClick={() => setIsConfirmingReject(true)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reddet</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface VideoEditModalProps {
  item: VideoItem | KickClipItem;
  isBusy: boolean;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
  onItemChange: (next: VideoItem | KickClipItem) => void;
}

/**
 * Video edit dialog (#38): mirrors FanartEditModal with the D8 field rename
 * (Çizer→Yükleyici). The link itself is not editable — linkUrl is immutable
 * record metadata (videos.php PATCH update never touches it).
 */
export const VideoEditModal: React.FC<VideoEditModalProps> = ({
  item,
  isBusy,
  onClose,
  onSave,
  onItemChange,
}) => {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const uploaderId = `${baseId}-uploader`;
  const villageId = `${baseId}-village`;
  const descId = `${baseId}-desc`;
  const urlId = `${baseId}-url`;
  const submittedById = `${baseId}-submitted-by`;

  return (
  <Modal
    isOpen
    onClose={onClose}
    title="Video Bilgilerini Düzenle"
    icon={<Pencil className="w-4 h-4 text-orange-400" />}
    size="md"
  >
    <form onSubmit={onSave} className="p-4 space-y-3">
      <div>
        <label htmlFor={titleId} className="block text-xs font-semibold text-slate-300 mb-1">
          Başlık
        </label>
        <input
          id={titleId}
          type="text"
          required
          maxLength={80}
          value={item.title}
          onChange={(e) => onItemChange({ ...item, title: e.target.value })}
          className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={uploaderId} className="block text-xs font-semibold text-slate-300 mb-1">
            Yükleyici
          </label>
          <input
            id={uploaderId}
            type="text"
            required
            maxLength={50}
            value={item.uploader}
            onChange={(e) => onItemChange({ ...item, uploader: e.target.value })}
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
          />
        </div>
        <div>
          <label htmlFor={villageId} className="block text-xs font-semibold text-slate-300 mb-1">
            Köy
          </label>
          <select
            id={villageId}
            value={item.village}
            onChange={(e) =>
              onItemChange({ ...item, village: e.target.value as FanartVillage })
            }
            className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
          >
            {FANART_VILLAGES.map((v) => (
              <option key={v} value={v}>
                {VILLAGE_META[v].label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor={descId} className="block text-xs font-semibold text-slate-300 mb-1">
          Açıklama
        </label>
        <textarea
          id={descId}
          rows={2}
          maxLength={300}
          value={item.description ?? ''}
          onChange={(e) => onItemChange({ ...item, description: e.target.value })}
          className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 resize-none"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label htmlFor={urlId} className="block text-xs font-semibold text-slate-300 mb-1">
            Bağlantı (İsteğe Bağlı)
          </label>
          <input
            id={urlId}
            type="url"
            maxLength={300}
            value={item.creatorUrl ?? ''}
            onChange={(e) => onItemChange({ ...item, creatorUrl: e.target.value })}
            placeholder="https://..."
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
          />
        </div>
        {!('clipId' in item) && (
          <div>
            <label htmlFor={submittedById} className="block text-xs font-semibold text-slate-300 mb-1">
              Gönderen (Farklıysa)
            </label>
            <input
              id={submittedById}
              type="text"
              maxLength={50}
              value={item.submittedBy ?? ''}
              onChange={(e) => onItemChange({ ...item, submittedBy: e.target.value })}
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
            />
          </div>
        )}
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="secondary" className="h-9" onClick={onClose}>
          İptal
        </Button>
        <Button variant="primary" type="submit" className="h-9 px-4" disabled={isBusy}>
          Kaydet
        </Button>
      </div>
    </form>
  </Modal>
  );
};

interface PublishedVideoCardProps {
  item: VideoItem | KickClipItem;
  busyId: string | null;
  onEdit: (item: VideoItem | KickClipItem) => void;
  onDelete: (item: VideoItem | KickClipItem) => void;
  onRetryMirror?: (item: VideoItem) => void;
}

function getMirrorBadgeMeta(item: VideoItem | KickClipItem): {
  label: string;
  title?: string;
  className: string;
} | null {
  if ('clipId' in item) {
    return item.channelSlug
      ? {
          label: `@${item.channelSlug}`,
          title: `Kick kanalı: @${item.channelSlug}`,
          className: 'bg-page/90 border-line text-slate-200 font-mono',
        }
      : {
          label: 'Kick',
          title: 'Kick Klibi',
          className: 'bg-page/90 border-line text-slate-200',
        };
  }
  const hasStreamableSource = isStreamableUrl(item.originalLinkUrl ?? item.linkUrl);
  if (item.mirrorStatus === 'completed') {
    if (item.youtubeSyncStatus === 'pending') {
      return {
        label: 'YT Güncelleniyor',
        title: 'YouTube başlık/açıklama güncellemesi sırada',
        className: 'bg-orange-500/15 border-orange-500/40 text-orange-300',
      };
    }
    if (item.youtubeSyncStatus === 'failed') {
      return {
        label: item.youtubeSyncPermanent ? 'YT Güncelleme İptal' : 'YT Güncelleme Hatası',
        title: item.youtubeSyncError || 'YouTube başlık/açıklama güncellemesi başarısız oldu',
        className: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
      };
    }
    return {
      label: "YouTube'da",
      title: item.youtubeVideoId
        ? `YouTube arşivi: ${item.youtubeVideoId}`
        : "YouTube'a aktarıldı",
      className: 'bg-page/90 border-line text-slate-200',
    };
  }
  if (item.mirrorStatus === 'processing') {
    return {
      label: 'Aktarılıyor',
      title: "Streamable videosu YouTube'a aktarılıyor",
      className: 'bg-orange-500/15 border-orange-500/40 text-orange-300',
    };
  }
  if (item.mirrorStatus === 'pending') {
    return {
      label: 'Sırada',
      title: "YouTube aktarımı için sırada",
      className: 'bg-orange-500/15 border-orange-500/40 text-orange-300',
    };
  }
  if (item.mirrorStatus === 'failed') {
    return {
      label: item.mirrorPermanent ? 'Aktarım İptal' : 'Aktarım Hatası',
      title: item.mirrorError || 'YouTube aktarımı başarısız oldu',
      className: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
    };
  }
  if (hasStreamableSource) {
    return {
      label: 'Streamable',
      title: "Henüz YouTube'a aktarılmadı",
      className: 'bg-page/90 border-line text-slate-300',
    };
  }
  return null;
}

/**
 * Published video card (#38): the published fanart card's chrome (village
 * badge + edit/delete controls) with the placeholder tile — revision 1 has
 * no posters, so the tile is the play-overlay placeholder, and the whole
 * tile opens the stored link in a new tab (nothing streams server-side).
 */
export const PublishedVideoCard: React.FC<PublishedVideoCardProps> = ({
  item,
  busyId,
  onEdit,
  onDelete,
  onRetryMirror,
}) => {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
  const mirrorBadge = getMirrorBadgeMeta(item);
  const thumbnailUrl = getVideoThumbnailUrl(item);
  const canTriggerMirror =
    Boolean(onRetryMirror) &&
    !('clipId' in item) &&
    isStreamableUrl(item.originalLinkUrl ?? item.linkUrl) &&
    item.mirrorStatus !== 'completed' &&
    item.mirrorStatus !== 'processing';

  return (
    <article className="bg-page border border-line/80 rounded-xl overflow-hidden flex flex-col">
      <div className="relative aspect-video bg-surface overflow-hidden flex items-center justify-center">
        <a
          href={item.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Bağlantıyı yeni sekmede aç"
          className="relative w-full h-full flex items-center justify-center group"
        >
          {thumbnailUrl ? (
            <>
              <OptimizedImage
                src={thumbnailUrl}
                alt={item.title}
                loading="lazy"
                className="w-full h-full object-cover"
                fallbackNode={
                  <Play className="w-8 h-8 text-slate-600 hover:text-orange-400 transition-colors" />
                }
              />
              <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors flex items-center justify-center pointer-events-none">
                <Play className="w-8 h-8 text-white/90 group-hover:text-orange-400 transition-colors" />
              </div>
            </>
          ) : (
            <Play className="w-8 h-8 text-slate-600 hover:text-orange-400 transition-colors" />
          )}
        </a>
        <Badge
          variant="village"
          village={item.village}
          className="absolute top-2 left-2 rounded-md px-2 py-0.5 backdrop-blur-sm"
        >
          <VillageEmblem
            village={item.village === 'genel' ? 'all' : item.village}
            className="w-3 h-3"
          />
          {villageMeta.label}
        </Badge>
        {mirrorBadge && (
          <span
            title={mirrorBadge.title}
            className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-md border text-[10px] font-semibold backdrop-blur-sm ${mirrorBadge.className}`}
          >
            {mirrorBadge.label}
          </span>
        )}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {canTriggerMirror && onRetryMirror && !('clipId' in item) && (
            <button
              type="button"
              disabled={busyId === item.id}
              onClick={() => onRetryMirror(item)}
              title="YouTube'a aktarımı başlat / tekrar dene"
              aria-label={`${item.title} için YouTube aktarımını başlat`}
              className="h-7 w-7 rounded-lg bg-page/90 hover:bg-raised border border-line text-slate-200 inline-flex items-center justify-center disabled:opacity-40"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            title="Bilgileri düzenle"
            aria-label={`${item.title} düzenle`}
            className="h-7 w-7 rounded-lg bg-page/90 hover:bg-raised border border-line text-slate-200 inline-flex items-center justify-center"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          {isConfirmingDelete ? (
            <>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => onDelete(item)}
                aria-label={`${item.title} silmeyi onayla`}
                className="h-7 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Check className="w-3 h-3" />
                <span>Sil</span>
              </button>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => setIsConfirmingDelete(false)}
                aria-label="Silmeyi iptal et"
                className="h-7 w-7 rounded-lg bg-page/90 hover:bg-raised border border-line text-slate-300 inline-flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busyId === item.id}
              onClick={() => setIsConfirmingDelete(true)}
              title="Videoyu sil"
              aria-label={`${item.title} sil`}
              className="h-7 w-7 rounded-lg bg-page/90 hover:bg-rose-600 border border-line hover:border-rose-500 text-rose-300 hover:text-white inline-flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-2.5 space-y-0.5">
        <div className="text-xs font-bold text-slate-100 truncate">
          {item.title}
        </div>
        <div className="text-xs text-orange-400 truncate">{item.uploader}</div>
      </div>
    </article>
  );
};

export const AdminPage: React.FC<AdminPageProps> = ({
  rosterStreams,
  onStreamersChange,
  onNavigate,
  onNotify,
  onSessionChange,
  externalRefreshKey = 0,
  onPendingMutated,
}) => {
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;
  const onPendingMutatedRef = useRef(onPendingMutated);
  onPendingMutatedRef.current = onPendingMutated;
  const [session, setSession] = useState<AdminSession>({
    authenticated: false,
    configured: true,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('streamers');

  // Medya tab (#38): one type filter over the three pending queues — the
  // default queue is Eserler (the D1 tab order's first category).
  const [medyaType, setMedyaType] = useState<AdminMediaType>('fanart');
  const [suggestions, setSuggestions] = useState<ChannelSuggestion[]>([]);
  const [pendingFanart, setPendingFanart] = useState<FanartItem[]>([]);
  const [galleryFanart, setGalleryFanart] = useState<FanartItem[]>([]);
  const [pendingScreenshots, setPendingScreenshots] = useState<FanartItem[]>([]);
  const [galleryScreenshots, setGalleryScreenshots] = useState<FanartItem[]>([]);
  const [pendingAi, setPendingAi] = useState<FanartItem[]>([]);
  const [galleryAi, setGalleryAi] = useState<FanartItem[]>([]);
  const [pendingVideos, setPendingVideos] = useState<VideoItem[]>([]);
  const [galleryVideos, setGalleryVideos] = useState<VideoItem[]>([]);
  const [pendingClips, setPendingClips] = useState<KickClipItem[]>([]);
  const [galleryClips, setGalleryClips] = useState<KickClipItem[]>([]);
  const [pendingCards, setPendingCards] = useState<CardItem[]>([]);
  const [galleryCards, setGalleryCards] = useState<CardItem[]>([]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const [confirmBulkReject, setConfirmBulkReject] = useState(false);
  const [confirmDeletePublishedId, setConfirmDeletePublishedId] = useState<string | null>(null);
  const [selectedPendingIds, setSelectedPendingIds] = useState<Set<string>>(() => new Set());
  const [suggestionSearch, setSuggestionSearch] = useState('');
  const [medyaSearch, setMedyaSearch] = useState('');
  const [medyaVillageFilter, setMedyaVillageFilter] = useState<FanartVillage | 'all'>('all');
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  // The image edit modal is shared by the image types (fanart, screenshots,
  // cards) — the domain is captured when it opens, so switching the type pill
  // mid-edit cannot redirect the save to the wrong endpoint.
  const [editingImage, setEditingImage] = useState<{
    type: 'fanart' | 'screenshots' | 'ai' | 'cards';
    item: FanartItem | CardItem;
  } | null>(null);
  const [editingVideo, setEditingVideo] = useState<{
    type: 'videos' | 'clips';
    item: VideoItem | KickClipItem;
  } | null>(null);

  const notify = useCallback(
    (type: ToastMessage['type'], message: string) => {
      onNotify({ id: `admin-${Date.now()}`, type, message });
    },
    [onNotify]
  );

  const loadAdminData = useCallback(async () => {
    const [
      nextSuggestions,
      nextPendingFanart,
      nextGalleryFanart,
      nextPendingScreenshots,
      nextGalleryScreenshots,
      nextPendingAi,
      nextGalleryAi,
      nextPendingVideos,
      nextGalleryVideos,
      nextPendingClips,
      nextGalleryClips,
      nextPendingCards,
      nextGalleryCards,
    ] = await Promise.all([
      fetchChannelSuggestions(),
      MEDYA_QUEUE_SERVICES.fanart.fetchPending(),
      fetchGallery('all'),
      MEDYA_QUEUE_SERVICES.screenshots.fetchPending(),
      fetchScreenshotGallery('all'),
      MEDYA_QUEUE_SERVICES.ai.fetchPending(),
      fetchAiImageGallery('all'),
      MEDYA_QUEUE_SERVICES.videos.fetchPending(),
      listVideos('all'),
      MEDYA_QUEUE_SERVICES.clips.fetchPending(),
      listClips('all'),
      MEDYA_QUEUE_SERVICES.cards.fetchPending(),
      fetchCardGallery('all'),
    ]);
    setSuggestions(nextSuggestions);
    setPendingFanart(nextPendingFanart);
    setGalleryFanart(nextGalleryFanart);
    setPendingScreenshots(nextPendingScreenshots);
    setGalleryScreenshots(nextGalleryScreenshots);
    setPendingAi(nextPendingAi);
    setGalleryAi(nextGalleryAi);
    setPendingVideos(nextPendingVideos);
    setGalleryVideos(nextGalleryVideos);
    setPendingClips(nextPendingClips);
    setGalleryClips(nextGalleryClips);
    setPendingCards(nextPendingCards);
    setGalleryCards(nextGalleryCards);
  }, []);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const auth = await getAdminSession();
      setSession(auth);
      onSessionChangeRef.current?.(auth);
      if (auth.authenticated) {
        await loadAdminData();
      } else {
        setSuggestions([]);
        setPendingFanart([]);
        setGalleryFanart([]);
        setPendingScreenshots([]);
        setGalleryScreenshots([]);
        setPendingAi([]);
        setGalleryAi([]);
        setPendingVideos([]);
        setGalleryVideos([]);
        setPendingClips([]);
        setGalleryClips([]);
        setPendingCards([]);
        setGalleryCards([]);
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

  // Re-sync lists when a pending upload was moderated from a notification card.
  const handledRefreshKeyRef = useRef(externalRefreshKey);
  useEffect(() => {
    if (handledRefreshKeyRef.current === externalRefreshKey) return;
    handledRefreshKeyRef.current = externalRefreshKey;
    loadAdminData().catch(() => {
      // background resync; the next manual refresh surfaces errors
    });
  }, [externalRefreshKey, loadAdminData]);

  const pendingTotal =
    pendingFanart.length +
    pendingScreenshots.length +
    pendingAi.length +
    pendingVideos.length +
    pendingClips.length +
    pendingCards.length;
  const previousPendingTotalRef = useRef(pendingTotal);
  useEffect(() => {
    if (previousPendingTotalRef.current === pendingTotal) return;
    previousPendingTotalRef.current = pendingTotal;
    onPendingMutatedRef.current?.();
  }, [pendingTotal]);

  const handleAuthSuccess = async (nextSession: AdminSession) => {
    setSession(nextSession);
    onSessionChangeRef.current?.(nextSession);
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
      onSessionChangeRef.current?.(next);
      setSuggestions([]);
      setPendingFanart([]);
      setGalleryFanart([]);
      setPendingScreenshots([]);
      setGalleryScreenshots([]);
      setPendingAi([]);
      setGalleryAi([]);
      setPendingVideos([]);
      setGalleryVideos([]);
      setPendingClips([]);
      setGalleryClips([]);
      setPendingCards([]);
      setGalleryCards([]);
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

  // Direct uploads (admin-only surfaces): the modal's type picks the target
  // queue; admin submissions auto-approve server-side, so the result always
  // lands in the published gallery.
  const handleUploadedFanart = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    setGalleryFanart((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan galeriye yayınlandı.`);
  };

  const handleUploadedScreenshot = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    setGalleryScreenshots((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan galeriye yayınlandı.`);
  };

  const handleUploadedAi = (result: FanartUploadResult) => {
    setIsUploadOpen(false);
    setGalleryAi((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan galeriye yayınlandı.`);
  };

  const handleUploadedVideo = (result: VideoUploadResult) => {
    setIsUploadOpen(false);
    setGalleryVideos((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan galeriye yayınlandı.`);
  };

  const handleUploadedClip = (result: KickClipUploadResult) => {
    setIsUploadOpen(false);
    setGalleryClips((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan klipler sayfasına yayınlandı.`);
  };

  const handleUploadedCard = (result: CardUploadResult) => {
    setIsUploadOpen(false);
    setGalleryCards((prev) => [result.item, ...prev]);
    notify('success', `"${result.item.title}" doğrudan kart galerisine yayınlandı.`);
  };

  // One approval path across the queues (#38): the domain service and
  // the state slots are chosen by type; the queue cards pass their own
  // metadata edits (artist for images/cards, uploader for videos/clips — D8).
  const handleApproveMedia = async (
    type: AdminMediaType,
    id: string,
    edits: FanartMetadataUpdate | CardMetadataUpdate | VideoMetadataUpdate
  ) => {
    setBusyId(id);
    try {
      const approved = await MEDYA_QUEUE_SERVICES[type].approve(id, edits);
      if (type === 'clips') {
        setPendingClips((prev) => prev.filter((p) => p.id !== id));
        setGalleryClips((prev) => [approved as KickClipItem, ...prev]);
      } else if (type === 'videos') {
        setPendingVideos((prev) => prev.filter((p) => p.id !== id));
        setGalleryVideos((prev) => [approved as VideoItem, ...prev]);
      } else if (type === 'cards') {
        setPendingCards((prev) => prev.filter((p) => p.id !== id));
        setGalleryCards((prev) => [approved as CardItem, ...prev]);
      } else if (type === 'screenshots') {
        setPendingScreenshots((prev) => prev.filter((p) => p.id !== id));
        setGalleryScreenshots((prev) => [approved as FanartItem, ...prev]);
      } else if (type === 'ai') {
        setPendingAi((prev) => prev.filter((p) => p.id !== id));
        setGalleryAi((prev) => [approved as FanartItem, ...prev]);
      } else {
        setPendingFanart((prev) => prev.filter((p) => p.id !== id));
        setGalleryFanart((prev) => [approved as FanartItem, ...prev]);
      }
      notify('success', `"${approved.title}" onaylandı ve galeriye eklendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Onaylama başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  // One removal path (reject from a pending queue, delete from the published
  // gallery) across the queues (#38): the queue vocabulary differs per
  // type, the busy gate and the server call flow do not.
  const handleDeleteMedia = async (
    type: AdminMediaType,
    item: FanartItem | CardItem | VideoItem | KickClipItem,
    scope: 'approved' | 'pending'
  ) => {
    setBusyId(item.id);
    try {
      await MEDYA_QUEUE_SERVICES[type].remove(item.id, scope);
      if (scope === 'pending') {
        if (type === 'clips') {
          setPendingClips((prev) => prev.filter((p) => p.id !== item.id));
        } else if (type === 'videos') {
          setPendingVideos((prev) => prev.filter((p) => p.id !== item.id));
        } else if (type === 'cards') {
          setPendingCards((prev) => prev.filter((p) => p.id !== item.id));
        } else if (type === 'screenshots') {
          setPendingScreenshots((prev) => prev.filter((p) => p.id !== item.id));
        } else if (type === 'ai') {
          setPendingAi((prev) => prev.filter((p) => p.id !== item.id));
        } else {
          setPendingFanart((prev) => prev.filter((p) => p.id !== item.id));
        }
        notify('info', MEDYA_ADMIN_TYPES[type].rejectedToast);
      } else {
        if (type === 'clips') {
          setGalleryClips((prev) => prev.filter((g) => g.id !== item.id));
        } else if (type === 'videos') {
          setGalleryVideos((prev) => prev.filter((g) => g.id !== item.id));
        } else if (type === 'cards') {
          setGalleryCards((prev) => prev.filter((g) => g.id !== item.id));
        } else if (type === 'screenshots') {
          setGalleryScreenshots((prev) => prev.filter((g) => g.id !== item.id));
        } else if (type === 'ai') {
          setGalleryAi((prev) => prev.filter((g) => g.id !== item.id));
        } else {
          setGalleryFanart((prev) => prev.filter((g) => g.id !== item.id));
        }
        notify('info', `"${item.title}" galeriden kaldırıldı.`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Silme işlemi başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveImageEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingImage) return;
    const { type, item } = editingImage;
    setBusyId(item.id);
    try {
      const cardItem = item as CardItem;
      const updated = await MEDYA_QUEUE_SERVICES[type].update(item.id, {
        title: item.title,
        artist: item.artist,
        village: item.village,
        description: item.description ?? '',
        creatorUrl: item.creatorUrl ?? '',
        isAi: Boolean(item.isAi),
        ...(type === 'cards'
          ? {
              cardCode: cardItem.cardCode ?? '',
              cardLevel: cardItem.cardLevel ?? '',
              cardSubtitle: cardItem.cardSubtitle ?? '',
            }
          : {}),
      });
      if (type === 'cards') {
        setGalleryCards((prev) =>
          prev.map((g) => (g.id === updated.id ? (updated as CardItem) : g))
        );
      } else if (type === 'screenshots') {
        setGalleryScreenshots((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
      } else if (type === 'ai') {
        setGalleryAi((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
      } else {
        setGalleryFanart((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      }
      setEditingImage(null);
      notify('success', `"${updated.title}" güncellendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Güncelleme başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  const togglePendingSelect = (id: string) => {
    setConfirmBulkReject(false);
    setSelectedPendingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkModeration = async (action: 'bulk_approve' | 'bulk_reject') => {
    const ids = Array.from(selectedPendingIds);
    if (ids.length === 0 || isBulkBusy) return;
    setConfirmBulkReject(false);
    setIsBulkBusy(true);
    try {
      const res = await MEDYA_QUEUE_SERVICES[medyaType].bulkModerate(action, ids);
      if (action === 'bulk_reject') {
        const deletedSet = new Set(res.deleted ?? ids);
        if (medyaType === 'clips') setPendingClips((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        else if (medyaType === 'videos') setPendingVideos((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        else if (medyaType === 'cards') setPendingCards((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        else if (medyaType === 'screenshots') setPendingScreenshots((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        else setPendingFanart((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        notify('info', `${deletedSet.size} bekleyen öğe reddedildi.`);
      } else {
        const approvedList = res.approved ?? [];
        const approvedIds = new Set(approvedList.map((a) => a.id));
        if (medyaType === 'clips') {
          setPendingClips((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryClips((prev) => [...(approvedList as KickClipItem[]), ...prev]);
        } else if (medyaType === 'videos') {
          setPendingVideos((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryVideos((prev) => [...(approvedList as VideoItem[]), ...prev]);
        } else if (medyaType === 'cards') {
          setPendingCards((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryCards((prev) => [...(approvedList as CardItem[]), ...prev]);
        } else if (medyaType === 'screenshots') {
          setPendingScreenshots((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryScreenshots((prev) => [...(approvedList as FanartItem[]), ...prev]);
        } else if (medyaType === 'ai') {
          setPendingAi((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryAi((prev) => [...(approvedList as FanartItem[]), ...prev]);
        } else {
          setPendingFanart((prev) => prev.filter((p) => !approvedIds.has(p.id)));
          setGalleryFanart((prev) => [...(approvedList as FanartItem[]), ...prev]);
        }
        notify('success', `${approvedList.length} bekleyen öğe onaylandı.`);
      }
      setSelectedPendingIds(new Set());
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Toplu işlem başarısız.');
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleRetryVideoMirror = async (item: VideoItem) => {
    setBusyId(item.id);
    try {
      const updated = await MEDYA_QUEUE_SERVICES.videos.retryMirror(item.id);
      setGalleryVideos((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      notify('success', `"${updated.title}" YouTube aktarım sırasına alındı.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'YouTube aktarımı başlatılamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveVideoEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo) return;
    const { type, item } = editingVideo;
    setBusyId(item.id);
    try {
      const updated = await MEDYA_QUEUE_SERVICES[type].update(item.id, {
        title: item.title,
        uploader: item.uploader,
        village: item.village,
        description: item.description ?? '',
        creatorUrl: item.creatorUrl ?? '',
        ...(type === 'videos' ? { submittedBy: (item as VideoItem).submittedBy ?? '' } : {}),
      });
      if (type === 'clips') {
        setGalleryClips((prev) =>
          prev.map((c) => (c.id === updated.id ? (updated as KickClipItem) : c))
        );
      } else {
        setGalleryVideos((prev) =>
          prev.map((v) => (v.id === updated.id ? (updated as VideoItem) : v))
        );
      }
      setEditingVideo(null);
      notify('success', `"${updated.title}" güncellendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Güncelleme başarısız.');
    } finally {
      setBusyId(null);
    }
  };

  const medyaMeta = MEDYA_ADMIN_TYPES[medyaType];
  const isVideoType = medyaType === 'videos';
  const isClipType = medyaType === 'clips';
  const isCardType = medyaType === 'cards';
  const isImageType = !isVideoType && !isClipType;
  const pendingImageItems: (FanartItem | CardItem)[] = isCardType
    ? pendingCards
    : medyaType === 'screenshots'
      ? pendingScreenshots
      : medyaType === 'ai'
        ? pendingAi
        : pendingFanart;
  const publishedImageItems: (FanartItem | CardItem)[] = isCardType
    ? galleryCards
    : medyaType === 'screenshots'
      ? galleryScreenshots
      : medyaType === 'ai'
        ? galleryAi
        : galleryFanart;
  const pendingVideoOrClipItems: (VideoItem | KickClipItem)[] = isClipType
    ? pendingClips
    : pendingVideos;
  const publishedVideoOrClipItems: (VideoItem | KickClipItem)[] = isClipType
    ? galleryClips
    : galleryVideos;
  const pendingItems: (FanartItem | VideoItem | KickClipItem)[] = isImageType
    ? pendingImageItems
    : pendingVideoOrClipItems;
  const publishedItems: (FanartItem | VideoItem | KickClipItem)[] = isImageType
    ? publishedImageItems
    : publishedVideoOrClipItems;

  const filteredSuggestions = useMemo(() => {
    const q = suggestionSearch.trim().toLowerCase();
    if (!q) return suggestions;
    return suggestions.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.channel.toLowerCase().includes(q) ||
        (s.roleTag ?? '').toLowerCase().includes(q)
    );
  }, [suggestions, suggestionSearch]);

  const filteredPublishedImageItems = useMemo(() => {
    const q = medyaSearch.trim().toLowerCase();
    return publishedImageItems.filter((item) => {
      if (medyaVillageFilter !== 'all' && item.village !== medyaVillageFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [publishedImageItems, medyaVillageFilter, medyaSearch]);

  const filteredPublishedVideoOrClipItems = useMemo(() => {
    const q = medyaSearch.trim().toLowerCase();
    return publishedVideoOrClipItems.filter((item) => {
      if (medyaVillageFilter !== 'all' && item.village !== medyaVillageFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.uploader.toLowerCase().includes(q) ||
        ('channelSlug' in item && (item.channelSlug ?? '').toLowerCase().includes(q)) ||
        (item.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [publishedVideoOrClipItems, medyaVillageFilter, medyaSearch]);

  const filteredPublishedItems = isImageType
    ? filteredPublishedImageItems
    : filteredPublishedVideoOrClipItems;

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
        <div className="w-full max-w-md bg-surface border border-line rounded-2xl p-6 space-y-4">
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
            Yayıncı kadrosunu düzenlemek, kanal önerilerini onaylamak ve medya galerilerini yönetmek için giriş yapın.
          </p>
          <AdminAuthForm configured={session.configured} onSuccess={handleAuthSuccess} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-page">
      {/* Dedicated Admin Top Bar */}
      <header className="h-12 bg-surface border-b border-line/80 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield className="w-4 h-4 text-orange-400 shrink-0" />
          <h1 className="text-sm font-bold text-slate-100 naruto-title truncate">
            Artline Yönetim Paneli
          </h1>
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-black/25 border border-line text-[11px] font-semibold text-slate-300">
            {session.username}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Route links removed: the nav rail owns navigation on the admin
              route too (spec: docs/redesign-from-scratch.md §3.4). */}
          <button
            type="button"
            onClick={refreshAll}
            title="Yenile"
            aria-label="Verileri yenile"
            className="h-8 w-8 rounded-lg bg-page hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-8 px-2.5 rounded-lg bg-page hover:bg-rose-500/15 border border-line hover:border-rose-500/40 text-xs font-semibold text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors"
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
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/70">
            <AdminTabBar
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              rosterCount={rosterStreams.length}
              suggestionsCount={suggestions.length}
              medyaPendingCount={
                pendingFanart.length +
                pendingScreenshots.length +
                pendingAi.length +
                pendingVideos.length +
                pendingClips.length +
                pendingCards.length
              }
            />

            {activeTab === 'medya' && (
              <Button onClick={() => setIsUploadOpen(true)} className="h-9">
                <Upload className="w-3.5 h-3.5" />
                <span>{medyaMeta.uploadLabel}</span>
              </Button>
            )}
          </div>

          {activeTab === 'streamers' && (
            <div className="p-4 rounded-2xl bg-surface/90 border border-line/80">
              <StreamerAdminPanel
                rosterStreams={rosterStreams}
                onStreamersChange={onStreamersChange}
                onNotify={onNotify}
              />
            </div>
          )}

          {activeTab === 'suggestions' && (
            <section className="p-4 rounded-2xl bg-surface/90 border border-line/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-100">
                    Onay Bekleyen Kanal Önerileri ({suggestions.length})
                  </h2>
                  <span className="text-xs text-slate-400">
                    Onaylanan kanallar doğrudan streamers.json kadrosuna eklenir.
                  </span>
                </div>
                {suggestions.length > 0 && (
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={suggestionSearch}
                      onChange={(e) => setSuggestionSearch(e.target.value)}
                      placeholder="Öneri veya kanal ara..."
                      aria-label="Kanal önerilerinde ara"
                      className="w-full h-8 pl-8 pr-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                )}
              </div>

              {suggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
                  Şu anda onay bekleyen kanal önerisi bulunmuyor.
                </div>
              ) : filteredSuggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
                  Aramayla eşleşen kanal önerisi bulunamadı.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredSuggestions.map((suggestion) => (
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

          {activeTab === 'medya' && (
            <div className="space-y-5">
              {/* Type filter — Eserler | Ekran Görüntüleri | Videolar (#38, D10).
                  Counts ride the pills (admin tab convention: the number is
                  always visible so empty queues are distinguishable from
                  unvisited ones). */}
              <div className="flex flex-wrap items-center gap-1.5">
                {MEDYA_ADMIN_TYPE_ORDER.map((typeId) => {
                  const typeMeta = MEDYA_ADMIN_TYPES[typeId];
                  const count =
                    typeId === 'clips'
                      ? pendingClips.length
                      : typeId === 'videos'
                        ? pendingVideos.length
                        : typeId === 'cards'
                          ? pendingCards.length
                          : typeId === 'screenshots'
                            ? pendingScreenshots.length
                            : typeId === 'ai'
                              ? pendingAi.length
                              : pendingFanart.length;
                  return (
                    <button
                      key={typeId}
                      type="button"
                      onClick={() => {
                        setMedyaType(typeId);
                        setSelectedPendingIds(new Set());
                        setConfirmBulkReject(false);
                        setConfirmDeletePublishedId(null);
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        medyaType === typeId
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-raised'
                      }`}
                    >
                      <span>{typeMeta.label}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Pending queue for the active type */}
              <section className="p-4 rounded-2xl bg-surface/90 border border-orange-500/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-100">
                      {medyaMeta.pendingTitle} ({pendingItems.length})
                    </h2>
                    <span className="text-xs text-slate-400">{medyaMeta.pendingHint}</span>
                  </div>
                  {pendingItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedPendingIds.size === pendingItems.length) {
                            setSelectedPendingIds(new Set());
                          } else {
                            setSelectedPendingIds(new Set(pendingItems.map((i) => i.id)));
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg bg-page hover:bg-raised border border-line text-xs font-semibold text-slate-200 transition-colors"
                      >
                        {selectedPendingIds.size === pendingItems.length
                          ? 'Seçimi Temizle'
                          : 'Tümünü Seç'}
                      </button>
                      {selectedPendingIds.size > 0 && (
                        <>
                          <button
                            type="button"
                            disabled={isBulkBusy}
                            onClick={() => handleBulkModeration('bulk_approve')}
                            className="h-8 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Seçilenleri Onayla ({selectedPendingIds.size})</span>
                          </button>
                          {confirmBulkReject ? (
                            <>
                              <Button
                                variant="danger"
                                className="h-8"
                                disabled={isBulkBusy}
                                onClick={() => handleBulkModeration('bulk_reject')}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Evet, {selectedPendingIds.size} Öğeyi Reddet</span>
                              </Button>
                              <Button
                                variant="secondary"
                                className="h-8"
                                disabled={isBulkBusy}
                                onClick={() => setConfirmBulkReject(false)}
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>İptal</span>
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="danger"
                              className="h-8"
                              disabled={isBulkBusy}
                              onClick={() => setConfirmBulkReject(true)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Seçilenleri Reddet ({selectedPendingIds.size})</span>
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {pendingItems.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
                    {medyaMeta.pendingEmpty}
                  </div>
                ) : !isImageType ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {pendingVideoOrClipItems.map((item) => (
                      <PendingVideoCard
                        key={item.id}
                        item={item}
                        busyId={busyId}
                        isSelected={selectedPendingIds.has(item.id)}
                        onToggleSelect={togglePendingSelect}
                        onApprove={(id, edits) => handleApproveMedia(medyaType, id, edits)}
                        onReject={(target) => handleDeleteMedia(medyaType, target, 'pending')}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {pendingImageItems.map((item) => (
                      <PendingFanartCard
                        key={item.id}
                        item={item}
                        busyId={busyId}
                        isSelected={selectedPendingIds.has(item.id)}
                        onToggleSelect={togglePendingSelect}
                        onApprove={(id, edits) => handleApproveMedia(medyaType, id, edits)}
                        onReject={(target) => handleDeleteMedia(medyaType, target, 'pending')}
                        isCard={isCardType}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Published management for the active type */}
              <section className="p-4 rounded-2xl bg-surface/90 border border-line/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-100">
                    {medyaMeta.publishedTitle} ({publishedItems.length})
                  </h2>
                  {publishedItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', ...FANART_VILLAGES] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setMedyaVillageFilter(v)}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                            medyaVillageFilter === v
                              ? 'bg-orange-500 text-white border-orange-400'
                              : 'bg-page border-line text-slate-300 hover:bg-raised'
                          }`}
                        >
                          {VILLAGE_META[v].label}
                        </button>
                      ))}
                      <div className="relative flex-1 sm:w-52">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={medyaSearch}
                          onChange={(e) => setMedyaSearch(e.target.value)}
                          placeholder="Başlık veya üretici ara..."
                          aria-label="Yayındaki medyada ara"
                          className="w-full h-8 pl-8 pr-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {publishedItems.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
                    {medyaMeta.publishedEmpty}
                  </div>
                ) : filteredPublishedItems.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
                    Filtre veya aramayla eşleşen içerik bulunamadı.
                  </div>
                ) : !isImageType ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredPublishedVideoOrClipItems.map((item) => (
                      <PublishedVideoCard
                        key={item.id}
                        item={item}
                        busyId={busyId}
                        onEdit={(target) =>
                          setEditingVideo({
                            type: isClipType ? 'clips' : 'videos',
                            item: { ...target },
                          })
                        }
                        onDelete={(target) => handleDeleteMedia(medyaType, target, 'approved')}
                        onRetryMirror={isVideoType ? handleRetryVideoMirror : undefined}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredPublishedImageItems.map((item) => {
                      const villageMeta = VILLAGE_META[item.village] ?? VILLAGE_META.genel;
                      const isConfirmingDelete = confirmDeletePublishedId === item.id;
                      return (
                        <article
                          key={item.id}
                          className="bg-page border border-line/80 rounded-xl overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/3] bg-surface overflow-hidden">
                            <OptimizedImage
                              src={item.thumbUrl || item.url}
                              fallbackSrc={item.thumbUrl ? item.url : null}
                              alt={item.title}
                              width={item.width ?? undefined}
                              height={item.height ?? undefined}
                              loading="lazy"
                              className="w-full h-full object-cover"
                              fallbackNode={
                                <div className="w-full h-full flex items-center justify-center bg-surface">
                                  <ImageIcon className="w-6 h-6 text-slate-600" />
                                </div>
                              }
                            />
                            <Badge
                              variant="village"
                              village={item.village}
                              className="absolute top-2 left-2 rounded-md px-2 py-0.5 backdrop-blur-sm"
                            >
                              <VillageEmblem
                                village={item.village === 'genel' ? 'all' : item.village}
                                className="w-3 h-3"
                              />
                              {villageMeta.label}
                            </Badge>
                            {item.isAi && (
                              <span
                                title={item.aiSource ? `Yapay Zeka (${item.aiSource})` : 'Yapay Zeka (AI)'}
                                className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-page/85 border border-white/20 text-[10px] font-bold text-slate-200 inline-flex items-center gap-1 backdrop-blur-sm"
                              >
                                <Bot className="w-3 h-3 text-orange-400" aria-hidden="true" />
                                <span>AI</span>
                              </span>
                            )}
                            <div className="absolute top-2 right-2 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingImage({
                                    type: isCardType
                                      ? 'cards'
                                      : medyaType === 'screenshots'
                                        ? 'screenshots'
                                        : medyaType === 'ai'
                                          ? 'ai'
                                          : 'fanart',
                                    item: { ...item },
                                  })
                                }
                                title="Bilgileri düzenle"
                                aria-label={`${item.title} düzenle`}
                                className="h-7 w-7 rounded-lg bg-page/90 hover:bg-raised border border-line text-slate-200 inline-flex items-center justify-center"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {isConfirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => {
                                      setConfirmDeletePublishedId(null);
                                      handleDeleteMedia(medyaType, item, 'approved');
                                    }}
                                    aria-label={`${item.title} silmeyi onayla`}
                                    className="h-7 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Sil</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={() => setConfirmDeletePublishedId(null)}
                                    aria-label="Silmeyi iptal et"
                                    className="h-7 w-7 rounded-lg bg-page/90 hover:bg-raised border border-line text-slate-300 inline-flex items-center justify-center"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => setConfirmDeletePublishedId(item.id)}
                                  title="Eseri sil"
                                  aria-label={`${item.title} sil`}
                                  className="h-7 w-7 rounded-lg bg-page/90 hover:bg-rose-600 border border-line hover:border-rose-500 text-rose-300 hover:text-white inline-flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="p-2.5 space-y-0.5">
                            <div className="text-xs font-bold text-slate-100 truncate">
                              {item.title}
                            </div>
                            <div className="text-xs text-orange-400 truncate">{item.artist}</div>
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
        isOpen={isUploadOpen && isImageType && !isCardType}
        isAdmin={true}
        source={
          medyaType === 'screenshots' ? 'screenshots' : medyaType === 'ai' ? 'ai' : 'fanart'
        }
        onClose={() => setIsUploadOpen(false)}
        onUploaded={
          medyaType === 'screenshots'
            ? handleUploadedScreenshot
            : medyaType === 'ai'
              ? handleUploadedAi
              : handleUploadedFanart
        }
      />

      <CardUploadModal
        isOpen={isUploadOpen && isCardType}
        isAdmin={true}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploadedCard}
      />

      <VideoUploadModal
        isOpen={isUploadOpen && isVideoType}
        isAdmin={true}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploadedVideo}
      />

      <ClipUploadModal
        isOpen={isUploadOpen && isClipType}
        isAdmin={true}
        onClose={() => setIsUploadOpen(false)}
        onUploaded={handleUploadedClip}
      />

      {editingImage && (
        <FanartEditModal
          item={editingImage.item}
          isCard={editingImage.type === 'cards'}
          isBusy={busyId === editingImage.item.id}
          onClose={() => setEditingImage(null)}
          onSave={handleSaveImageEdit}
          onItemChange={(next) =>
            setEditingImage((prev) => (prev ? { ...prev, item: next } : prev))
          }
        />
      )}

      {editingVideo && (
        <VideoEditModal
          item={editingVideo.item}
          isBusy={busyId === editingVideo.item.id}
          onClose={() => setEditingVideo(null)}
          onSave={handleSaveVideoEdit}
          onItemChange={(next) =>
            setEditingVideo((prev) => (prev ? { ...prev, item: next } : prev))
          }
        />
      )}
    </div>
  );
};
