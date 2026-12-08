'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ConnectingGuide } from '@/lib/connection-guide';

type Mark = 'fits' | 'different' | 'not-workable' | 'unsure';

const MARK_KEYS: Mark[] = ['fits', 'different', 'not-workable', 'unsure'];

function markOf(marks: Record<string, Mark>, id: string): Mark | null {
  return marks[id] ?? null;
}

function copyTemplate(guide: ConnectingGuide): string {
  const head = guide.template.columns.join(' | ');
  return `${head}\n| | | |\n\n${guide.template.confirmLine}`;
}

export default function ConnectingGuideClient({ guide, usedFallback }: Readonly<{ guide: ConnectingGuide; usedFallback: boolean }>) {
  const { t } = useTranslation('learning');
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const chooseMark = (topicId: string, mark: Mark) => setMarks((prev) => ({ ...prev, [topicId]: mark }));
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const tierName = (id: string): string => guide.tiers.find((tier) => tier.id === id)?.meantFor ?? id;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(copyTemplate(guide));
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  }

  function clearDismissals() {
    try {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key?.startsWith('cm-connecting-invite-v1-')) keys.push(key);
      }
      for (const key of keys) window.localStorage.removeItem(key);
    } catch {
      // Storage can be blocked; the guide works without it.
    }
    setDismissed(true);
  }

  return (
    <div className="mt-8 space-y-8">
      {usedFallback && <p role="note" className="rounded-lg bg-amber-50 p-4 text-sm text-gray-800 dark:bg-amber-950 dark:text-gray-100">{t('connecting.fallbackNotice')}</p>}

      <section aria-labelledby="connecting-types">
        <h2 id="connecting-types" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.typesTitle')}</h2>
        <ul className="mt-3 space-y-2">
          {guide.types.map((ty) => (
            <li key={ty.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <p className="font-semibold text-gray-900 dark:text-gray-100">{ty.title}</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{ty.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="connecting-tiers">
        <h2 id="connecting-tiers" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.tiersTitle')}</h2>
        <ul className="mt-3 space-y-2">
          {guide.tiers.map((tier) => (
            <li key={tier.id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <p className="font-semibold text-gray-900 dark:text-gray-100">{tier.meantFor}</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{tier.topics}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">{t('connecting.tiersNote')}</p>
      </section>

      <section aria-labelledby="connecting-topics">
        <h2 id="connecting-topics" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.topicsTitle')}</h2>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{guide.timeEstimate}</p>
        <div className="mt-4 space-y-4">
          {guide.topics.map((topic) => (
            <article key={topic.id} className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
              <h3 className="text-lg font-semibold text-gray-950 dark:text-gray-50">{topic.title}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-gray-800 dark:text-gray-200">
                {topic.questions.map((q, qi) => <li key={`${topic.id}-${qi}`}>{q}</li>)}
              </ul>
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">{t('connecting.agreementToConsider')}: {topic.agreement}</p>
              <fieldset className="mt-3 flex flex-wrap gap-2" aria-label={topic.title}>
                {MARK_KEYS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => chooseMark(topic.id, m)}
                    aria-pressed={markOf(marks, topic.id) === m}
                    className={`rounded-lg border px-3 py-1 text-sm font-medium ${markOf(marks, topic.id) === m ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-300'}`}
                  >
                    {t(`connecting.marks.${m}`)}
                  </button>
                ))}
              </fieldset>
              <p className="mt-2 text-sm italic text-gray-600 dark:text-gray-400">{t('connecting.hiddenAssumption')}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="connecting-safety">
        <h2 id="connecting-safety" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.safetyTitle')}</h2>
        <p role="note" className="mt-3 rounded-r-lg border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-gray-800 dark:bg-emerald-950 dark:text-gray-100">{guide.safetyNote}</p>
      </section>

      <section aria-labelledby="connecting-flow">
        <h2 id="connecting-flow" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.flowTitle')}</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-gray-800 dark:text-gray-200">
          {guide.flow.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>

      <section aria-labelledby="connecting-privacy">
        <h2 id="connecting-privacy" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.privacyTitle')}</h2>
        <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">{guide.privacy.note}</p>
        <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{guide.privacy.shared}</p>
        <h3 className="mt-3 text-base font-semibold text-gray-950 dark:text-gray-50">{t('connecting.agreementRulesTitle')}</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
          {guide.agreementRules.map((rule) => <li key={rule}>{rule}</li>)}
        </ul>
      </section>

      <section aria-labelledby="connecting-minimum">
        <h2 id="connecting-minimum" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.minimumTitle')}</h2>
        <ul className="mt-3 space-y-2">
          {Object.entries(guide.minimum).map(([tier, text]) => (
            <li key={tier} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <p className="font-semibold text-gray-900 dark:text-gray-100">{tierName(tier)}</p>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{t('connecting.minimumNote')}</p>
      </section>

      <section aria-labelledby="connecting-situation">
        <h2 id="connecting-situation" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{guide.situation.title}</h2>
        <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">{guide.situation.story}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
          {guide.situation.options.map((o) => <li key={o}>{o}</li>)}
        </ul>
      </section>

      <section aria-labelledby="connecting-template">
        <h2 id="connecting-template" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.templateTitle')}</h2>
        <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">{guide.template.note}</p>
        <table className="mt-3 w-full border-collapse text-sm">
          <thead>
            <tr>
              {guide.template.columns.map((c) => <th key={c} className="border border-gray-300 p-2 text-left dark:border-gray-700">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr>{guide.template.columns.map((c) => <td key={c} className="border border-gray-300 p-2 dark:border-gray-700"> </td>)}</tr>
          </tbody>
        </table>
        <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{guide.template.confirmLine}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => void handleCopy()} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">{t('connecting.copyTemplate')}</button>
          <button type="button" onClick={() => window.print()} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 dark:border-gray-700 dark:text-gray-300">{t('connecting.print')}</button>
        </div>
        {copied && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{t('connecting.copied')}</p>}
        {copyFailed && <p role="alert" className="mt-2 text-sm text-gray-700 dark:text-gray-300">{t('connecting.copyFailed')}</p>}
      </section>

      <section aria-labelledby="connecting-required">
        <h2 id="connecting-required" className="text-2xl font-semibold text-gray-950 dark:text-gray-50">{t('connecting.requiredTitle')}</h2>
        <div className="mt-3 space-y-2 text-sm text-gray-700 dark:text-gray-300">
          <p>{guide.requiredCopy.notLegal}</p>
          <p>{guide.requiredCopy.independentAdvice}</p>
          <p>{guide.requiredCopy.outsideHelp}</p>
          <p>{guide.requiredCopy.leaveFreely}</p>
        </div>
      </section>

      <section aria-labelledby="connecting-dismissals">
        <h2 id="connecting-dismissals" className="text-lg font-semibold text-gray-950 dark:text-gray-50">{t('connecting.dismissalsTitle')}</h2>
        <button type="button" onClick={clearDismissals} className="mt-2 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">{t('connecting.clearDismissals')}</button>
        {dismissed && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t('connecting.dismissalsCleared')}</p>}
      </section>
    </div>
  );
}
