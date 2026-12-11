import React, { useId } from 'react';
import { Bot } from 'lucide-react';

interface AiDisclosureCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  detectedSource?: string | null;
}

export const AiDisclosureCheckbox: React.FC<AiDisclosureCheckboxProps> = ({
  checked,
  onChange,
  detectedSource,
}) => {
  const id = useId();
  return (
    <div className="rounded-xl border border-line bg-page/60 px-3 py-2.5 space-y-1">
      <label htmlFor={id} className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-line bg-surface accent-orange-500 cursor-pointer shrink-0"
        />
        <span className="flex-1 min-w-0 space-y-0.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Bot className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
            <span>Yapay Zeka (AI) ile üretildi</span>
          </span>
          <span className="block text-[11px] text-slate-400">
            Görsel yapay zeka araçlarıyla oluşturulduysa veya düzenlendiyse işaretleyin.
          </span>
        </span>
      </label>
      {detectedSource && (
        <div className="pl-6 text-[11px] text-orange-300 font-medium">
          Üstveride yapay zeka izi algılandı ({detectedSource}).
        </div>
      )}
    </div>
  );
};
