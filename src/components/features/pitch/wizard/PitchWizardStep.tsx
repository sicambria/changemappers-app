'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import WizardFieldRenderer from './WizardFieldRenderer';
import type { WizardStep, WizardField, WizardFormData, MentorHighlight } from './config/wizard-types';

type RDGOption = { id: string; key: string; label: string; labelHu: string | null; category: string };

type Props = {
  step: WizardStep;
  initialValues: WizardFormData;
  onNext: (values: WizardFormData) => void;
  onBack: () => void;
  isFirst: boolean;
  rdgOptions: RDGOption[];
  tagSuggestions: string[];
};

const HIGHLIGHT_STYLES: Record<MentorHighlight, string> = {
  trust: 'bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800',
  clarity: 'bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800',
  credibility: 'bg-purple-50 dark:bg-purple-950 border-purple-200 dark:border-purple-800',
  resonance: 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800',
};

const BADGE_STYLES: Record<MentorHighlight, string> = {
  trust: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  clarity: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  credibility: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  resonance: 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200',
};

export default function PitchWizardStep({ step, initialValues, onNext, onBack, isFirst, rdgOptions, tagSuggestions }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');
  const [values, setValues] = useState<WizardFormData>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const update = (name: keyof WizardFormData, value: unknown) => {
    setValues(prev => ({ ...prev, [name]: value }));
    setErrors(prev => { const next = { ...prev }; delete next[name]; return next; });
  };

  const getFieldError = (type: WizardField['type'], v: unknown): string | undefined => {
    if (type === 'rdg-multi') return (!Array.isArray(v) || v.length === 0) ? t('errors.selectOne') : undefined;
    if (type !== 'tags' && (v === undefined || v === '' || v === null)) return t('errors.required');
    return undefined;
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    for (const field of step.fields) {
      if (field.type === 'toggle' || step.isOptional) continue;
      const msg = getFieldError(field.type, values[field.name]);
      if (msg) next[field.name] = msg;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = () => { if (validate()) onNext(values); };

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <aside className={`rounded-xl border p-5 lg:w-64 shrink-0 ${HIGHLIGHT_STYLES[step.mentorHighlight]}`}>
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold mb-3 ${BADGE_STYLES[step.mentorHighlight]}`}>
          {t(`highlight.${step.mentorHighlight}`)}
        </span>
        <p className="text-sm text-gray-700 dark:text-gray-300">{t(step.mentorMessageKey)}</p>
        {step.isOptional && <p className="mt-2 text-xs text-gray-500">{t('step.optional')}</p>}
      </aside>
      <div className="flex-1 space-y-4">
        {step.fields.map(field => (
          <WizardFieldRenderer key={field.name} field={field} value={values[field.name]} onChange={v => update(field.name, v)} error={errors[field.name]} rdgOptions={rdgOptions} suggestions={tagSuggestions} />
        ))}
        <div className="flex justify-between pt-4">
          {!isFirst && <button type="button" onClick={onBack} className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100">{t('nav.back')}</button>}
          <div />
          <button type="button" onClick={submit} className="rounded-lg bg-emerald-600 px-6 py-2 text-sm font-medium text-white hover:bg-emerald-700">{t('nav.next')}</button>
        </div>
      </div>
    </div>
  );
}
