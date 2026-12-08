import React, { useState } from 'react';
import { AlertCircle, Clock, Send, Sparkles } from 'lucide-react';
import { Platform } from '../config/siteConfig';
import { StreamerVillage } from '../services/streamerService';
import { ChannelSuggestion, submitChannelSuggestion } from '../services/suggestionService';
import { VILLAGE_META } from '../utils/villageMeta';
import { VillageEmblem } from './VillageEmblems';
import { Modal } from './ui/Modal';

interface ChannelSuggestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: (suggestion: ChannelSuggestion) => void;
}

const VILLAGE_CHOICES: { value: StreamerVillage; label: string; activeClass: string }[] = (
  ['konoha', 'suna', 'diger'] as const
).map((value) => ({
  value,
  label: VILLAGE_META[value].label,
  activeClass: VILLAGE_META[value].activeClass!,
}));

export const ChannelSuggestModal: React.FC<ChannelSuggestModalProps> = ({
  isOpen,
  onClose,
  onSubmitted,
}) => {
  const [name, setName] = useState('');
  const [channel, setChannel] = useState('');
  const [platform, setPlatform] = useState<Platform>('kick');
  const [village, setVillage] = useState<StreamerVillage>('konoha');
  const [roleTag, setRoleTag] = useState('');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChannelChange = (val: string) => {
    setChannel(val);
    if (val.includes('twitch.tv/')) {
      setPlatform('twitch');
    } else if (val.includes('kick.com/')) {
      setPlatform('kick');
    }
  };

  const resetForm = () => {
    setName('');
    setChannel('');
    setPlatform('kick');
    setVillage('konoha');
    setRoleTag('');
    setNote('');
    setWebsite('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const created = await submitChannelSuggestion({
        name,
        channel,
        platform,
        village,
        roleTag,
        note,
        website,
      });
      resetForm();
      onSubmitted(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Öneri gönderilemedi.');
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
      title="Kadroya Kanal Öner"
      icon={<Sparkles className="w-4 h-4 text-orange-400" />}
    >
      <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border bg-amber-500/10 border-amber-500/30 text-xs text-amber-200">
          <Clock className="w-4 h-4 shrink-0 text-amber-400" />
          <span>Öneriniz yönetici onayından sonra yayıncı kadrosuna eklenecektir.</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="suggest-name" className="block text-[11px] font-semibold text-slate-300 mb-1">
              Karakter / Oyuncu Adı *
            </label>
            <input
              id="suggest-name"
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Kakashi Hatake"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="suggest-role" className="block text-[11px] font-semibold text-slate-300 mb-1">
              Rol / Klan (İsteğe Bağlı)
            </label>
            <input
              id="suggest-role"
              type="text"
              maxLength={40}
              value={roleTag}
              onChange={(e) => setRoleTag(e.target.value)}
              placeholder="Örn: Jonin, ANBU"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="suggest-channel" className="block text-[11px] font-semibold text-slate-300 mb-1">
              Kanal Adı veya Yayın Linki *
            </label>
            <input
              id="suggest-channel"
              type="text"
              required
              maxLength={120}
              value={channel}
              onChange={(e) => handleChannelChange(e.target.value)}
              placeholder="kick.com/kanal, twitch.tv/kanal veya @kullanici"
              className="w-full h-9 px-3 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500 font-mono"
            />
          </div>

          <div>
            <label htmlFor="suggest-platform" className="block text-[11px] font-semibold text-slate-300 mb-1">
              Platform
            </label>
            <select
              id="suggest-platform"
              value={platform}
              onChange={(e) => setPlatform(e.target.value as Platform)}
              className="w-full h-9 px-2.5 rounded-lg bg-page border border-line text-xs text-slate-100"
            >
              <option value="kick">Kick</option>
              <option value="twitch">Twitch</option>
            </select>
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-semibold text-slate-300 mb-1.5">
            Köy Seçimi
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {VILLAGE_CHOICES.map((opt) => {
              const isSelected = village === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setVillage(opt.value)}
                  className={`flex items-center justify-center gap-1.5 h-9 rounded-lg border text-xs transition-colors ${
                    isSelected
                      ? opt.activeClass
                      : 'bg-page border-line text-slate-300 hover:bg-raised'
                  }`}
                >
                  <VillageEmblem
                    village={opt.value === 'diger' ? 'all' : opt.value}
                    className="w-3.5 h-3.5"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="suggest-note" className="block text-[11px] font-semibold text-slate-300 mb-1">
            Not / Öneren (İsteğe Bağlı)
          </label>
          <textarea
            id="suggest-note"
            rows={2}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Yayıncı hakkında kısa bilgi veya Discord adınız..."
            className="w-full p-2.5 rounded-lg bg-page border border-line text-xs text-slate-100 placeholder:text-slate-500 resize-none"
          />
        </div>

        {/* Anti-spam honeypot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="suggest-website">Website</label>
          <input
            id="suggest-website"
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
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-9 px-3.5 rounded-lg bg-page hover:bg-raised border border-line text-xs font-semibold text-slate-300 transition-colors disabled:opacity-40"
          >
            İptal
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !name.trim() || !channel.trim()}
            className="h-9 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Gönderiliyor...' : 'Öneriyi Gönder'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
