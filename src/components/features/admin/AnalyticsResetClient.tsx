'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BarChartIcon, Trash2Icon } from 'lucide-react';
import { resetAnalyticsAction, type AnalyticsResetResult } from '@/app/actions/admin/analytics-reset';
import { useStepUpAction } from '@/hooks/useStepUpAction';
import { isStepUpRequired } from '@/lib/step-up';

interface AnalyticsCounts {
  log: number;
  daily: number;
  weekly: number;
  monthly: number;
}

const ZERO_COUNTS: AnalyticsCounts = { log: 0, daily: 0, weekly: 0, monthly: 0 };

function CountsTable({ counts }: Readonly<{ counts: AnalyticsCounts }>) {
  const { t } = useTranslation('admin');
  const rows: { key: keyof AnalyticsCounts; label: string }[] = [
    { key: 'log', label: t('analyticsReset.counts.log') },
    { key: 'daily', label: t('analyticsReset.counts.daily') },
    { key: 'weekly', label: t('analyticsReset.counts.weekly') },
    { key: 'monthly', label: t('analyticsReset.counts.monthly') },
  ];
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow">
      <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
        <thead className="bg-gray-50 dark:bg-gray-900">
          <tr>
            <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
              {t('analyticsReset.tableDataset')}
            </th>
            <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
              {t('analyticsReset.tableRows')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {rows.map((row) => (
            <tr key={row.key} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
              <td className="px-4 py-2.5 text-sm text-gray-900 dark:text-white">{row.label}</td>
              <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400">
                {counts[row.key].toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AnalyticsResetClient({ initialCounts }: Readonly<{ initialCounts: AnalyticsCounts }>) {
  const { t } = useTranslation('admin');
  const { runWithStepUp, dialog } = useStepUpAction();
  const [counts, setCounts] = useState<AnalyticsCounts>(initialCounts);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AnalyticsResetResult | null>(null);

  const handleReset = async () => {
    if (!globalThis.confirm(t('analyticsReset.confirm'))) return;
    setError(null);
    setLastResult(null);
    setBusy(true);
    try {
      const res = await runWithStepUp(() => resetAnalyticsAction());
      if (isStepUpRequired(res)) return; // user cancelled the re-auth dialog
      if (res.success) {
        setLastResult(res.data);
        setCounts(ZERO_COUNTS);
      } else {
        setError(res.error ?? t('analyticsReset.error'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <BarChartIcon className="h-5 w-5 text-emerald-500" />
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white">{t('analyticsReset.title')}</h1>
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400">{t('analyticsReset.description')}</p>

      <CountsTable counts={counts} />

      {error && <p className="text-sm text-red-500">{error}</p>}
      {lastResult && (
        <p className="text-sm text-emerald-600 dark:text-emerald-400">
          {t('analyticsReset.success', {
            count: lastResult.log + lastResult.daily + lastResult.weekly + lastResult.monthly,
          })}
        </p>
      )}

      <button
        onClick={handleReset}
        disabled={busy}
        className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
      >
        <Trash2Icon className="h-4 w-4" />
        {busy ? t('analyticsReset.resetting') : t('analyticsReset.resetButton')}
      </button>

      {dialog}
    </div>
  );
}
