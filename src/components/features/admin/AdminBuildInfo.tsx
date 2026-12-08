'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBuildInfoAction } from '@/app/actions/admin/build-info';

function formatBuiltAt(builtAt: string | null, unknownLabel: string): string {
  if (!builtAt) return unknownLabel;
  const d = new Date(builtAt);
  if (Number.isNaN(d.getTime())) return unknownLabel;
  return d.toISOString();
}

export function AdminBuildInfo() {
  const { t } = useTranslation(['admin']);
  const [commitHash, setCommitHash] = useState<string | null>(null);
  const [builtAt, setBuiltAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getBuildInfoAction()
      .then((info) => {
        if (!cancelled) {
          setCommitHash(info.commitHash);
          setBuiltAt(info.builtAt);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCommitHash('unknown');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (commitHash === null) {
    return null;
  }

  const shortHash = commitHash.length > 12 ? commitHash.slice(0, 12) : commitHash;

  return (
    <div data-testid="admin-build-info" className="mt-4 text-xs text-gray-500 dark:text-gray-400">
      <span>{t('dashboard.buildInfo.title')}</span>
      {': '}
      <span>
        {t('dashboard.buildInfo.commit')}: <span title={commitHash}>{shortHash}</span>
      </span>
      {' · '}
      <span>
        {t('dashboard.buildInfo.builtAt')}: {formatBuiltAt(builtAt, t('dashboard.buildInfo.unknown'))}
      </span>
    </div>
  );
}
