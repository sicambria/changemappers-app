'use client';

import { useTranslation } from 'react-i18next';
import { GrowthRouteLinks } from '@/components/features/growth-hub/GrowthRouteLinks';

export type GrowthInPageTab = 'find' | 'offer' | 'nature';

type GrowthTabEntry =
  | { key: GrowthInPageTab; label: string }
  | { key: 'route-links' };

interface GrowthTabsClientProps {
  activeTab: GrowthInPageTab;
  onTabChange: (tab: GrowthInPageTab) => void;
}

export function GrowthTabsClient({ activeTab, onTabChange }: Readonly<GrowthTabsClientProps>) {
  const { t } = useTranslation('growth');

  const tabs: GrowthTabEntry[] = [
    { key: 'find', label: t('tabs.find') },
    { key: 'offer', label: t('tabs.offer') },
    { key: 'route-links' },
    { key: 'nature', label: t('tabs.nature') },
  ];

  return (
    <div className="border-b border-gray-200 dark:border-gray-700 mb-6 overflow-x-auto scrollbar-none">
      <nav aria-label={t('title')} className="flex -mb-px min-w-max">
        {tabs.map((tab) => {
          if (tab.key === 'route-links') {
            return <GrowthRouteLinks key={tab.key} />;
          }

          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={activeTab === tab.key}
              onClick={() => onTabChange(tab.key)}
              className={`px-4 inline-flex min-h-11 items-center py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.key
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
