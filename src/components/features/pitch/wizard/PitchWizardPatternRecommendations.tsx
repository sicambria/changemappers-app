'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { usePatternRecommendations } from '@/hooks/usePatternRecommendations';
import type { PatternSummary } from '@/lib/pitch/pattern-recommendations';
import type { WizardFormData } from './config/wizard-types';

type Props = {
  data: WizardFormData;
  patterns: PatternSummary[];
};

export default function PitchWizardPatternRecommendations({ data, patterns }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');
  const recommendations = usePatternRecommendations(data, patterns);
  if (recommendations.length === 0) return null;

  return (
    <section aria-labelledby="pitch-wizard-patterns-title" className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 p-5">
      <h3 id="pitch-wizard-patterns-title" className="font-semibold text-gray-900 dark:text-gray-100">{t('patterns.title')}</h3>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{t('patterns.note')}</p>
      <ul className="mt-3 space-y-3">
        {recommendations.map(({ pattern }) => (
          <li key={pattern.id} className="text-sm text-gray-800 dark:text-gray-200">
            <span className="font-medium">{pattern.name}</span>
            <span className="ml-2 inline-block rounded-full bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">{pattern.abbr}</span>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{pattern.definition}</p>
          </li>
        ))}
      </ul>
      <Link href="/learn/patterns" className="mt-3 inline-block text-xs text-emerald-700 dark:text-emerald-300 hover:underline">{t('patterns.learnMore')}</Link>
    </section>
  );
}
