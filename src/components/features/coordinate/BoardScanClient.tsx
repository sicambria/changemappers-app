'use client';
import { useState, useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import type { ScanResult, ScanFilters, ScanGroup, ScanGroupItem } from '@/app/actions/board-scan';
import { scanInitiativesAction } from '@/app/actions/board-scan';

const INITIATIVE_STATES = [
  'IMAGINED',
  'EXPLORING',
  'PLANNED',
  'IN_PROGRESS',
  'INTEGRATING',
  'COMPLETED',
] as const;

const BOARD_SCOPES = [
  'PERSONAL',
  'COMMUNITY_INTERNAL',
  'COMMUNITY_PUBLIC',
  'BIOREGIONAL',
  'NATIONAL',
  'INTERNATIONAL',
] as const;

type Props = {
  initialResult: ScanResult;
};

function FilterBar({
  filters,
  onChange,
  pending,
}: Readonly<{
  filters: ScanFilters;
  onChange: (f: ScanFilters) => void;
  pending: boolean;
}>) {
  const { t } = useTranslation('coordinate');

  return (
    <div className="flex flex-wrap gap-3 mb-6">
      <input
        type="text"
        value={filters.query ?? ''}
        onChange={(e) => onChange({ ...filters, query: e.target.value })}
        placeholder={t('scan.filterQueryPlaceholder')}
        disabled={pending}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-[200px]"
        aria-label={t('scan.filterQuery')}
      />
      <select
        value={filters.state ?? ''}
        onChange={(e) => onChange({ ...filters, state: e.target.value || undefined })}
        disabled={pending}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        aria-label={t('scan.filterState')}
      >
        <option value="">{t('scan.filterStateAll')}</option>
        {INITIATIVE_STATES.map((s) => (
          <option key={s} value={s}>{t(`states.${s}`)}</option>
        ))}
      </select>
      <select
        value={filters.scope ?? ''}
        onChange={(e) => onChange({ ...filters, scope: e.target.value || undefined })}
        disabled={pending}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        aria-label={t('scan.filterScope')}
      >
        <option value="">{t('scan.filterScopeAll')}</option>
        {BOARD_SCOPES.map((s) => (
          <option key={s} value={s}>{t(`scan.scopeLabels.${s}`)}</option>
        ))}
      </select>
    </div>
  );
}

function InitiativeRow({ initiative }: Readonly<{ initiative: ScanGroupItem }>) {
  const { t } = useTranslation('coordinate');

  return (
    <Link
      href={`/tasks/initiative/${initiative.id}`}
      className="block rounded-lg border border-gray-200 bg-white px-4 py-3 hover:bg-gray-50 transition group"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900 group-hover:text-emerald-700 truncate">
            {initiative.title}
          </p>
          {initiative.description && (
            <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{initiative.description}</p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 font-medium">
          {t(`states.${initiative.state}`)}
        </span>
      </div>
      {initiative.createdBy && (
        <p className="mt-1 text-xs text-gray-400">
          {initiative.createdBy.name ?? initiative.createdBy.id}
          {' · '}
          {initiative._count.updates} {t('updates.title').toLowerCase()}
        </p>
      )}
    </Link>
  );
}

function BoardGroup({ group }: Readonly<{ group: ScanGroup }>) {
  const { t } = useTranslation('coordinate');

  return (
    <section className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">{group.boardName}</h2>
          <p className="text-xs text-gray-500">{t(`scan.scopeLabels.${group.boardScope}`)}</p>
        </div>
        <Link
          href={`/tasks/${group.boardId}`}
          className="text-xs text-emerald-600 hover:underline"
        >
          {t('scan.viewBoard')}
        </Link>
      </div>
      <div className="space-y-2">
        {group.initiatives.map((initiative) => (
          <InitiativeRow key={initiative.id} initiative={initiative} />
        ))}
      </div>
    </section>
  );
}

export default function BoardScanClient({ initialResult }: Readonly<Props>) {
  const { t } = useTranslation('coordinate');
  const [result, setResult] = useState<ScanResult>(initialResult);
  const [filters, setFilters] = useState<ScanFilters>({});
  const [pending, startTransition] = useTransition();
  const scanSeqRef = useRef(0);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    scanSeqRef.current += 1;
  }, []);

  function handleFilterChange(newFilters: ScanFilters) {
    setFilters(newFilters);
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    const seq = ++scanSeqRef.current;
    scanTimerRef.current = setTimeout(() => {
      startTransition(async () => {
        const res = await scanInitiativesAction(newFilters);
        if (seq !== scanSeqRef.current) return;
        if (res.success && res.data) setResult(res.data);
      });
    }, 300);
  }

  const totalLabel = result.total === 1
    ? t('scan.resultsTotal', { count: result.total })
    : t('scan.resultsTotalPlural', { count: result.total });

  return (
    <div>
      <FilterBar filters={filters} onChange={handleFilterChange} pending={pending} />
      <p className="text-sm text-gray-500 mb-4" aria-live="polite">
        {pending ? '…' : totalLabel}
      </p>
      {result.groups.length === 0 ? (
        <p className="text-sm text-gray-500 py-8 text-center">{t('scan.noResults')}</p>
      ) : (
        result.groups.map((group) => <BoardGroup key={group.boardId} group={group} />)
      )}
    </div>
  );
}
