'use client';

// Find People route shell: auth gate + layout + empty state.
// S3 mounts PeopleFindClient (filter bar + results) inside this shell.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/components/providers';
import { SearchIcon } from 'lucide-react';
import { PeopleFindClient } from './PeopleFindClient';

export function PeoplePageClient() {
    const { t } = useTranslation(['people', 'common']);
    const router = useRouter();
    const { isAuthenticated, isLoading } = useAuth();

    useEffect(() => {
        if (!isLoading && !isAuthenticated) {
            router.push('/login?redirect=/people');
        }
    }, [isLoading, isAuthenticated, router]);

    if (isLoading || !isAuthenticated) {
        return null;
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-8">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-3">
                    <SearchIcon className="h-8 w-8 text-emerald-600" />
                    {t('people:title')}
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                    {t('people:subtitle')}
                </p>
            </div>

            <PeopleFindClient />
        </div>
    );
}
