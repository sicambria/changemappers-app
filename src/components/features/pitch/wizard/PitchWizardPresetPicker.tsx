'use client';

import { useTranslation } from 'react-i18next';
import { Rocket, Users, Globe, FileText } from 'lucide-react';
import type { WizardPresetId, WizardDefinition } from './config/wizard-types';
import { WIZARD_PRESETS, WIZARD_PRESET_IDS } from './config/presets';

const ICONS: Record<string, React.ElementType> = { Rocket, Users, Globe, FileText };

const HIGHLIGHT_COLORS: Record<WizardPresetId, string> = {
  'social-startup': 'border-emerald-200 dark:border-emerald-800 hover:border-emerald-500',
  'local-community': 'border-amber-200 dark:border-amber-800 hover:border-amber-500',
  'cross-border': 'border-blue-200 dark:border-blue-800 hover:border-blue-500',
  'policy-feedback': 'border-purple-200 dark:border-purple-800 hover:border-purple-500',
};

type Props = { onSelect: (id: WizardPresetId) => void };

export default function PitchWizardPresetPicker({ onSelect }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">{t('picker.title')}</h2>
      <p className="text-gray-600 dark:text-gray-400 mb-8">{t('picker.subtitle')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {WIZARD_PRESET_IDS.map(id => {
          const preset: WizardDefinition = WIZARD_PRESETS[id];
          const Icon = ICONS[preset.iconName] ?? Rocket;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`text-left p-6 rounded-xl border-2 bg-white dark:bg-gray-900 transition-all ${HIGHLIGHT_COLORS[id]}`}
            >
              <Icon className="w-8 h-8 mb-3 text-gray-700 dark:text-gray-300" />
              <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">{t(preset.titleKey)}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{t(preset.descriptionKey)}</p>
              <span className="mt-4 inline-block text-sm font-medium text-emerald-600 dark:text-emerald-400">{t('picker.start')} →</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
