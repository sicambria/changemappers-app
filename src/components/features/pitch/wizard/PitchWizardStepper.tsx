'use client';

import { useTranslation } from 'react-i18next';
import PitchWizardStep from './PitchWizardStep';
import type { WizardDefinition, WizardFormData } from './config/wizard-types';

type RDGOption = { id: string; key: string; label: string; labelHu: string | null; category: string };

type Props = {
  preset: WizardDefinition;
  stepIndex: number;
  data: WizardFormData;
  onNext: (values: WizardFormData) => void;
  onBack: () => void;
  rdgOptions: RDGOption[];
  tagSuggestions: string[];
};

export default function PitchWizardStepper({ preset, stepIndex, data, onNext, onBack, rdgOptions, tagSuggestions }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');
  const step = preset.steps[stepIndex];
  const total = preset.steps.length;
  const pct = Math.round(((stepIndex + 1) / total) * 100);

  if (!step) return null;

  return (
    <div>
      <div className="mb-6">
        <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 mb-2">
          <span>{t('nav.stepOf', { current: stepIndex + 1, total })}</span>
          <span>{pct}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-gray-200 dark:bg-gray-700">
          <div
            className="h-2 rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <PitchWizardStep
        key={step.id}
        step={step}
        initialValues={data}
        onNext={onNext}
        onBack={onBack}
        isFirst={stepIndex === 0}
        rdgOptions={rdgOptions}
        tagSuggestions={tagSuggestions}
      />
    </div>
  );
}
