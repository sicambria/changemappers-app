'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';

type GrowthDestination = 'myOffers' | 'connections';

interface GrowthRouteLinksProps {
  currentPage?: GrowthDestination;
}

const destinations: Array<{ key: GrowthDestination; href: string; label: string }> = [
  { key: 'myOffers', href: '/growth/my-offers', label: 'tabs.myOffers' },
  { key: 'connections', href: '/growth/connections', label: 'tabs.connections' },
];

export function GrowthRouteLinks({ currentPage }: Readonly<GrowthRouteLinksProps>) {
  const { t } = useTranslation('growth');

  return destinations.map((destination) => {
    const isCurrent = destination.key === currentPage;

    return (
      <Link
        key={destination.key}
        href={destination.href}
        aria-current={isCurrent ? 'page' : undefined}
        className={`px-4 inline-flex min-h-11 items-center py-2 text-sm font-medium border-b-2 transition-colors ${
          isCurrent
            ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
            : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300'
        }`}
      >
        {t(destination.label)}
      </Link>
    );
  });
}
