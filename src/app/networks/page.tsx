// Networks listing page - Server Component
// Fetches the public network directory on the server (umbrella networks
// connecting communities/organizations by theme, sector, or geography).

import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { buildNetworkDirectoryArgs, toDirectoryItems } from '@/lib/network-directory';
import { NetworksPageClient } from '@/components/features/networks/NetworksPageClient';

export default function NetworksPage() {
    return (
        <Suspense fallback={<NetworksPageSkeleton />}>
            <NetworksDirectory />
        </Suspense>
    );
}

async function NetworksDirectory() {
    const args = buildNetworkDirectoryArgs();
    const networks = await prisma.network.findMany({ ...args, select: args.select });

    return <NetworksPageClient networks={toDirectoryItems(networks)} />;
}

function NetworksPageSkeleton() {
    return (
        <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse">
            <div className="mb-8">
                <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-48 mb-2" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full max-w-96" />
            </div>
            <div className="flex gap-4 mb-8">
                <div className="flex-1 h-10 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-10 w-24 bg-gray-200 dark:bg-gray-700 rounded" />
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-56 bg-gray-200 dark:bg-gray-700 rounded-xl" />
                ))}
            </div>
        </div>
    );
}
