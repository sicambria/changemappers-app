'use client';

import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MegaphoneIcon, PlusIcon, BarChart3Icon } from 'lucide-react';
import {
  adminCreateCampaignAction,
  adminListCampaignsAction,
  adminGetCampaignStatsAction,
  type CampaignSummary,
} from '@/app/actions/admin/campaigns';
import type { CampaignStats } from '@/lib/campaign-stats';
import { ActionRequirements } from '@/components/ui/ActionRequirements';

const STATUS_KEYS = ['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'] as const;

function CreateForm({ onCreated }: Readonly<{ onCreated: () => void }>) {
  const { t } = useTranslation('admin');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await adminCreateCampaignAction({ name: name.trim(), description: description.trim() || undefined });
    setBusy(false);
    if (res.success) {
      setName('');
      setDescription('');
      onCreated();
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-3">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{t('campaigns.createTitle')}</h2>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('campaigns.nameLabel')}
        className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white"
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={t('campaigns.descriptionLabel')}
        rows={2}
        className="w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-1.5 text-sm text-gray-900 dark:text-white"
      />
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      <ActionRequirements id="campaign-create-requirements" requirements={[!name.trim() && t('campaigns.nameRequired')]} />
      <button
        onClick={submit}
        disabled={busy || !name.trim()}
        aria-describedby={(!busy && !name.trim()) ? 'campaign-create-requirements' : undefined}
        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        <PlusIcon className="w-4 h-4" />
        {busy ? t('campaigns.creating') : t('campaigns.createButton')}
      </button>
    </div>
  );
}

function StatsRow({ stats }: Readonly<{ stats: CampaignStats }>) {
  const { t } = useTranslation('admin');
  return (
    <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
      <div><span className="block text-gray-500 dark:text-gray-400">{t('campaigns.statsTotal')}</span><span className="font-semibold text-gray-900 dark:text-white">{stats.total}</span></div>
      <div><span className="block text-gray-500 dark:text-gray-400">{t('campaigns.statsSent')}</span><span className="font-semibold text-gray-900 dark:text-white">{stats.sent}</span></div>
      <div><span className="block text-gray-500 dark:text-gray-400">{t('campaigns.statsAccepted')}</span><span className="font-semibold text-gray-900 dark:text-white">{stats.accepted}</span></div>
      <div><span className="block text-gray-500 dark:text-gray-400">{t('campaigns.statsAcceptRate')}</span><span className="font-semibold text-gray-900 dark:text-white">{Math.round(stats.acceptRate * 100)}%</span></div>
    </div>
  );
}

function CampaignCard({ campaign }: Readonly<{ campaign: CampaignSummary }>) {
  const { t } = useTranslation('admin');
  const [stats, setStats] = useState<CampaignStats | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStats = async () => {
    if (loading) return;
    setLoading(true);
    const res = await adminGetCampaignStatsAction(campaign.id);
    setLoading(false);
    if (res.success) setStats(res.data);
  };

  const statusLabel = (STATUS_KEYS as readonly string[]).includes(campaign.status)
    ? t(`campaigns.status.${campaign.status}`)
    : campaign.status;

  return (
    <li className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{campaign.name}</h3>
          {campaign.description && <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{campaign.description}</p>}
          <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">{statusLabel} · {campaign.inviteCount} invites</p>
        </div>
        <button
          onClick={loadStats}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 dark:border-gray-600 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <BarChart3Icon className="w-3.5 h-3.5" />
          {t('campaigns.viewStats')}
        </button>
      </div>
      {stats && <StatsRow stats={stats} />}
    </li>
  );
}

export function CampaignsAdminClient({ initialCampaigns }: Readonly<{ initialCampaigns: CampaignSummary[] }>) {
  const { t } = useTranslation('admin');
  const [campaigns, setCampaigns] = useState(initialCampaigns);

  const refresh = useCallback(async () => {
    const res = await adminListCampaignsAction();
    if (res.success) setCampaigns(res.data);
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <header className="flex items-center gap-2">
        <MegaphoneIcon className="w-5 h-5 text-amber-500" />
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white">{t('campaigns.title')}</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">{t('campaigns.subtitle')}</p>
        </div>
      </header>

      <CreateForm onCreated={refresh} />

      {campaigns.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t('campaigns.empty')}</p>
      ) : (
        <ul className="space-y-3">
          {campaigns.map((c) => <CampaignCard key={c.id} campaign={c} />)}
        </ul>
      )}
    </div>
  );
}
