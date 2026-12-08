'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DatabaseZapIcon, AlertTriangleIcon } from 'lucide-react';
import { wipeDemoDataAction } from '@/app/actions/admin/wipe-demo-data';
import { useStepUpAction } from '@/hooks/useStepUpAction';
import { isStepUpRequired } from '@/lib/step-up';

export function DemoDataResetClient({ allowed }: Readonly<{ allowed: boolean }>) {
  const { t } = useTranslation('admin');
  const { runWithStepUp, dialog } = useStepUpAction();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleWipe = async () => {
    setMessage(null);
    setError(null);
    if (!globalThis.confirm(t('demoDataReset.confirm'))) return;

    setBusy(true);
    try {
      const res = await runWithStepUp(() => wipeDemoDataAction());
      // Step-up dialog cancelled — no-op (user backed out of re-auth).
      if (isStepUpRequired(res)) return;
      if (res.success) {
        setMessage(res.message ?? t('demoDataReset.success'));
      } else {
        setError(res.error ?? t('demoDataReset.failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <DatabaseZapIcon className="h-5 w-5 text-red-500" />
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{t('demoDataReset.title')}</h1>
      </div>

      <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4 space-y-3">
        <div className="flex items-start gap-2">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-red-700 dark:text-red-300">{t('demoDataReset.warningTitle')}</p>
            <p className="text-sm text-red-600 dark:text-red-400">{t('demoDataReset.description')}</p>
          </div>
        </div>

        {!allowed && (
          <p className="text-sm text-gray-600 dark:text-gray-400">{t('demoDataReset.disabledHint')}</p>
        )}

        <button
          type="button"
          onClick={handleWipe}
          disabled={!allowed || busy}
          className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
        >
          <DatabaseZapIcon className="h-4 w-4" />
          {busy ? t('demoDataReset.running') : t('demoDataReset.button')}
        </button>

        {message && <p className="text-sm text-green-600 dark:text-green-400">{message}</p>}
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>

      {dialog}
    </div>
  );
}
