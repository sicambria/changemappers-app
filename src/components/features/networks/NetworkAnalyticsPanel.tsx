'use client';

import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui';
import type { NetworkAnalyticsView } from '@/lib/network-analytics';

interface NetworkAnalyticsPanelProps {
    view: NetworkAnalyticsView;
}

function Tile({ label, value }: Readonly<{ label: string; value: string | number }>) {
    return (
        <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-800">
            <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{value}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        </div>
    );
}

function SummaryTiles({ view }: Readonly<{ view: NetworkAnalyticsView }>) {
    const { t } = useTranslation('networks');
    const fragmentationLabelKey = `networks.analytics.fragmentationLabels.${view.fragmentationLabel}`;
    const fragmentationLabelText = t(fragmentationLabelKey);
    const fragmentationValue = `${view.fragmentationScore.toFixed(2)} · ${fragmentationLabelText}`;
    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label={t('networks.analytics.nodeCount')} value={view.nodeCount} />
            <Tile label={t('networks.analytics.edgeCount')} value={view.edgeCount} />
            <Tile label={t('networks.analytics.componentCount')} value={view.componentCount} />
            <Tile label={t('networks.analytics.fragmentationScore')} value={fragmentationValue} />
        </div>
    );
}

function BrokersList({ view }: Readonly<{ view: NetworkAnalyticsView }>) {
    const { t } = useTranslation('networks');
    if (view.topBrokers.length === 0) {
        return <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.analytics.brokersEmpty')}</p>;
    }
    return (
        <ol className="space-y-2">
            {view.topBrokers.map((b) => (
                <li key={b.nodeId} className="flex items-center justify-between rounded-md border border-gray-200 p-2 text-sm dark:border-gray-800">
                    <span className="font-medium text-gray-900 dark:text-gray-100">
                        {b.rank}. {b.name}
                    </span>
                    <span className="tabular-nums text-gray-500 dark:text-gray-400">{b.betweenness.toFixed(3)}</span>
                </li>
            ))}
        </ol>
    );
}

function SpannersList({ view }: Readonly<{ view: NetworkAnalyticsView }>) {
    const { t } = useTranslation('networks');
    if (view.structuralHoleSpanners.length === 0) {
        return <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.analytics.spannersEmpty')}</p>;
    }
    return (
        <ol className="space-y-2">
            {view.structuralHoleSpanners.map((s) => (
                <li key={s.nodeId} className="flex items-center justify-between rounded-md border border-gray-200 p-2 text-sm dark:border-gray-800">
                    <span className="font-medium text-gray-900 dark:text-gray-100">
                        {s.rank}. {s.name}
                    </span>
                    <span className="tabular-nums text-gray-500 dark:text-gray-400">{s.constraint.toFixed(3)}</span>
                </li>
            ))}
        </ol>
    );
}

function TopNodesTable({ view }: Readonly<{ view: NetworkAnalyticsView }>) {
    const { t } = useTranslation('networks');
    if (view.topNodes.length === 0) {
        return <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.analytics.nodesEmpty')}</p>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                    <tr>
                        <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                            {t('networks.analytics.tableMember')}
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                            {t('networks.analytics.tableDegree')}
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                            {t('networks.analytics.tableBetweenness')}
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {view.topNodes.map((n) => (
                        <tr key={n.nodeId} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                            <td className="px-4 py-2.5 text-sm text-gray-900 dark:text-white">{n.name}</td>
                            <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400">{n.degreeTotal}</td>
                            <td className="px-4 py-2.5 text-right text-sm tabular-nums text-gray-500 dark:text-gray-400">{n.betweenness.toFixed(3)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/**
 * Phase 4 — read-only network-science analytics tab. Consumes an already-computed,
 * serializable `NetworkAnalyticsView` (built server-side by
 * `computeNetworkAnalyticsView`, `src/lib/network-analytics.ts`) — no data fetching or
 * mutation here, mirroring `NetworkHealthPanel`/`NetworkRetrospectivePanel` styling.
 */
export function NetworkAnalyticsPanel({ view }: Readonly<NetworkAnalyticsPanelProps>) {
    const { t } = useTranslation('networks');

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">{t('networks.analytics.title')}</CardTitle>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.analytics.subtitle')}</p>
                </CardHeader>
                <CardContent>
                    <SummaryTiles view={view} />
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{t('networks.analytics.brokersTitle')}</CardTitle>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{t('networks.analytics.brokersExplainer')}</p>
                    </CardHeader>
                    <CardContent>
                        <BrokersList view={view} />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">{t('networks.analytics.spannersTitle')}</CardTitle>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{t('networks.analytics.spannersExplainer')}</p>
                    </CardHeader>
                    <CardContent>
                        <SpannersList view={view} />
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">{t('networks.analytics.nodesTitle')}</CardTitle>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t('networks.analytics.nodesSubtitle')}</p>
                </CardHeader>
                <CardContent>
                    <TopNodesTable view={view} />
                </CardContent>
            </Card>
        </div>
    );
}
