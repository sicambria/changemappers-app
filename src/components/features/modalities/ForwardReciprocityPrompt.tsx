'use client';

/**
 * ForwardReciprocityPrompt
 *
 * The CMAP2 pass-it-forward card: not returning the favour, but moving it
 * forward. Lightweight by design: one offer link, one skip, no score.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Sentry from '@sentry/nextjs';
import { useTranslation } from 'react-i18next';
import { respondToForwardReciprocityPromptAction } from '@/app/actions/forward-reciprocity';

/** Longest the offer button waits for the response to be recorded. */
const NAVIGATE_AFTER_MS = 3000;

const REPORT_TAGS = { tags: { scope: 'forward-reciprocity:respond' } };

/** Records an answer; a thrown or refused response is reported, never swallowed. */
async function respond(input: { promptId: string; skip?: boolean }): Promise<boolean> {
  try {
    const result = await respondToForwardReciprocityPromptAction(input);
    if (!result.success) Sentry.captureMessage('forward-reciprocity response refused', REPORT_TAGS);
    return result.success;
  } catch (error) {
    Sentry.captureException(error, REPORT_TAGS);
    return false;
  }
}

interface ForwardReciprocityPromptProps {
  promptId: string;
  /** Link destination — defaults to /contribute/offer/new but can be modality-specific */
  offerPath?: string;
}

export default function ForwardReciprocityPrompt({
  promptId,
  offerPath = '/contribute/offer/new',
}: Readonly<ForwardReciprocityPromptProps>) {
  const { t } = useTranslation('modalities');
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [failed, setFailed] = useState(false);

  async function createOffer() {
    setPending(true);
    // "Completed" means the user took the offer path; no offer is verified and
    // nothing is scored from it.
    await Promise.race([respond({ promptId }), new Promise((resolve) => setTimeout(resolve, NAVIGATE_AFTER_MS))]);
    router.push(offerPath);
  }

  async function skip() {
    setPending(true);
    setFailed(false);
    const recorded = await respond({ promptId, skip: true });
    setPending(false);
    if (recorded) setHidden(true);
    else setFailed(true);
  }

  if (hidden) return null;

  return (
    <section
      className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950"
      aria-label={t('forwardReciprocity.title')}
    >
      <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-100">
        {t('forwardReciprocity.title')}
      </h2>
      <p className="mb-4 text-sm text-slate-700 dark:text-slate-300">{t('forwardReciprocity.body')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={createOffer}
          disabled={pending}
          className="inline-flex items-center rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-60"
        >
          {t('forwardReciprocity.createOffer')}
        </button>
        <button
          type="button"
          onClick={skip}
          disabled={pending}
          className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 underline-offset-4 hover:underline focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60 dark:text-slate-200"
        >
          {t('forwardReciprocity.skip')}
        </button>
      </div>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">
          {t('forwardReciprocity.error')}
        </p>
      )}
    </section>
  );
}
