import React, { useState } from 'react';
import { Images } from 'lucide-react';

export type MedyaTab = 'eserler' | 'ekran-goruntuleri' | 'videolar';

/** The three media categories, in tab order (plan D1). */
export const MEDYA_TABS: { id: MedyaTab; label: string }[] = [
  { id: 'eserler', label: 'Eserler' },
  { id: 'ekran-goruntuleri', label: 'Ekran Görüntüleri' },
  { id: 'videolar', label: 'Videolar' },
];

/**
 * Medya page — the tabbed media surface that absorbed the fanart gallery
 * (#32/#40). Step 1 lands the shell: header + the three tab stubs; the
 * image-tab galleries (#34) and the video tab (#37) grow into it.
 */
export const MedyaPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MedyaTab>('eserler');

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <section className="flex items-center gap-2 pb-5 border-b border-line/70">
          <Images className="w-6 h-6 text-orange-400" />
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100 naruto-title">
            Artline Medya
          </h1>
        </section>

        {/* Tab bar */}
        <nav aria-label="Medya kategorileri" className="flex flex-wrap items-center gap-1.5">
          {MEDYA_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-pressed={activeTab === id}
              className={`h-9 px-3.5 rounded-lg border text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'bg-orange-600 text-white border-orange-500'
                  : 'bg-surface border-line text-slate-300 hover:text-white hover:bg-raised'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Stub panel — replaced by the real gallery sections in #34/#37. */}
        <div className="py-20 px-6 rounded-2xl bg-surface/60 border border-dashed border-line text-center">
          <p className="text-sm text-slate-400">Bu sekme henüz hazırlanıyor.</p>
        </div>
      </div>
    </div>
  );
};