'use client';

// Map view of the networks directory (umbrella-networks Phase 5): DiscoveryMap with no entity
// markers, only the geo overlay pinning networks at their footprint centroid.

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { DiscoveryMap } from '@/components/map/DiscoveryMap';
import { resolveNetworkAnchors, type OverlayNetwork } from '@/lib/network-geo-overlay';
import type { NetworkDirectoryItem } from './NetworksPageClient';

export function NetworksMapView({ networks }: Readonly<{ networks: NetworkDirectoryItem[] }>) {
    const { t } = useTranslation('networks');
    const router = useRouter();
    const overlay: OverlayNetwork[] = networks;
    const located = useMemo(() => resolveNetworkAnchors(overlay).size, [overlay]);

    return (
        <div className="mb-8" data-testid="networks-map-view">
            {located === 0 && (
                <p className="mb-3 text-sm text-gray-500 dark:text-gray-400" data-testid="networks-map-no-located">
                    {t('networks.map.noLocated')}
                </p>
            )}
            <div className="relative h-[60vh] min-h-[360px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
                <DiscoveryMap
                    entities={[]}
                    networkOverlay={overlay}
                    overlayOnly
                    onNetworkSelect={(id) => router.push(`/networks/${id}`)}
                />
            </div>
        </div>
    );
}
