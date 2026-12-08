// Find People page - Server Component
// Member directory with attribute filters (see PeopleFindClient in S3)

import { Suspense } from 'react';
import { PeoplePageClient } from './PeoplePageClient';

export default async function PeoplePage() {
    return (
        <Suspense fallback={<PeoplePageSkeleton />}>
            <PeoplePageClient />
        </Suspense>
    );
}

function PeoplePageSkeleton() {
    return (
        <div className="max-w-4xl mx-auto px-4 py-8 animate-pulse">
            <div className="mb-8">
                <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-48 mb-2" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-64" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
                ))}
            </div>
        </div>
    );
}
