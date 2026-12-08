'use client';

import { useTranslation } from 'react-i18next';
import { useState, useRef, useEffect } from 'react';
import PitchWizardRelatedPitches from './PitchWizardRelatedPitches';
import PitchWizardPatternRecommendations from './PitchWizardPatternRecommendations';
import type { PatternSummary } from '@/lib/pitch/pattern-recommendations';
import { buildResearchPrompt, buildAdversarialPrompt } from './promptBuilders';
import type { WizardFormData, WizardDefinition } from './config/wizard-types';

type Props = {
  patterns?: PatternSummary[];
  preset: WizardDefinition;
  data: WizardFormData;
  onEdit: (stepIndex: number) => void;
  onSubmit: (publish: boolean) => void;
  isSubmitting: boolean;
  submitError?: string | null;
};

export default function PitchWizardPreview({ patterns = [], preset, data, onEdit, onSubmit, isSubmitting, submitError }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{t('preview.title')}</h2>
      <div className="divide-y divide-gray-200 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
        {preset.steps.map((step, i) => (
          <div key={step.id} className="flex items-start justify-between px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">{t(`fields.${step.fields[0]?.name}`, step.id)}</p>
              <PreviewValue step={step} data={data} />
            </div>
            <button type="button" onClick={() => onEdit(i)} className="ml-4 text-sm text-emerald-600 dark:text-emerald-400 hover:underline shrink-0">{t('preview.edit')}</button>
          </div>
        ))}
      </div>
      <PitchWizardRelatedPitches data={data} />
      <PitchWizardPatternRecommendations data={data} patterns={patterns} />
      <ResearchPrompts data={data} />
      {submitError && <p className="text-sm text-red-600 dark:text-red-400">{submitError}</p>}
      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" onClick={() => onSubmit(false)} disabled={isSubmitting} className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 px-6 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50">
          {isSubmitting ? t('preview.saving') : t('preview.saveDraft')}
        </button>
        <button type="button" onClick={() => onSubmit(true)} disabled={isSubmitting} className="flex-1 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
          {isSubmitting ? t('preview.saving') : t('preview.savePublish')}
        </button>
      </div>
    </div>
  );
}

function PreviewValue({ step, data }: Readonly<{ step: WizardDefinition['steps'][number]; data: WizardFormData }>) {
  const values = step.fields.map(f => {
    const v = data[f.name];
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'boolean') return v ? '✓' : '—';
    return v ? String(v) : '—';
  }).filter(v => v !== '—');
  return <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap line-clamp-3">{values.join(' · ') || '—'}</p>;
}

function ResearchPrompts({ data }: Readonly<{ data: WizardFormData }>) {
  const { t } = useTranslation('pitch-wizard');
  return (
    <div className="space-y-4">
      <PromptPanel title={t('research.title')} body={buildResearchPrompt(data)} note={t('research.note')} />
      <PromptPanel title={t('adversarial.title')} body={buildAdversarialPrompt(data)} note={t('adversarial.note')} isAdversarial />
    </div>
  );
}

function PromptPanel({ title, body, note, isAdversarial = false }: Readonly<{ title: string; body: string; note: string; isAdversarial?: boolean }>) {
  const [copied, setCopied] = useState(false);
  const { t } = useTranslation('pitch-wizard');
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => { if (copyTimerRef.current) clearTimeout(copyTimerRef.current); };
  }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(body); } catch { const ta = document.createElement('textarea'); ta.value = body; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); } // NOSONAR (execCommand deprecated but remains the only cross-browser fallback for clipboard write in legacy contexts)
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className={`rounded-xl border p-5 ${isAdversarial ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950' : 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950'}`}>
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">{title}</h3>
          <span className="inline-block rounded-full px-2 py-0.5 text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">{t('research.badge')}</span>
        </div>
        <button type="button" onClick={copy} className="shrink-0 rounded-lg border border-current px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900">
          {copied ? t('research.copied') : t('research.copy')}
        </button>
      </div>
      <pre className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-auto">{body}</pre>
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{note}</p>
    </div>
  );
}
