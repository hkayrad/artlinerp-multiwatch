import React, { useState } from 'react';
import { Upload, ShieldCheck, Clock, Link2, Play, AlertCircle } from 'lucide-react';
import { FanartVillage } from '../types/fanart';
import { VideoUploadResult } from '../types/media';
import { detectVideoSource, submitVideoLink, VIDEO_LINK_ERROR } from '../services/videoService';
import { FANART_VILLAGES } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { YOUTUBE_CHANNEL_URL } from './YouTubeBadge';

/**
 * Playback-mode feedback for the link input (#37): pure presentational seam
 * — the modal renders it with its live URL state, and the logic-only test
 * setup drives it directly (same precedent as FanartGallery). Empty input
 * renders nothing; a known shape shows which player will play it; anything
 * else shows the Turkish error the server would return (the server stays
 * authoritative — this pre-validation only spares the round trip).
 */
export const VideoLinkFeedback: React.FC<{ url: string }> = ({ url }) => {
  const trimmed = url.trim();
  if (trimmed === '') {
    return null;
  }

  const detected = detectVideoSource(trimmed);
  if (detected === null) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{VIDEO_LINK_ERROR}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-page/60 text-xs text-slate-300">
      <Play className="w-4 h-4 shrink-0 text-orange-400" />
      <span>
        {detected.sourceType === 'embed'
          ? 'Gömülü oynatıcı ile izlenecek (YouTube/Vimeo/Streamable).'
          : 'HTML5 oynatıcı ile izlenecek (doğrudan video).'}
      </span>
    </div>
  );
};

interface VideoUploadModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onUploaded: (result: VideoUploadResult) => void;
}

export const VideoUploadModal: React.FC<VideoUploadModalProps> = ({
  isOpen,
  isAdmin,
  onClose,
  onUploaded,
}) => {
  const [linkUrl, setLinkUrl] = useState('');
  const [title, setTitle] = useState('');
  const [uploader, setUploader] = useState('');
  const [creatorUrl, setCreatorUrl] = useState('');
  const [submittedBy, setSubmittedBy] = useState('');
  const [village, setVillage] = useState<FanartVillage>('konoha');
  const [description, setDescription] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setLinkUrl('');
    setTitle('');
    setUploader('');
    setCreatorUrl('');
    setSubmittedBy('');
    setVillage('konoha');
    setDescription('');
    setWebsite('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) {
      setError('Lütfen bir video bağlantısı girin.');
      return;
    }
    if (detectVideoSource(linkUrl) === null) {
      setError(VIDEO_LINK_ERROR);
      return;
    }
    if (!title.trim()) {
      setError('Lütfen video başlığını girin.');
      return;
    }
    if (!uploader.trim()) {
      setError('Lütfen içerik sahibi / kanal adını girin.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await submitVideoLink({
        linkUrl,
        title,
        uploader,
        village,
        description,
        creatorUrl,
        submittedBy,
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

  // The legacy shell refused to close (Esc / backdrop / X) mid-submission;
  // the shared Modal always honors close requests, so gate here — its
  // documented pattern for consumers that must not close while submitting.
  const requestClose = () => {
    if (!isSubmitting) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={isAdmin ? 'Doğrudan Video Yükle' : 'Video Gönder'}
      icon={<Upload className="w-4 h-4 text-orange-400" />}
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-page/60 text-xs text-slate-300">
          {isAdmin ? (
            <>
              <ShieldCheck className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Yönetici oturumu açık: Video doğrudan galeriye yayınlanır.</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Gönderiniz yönetici onayından sonra galeride yayınlanır.</span>
            </>
          )}
        </div>

        {/* Link input — revision 1: links only, no file mode at all */}
        <div>
          <label htmlFor="video-link" className="block text-xs font-semibold text-slate-300 mb-1">
            Video Bağlantısı *
          </label>
          <div className="relative">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="video-link"
              type="url"
              maxLength={500}
              required
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Örn: https://www.youtube.com/watch?v=... veya https://streamable.com/..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-page border border-line text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="mt-2 rounded-lg border border-line bg-page/70 px-3 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-200">
              <span className="font-semibold text-slate-100">Desteklenen kaynaklar:</span>
              <span className="px-1.5 py-0.5 rounded border border-orange-500/40 bg-orange-500/10 text-[11px] font-semibold text-orange-300">
                Streamable
              </span>
              <span className="px-1.5 py-0.5 rounded border border-line bg-raised/70 text-[11px] text-slate-200">
                YouTube
              </span>
              <span className="px-1.5 py-0.5 rounded border border-line bg-raised/70 text-[11px] text-slate-200">
                Vimeo
              </span>
              <span className="px-1.5 py-0.5 rounded border border-line bg-raised/70 text-[11px] text-slate-200 font-mono">
                .mp4/.webm/.ogg
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              YouTube, Vimeo veya Streamable bağlantısı ya da doğrudan .mp4/.webm/.ogg video adresi.
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Onaylanan <strong className="text-slate-200 font-semibold">Streamable</strong>{' '}
              klipleri silinmeye karşı{' '}
              <a
                href={YOUTUBE_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-300 hover:text-orange-400 underline"
              >
                YouTube
              </a>
              &apos;a arşivlenir; göndererek{' '}
              <a
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-300 hover:text-orange-400 underline"
              >
                YouTube Hizmet Şartları
              </a>{' '}
              ve{' '}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-300 hover:text-orange-400 underline"
              >
                Kullanım Şartları
              </a>
              &apos;nı kabul etmiş olursunuz.
            </p>
          </div>
          <div className="mt-2">
            <VideoLinkFeedback url={linkUrl} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="video-title" className="block text-xs font-semibold text-slate-300 mb-1">
              Video Başlığı *
            </label>
            <input
              id="video-title"
              type="text"
              maxLength={80}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Konoha Düellosu"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="video-uploader" className="block text-xs font-semibold text-slate-300 mb-1">
              İçerik Sahibi / Kanal *
            </label>
            <input
              id="video-uploader"
              type="text"
              maxLength={50}
              required
              value={uploader}
              onChange={(e) => setUploader(e.target.value)}
              placeholder="Örn: @oyuncu_kanali"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="video-creator-url" className="block text-xs font-semibold text-slate-300 mb-1">
              İçerik Sahibi Bağlantısı (İsteğe Bağlı)
            </label>
            <input
              id="video-creator-url"
              type="url"
              maxLength={300}
              value={creatorUrl}
              onChange={(e) => setCreatorUrl(e.target.value)}
              placeholder="https://youtube.com/@..."
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="video-submitted-by" className="block text-xs font-semibold text-slate-300 mb-1">
              Gönderen (Farklıysa)
            </label>
            <input
              id="video-submitted-by"
              type="text"
              maxLength={50}
              value={submittedBy}
              onChange={(e) => setSubmittedBy(e.target.value)}
              placeholder="Örn: @gonderen_uye"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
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
          <label htmlFor="video-description" className="block text-xs font-semibold text-slate-300 mb-1">
            Açıklama (İsteğe Bağlı)
          </label>
          <textarea
            id="video-description"
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Sahne, oyun veya kısa not..."
            className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500 resize-none"
          />
        </div>

        {/* Anti-spam honeypot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="video-website">Website</label>
          <input
            id="video-website"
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
