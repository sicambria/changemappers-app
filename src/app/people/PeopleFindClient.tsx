'use client';

// People directory filter bar + results. Mounted inside the PeoplePageClient shell.

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchUsersAction } from '@/app/actions/user';
import { PeopleCard, type PeopleCardUser } from '@/components/features/people/PeopleCard';
import { Button } from '@/components/ui';
import { EMPTY_FILTERS, toRequest, type Filters } from './filters';
import { DirectoryFilterForm } from './PeopleFilterForm';

function ResultsPager({ page, hasMore, isSearching, onPrev, onNext }: {
    readonly page: number;
    readonly hasMore: boolean;
    readonly isSearching: boolean;
    readonly onPrev: () => void;
    readonly onNext: () => void;
}) {
    const { t } = useTranslation(['people']);
    return (
        <div className="flex items-center justify-center gap-2">
            <Button
                type="button"
                variant="ghost"
                disabled={page <= 1 || isSearching}
                onClick={onPrev}
            >
                {t('people:pager.prev')}
            </Button>
            <span className="text-sm text-gray-500">{page}</span>
            <Button
                type="button"
                variant="ghost"
                disabled={!hasMore || isSearching}
                onClick={onNext}
            >
                {t('people:pager.next')}
            </Button>
        </div>
    );
}

export function PeopleFindClient() {
    const { t } = useTranslation(['people', 'common']);
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
    const [results, setResults] = useState<PeopleCardUser[]>([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [searchError, setSearchError] = useState(false);

    const handleConnected = useCallback((userId: string) => {
        setResults((prev) => prev.filter((u) => u.id !== userId));
    }, []);

    const runSearch = async (nextFilters: Filters, nextPage: number) => {
        setIsSearching(true);
        setSearchError(false);
        try {
            const result = await searchUsersAction(toRequest(nextFilters, nextPage));
            if (result.success && result.data) {
                setResults(result.data.data);
                setPage(result.data.page);
                setHasMore(result.data.hasMore);
                setHasSearched(true);
            } else {
                setSearchError(true);
            }
        } catch {
            setSearchError(true);
        } finally {
            setIsSearching(false);
        }
    };

    const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
        setFilters((prev) => ({ ...prev, [key]: value }));

    return (
        <div className="space-y-6">
            <DirectoryFilterForm
                filters={filters}
                onChange={set}
                onSubmit={() => void runSearch(filters, 1)}
                onClear={() => {
                    setFilters(EMPTY_FILTERS);
                    void runSearch(EMPTY_FILTERS, 1);
                }}
                isSearching={isSearching}
            />

            {searchError && (
                <p role="alert" className="text-center text-red-600 dark:text-red-400 py-4">{t('people:error')}</p>
            )}

            {hasSearched && !isSearching && !searchError && results.length === 0 && (
                <p className="text-center text-gray-500 dark:text-gray-400 py-8">{t('people:empty')}</p>
            )}

            {results.length > 0 && (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {results.map((user) => (
                            <PeopleCard
                                key={user.id}
                                user={user}
                                onConnected={handleConnected}
                            />
                        ))}
                    </div>
                    <ResultsPager
                        page={page}
                        hasMore={hasMore}
                        isSearching={isSearching}
                        onPrev={() => void runSearch(filters, page - 1)}
                        onNext={() => void runSearch(filters, page + 1)}
                    />
                </>
            )}
        </div>
    );
}
