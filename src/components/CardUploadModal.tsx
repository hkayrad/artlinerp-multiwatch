import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  IdCard,
  ImagePlus,
  RotateCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { CardUploadResult } from '../types/card';
import { FanartVillage } from '../types/fanart';
import { uploadCard } from '../services/cardService';
import { validateFanartFile } from '../services/fanartService';
import { detectAiMetadataInFile } from '../utils/aiMetadataDetector';
import { optimizeCardImageForUpload } from '../utils/imageOptimize';
import { AiDisclosureCheckbox } from './AiDisclosureCheckbox';
import { FANART_VILLAGES } from '../utils/fanartMeta';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';

export const CARD_SECTION_COPY = {
  title: 'Artline Koleksiyon Kartları',
  intro:
    'Topluluğun karakter ve RP koleksiyon kartları. Kendi kartını yükle veya 3D vitrin ekranında incele.',
  submitLabel: 'Kart Gönder',
  adminTitle: 'Doğrudan Kart Yükle',
  pendingToast:
    'Kart gönderiniz alındı! Yönetici onayından sonra kart galerisinde görünecektir.',
  emptyTitle: 'Henüz yayınlanmış koleksiyon kartı yok',
  emptyHint: 'İlk koleksiyon kartını göndermek için yukarıdaki Kart Gönder butonunu kullanın.',
  loadErrorFallback: 'Koleksiyon kartları yüklenirken hata oluştu.',
  searchPlaceholder: 'Kart, çizer, kod veya klan ara...',
} as const;

interface CardUploadModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onUploaded: (result: CardUploadResult) => void;
}

export const CardUploadModal: React.FC<CardUploadModalProps> = ({
  isOpen,
  isAdmin,
  onClose,
  onUploaded,
}) => {
  const baseId = useId();
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [backPreviewUrl, setBackPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [village, setVillage] = useState<FanartVillage>('konoha');
  const [cardCode, setCardCode] = useState('');
  const [cardLevel, setCardLevel] = useState('');
  const [cardSubtitle, setCardSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [creatorUrl, setCreatorUrl] = useState('');
  const [isAi, setIsAi] = useState(false);
  const [aiDetectedSource, setAiDetectedSource] = useState<string | null>(null);
  const [website, setWebsite] = useState(''); // honeypot
  const [isDraggingFront, setIsDraggingFront] = useState(false);
  const [isDraggingBack, setIsDraggingBack] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!frontFile) {
      setFrontPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(frontFile);
    setFrontPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [frontFile]);

  useEffect(() => {
    if (!backFile) {
      setBackPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(backFile);
    setBackPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [backFile]);

  const resetForm = () => {
    setFrontFile(null);
    setBackFile(null);
    setTitle('');
    setArtist('');
    setVillage('konoha');
    setCardCode('');
    setCardLevel('');
    setCardSubtitle('');
    setDescription('');
    setCreatorUrl('');
    setIsAi(false);
    setAiDetectedSource(null);
    setWebsite('');
    setError(null);
  };

  const inspectFileAiMetadata = (selected: File) => {
    detectAiMetadataInFile(selected).then((hit) => {
      if (hit) {
        setIsAi(true);
        setAiDetectedSource(hit.source);
      }
    });
  };

  const handleSelectFront = (selected: File | null) => {
    if (!selected) return;
    const validationError = validateFanartFile(selected);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setFrontFile(selected);
    setAiDetectedSource(null);
    if (!title.trim()) {
      const stem = selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      if (stem) setTitle(stem.slice(0, 80));
    }
    inspectFileAiMetadata(selected);
  };

  const handleSelectBack = (selected: File | null) => {
    if (!selected) return;
    const validationError = validateFanartFile(selected);
    if (validationError) {
      setError(`Arka yüz görseli: ${validationError}`);
      return;
    }
    setError(null);
    setBackFile(selected);
    inspectFileAiMetadata(selected);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontFile) {
      setError('Lütfen kartın ön yüz görselini seçin.');
      return;
    }
    if (!title.trim()) {
      setError('Lütfen kart / karakter adını girin.');
      return;
    }
    if (!artist.trim()) {
      setError('Lütfen çizer / kart sahibi adını girin.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const [optimizedFront, optimizedBack] = await Promise.all([
        optimizeCardImageForUpload(frontFile),
        backFile ? optimizeCardImageForUpload(backFile) : Promise.resolve(null),
      ]);
      const result = await uploadCard({
        file: optimizedFront,
        backFile: optimizedBack,
        title,
        artist,
        village,
        description,
        cardCode,
        cardLevel,
        cardSubtitle,
        creatorUrl,
        isAi,
        website,
      });
      resetForm();
      onUploaded(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kart yükleme başarısız oldu.');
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
      title={isAdmin ? CARD_SECTION_COPY.adminTitle : CARD_SECTION_COPY.submitLabel}
      icon={<IdCard className="w-4 h-4 text-orange-400" />}
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-line bg-page/60 text-xs text-slate-300">
          {isAdmin ? (
            <>
              <ShieldCheck className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Yönetici oturumu açık: Kart doğrudan galeriye yayınlanır.</span>
            </>
          ) : (
            <>
              <Clock className="w-4 h-4 shrink-0 text-slate-400" />
              <span>Gönderiniz yönetici onayından sonra kart galerisinde yayınlanır.</span>
            </>
          )}
        </div>

        {/* Front & optional Back image pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Front image (required) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-300">
              Ön Yüz Görseli * <span className="text-slate-500 font-normal">(2:3 önerilir)</span>
            </span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFront(true);
              }}
              onDragLeave={() => setIsDraggingFront(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFront(false);
                handleSelectFront(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={() => frontInputRef.current?.click()}
              className={`relative rounded-xl border-2 border-dashed p-3 text-center cursor-pointer transition-colors min-h-[156px] flex flex-col items-center justify-center ${
                isDraggingFront
                  ? 'border-orange-400 bg-orange-500/10'
                  : 'border-line hover:border-orange-500/60 bg-page/70'
              }`}
            >
              <input
                ref={frontInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleSelectFront(e.target.files?.[0] ?? null)}
              />
              {frontPreviewUrl ? (
                <div className="space-y-1.5">
                  <img
                    src={frontPreviewUrl}
                    alt="Kart ön yüz önizlemesi"
                    className="h-32 w-auto mx-auto rounded-lg object-cover aspect-[2/3] border border-line"
                  />
                  <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {frontFile?.name}
                  </div>
                </div>
              ) : (
                <div className="py-2 flex flex-col items-center gap-1.5">
                  <ImagePlus className="w-7 h-7 text-orange-400/80" />
                  <div className="text-xs font-semibold text-slate-200">Ön Yüz Seç</div>
                  <div className="text-[11px] text-slate-400">JPG, PNG, WEBP, GIF · 8 MB</div>
                </div>
              )}
            </div>
          </div>

          {/* Optional back image */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-semibold text-slate-300">
                Arka Yüz <span className="text-slate-500 font-normal">(İsteğe Bağlı)</span>
              </span>
              {backFile && (
                <button
                  type="button"
                  onClick={() => setBackFile(null)}
                  className="text-[11px] text-slate-400 hover:text-rose-300 inline-flex items-center gap-0.5 transition-colors"
                >
                  <X className="w-3 h-3" />
                  <span>Kaldır</span>
                </button>
              )}
            </div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingBack(true);
              }}
              onDragLeave={() => setIsDraggingBack(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingBack(false);
                handleSelectBack(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={() => backInputRef.current?.click()}
              className={`relative rounded-xl border-2 border-dashed p-3 text-center cursor-pointer transition-colors min-h-[156px] flex flex-col items-center justify-center ${
                isDraggingBack
                  ? 'border-orange-400 bg-orange-500/10'
                  : 'border-line hover:border-orange-500/60 bg-page/70'
              }`}
            >
              <input
                ref={backInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleSelectBack(e.target.files?.[0] ?? null)}
              />
              {backPreviewUrl ? (
                <div className="space-y-1.5">
                  <img
                    src={backPreviewUrl}
                    alt="Kart arka yüz önizlemesi"
                    className="h-32 w-auto mx-auto rounded-lg object-cover aspect-[2/3] border border-line"
                  />
                  <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {backFile?.name}
                  </div>
                </div>
              ) : (
                <div className="py-2 flex flex-col items-center gap-1.5 px-1">
                  <RotateCw className="w-6 h-6 text-slate-400" />
                  <div className="text-xs font-semibold text-slate-300">Özel Arka Yüz Ekle</div>
                  <div className="text-[11px] text-slate-400 leading-snug">
                    Boş bırakırsanız kart bilgilerinden otomatik 3D arka yüz oluşturulur.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${baseId}-title`} className="block text-xs font-semibold text-slate-300 mb-1">
              Kart / Karakter Adı *
            </label>
            <input
              id={`${baseId}-title`}
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Akane Usui"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-artist`} className="block text-xs font-semibold text-slate-300 mb-1">
              Çizer / Kart Sahibi *
            </label>
            <input
              id={`${baseId}-artist`}
              type="text"
              required
              maxLength={50}
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Örn: @Corvilen"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-1">Köy *</span>
          <div className="grid grid-cols-3 gap-2">
            {FANART_VILLAGES.map((v) => {
              const vMeta = VILLAGE_META[v];
              const active = village === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVillage(v)}
                  className={`h-9 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? vMeta.activeClass
                      : 'bg-page border-line text-slate-300 hover:bg-raised'
                  }`}
                >
                  <VillageEmblem village={v === 'genel' ? 'all' : v} className="w-3.5 h-3.5" />
                  <span>{vMeta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor={`${baseId}-code`} className="block text-xs font-semibold text-slate-300 mb-1">
              Kart Kodu / Rütbe
            </label>
            <input
              id={`${baseId}-code`}
              type="text"
              maxLength={24}
              value={cardCode}
              onChange={(e) => setCardCode(e.target.value)}
              placeholder="GENIN #01"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs font-mono text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-level`} className="block text-xs font-semibold text-slate-300 mb-1">
              Seviye / Etiket
            </label>
            <input
              id={`${baseId}-level`}
              type="text"
              maxLength={16}
              value={cardLevel}
              onChange={(e) => setCardLevel(e.target.value)}
              placeholder="LV 55"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs font-mono text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-subtitle`} className="block text-xs font-semibold text-slate-300 mb-1">
              Klan / Alt Başlık
            </label>
            <input
              id={`${baseId}-subtitle`}
              type="text"
              maxLength={60}
              value={cardSubtitle}
              onChange={(e) => setCardSubtitle(e.target.value)}
              placeholder="Klansız, Konohagakure"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`${baseId}-desc`} className="block text-xs font-semibold text-slate-300 mb-1">
            Söz / Hikaye <span className="text-slate-500 font-normal">(Vitrin ekranında gösterilir)</span>
          </label>
          <textarea
            id={`${baseId}-desc`}
            rows={3}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Karakter sözü, yemin veya kısa arka plan notu..."
            className="w-full p-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs text-slate-100 placeholder:text-slate-500 outline-none resize-none"
          />
        </div>

        <div>
          <label htmlFor={`${baseId}-url`} className="block text-xs font-semibold text-slate-300 mb-1">
            Çizer / Profil Bağlantısı <span className="text-slate-500 font-normal">(İsteğe Bağlı)</span>
          </label>
          <input
            id={`${baseId}-url`}
            type="url"
            maxLength={300}
            value={creatorUrl}
            onChange={(e) => setCreatorUrl(e.target.value)}
            placeholder="https://x.com/... veya https://instagram.com/..."
            className="w-full h-9 px-3 rounded-lg bg-page border border-line focus:border-orange-500 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
          />
        </div>

        <AiDisclosureCheckbox
          checked={isAi}
          onChange={setIsAi}
          detectedSource={aiDetectedSource}
        />

        {/* Anti-spam honeypot field */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
          aria-hidden="true"
        />

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-line/80">
          <Button
            variant="secondary"
            onClick={requestClose}
            disabled={isSubmitting}
            className="h-9"
          >
            İptal
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={isSubmitting}
            className="h-9 px-4"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Yükleniyor...' : 'Gönder'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};
