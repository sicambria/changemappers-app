'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getOnboardingState, reacceptCharterAction } from '@/app/actions/onboarding';
import { LEGAL_VERSIONS } from '@/lib/legal-versions';

type Status = 'hidden' | 'pending' | 'saving' | 'accepted' | 'failed';

/** Shown only to members who accepted the agreements and an earlier Charter version. */
export function CharterAcceptance() {
  const { t } = useTranslation('common');
  const [status, setStatus] = useState<Status>('hidden');
  const [checked, setChecked] = useState(false);
  const doneRef = useRef<HTMLOutputElement>(null);

  // The button that had focus is gone after saving; move focus to the confirmation.
  useEffect(() => {
    if (status === 'accepted') doneRef.current?.focus();
  }, [status]);

  useEffect(() => {
    let cancelled = false;
    getOnboardingState()
      .then((res) => {
        const state = res.success ? res.data : null;
        const outdated = Boolean(state?.agreementsAcceptedAt && state.charterVersion && state.charterVersion !== LEGAL_VERSIONS.charter);
        if (!cancelled && outdated) {
          setStatus('pending');
        }
      })
      .catch(() => {
        // The Charter stays readable; the prompt simply does not appear.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const accept = async () => {
    setStatus('saving');
    try {
      const res = await reacceptCharterAction(checked);
      setStatus(res.success ? 'accepted' : 'failed');
    } catch {
      setStatus('failed');
    }
  };

  if (status === 'hidden') return null;

  if (status === 'accepted') {
    return (
      <output ref={doneRef} tabIndex={-1} className="mt-8 block rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
        {t('governance.reaccept.done')}
      </output>
    );
  }

  return (
    <section aria-labelledby="charter-reaccept" className="mt-8 space-y-3 rounded-lg border border-emerald-300 p-5 dark:border-emerald-800">
      <h2 id="charter-reaccept" className="text-xl font-semibold text-gray-950 dark:text-gray-50">{t('governance.reaccept.title')}</h2>
      <p className="text-gray-700 dark:text-gray-300">{t('governance.reaccept.body')}</p>
      <Link href="/about/governance/charter" target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">
        {t('governance.reaccept.read')}
      </Link>
      <label className="flex items-start gap-3 text-gray-800 dark:text-gray-200">
        <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>{t('governance.reaccept.checkbox')}</span>
      </label>
      <button
        type="button"
        onClick={accept}
        disabled={!checked || status === 'saving'}
        className="rounded-lg bg-emerald-700 px-5 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
      >
        {t('governance.reaccept.button')}
      </button>
      {status === 'failed' && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">{t('governance.reaccept.failed')}</p>
      )}
    </section>
  );
}
