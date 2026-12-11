import React, { useEffect, useRef, useState } from 'react';
import { Upload, ShieldCheck, Clock, ImagePlus, AlertCircle } from 'lucide-react';
import { FanartUploadResult, FanartVillage } from '../types/fanart';
import { validateFanartFile } from '../services/fanartService';
import { MEDYA_SOURCES, MedyaImageSource } from '../utils/medyaSourceMeta';
import { FANART_VILLAGES } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { detectAiMetadataInFile } from '../utils/aiMetadataDetector';
import { AiDisclosureCheckbox } from './AiDisclosureCheckbox';
import { VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

interface FanartUploadModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  /** Which image domain this submission rides (#34): endpoint + titles + copy. */
  source: MedyaImageSource;
  onClose: () => void;
  onUploaded: (result: FanartUploadResult) => void;
}

export const FanartUploadModal: React.FC<FanartUploadModalProps> = ({
  isOpen,
  isAdmin,
  source,
  onClose,
  onUploaded,
}) => {
  const meta = MEDYA_SOURCES[source];
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [creatorUrl, setCreatorUrl] = useState('');
  const [village, setVillage] = useState<FanartVillage>('konoha');
  const [description, setDescription] = useState('');
  const [isAi, setIsAi] = useState(false);
  const [aiDetectedSource, setAiDetectedSource] = useState<string | null>(null);
  const [website, setWebsite] = useState(''); // honeypot
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const resetForm = () => {
    setFile(null);
    setTitle('');
    setArtist('');
    setCreatorUrl('');
    setVillage('konoha');
    setDescription('');
    setIsAi(false);
    setAiDetectedSource(null);
    setWebsite('');
    setError(null);
  };

  const handleSelectFile = (selected: File | null) => {
    if (!selected) return;
    const validationError = validateFanartFile(selected);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setFile(selected);
    setAiDetectedSource(null);
    if (!title.trim()) {
      const stem = selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      if (stem) setTitle(stem.slice(0, 80));
    }
    detectAiMetadataInFile(selected).then((hit) => {
      if (hit) {
        setIsAi(true);
        setAiDetectedSource(hit.source);
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Lütfen bir görsel dosyası seçin.');
      return;
    }
    if (!title.trim()) {
      setError('Lütfen eser başlığını girin.');
      return;
    }
    if (!artist.trim()) {
      setError('Lütfen çizer / sanatçı adını girin.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const result = await meta.upload({
        file,
        title,
        artist,
        village,
        description,
        creatorUrl,
        isAi,
        website,
      });
      resetForm();
      onUploaded(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yükleme başarısız oldu.');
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
      title={isAdmin ? meta.adminTitle : meta.submitLabel}
      icon={<Upload className="w-4 h-4 text-orange-400" />}
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-page/60 text-xs text-slate-300">
          {isAdmin ? (
            <>
              <ShieldCheck className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Yönetici oturumu açık: Eser doğrudan galeriye yayınlanır.</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Gönderiniz yönetici onayından sonra galeride yayınlanır.</span>
            </>
          )}
        </div>

        {/* Drag & Drop / File Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleSelectFile(e.dataTransfer.files?.[0] ?? null);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`relative rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-orange-400 bg-orange-500/10'
              : 'border-line hover:border-orange-500/60 bg-page/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
          />
          {previewUrl ? (
            <div className="space-y-2">
              <img
                src={previewUrl}
                alt="Seçilen eser önizlemesi"
                className="max-h-48 mx-auto rounded-lg object-contain border border-line"
              />
              <div className="text-[11px] text-slate-400">
                {file?.name} · {file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : ''} · Değiştirmek için tıklayın
              </div>
            </div>
          ) : (
            <div className="py-4 flex flex-col items-center gap-2">
              <ImagePlus className="w-8 h-8 text-orange-400/80" />
              <div className="text-xs font-semibold text-slate-200">
                Görseli sürükleyip bırakın veya seçin
              </div>
              <div className="text-[11px] text-slate-400">
                JPG, PNG, WEBP, GIF · Maksimum 8 MB
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fanart-title" className="block text-xs font-semibold text-slate-300 mb-1">
              Eser Başlığı *
            </label>
            <input
              id="fanart-title"
              type="text"
              maxLength={80}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Hokage Toplantısı"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="fanart-artist" className="block text-xs font-semibold text-slate-300 mb-1">
              {source === 'screenshots' ? 'Çeken / Paylaşan *' : 'Çizer / Sanatçı *'}
            </label>
            <input
              id="fanart-artist"
              type="text"
              maxLength={50}
              required
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Örn: @falconhk"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="fanart-creator-url" className="block text-xs font-semibold text-slate-300 mb-1">
            {meta.creatorLabel} Bağlantısı (İsteğe Bağlı)
          </label>
          <input
            id="fanart-creator-url"
            type="url"
            maxLength={300}
            value={creatorUrl}
            onChange={(e) => setCreatorUrl(e.target.value)}
            placeholder="https://x.com/... veya https://instagram.com/..."
            className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-1.5">
            Köy Etiketi
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {FANART_VILLAGES.map(v => {
              const meta = VILLAGE_META[v];
              const isSelected = village === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVillage(v)}
                  className={`flex items-center justify-center gap-1.5 h-9 rounded-lg border text-xs transition-colors ${
                    isSelected
                      ? meta.activeClass
                      : 'bg-page border-line text-slate-300 hover:bg-raised'
                  }`}
                >
                  <VillageEmblem village={v === 'genel' ? 'all' : v} className="w-3.5 h-3.5" />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="fanart-description" className="block text-xs font-semibold text-slate-300 mb-1">
            Açıklama (İsteğe Bağlı)
          </label>
          <textarea
            id="fanart-description"
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Karakterler, sahne veya kısa not..."
            className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500 resize-none"
          />
        </div>

        <AiDisclosureCheckbox
          checked={isAi}
          onChange={setIsAi}
          detectedSource={aiDetectedSource}
        />

        {/* Anti-spam honeypot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="fanart-website">Website</label>
          <input
            id="fanart-website"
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
          <Button type="submit" className="h-9" disabled={isSubmitting || !file}>
            <Upload className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Yükleniyor...' : isAdmin ? 'Galeriye Yayınla' : 'Onaya Gönder'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};
