'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getNetworkPartnersViewAction } from '@/app/actions/network-partners';
import type { NetworkPartnersView } from '@/lib/network-partners';
import { Button } from '@/components/ui';
import { NetworkPartnersPanel } from '@/components/features/networks/NetworkPartnersPanel';

interface NetworkPartnersIslandProps {
    networkId: string;
}

type IslandState = { status: 'loading' } | { status: 'ready'; view: NetworkPartnersView } | { status: 'error'; message: string };

/**
 * Lazy island for the Phase-3 Partners tab. Fetches the partners view on mount — and
 * `NetworkDetailTabs` mounts tab content only for the active tab (inactive content
 * unmounts), so the cross-network aggregation runs only when the user actually opens
 * the Partners tab, never as eager per-page compute. Remounting (tab away and back)
 * refetches: no module-level cache, so the view cannot go stale within a session.
 */
export function NetworkPartnersIsland({ networkId }: Readonly<NetworkPartnersIslandProps>) {
    const { t } = useTranslation('networks');
    // ACTIVE_DEV_RULES §1B: `t` is not identity-stable — never in effect deps. The fallback
    // string below is defensive only (the action always returns a localized error).
    const tRef = useRef(t);
    useEffect(() => {
        tRef.current = t;
    });
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<IslandState>({ status: 'loading' });

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setState({ status: 'loading' });
            try {
                const result = await getNetworkPartnersViewAction(networkId);
                if (cancelled) return;
                if (result.success) setState({ status: 'ready', view: result.data });
                else setState({ status: 'error', message: result.error ?? tRef.current('networks.partners.loadError') });
            } catch {
                // Transport-level rejection (network/RSC failure): the action
                // never resolved, so recover to the error state instead of
                // loading forever (20261117-partners-island-transport-rejection-loading).
                if (cancelled) return;
                setState({ status: 'error', message: tRef.current('networks.partners.loadError') });
            }
        }
        void load();
        return () => {
            cancelled = true;
        };
    }, [networkId, attempt]);

    if (state.status === 'ready') {
        return <NetworkPartnersPanel view={state.view} />;
    }
    if (state.status === 'error') {
        return (
            <div className="space-y-3" role="alert">
                <p className="text-sm text-gray-500 dark:text-gray-400">{state.message}</p>
                <Button size="sm" variant="outline" type="button" onClick={() => setAttempt((n) => n + 1)}>
                    {t('networks.partners.retry')}
                </Button>
            </div>
        );
    }
    return <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.loading')}</p>;
}
