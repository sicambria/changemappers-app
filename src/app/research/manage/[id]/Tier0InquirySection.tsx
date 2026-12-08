'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildTier0Payload, CONFIDENCE_LEVELS, LEARNING_METHODS, NEXT_STEPS, TIER0_LIMITS, toTier0Draft,
  type Tier0Draft, type Tier0Inquiry,
} from './tier0-inquiry';

type TextField = 'priorKnowledge' | 'observations' | 'surprises' | 'currentConclusion' | 'confidenceRationale' | 'decision' | 'decisionMaker' | 'decisionRationale';

const INPUT = 'mt-1 block w-full rounded bg-slate-900 p-2';

export default function Tier0InquirySection({ missionId, inquiry, busy, onSave }: Readonly<{
  missionId: string;
  inquiry: Tier0Inquiry;
  busy: boolean;
  onSave: (payload: ReturnType<typeof buildTier0Payload>) => void;
}>) {
  const { t } = useTranslation('research');
  const [draft, setDraft] = useState<Tier0Draft>(() => toTier0Draft(inquiry));
  const set = <K extends keyof Tier0Draft>(key: K, value: Tier0Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const toggleMethod = (method: Tier0Draft['learningMethods'][number], on: boolean) => set('learningMethods', on ? [...draft.learningMethods, method] : draft.learningMethods.filter((m) => m !== method));
  const text = (field: TextField, rows = 3) => (
    <label className="block text-sm font-medium" htmlFor={`tier0-${field}`}>{t(`tier0.${field}`)}
      <textarea id={`tier0-${field}`} rows={rows} value={draft[field]} maxLength={TIER0_LIMITS[field]} aria-describedby={field === 'priorKnowledge' ? 'tier0-priorKnowledge-hint' : undefined} onChange={(event) => set(field, event.target.value)} className={INPUT} />
    </label>
  );
  return (
    <section aria-labelledby="tier0-heading" className="space-y-4 rounded-xl border border-slate-700 p-5">
      <h2 id="tier0-heading" className="text-xl font-semibold">{t('tier0.heading')}</h2>
      <p className="text-sm text-slate-300">{t('tier0.intro')}</p>
      <div>{text('priorKnowledge')}<p id="tier0-priorKnowledge-hint" className="mt-1 text-xs text-slate-400">{t('tier0.priorKnowledgeHint')}</p></div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('tier0.methods')}</legend>
        <p className="text-xs text-slate-400">{t('tier0.methodsHint')}</p>
        <div className="flex flex-wrap gap-4">
          {LEARNING_METHODS.map((method) => (
            <label key={method} htmlFor={`tier0-method-${method}`} className="flex items-center gap-2 text-sm">
              <input id={`tier0-method-${method}`} type="checkbox" checked={draft.learningMethods.includes(method)} onChange={(event) => toggleMethod(method, event.target.checked)} />
              {t(`tier0.method.${method}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {text('observations')}
      {text('surprises')}
      {text('currentConclusion')}
      <label className="block text-sm font-medium" htmlFor="tier0-confidence">{t('tier0.confidence')}
        <select id="tier0-confidence" value={draft.confidence} onChange={(event) => set('confidence', event.target.value as Tier0Draft['confidence'])} className={INPUT}>
          <option value="">{t('tier0.choose')}</option>
          {CONFIDENCE_LEVELS.map((level) => <option key={level} value={level}>{t(`tier0.confidenceLevel.${level}`)}</option>)}
        </select>
      </label>
      {text('confidenceRationale', 2)}
      <label className="block text-sm font-medium" htmlFor="tier0-nextStep">{t('tier0.nextStep')}
        <select id="tier0-nextStep" value={draft.nextStep} onChange={(event) => set('nextStep', event.target.value as Tier0Draft['nextStep'])} className={INPUT}>
          <option value="">{t('tier0.choose')}</option>
          {NEXT_STEPS.map((step) => <option key={step} value={step}>{t(`tier0.nextStepOption.${step}`)}</option>)}
        </select>
      </label>
      {draft.nextStep === 'DECIDE' && (
        <fieldset className="space-y-3 rounded border border-slate-800 p-3">
          <legend className="px-1 text-sm font-medium">{t('tier0.decisionLegend')}</legend>
          {text('decision', 2)}
          {text('decisionMaker', 1)}
          {text('decisionRationale', 2)}
        </fieldset>
      )}
      <button type="button" disabled={busy} className="rounded bg-sky-700 px-3 py-2" onClick={() => onSave(buildTier0Payload(missionId, draft))}>{t('tier0.save')}</button>
    </section>
  );
}
