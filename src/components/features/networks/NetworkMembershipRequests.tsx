'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
    Card,
    CardHeader,
    CardTitle,
    CardContent,
    Button,
} from '@/components/ui';
import { CheckCircleIcon, XCircleIcon, Loader2 } from 'lucide-react';
import { decideNetworkMembershipAction } from '@/app/actions/network';

export interface PendingMembershipRequest {
    id: string;
    label: string;
}

interface NetworkMembershipRequestsProps {
    requests: PendingMembershipRequest[];
}

export function NetworkMembershipRequests({ requests: initialRequests }: Readonly<NetworkMembershipRequestsProps>) {
    const { t } = useTranslation('networks');
    const router = useRouter();
    const [requests, setRequests] = useState(initialRequests);
    const [processing, setProcessing] = useState<string | null>(null);

    const handleDecide = async (membershipId: string, decision: 'ACCEPT' | 'DECLINE') => {
        setProcessing(membershipId);
        const result = await decideNetworkMembershipAction({ membershipId, decision });
        if (result.success) {
            setRequests((prev) => prev.filter((r) => r.id !== membershipId));
            router.refresh();
        } else {
            toast.error(result.error || t('networks.detail.decideFailed'));
        }
        setProcessing(null);
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg">{t('networks.detail.pendingRequestsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {requests.length === 0 ? (
                    <p className="text-gray-500 dark:text-gray-400 text-sm">{t('networks.detail.pendingRequestsEmpty')}</p>
                ) : requests.map((request) => (
                    <div key={request.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <p className="font-medium">{request.label}</p>
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-red-500 hover:text-red-600 hover:bg-red-50"
                                onClick={() => handleDecide(request.id, 'DECLINE')}
                                disabled={!!processing}
                            >
                                {processing === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircleIcon className="h-4 w-4" />}
                                <span className="ml-2">{t('networks.detail.declineButton')}</span>
                            </Button>
                            <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                onClick={() => handleDecide(request.id, 'ACCEPT')}
                                disabled={!!processing}
                            >
                                {processing === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircleIcon className="h-4 w-4" />}
                                <span className="ml-2">{t('networks.detail.acceptButton')}</span>
                            </Button>
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}
