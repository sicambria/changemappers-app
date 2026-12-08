'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useValidationErrors } from '@/hooks/useValidationErrors';
import PitchWizardPresetPicker from './PitchWizardPresetPicker';
import PitchWizardStepper from './PitchWizardStepper';
import PitchWizardPreview from './PitchWizardPreview';
import { WIZARD_PRESETS } from './config/presets';
import type { WizardPresetId, WizardFormData } from './config/wizard-types';
import { createPitchAction, publishPitchAction } from '@/app/actions/pitch';
import type { PatternSummary } from '@/lib/pitch/pattern-recommendations';
import type { CreatePitchInput } from '@/lib/validations/pitch';

type RDGOption = { id: string; key: string; label: string; labelHu: string | null; category: string };

type Props = {
  rdgOptions: RDGOption[];
  tagSuggestions: string[];
  patterns?: PatternSummary[];
};

type Phase = 'picking' | 'stepping' | 'previewing' | 'done';

const STORAGE_KEY = 'pitch-wizard-state';

export default function PitchWizardShell({ rdgOptions, tagSuggestions, patterns = [] }: Readonly<Props>) {
  const router = useRouter();
  const { t } = useTranslation('pitch-wizard');
  const { errors, setErrors, getFieldError } = useValidationErrors();
  const [phase, setPhase] = useState<Phase>('picking');
  const [presetId, setPresetId] = useState<WizardPresetId | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [data, setData] = useState<WizardFormData>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Restore from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const { presetId: pId, data: d, step } = JSON.parse(saved) as { presetId: WizardPresetId; data: WizardFormData; step: number };
      if (pId && WIZARD_PRESETS[pId]) { setPresetId(pId); setData(d); setStepIndex(step); setPhase('stepping'); }
    } catch { /* ignore parse errors */ }
  }, []);

  // Persist state to localStorage
  useEffect(() => {
    if (!presetId) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ presetId, data, step: stepIndex })); } catch { /* ignore */ }
  }, [presetId, data, stepIndex]);

  const pickPreset = (id: WizardPresetId) => {
    const preset = WIZARD_PRESETS[id];
    setPresetId(id);
    setData({ ...preset.defaultValues });
    setStepIndex(0);
    setPhase('stepping');
  };

  const handleNext = (stepValues: WizardFormData) => {
    const merged = { ...data, ...stepValues }; // SAFE: stepValues are Zod-validated by react-hook-form per step; data is internal wizard state typed as WizardFormData
    setData(merged);
    const preset = presetId ? WIZARD_PRESETS[presetId] : null;
    if (!preset) return;
    if (stepIndex + 1 >= preset.steps.length) setPhase('previewing');
    else setStepIndex(i => i + 1);
  };

  const handleBack = () => {
    if (stepIndex === 0) { setPhase('picking'); setPresetId(null); return; }
    setStepIndex(i => i - 1);
  };

  const handleEdit = (idx: number) => { setStepIndex(idx); setPhase('stepping'); };

  const handleSubmit = async (publish: boolean) => {
    setIsSubmitting(true);
    const result = await createPitchAction(data as unknown as CreatePitchInput);
    setErrors(result);
    if (!result.success) { setIsSubmitting(false); return; }
    const pitchId = result.data?.id;
    if (publish && pitchId) await publishPitchAction(pitchId);
    localStorage.removeItem(STORAGE_KEY);
    router.push(pitchId ? `/pitch/${pitchId}/edit` : '/pitch/mine');
  };

  if (phase === 'picking') return <PitchWizardPresetPicker onSelect={pickPreset} />;
  if (phase === 'done') return <p>{t('shell.done')}</p>;

  const preset = presetId ? WIZARD_PRESETS[presetId] : null;
  if (!preset) return null;

  return (
    <div>
      {errors.form && <p className="mb-4 text-sm text-red-600 dark:text-red-400">{errors.form}</p>}
      {phase === 'stepping' && (
        <PitchWizardStepper preset={preset} stepIndex={stepIndex} data={data} onNext={handleNext} onBack={handleBack} rdgOptions={rdgOptions} tagSuggestions={tagSuggestions} />
      )}
      {phase === 'previewing' && (
        <PitchWizardPreview preset={preset} data={data} patterns={patterns} onEdit={handleEdit} onSubmit={handleSubmit} isSubmitting={isSubmitting} submitError={getFieldError('form')} />
      )}
    </div>
  );
}
