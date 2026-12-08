'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(key: string) {
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // Storage can be blocked; the invite simply shows again.
  }
}

export default function ConnectingInvite({ surface }: Readonly<{ surface: string }>) {
  const { t } = useTranslation('learning');
  const key = `cm-connecting-invite-v1-${surface}`;
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(readDismissed(key));
  }, [key]);

  useEffect(() => {
    if (dismissed) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDismissed(true);
        writeDismissed(key);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key, dismissed]);

  if (dismissed) return null;

  function dismiss() {
    setDismissed(true);
    writeDismissed(key);
  }

  return (
    <p role="note" className="mt-4 rounded-r-lg border-l-4 border-emerald-600 bg-emerald-50 p-4 text-sm text-gray-800 dark:bg-emerald-950 dark:text-gray-100">
      {t('connecting.inviteText')}{' '}
      <Link href="/learn/connecting" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-300">{t('connecting.inviteLink')}</Link>{' '}
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('connecting.inviteDismiss')}
        className="ml-2 rounded px-2 py-1 font-medium text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700 dark:text-emerald-200"
      >
        {t('connecting.inviteDismiss')}
      </button>
    </p>
  );
}
