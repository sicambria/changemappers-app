'use client';

// Networks listing client component
// Displays server-fetched umbrella networks with client-side search filtering.

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import Link from 'next/link';
import {
    Card,
    CardContent,
    Button,
    Input,
} from '@/components/ui';
import {
    Network as NetworkIcon,
    SearchIcon,
    UsersIcon,
    PlusIcon,
    ListIcon,
    MapIcon,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import type { NetworkType } from '@/lib/prisma-shared';
import type { OverlayMember } from '@/lib/network-geo-overlay';

export interface NetworkDirectoryItem {
    id: string;
    name: string;
    description: string | null;
    type: NetworkType;
    website: string | null;
    memberCount: number;
    latitude: number | null;
    longitude: number | null;
    memberships: OverlayMember[];
}

interface NetworksPageClientProps {
    networks: NetworkDirectoryItem[];
}

function NetworkCard({ network, t }: Readonly<{ network: NetworkDirectoryItem; t: TFunction<'networks'> }>) {
    return (
        <Link href={`/networks/${network.id}`}>
            <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer group">
                <CardContent className="p-6">
                    <div className="flex items-start justify-between mb-3">
                        <div className="p-2 bg-emerald-100 dark:bg-emerald-900/50 rounded-lg group-hover:bg-emerald-200 dark:group-hover:bg-emerald-800/50 transition-colors">
                            <NetworkIcon className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                        </div>
                    </div>

                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 group-hover:text-emerald-600 transition-colors">
                        {network.name}
                    </h3>

                    {network.description && (
                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 line-clamp-2">
                            {network.description}
                        </p>
                    )}

                    <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                            {t(`networks.types.${network.type}`)}
                        </span>
                        <span className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-300">
                            <UsersIcon className="h-4 w-4" />
                            {t('networks.list.memberCount', { count: network.memberCount })}
                        </span>
                    </div>
                </CardContent>
            </Card>
        </Link>
    );
}

function NetworksEmptyState({ t }: Readonly<{ t: TFunction<'networks'> }>) {
    return (
        <div className="text-center py-12" data-testid="networks-empty-state">
            <NetworkIcon className="h-12 w-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                {t('networks.list.emptyTitle')}
            </h2>
            <p className="text-gray-500 dark:text-gray-400 mb-6 max-w-md mx-auto">
                {t('networks.list.emptyDescription')}
            </p>
            <Link href="/networks/create">
                <Button>
                    <PlusIcon className="h-4 w-4 mr-2" />
                    {t('networks.list.emptyCta')}
                </Button>
            </Link>
        </div>
    );
}

const NetworksMapView = dynamic(
    () => import('./NetworksMapView').then((mod) => mod.NetworksMapView),
    { ssr: false },
);

export function NetworksPageClient({ networks }: Readonly<NetworksPageClientProps>) {
    const { t } = useTranslation('networks');
    const [searchQuery, setSearchQuery] = useState('');
    // Default 'list' keeps the server render and first client render identical.
    const [view, setView] = useState<'list' | 'map'>('list');

    const filteredNetworks = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return networks;

        return networks.filter((network) =>
            [network.name, network.description]
                .some((field) => field?.toLowerCase().includes(query))
        );
    }, [networks, searchQuery]);

    return (
        <div className="max-w-7xl mx-auto px-4 py-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
                    {t('networks.list.title')}
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                    {t('networks.list.subtitle')}
                </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 mb-8">
                <div className="flex-1 relative">
                    <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                        placeholder={t('networks.list.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <div className="flex gap-1" role="group" aria-label={t('networks.list.viewToggle')}>
                    <Button
                        type="button"
                        variant={view === 'list' ? 'primary' : 'secondary'}
                        aria-pressed={view === 'list'}
                        onClick={() => setView('list')}
                        data-testid="networks-view-list"
                    >
                        <ListIcon className="h-4 w-4 mr-2" />
                        {t('networks.list.viewList')}
                    </Button>
                    <Button
                        type="button"
                        variant={view === 'map' ? 'primary' : 'secondary'}
                        aria-pressed={view === 'map'}
                        onClick={() => setView('map')}
                        data-testid="networks-view-map"
                    >
                        <MapIcon className="h-4 w-4 mr-2" />
                        {t('networks.list.viewMap')}
                    </Button>
                </div>
                <Link href="/networks/create">
                    <Button>
                        <PlusIcon className="h-4 w-4 mr-2" />
                        {t('networks.list.createButton')}
                    </Button>
                </Link>
            </div>

            {view === 'map' && networks.length > 0 && <NetworksMapView networks={filteredNetworks} />}

            <div className={view === 'map' ? 'hidden' : 'grid gap-6 md:grid-cols-2 lg:grid-cols-3'}>
                {filteredNetworks.map((network) => (
                    <NetworkCard key={network.id} network={network} t={t} />
                ))}
            </div>

            {networks.length === 0 ? (
                <NetworksEmptyState t={t} />
            ) : filteredNetworks.length === 0 && (
                <div className="text-center py-12" data-testid="networks-no-results">
                    <SearchIcon className="h-12 w-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
                    <p className="text-gray-500 dark:text-gray-400">
                        {t('networks.list.noResults')}
                    </p>
                </div>
            )}
        </div>
    );
}
