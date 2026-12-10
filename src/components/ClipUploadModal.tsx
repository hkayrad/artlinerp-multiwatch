import React, { useState } from 'react';
import { Upload, ShieldCheck, Clock, Link2, Clapperboard, AlertCircle, Sparkles } from 'lucide-react';
import { FanartVillage } from '../types/fanart';
import { KickClipUploadResult } from '../types/media';
import {
  detectKickClipLink,
  KICK_CLIP_LINK_ERROR,
  lookupKickClip,
  submitClipLink,
} from '../services/clipService';
import { FANART_VILLAGES } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export const KickClipLinkFeedback: React.FC<{ url: string }> = ({ url }) => {
  const trimmed = url.trim();
  if (trimmed === '') return null;

  const detected = detectKickClipLink(trimmed);
  if (detected === null) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{KICK_CLIP_LINK_ERROR}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-page/60 text-xs text-slate-300">
      <Clapperboard className="w-4 h-4 shrink-0 text-orange-400" />
      <span>
        Kick klibi algılandı
        {detected.channelSlug ? ` (@${detected.channelSlug})` : ''}.
      </span>
    </div>
  );
};

interface ClipUploadModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onUploaded: (result: KickClipUploadResult) => void;
}

export const ClipUploadModal: React.FC<ClipUploadModalProps> = ({
  isOpen,
  isAdmin,
  onClose,
  onUploaded,
}) => {
  const [linkUrl, setLinkUrl] = useState('');
  const [title, setTitle] = useState('');
  const [uploader, setUploader] = useState('');
  const [creatorUrl, setCreatorUrl] = useState('');
  const [village, setVillage] = useState<FanartVillage>('konoha');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setLinkUrl('');
    setTitle('');
    setUploader('');
    setCreatorUrl('');
    setVillage('konoha');
    setDescription('');
    setWebsite('');
    setError(null);
  };

  const handleLookup = async () => {
    if (detectKickClipLink(linkUrl) === null) {
      setError(KICK_CLIP_LINK_ERROR);
      return;
    }
    setIsLookingUp(true);
    setError(null);
    try {
      const meta = await lookupKickClip(linkUrl);
      if (meta.title && !title.trim()) {
        setTitle(meta.title);
      }
      const credit = meta.creatorName || meta.channelName;
      if (credit && !uploader.trim()) {
        setUploader(credit);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Klip bilgileri alınamadı.');
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) {
      setError('Lütfen bir Kick klip bağlantısı girin.');
      return;
    }
    if (detectKickClipLink(linkUrl) === null) {
      setError(KICK_CLIP_LINK_ERROR);
      return;
    }
    if (!title.trim()) {
      setError('Lütfen klip başlığını girin.');
      return;
    }
    if (!uploader.trim()) {
      setError('Lütfen yükleyici adını girin.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await submitClipLink({
        linkUrl,
        title,
        uploader,
        village,
        description,
        creatorUrl,
        website,
      });
      resetForm();
      onUploaded(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gönderim başarısız oldu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestClose = () => {
    if (!isSubmitting) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={isAdmin ? 'Doğrudan Kick Klibi Ekle' : 'Kick Klibi Gönder'}
      icon={<Clapperboard className="w-4 h-4 text-orange-400" />}
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-page/60 text-xs text-slate-300">
          {isAdmin ? (
            <>
              <ShieldCheck className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Yönetici oturumu açık: Klip doğrudan galeriye yayınlanır.</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Gönderiniz yönetici onayından sonra klipler sayfasında yayınlanır.</span>
            </>
          )}
        </div>

        <div>
          <label htmlFor="clip-link" className="block text-xs font-semibold text-slate-300 mb-1">
            Kick Klip Bağlantısı *
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="clip-link"
                type="url"
                maxLength={500}
                required
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Örn: https://kick.com/zade/clips/clip_..."
                className="w-full h-10 pl-9 pr-3 rounded-lg bg-page border border-line text-sm text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="h-10 shrink-0"
              disabled={isLookingUp || detectKickClipLink(linkUrl) === null}
              onClick={handleLookup}
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              <span>{isLookingUp ? 'Alınıyor...' : 'Bilgi Al'}</span>
            </Button>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-400">
            https://kick.com/kanal/clips/clip_... veya https://kick.com/kanal?clip=clip_... biçimindeki bağlantılar desteklenir.
          </div>
          <div className="mt-2">
            <KickClipLinkFeedback url={linkUrl} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="clip-title" className="block text-xs font-semibold text-slate-300 mb-1">
              Klip Başlığı *
            </label>
            <input
              id="clip-title"
              type="text"
              maxLength={80}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Raikiri Düellosu"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="clip-uploader" className="block text-xs font-semibold text-slate-300 mb-1">
              Klipçi / Yükleyici *
            </label>
            <input
              id="clip-uploader"
              type="text"
              maxLength={50}
              required
              value={uploader}
              onChange={(e) => setUploader(e.target.value)}
              placeholder="Örn: @cesedd"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="clip-creator-url" className="block text-xs font-semibold text-slate-300 mb-1">
            Kanal / Klipçi Bağlantısı (İsteğe Bağlı)
          </label>
          <input
            id="clip-creator-url"
            type="url"
            maxLength={300}
            value={creatorUrl}
            onChange={(e) => setCreatorUrl(e.target.value)}
            placeholder="https://kick.com/..."
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-1.5">
            Köy Etiketi
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {FANART_VILLAGES.map(v => {
              const villageMeta = VILLAGE_META[v];
              const isSelected = village === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVillage(v)}
                  className={`flex items-center justify-center gap-1.5 h-9 rounded-lg border text-xs transition-colors ${
                    isSelected
                      ? villageMeta.activeClass
                      : 'bg-page border-line text-slate-300 hover:bg-raised'
                  }`}
                >
                  <VillageEmblem village={v === 'genel' ? 'all' : v} className="w-3.5 h-3.5" />
                  <span>{villageMeta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="clip-description" className="block text-xs font-semibold text-slate-300 mb-1">
            Açıklama (İsteğe Bağlı)
          </label>
          <textarea
            id="clip-description"
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="An veya sahne hakkında kısa not..."
            className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500 resize-none"
          />
        </div>

        {/* Anti-spam honeypot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="clip-website">Website</label>
          <input
            id="clip-website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="secondary" className="h-9" onClick={onClose} disabled={isSubmitting}>
            İptal
          </Button>
          <Button type="submit" className="h-9" disabled={isSubmitting || !linkUrl.trim()}>
            <Upload className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Gönderiliyor...' : isAdmin ? 'Galeriye Yayınla' : 'Onaya Gönder'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};
