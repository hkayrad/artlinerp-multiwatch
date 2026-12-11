import React, { useId, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Check, Pencil, Plus, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { Platform, StreamItem } from '../config/siteConfig';
import {
  createStreamer,
  deleteStreamer,
  parseStreamerChannelInput,
  StreamerVillage,
  updateStreamer,
} from '../services/streamerService';
import { ChannelHealthResult, checkRosterHealth } from '../services/rosterHealth';
import { ToastMessage } from './Toast';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

interface StreamerAdminPanelProps {
  rosterStreams: StreamItem[];
  onStreamersChange: (streams: StreamItem[]) => void;
  onNotify: (toast: ToastMessage) => void;
}

const VILLAGE_OPTIONS: { value: StreamerVillage; label: string }[] = [
  { value: 'konoha', label: VILLAGE_META.konoha.fullName! },
  { value: 'suna', label: VILLAGE_META.suna.fullName! },
  { value: 'diger', label: VILLAGE_META.diger.label },
];

interface StreamerEditModalProps {
  editing: StreamItem;
  isBusy: boolean;
  onClose: () => void;
  onSave: (e: React.FormEvent) => void;
  onEditingChange: (next: StreamItem) => void;
}

/**
 * Streamer edit dialog on the shared Modal primitive (ticket #15, spec
 * §5.2/§6.5). Exported for the acceptance pin tests (StreamerAdminPanel.test.tsx):
 * the parent gates the dialog on its own editing state, which the repo's
 * logic-only (server-rendered) setup cannot reach. The parent still owns the
 * state and the save handler — only the shell moved, so the CRUD behavior
 * is unchanged.
 */
export const StreamerEditModal: React.FC<StreamerEditModalProps> = ({
  editing,
  isBusy,
  onClose,
  onSave,
  onEditingChange,
}) => {
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const channelId = `${baseId}-channel`;
  const platformId = `${baseId}-platform`;
  const villageId = `${baseId}-village`;
  const roleId = `${baseId}-role`;

  return (
  <Modal
    isOpen
    onClose={onClose}
    title="Yayıncı Bilgilerini Düzenle"
    icon={<Pencil className="w-4 h-4 text-orange-400" />}
    size="md"
  >
    <form onSubmit={onSave} className="p-4 space-y-3">
      <div>
        <label htmlFor={nameId} className="block text-xs font-semibold text-slate-300 mb-1">
          Karakter / Görünen Ad
        </label>
        <input
          id={nameId}
          type="text"
          required
          maxLength={60}
          value={editing.name}
          onChange={(e) => onEditingChange({ ...editing, name: e.target.value })}
          className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={channelId} className="block text-xs font-semibold text-slate-300 mb-1">
            Kanal Adı
          </label>
          <input
            id={channelId}
            type="text"
            required
            maxLength={120}
            value={editing.channel}
            onChange={(e) => onEditingChange({ ...editing, channel: e.target.value })}
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 font-mono"
          />
        </div>
        <div>
          <label htmlFor={platformId} className="block text-xs font-semibold text-slate-300 mb-1">
            Platform
          </label>
          <select
            id={platformId}
            value={editing.platform}
            onChange={(e) =>
              onEditingChange({ ...editing, platform: e.target.value as Platform })
            }
            className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
          >
            <option value="kick">Kick</option>
            <option value="twitch">Twitch</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={villageId} className="block text-xs font-semibold text-slate-300 mb-1">
            Köy
          </label>
          <select
            id={villageId}
            value={editing.village}
            onChange={(e) =>
              onEditingChange({ ...editing, village: e.target.value as StreamerVillage })
            }
            className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
          >
            {VILLAGE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={roleId} className="block text-xs font-semibold text-slate-300 mb-1">
            Rol Etiketi
          </label>
          <input
            id={roleId}
            type="text"
            maxLength={40}
            value={editing.roleTag ?? ''}
            onChange={(e) => onEditingChange({ ...editing, roleTag: e.target.value })}
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100"
          />
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none pt-1">
        <input
          type="checkbox"
          checked={Boolean(editing.isDefaultActive)}
          onChange={(e) =>
            onEditingChange({ ...editing, isDefaultActive: e.target.checked })
          }
          className="rounded border-line-soft bg-page text-orange-500 focus:ring-orange-500"
        />
        <span>Sayfa açılışında varsayılan olarak açık gelsin</span>
      </label>

      <div className="flex justify-end gap-2 pt-2">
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

export const StreamerAdminPanel: React.FC<StreamerAdminPanelProps> = ({
  rosterStreams,
  onStreamersChange,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [channelInput, setChannelInput] = useState('');
  const [platform, setPlatform] = useState<Platform>('kick');
  const [village, setVillage] = useState<StreamerVillage>('konoha');
  const [roleTag, setRoleTag] = useState('');
  const [isDefaultActive, setIsDefaultActive] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<StreamItem | null>(null);

  const [villageFilter, setVillageFilter] = useState<'all' | StreamerVillage>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [healthMap, setHealthMap] = useState<Record<string, ChannelHealthResult>>({});

  const handleCheckHealth = async () => {
    if (isCheckingHealth || rosterStreams.length === 0) return;
    setIsCheckingHealth(true);
    try {
      const results = await checkRosterHealth(rosterStreams);
      setHealthMap(results);
      const values = Object.values(results);
      const issues = values.filter(v => v.state !== 'ok').length;
      if (issues === 0) {
        notify('success', `Tüm kanallar (${values.length}) erişilebilir görünüyor.`);
      } else {
        notify('info', `${values.length} kanal kontrol edildi: ${issues} kanal sorunlu görünüyor.`);
      }
    } catch {
      notify('error', 'Kanal sağlık kontrolü tamamlanamadı.');
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const notify = (type: ToastMessage['type'], message: string) => {
    onNotify({ id: `streamer-admin-${Date.now()}`, type, message });
  };

  const filteredStreams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rosterStreams.filter(s => {
      if (villageFilter !== 'all' && s.village !== villageFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.channel.toLowerCase().includes(q) ||
        (s.roleTag ?? '').toLowerCase().includes(q)
      );
    });
  }, [rosterStreams, villageFilter, searchQuery]);

  const handleChannelChange = (val: string) => {
    setChannelInput(val);
    if (val.includes('twitch.tv/')) {
      setPlatform('twitch');
    } else if (val.includes('kick.com/')) {
      setPlatform('kick');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseStreamerChannelInput(channelInput, platform);
    if (!name.trim() || !parsed.channel) {
      notify('error', 'Lütfen karakter adı ve geçerli bir kanal adı girin.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createStreamer({
        name: name.trim(),
        channel: parsed.channel,
        platform: parsed.platform,
        village,
        roleTag: roleTag.trim() || undefined,
        isDefaultActive,
      });
      onStreamersChange(res.streams);
      setName('');
      setChannelInput('');
      setRoleTag('');
      setIsDefaultActive(false);
      notify('success', `"${res.item?.name ?? name.trim()}" kadroya eklendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Yayıncı eklenemedi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const parsed = parseStreamerChannelInput(editing.channel, editing.platform);
    if (!editing.name.trim() || !parsed.channel) {
      notify('error', 'Karakter adı ve kanal adı boş bırakılamaz.');
      return;
    }

    setBusyId(editing.id);
    try {
      const res = await updateStreamer(editing.id, {
        name: editing.name.trim(),
        channel: parsed.channel,
        platform: parsed.platform,
        village: editing.village,
        roleTag: editing.roleTag?.trim() ?? '',
        isDefaultActive: Boolean(editing.isDefaultActive),
      });
      onStreamersChange(res.streams);
      setEditing(null);
      notify('success', `"${res.item?.name ?? editing.name}" güncellendi.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Yayıncı güncellenemedi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: StreamItem) => {
    setBusyId(item.id);
    try {
      const res = await deleteStreamer(item.id);
      onStreamersChange(res.streams);
      setConfirmDeleteId(null);
      notify('info', `"${item.name}" kadrodan kaldırıldı.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Yayıncı silinemedi.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Add Streamer Form */}
      <form
        onSubmit={handleAdd}
        className="p-3.5 rounded-xl bg-page/80 border border-line/80 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-orange-400" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-100">
              Yeni Yayıncı Ekle
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Derleme gerekmeden anında kadroya eklenir
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <input
            type="text"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Karakter / İsim (örn: Akio Akasaki)"
            aria-label="Karakter veya görünen ad"
            className="lg:col-span-2 h-9 px-3 rounded-lg bg-surface border border-line text-xs text-slate-100 placeholder:text-slate-500"
          />

          <input
            type="text"
            required
            maxLength={120}
            value={channelInput}
            onChange={(e) => handleChannelChange(e.target.value)}
            placeholder="Kanal adı veya link (örn: zade)"
            aria-label="Kanal adı veya yayın linki"
            className="lg:col-span-1 h-9 px-3 rounded-lg bg-surface border border-line text-xs text-slate-100 placeholder:text-slate-500 font-mono"
          />

          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as Platform)}
            aria-label="Platform"
            className="h-9 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
          >
            <option value="kick">Kick</option>
            <option value="twitch">Twitch</option>
          </select>

          <select
            value={village}
            onChange={(e) => setVillage(e.target.value as StreamerVillage)}
            aria-label="Köy"
            className="h-9 px-2.5 rounded-lg bg-surface border border-line text-xs text-slate-100"
          >
            {VILLAGE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            maxLength={40}
            value={roleTag}
            onChange={(e) => setRoleTag(e.target.value)}
            placeholder="Rol (örn: Jonin)"
            aria-label="Rol etiketi"
            className="h-9 px-3 rounded-lg bg-surface border border-line text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isDefaultActive}
              onChange={(e) => setIsDefaultActive(e.target.checked)}
              className="rounded border-line-soft bg-surface text-orange-500 focus:ring-orange-500"
            />
            <span>Sayfa açılışında varsayılan olarak açık gelsin</span>
          </label>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-9 px-4"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Ekleniyor...' : 'Yayıncı Ekle'}</span>
          </Button>
        </div>
      </form>

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'konoha', 'suna', 'diger'] as const).map(v => {
            const count =
              v === 'all'
                ? rosterStreams.length
                : rosterStreams.filter(s => s.village === v).length;
            const label = VILLAGE_META[v].label;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVillageFilter(v)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  villageFilter === v
                    ? 'bg-orange-500 text-white border-orange-400'
                    : 'bg-page border-line text-slate-300 hover:bg-raised'
                }`}
              >
                <span>{label}</span>
                <span className="font-mono text-[10px] opacity-80">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={isCheckingHealth || rosterStreams.length === 0}
            onClick={handleCheckHealth}
            title="Kick ve Twitch kanallarının erişilebilirliğini kontrol et"
            className="h-8 px-2.5 rounded-lg bg-page hover:bg-raised border border-line text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 text-orange-400 ${isCheckingHealth ? 'animate-pulse' : ''}`} />
            <span>{isCheckingHealth ? 'Kontrol ediliyor...' : 'Kanal Doğrula'}</span>
          </button>

          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="İsim, kanal veya rol ara..."
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Streamers List */}
      {filteredStreams.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-line rounded-xl">
          Eşleşen yayıncı bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {filteredStreams.map(item => {
            const isKonoha = item.village === 'konoha';
            const isSuna = item.village === 'suna';
            const isConfirming = confirmDeleteId === item.id;
            const isBusy = busyId === item.id;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-page border border-line/80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                      isKonoha
                        ? VILLAGE_META.konoha.chipClass
                        : isSuna
                        ? VILLAGE_META.suna.chipClass
                        : 'bg-raised border-line text-slate-300'
                    }`}
                  >
                    <VillageEmblem
                      village={item.village === 'diger' ? 'all' : item.village}
                      className="w-4 h-4"
                    />
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-100 truncate">
                        {item.name}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.platform === 'kick' ? 'bg-kick' : 'bg-twitch'
                        }`}
                        title={item.platform}
                      />
                      {item.isDefaultActive && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-500/30 text-[9px] font-semibold text-orange-300">
                          Oto
                        </span>
                      )}
                      {(() => {
                        const health = healthMap[`${item.platform}:${item.channel.toLowerCase()}`];
                        if (!health) return null;
                        if (health.state === 'ok') {
                          return (
                            <span
                              title="Kanal doğrulandı"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-surface border border-line text-[9px] font-semibold text-slate-300"
                            >
                              <ShieldCheck className="w-2.5 h-2.5 text-emerald-400" />
                              <span>Doğrulandı</span>
                            </span>
                          );
                        }
                        return (
                          <span
                            title={health.detail || 'Kanala ulaşılamadı'}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-[9px] font-semibold text-rose-300"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            <span>{health.state === 'missing' ? 'Bulunamadı' : 'Erişilemiyor'}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                      <span className="font-mono">@{item.channel}</span>
                      {item.roleTag && (
                        <>
                          <span>·</span>
                          <span className="truncate text-slate-300">{item.roleTag}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item)}
                        className="h-7 px-2 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Check className="w-3 h-3" />
                        <span>Sil</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label="Silmeyi iptal et"
                        className="h-7 w-7 rounded-md bg-raised hover:bg-line text-slate-300 inline-flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setEditing({ ...item })}
                        title="Yayıncıyı düzenle"
                        aria-label={`${item.name} düzenle`}
                        className="h-7 w-7 rounded-lg bg-surface hover:bg-raised border border-line text-slate-300 hover:text-white inline-flex items-center justify-center"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        title="Yayıncıyı sil"
                        aria-label={`${item.name} sil`}
                        className="h-7 w-7 rounded-lg bg-surface hover:bg-rose-500/20 border border-line hover:border-rose-500/40 text-rose-300 inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <StreamerEditModal
          editing={editing}
          isBusy={busyId === editing.id}
          onClose={() => setEditing(null)}
          onSave={handleSaveEdit}
          onEditingChange={setEditing}
        />
      )}
    </div>
  );
};
