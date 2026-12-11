import React from 'react';
import { Keyboard } from 'lucide-react';
import { Modal } from './ui/Modal';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MULTIWATCH_SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['R'], label: 'Yayıncı kadrosunu aç / kapat' },
  { keys: ['C'], label: 'Canlı sohbeti aç / kapat' },
  { keys: ['1–9'], label: 'Sıradaki yayına odaklan (Tiyatro)' },
  { keys: ['/'], label: 'Kadro içinde arama kutusuna odaklan' },
  { keys: ['?'], label: 'Bu klavye kısayolları penceresini aç' },
  { keys: ['Esc'], label: 'Açık kadro, menü veya pencereyi kapat' },
];

const LIGHTBOX_SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['←', '→'], label: 'Önceki / sonraki içerik' },
  { keys: ['I'], label: 'Bilgi panelini göster / gizle' },
  { keys: ['+', '-', '0'], label: 'Görseli yakınlaştır / uzaklaştır / sıfırla' },
  { keys: ['Esc'], label: 'Önizleme penceresini kapat' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="Klavye Kısayolları"
    icon={<Keyboard className="w-4 h-4 text-orange-400" />}
    size="md"
  >
    <div className="p-5 space-y-5 overflow-y-auto">
      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Yayın İzleme (Multiwatch)
        </h3>
        <div className="divide-y divide-line/50 rounded-xl border border-line/60 bg-page/60">
          {MULTIWATCH_SHORTCUTS.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <span className="text-slate-200">{item.label}</span>
              <span className="flex items-center gap-1 shrink-0">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[11px] font-semibold text-slate-100"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Medya Önizleme (Lightbox)
        </h3>
        <div className="divide-y divide-line/50 rounded-xl border border-line/60 bg-page/60">
          {LIGHTBOX_SHORTCUTS.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <span className="text-slate-200">{item.label}</span>
              <span className="flex items-center gap-1 shrink-0">
                {item.keys.map((key) => (
                  <kbd
                    key={key}
                    className="px-1.5 py-0.5 rounded bg-raised border border-line font-mono text-[11px] font-semibold text-slate-100"
                  >
                    {key}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  </Modal>
);
