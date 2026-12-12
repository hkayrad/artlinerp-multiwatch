import React, { useState } from 'react';
import { Bell, Check, Clapperboard, ExternalLink, Pencil, Video, X } from 'lucide-react';
import type { AdminNotificationItem } from '../types/adminNotifications';
import { UPLOAD_TYPE_LABELS } from '../services/notifications';
import { VILLAGE_META } from '../utils/villageMeta';
import { OptimizedImage } from './OptimizedImage';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { LinkifiedText } from './ui/LinkifiedText';
import { Modal } from './ui/Modal';
import { MAX_FLOATING_CARDS } from '../hooks/useAdminNotifications';

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return 'az önce';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  return `${Math.round(hours / 24)} gün önce`;
}

const PreviewThumb: React.FC<{ item: AdminNotificationItem; onOpen: () => void }> = ({
  item,
  onOpen,
}) => {
  const front = item.thumbUrl || item.url;
  const back = item.backThumbUrl || item.backUrl;
  const FallbackIcon = item.type === 'clips' ? Clapperboard : Video;
  const fallback = (
    <span className="flex h-full w-full items-center justify-center bg-raised text-slate-500">
      <FallbackIcon className="w-6 h-6" />
    </span>
  );
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${item.title} önizlemesini büyüt`}
      className="flex shrink-0 gap-1 overflow-hidden rounded-lg border border-line/70 bg-page"
    >
      <span className="block h-20 w-20 overflow-hidden">
        {front ? (
          <OptimizedImage
            src={front}
            alt={item.title}
            className="h-full w-full object-cover"
            fallbackNode={fallback}
          />
        ) : (
          fallback
        )}
      </span>
      {back && (
        <span className="block h-20 w-20 overflow-hidden border-l border-line/70">
          <OptimizedImage src={back} alt={`${item.title} (arka)`} className="h-full w-full object-cover" />
        </span>
      )}
    </button>
  );
};

interface NotificationPreviewCardProps {
  item: AdminNotificationItem;
  busy: boolean;
  onAccept: (item: AdminNotificationItem) => void;
  onReject: (item: AdminNotificationItem) => void;
  onEdit: () => void;
  /** Floating cards only; inbox rows have no close button. */
  onDismiss?: (key: string) => void;
}

export const NotificationPreviewCard: React.FC<NotificationPreviewCardProps> = ({
  item,
  busy,
  onAccept,
  onReject,
  onEdit,
  onDismiss,
}) => {
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const villageLabel = VILLAGE_META[item.village]?.label ?? item.village;

  return (
    <div className="rounded-xl border border-line/70 bg-surface p-3 shadow-xl shadow-black/40">
      <div className="flex gap-3">
        <PreviewThumb item={item} onOpen={() => setIsPreviewOpen(true)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral" className="text-[10px] px-1.5 py-0.5 rounded">
                {UPLOAD_TYPE_LABELS[item.type]}
              </Badge>
              {item.isAi && (
                <Badge variant="neutral" className="text-[10px] px-1.5 py-0.5 rounded">
                  Yapay Zeka
                </Badge>
              )}
              <Badge variant="village" village={item.village} className="text-[10px] px-1.5 py-0.5 rounded">
                {villageLabel}
              </Badge>
            </div>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(item.key)}
                aria-label="Bildirimi kapat"
                className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-raised hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="mt-1 truncate text-sm font-bold text-slate-100">{item.title}</p>
          <p className="truncate text-xs text-slate-400">
            {item.creator}
            {item.cardCode ? ` · ${item.cardCode}` : ''}
            {item.cardLevel ? ` · ${item.cardLevel}` : ''}
            {formatRelativeTime(item.createdAt) ? ` · ${formatRelativeTime(item.createdAt)}` : ''}
          </p>
          {item.description && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">
              <LinkifiedText text={item.description} />
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        {confirmingReject ? (
          <>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setConfirmingReject(false);
                onReject(item);
              }}
              className="h-8 px-3 text-xs rounded-lg"
            >
              Evet, Reddet
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirmingReject(false)}
              className="h-8 px-3 text-xs rounded-lg"
            >
              İptal
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={busy}
              onClick={() => onAccept(item)}
              className="h-8 px-3 text-xs rounded-lg inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              {busy ? 'İşleniyor…' : 'Kabul Et'}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => setConfirmingReject(true)}
              className="h-8 px-3 text-xs rounded-lg"
            >
              Reddet
            </Button>
            <button
              type="button"
              onClick={onEdit}
              aria-label="Yönetim sayfasında düzenle"
              className="ml-auto h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-raised"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      <Modal isOpen={isPreviewOpen} onClose={() => setIsPreviewOpen(false)} title={item.title}>
        <div className="flex flex-col gap-3 overflow-y-auto p-4">
          <div className="flex flex-wrap gap-3">
            {item.url && (
              <img src={item.url} alt={item.title} className="max-h-[60dvh] max-w-full rounded-lg object-contain" />
            )}
            {item.backUrl && (
              <img src={item.backUrl} alt={`${item.title} (arka)`} className="max-h-[60dvh] max-w-full rounded-lg object-contain" />
            )}
          </div>
          {item.linkUrl && (
            <a
              href={item.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-orange-400 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Bağlantıyı aç
            </a>
          )}
          {item.description && (
            <p className="text-xs text-slate-300">
              <LinkifiedText text={item.description} />
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
};

interface AdminUploadNotificationCenterProps {
  floatingToasts: AdminNotificationItem[];
  pendingItems: AdminNotificationItem[];
  busyKeys: ReadonlySet<string>;
  isInboxOpen: boolean;
  onOpenInbox: () => void;
  onCloseInbox: () => void;
  onDismiss: (key: string) => void;
  onAccept: (item: AdminNotificationItem) => void;
  onReject: (item: AdminNotificationItem) => void;
  /** Navigates to /admin so metadata can be edited before approving. */
  onEdit: () => void;
}

export const AdminUploadNotificationCenter: React.FC<AdminUploadNotificationCenterProps> = ({
  floatingToasts,
  pendingItems,
  busyKeys,
  isInboxOpen,
  onOpenInbox,
  onCloseInbox,
  onDismiss,
  onAccept,
  onReject,
  onEdit,
}) => {
  const visible = floatingToasts.slice(0, MAX_FLOATING_CARDS);
  const hiddenCount = floatingToasts.length - visible.length;
  const handleEdit = () => {
    onCloseInbox();
    onEdit();
  };

  return (
    <>
      {visible.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-40 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2"
          role="region"
          aria-label="Yeni yüklemeler"
        >
          {visible.map((item) => (
            <NotificationPreviewCard
              key={item.key}
              item={item}
              busy={busyKeys.has(item.key)}
              onAccept={onAccept}
              onReject={onReject}
              onEdit={handleEdit}
              onDismiss={onDismiss}
            />
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={onOpenInbox}
              className="self-end rounded-lg bg-surface px-3 py-1 text-xs font-semibold text-orange-400 border border-line/70 hover:bg-raised"
            >
              +{hiddenCount} bekleyen daha
            </button>
          )}
        </div>
      )}

      <Modal
        isOpen={isInboxOpen}
        onClose={onCloseInbox}
        title="Bekleyen Yüklemeler"
        icon={<Bell className="w-4 h-4 text-orange-400" />}
      >
        <div className="flex flex-col gap-2 overflow-y-auto p-3">
          {pendingItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">Bekleyen yükleme yok.</p>
          ) : (
            pendingItems.map((item) => (
              <NotificationPreviewCard
                key={item.key}
                item={item}
                busy={busyKeys.has(item.key)}
                onAccept={onAccept}
                onReject={onReject}
                onEdit={handleEdit}
              />
            ))
          )}
        </div>
      </Modal>
    </>
  );
};
