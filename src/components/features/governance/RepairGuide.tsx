'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const FRICTIONS = ['unheard', 'expectations', 'effort', 'promise', 'tone', 'values', 'boundary', 'other'] as const;
const RATINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const TECHNIQUES = ['pause', 'turns', 'sentence', 'mirror', 'step'] as const;
const FIRST_MEDIATOR_RATING = 6;

const CARD = 'space-y-3 rounded-lg border border-gray-200 p-5 dark:border-gray-800';
const HEADING = 'text-xl font-semibold text-gray-950 dark:text-gray-50';

function choiceClass(selected: boolean) {
  return `rounded-lg border px-3 py-2 text-sm ${
    selected
      ? 'border-emerald-700 bg-emerald-700 text-white'
      : 'border-gray-300 text-gray-800 dark:border-gray-700 dark:text-gray-200'
  }`;
}

function Guidance({ rating }: Readonly<{ rating: number }>) {
  const { t } = useTranslation('common');
  const suggestMediator = rating >= FIRST_MEDIATOR_RATING;
  return (
    <section className={CARD}>
      <h2 className={HEADING}>{t(suggestMediator ? 'repair.mediator.title' : 'repair.guidance.title')}</h2>
      <p className="text-gray-700 dark:text-gray-300">{t(suggestMediator ? 'repair.mediator.body' : 'repair.guidance.body')}</p>
      {!suggestMediator && (
        <ol className="list-decimal space-y-2 pl-5 text-gray-700 dark:text-gray-300">
          {TECHNIQUES.map((key) => <li key={key}>{t(`repair.guidance.techniques.${key}`)}</li>)}
        </ol>
      )}
    </section>
  );
}

/** Self-guided repair. Choices live only in this component: nothing is stored or sent. */
export function RepairGuide() {
  const { t } = useTranslation('common');
  const [frictions, setFrictions] = useState<ReadonlyArray<string>>([]);
  const [rating, setRating] = useState<number | null>(null);

  const toggle = (key: string) =>
    setFrictions((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  return (
    <div className="mt-8 space-y-6">
      <p role="note" className="rounded-r-lg border-l-4 border-amber-600 bg-amber-50 p-4 text-sm text-gray-800 dark:bg-amber-950 dark:text-gray-100">
        {t('repair.safety')}
      </p>

      <section aria-labelledby="repair-name" className={CARD}>
        <h2 id="repair-name" className={HEADING}>{t('repair.name.title')}</h2>
        <p className="text-gray-700 dark:text-gray-300">{t('repair.name.body')}</p>
        <div className="flex flex-wrap gap-2">
          {FRICTIONS.map((key) => (
            <button key={key} type="button" aria-pressed={frictions.includes(key)} onClick={() => toggle(key)} className={choiceClass(frictions.includes(key))}>
              {t(`repair.name.frictions.${key}`)}
            </button>
          ))}
        </div>
        <p className="text-sm italic text-gray-600 dark:text-gray-400">{t('repair.name.sentence')}</p>
      </section>

      <section aria-labelledby="repair-rate" className={CARD}>
        <h2 id="repair-rate" className={HEADING}>{t('repair.rate.title')}</h2>
        <p className="text-gray-700 dark:text-gray-300">{t('repair.rate.body')}</p>
        <div className="flex flex-wrap gap-2">
          {RATINGS.map((value) => (
            <button key={value} type="button" aria-pressed={rating === value} onClick={() => setRating(value)} className={`min-w-11 ${choiceClass(rating === value)}`}>
              {value}
            </button>
          ))}
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">{t('repair.rate.privacy')}</p>
      </section>

      <div aria-live="polite">{rating !== null && <Guidance rating={rating} />}</div>

      <section aria-labelledby="repair-scope" className={CARD}>
        <h2 id="repair-scope" className={HEADING}>{t('repair.scope.title')}</h2>
        <p className="text-gray-700 dark:text-gray-300">{t('repair.scope.body')}</p>
        <p className="text-gray-700 dark:text-gray-300">{t('repair.scope.contact')}</p>
        <Link href="/feedback" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">
          {t('repair.scope.contactLink')}
        </Link>
      </section>
    </div>
  );
}
