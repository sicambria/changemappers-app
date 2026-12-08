'use client';

// Community profile "Networks" panel: shows the umbrella networks this
// community is an ACTIVE member of, and (for editors) a control to request
// joining another public network.

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import {
    Card,
    CardHeader,
    CardTitle,
    CardContent,
    Button,
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui';
import { Loader2 } from 'lucide-react';
import { requestNetworkMembershipAction } from '@/app/actions/network';
import { NetworkMemberRole, type NetworkType } from '@/lib/prisma-shared';

export interface NetworkSummary {
    id: string;
    name: string;
    type: NetworkType;
}

interface CommunityNetworksPanelProps {
    communityId: string;
    activeNetworks: NetworkSummary[];
    availableNetworks: NetworkSummary[];
    canRequest: boolean;
}

function ActiveNetworksList({ activeNetworks, t }: Readonly<{ activeNetworks: NetworkSummary[]; t: TFunction<'networks'> }>) {
    if (activeNetworks.length === 0) {
        return <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.communityPanel.empty')}</p>;
    }
    return (
        <ul className="space-y-2">
            {activeNetworks.map((network) => (
                <li key={network.id} className="rounded-md border border-gray-200 p-3 dark:border-gray-800">
                    <Link href={`/networks/${network.id}`} className="font-medium text-emerald-700 hover:underline dark:text-emerald-300">
                        {network.name}
                    </Link>
                    <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">
                        {t(`networks.types.${network.type}`)}
                    </span>
                </li>
            ))}
        </ul>
    );
}

function JoinNetworkRequest({
    communityId,
    availableNetworks,
    t,
}: Readonly<{ communityId: string; availableNetworks: NetworkSummary[]; t: TFunction<'networks'> }>) {
    const router = useRouter();
    const [selectedNetworkId, setSelectedNetworkId] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleRequest = async () => {
        if (!selectedNetworkId) return;
        setIsSubmitting(true);
        try {
            const result = await requestNetworkMembershipAction({
                networkId: selectedNetworkId,
                communityId,
                role: NetworkMemberRole.MEMBER,
            });
            if (result.success) {
                toast.success(t('networks.communityPanel.requestSuccess'));
                setSelectedNetworkId('');
                router.refresh();
            } else {
                toast.error(result.error || t('networks.communityPanel.requestFailed'));
            }
        } catch {
            toast.error(t('networks.communityPanel.requestFailed'));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('networks.communityPanel.requestLabel')}
            </p>
            {availableNetworks.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.communityPanel.noAvailable')}</p>
            ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                    <Select value={selectedNetworkId} onValueChange={setSelectedNetworkId}>
                        <SelectTrigger>
                            <SelectValue placeholder={t('networks.communityPanel.requestPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                            {availableNetworks.map((network) => (
                                <SelectItem key={network.id} value={network.id}>{network.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button onClick={handleRequest} disabled={!selectedNetworkId || isSubmitting}>
                        {isSubmitting ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                {t('networks.communityPanel.requestSubmitting')}
                            </>
                        ) : t('networks.communityPanel.requestButton')}
                    </Button>
                </div>
            )}
        </div>
    );
}

export function CommunityNetworksPanel({
    communityId,
    activeNetworks,
    availableNetworks,
    canRequest,
}: Readonly<CommunityNetworksPanelProps>) {
    const { t } = useTranslation('networks');

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg">{t('networks.communityPanel.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                <ActiveNetworksList activeNetworks={activeNetworks} t={t} />
                {canRequest && (
                    <JoinNetworkRequest communityId={communityId} availableNetworks={availableNetworks} t={t} />
                )}
            </CardContent>
        </Card>
    );
}
