'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardContent, Button } from '@/components/ui';
import { Loader2 } from 'lucide-react';
import { captureNetworkHealthSnapshotAction } from '@/app/actions/network-retrospective';
import type { NetworkHealthAggregate } from '@/lib/network-health';

interface NetworkHealthPanelProps {
    networkId: string;
    canManage: boolean;
    health: NetworkHealthAggregate;
}

function Tile({ label, value }: Readonly<{ label: string; value: string | number }>) {
    return (
        <div className="rounded-lg border border-gray-200 p-3 dark:border-gray-800">
            <p className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{value}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        </div>
    );
}

export function NetworkHealthPanel({ networkId, canManage, health }: Readonly<NetworkHealthPanelProps>) {
    const { t } = useTranslation('networks');
    const router = useRouter();
    const [capturing, setCapturing] = useState(false);

    const handleCapture = async () => {
        setCapturing(true);
        try {
            const result = await captureNetworkHealthSnapshotAction({ networkId });
            if (result.success) {
                toast.success(t('networks.health.captureSuccess'));
                router.refresh();
            } else {
                toast.error(result.error);
            }
        } catch {
            // Transport-level rejection (network/RSC failure): the action never
            // resolved, so surface a visible error instead of a stuck spinner.
            toast.error(t('networks.form.genericError'));
        } finally {
            setCapturing(false);
        }
    };

    const hasData = health.coveredCommunityCount > 0;

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                    <CardTitle className="text-lg">{t('networks.health.title')}</CardTitle>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.health.subtitle')}</p>
                </div>
                {canManage && (
                    <Button size="sm" variant="outline" onClick={handleCapture} disabled={capturing}>
                        {capturing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        <span className={capturing ? 'ml-2' : ''}>{capturing ? t('networks.health.capturing') : t('networks.health.captureButton')}</span>
                    </Button>
                )}
            </CardHeader>
            <CardContent>
                {hasData ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Tile label={t('networks.health.memberCommunities')} value={health.memberCommunityCount} />
                        <Tile label={t('networks.health.coveredCommunities')} value={health.coveredCommunityCount} />
                        <Tile label={t('networks.health.totalActiveMembers')} value={health.totalActiveMembers} />
                        <Tile label={t('networks.health.alerting')} value={health.alertingCommunityCount} />
                        <Tile label={t('networks.health.delivering')} value={health.deliveringCount} />
                        <Tile label={t('networks.health.building')} value={health.buildingCount} />
                        <Tile label={t('networks.health.between')} value={health.betweenCount} />
                        <Tile label={t('networks.health.reflecting')} value={health.reflectingCount} />
                        <Tile label={t('networks.health.resting')} value={health.restingCount} />
                        <Tile label={t('networks.health.recoveryRatio')} value={`${Math.round(health.restingOrReflectingRatio * 100)}%`} />
                    </div>
                ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">{t(health.suppressed ? 'networks.health.suppressed' : 'networks.health.noData')}</p>
                )}
            </CardContent>
        </Card>
    );
}
