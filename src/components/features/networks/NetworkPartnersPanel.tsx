'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui';
import { SearchableFilter, type FilterOption } from '@/components/map/SearchableFilter';
import type { NetworkPartnersView, PartnerSuggestion, PartnerContributionMatch } from '@/lib/network-partners';

interface NetworkPartnersPanelProps {
    view: NetworkPartnersView;
}

function MatchChips({ matches }: Readonly<{ matches: PartnerContributionMatch[] }>) {
    const { t } = useTranslation('networks');
    return (
        <div className="flex flex-wrap gap-1.5">
            {matches.map((m) => (
                <span
                    key={m.type}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                >
                    {t(`networks.partners.contributionTypes.${m.type}`)}
                    <span className="tabular-nums opacity-70">{m.count}</span>
                </span>
            ))}
        </div>
    );
}

function SelfSummary({ view }: Readonly<{ view: NetworkPartnersView }>) {
    const { t } = useTranslation('networks');
    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg">{t('networks.partners.title')}</CardTitle>
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.subtitle')}</p>
            </CardHeader>
            <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">{t('networks.partners.selfOffersTitle')}</h4>
                        {view.self.offers.length === 0 ? (
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.selfOffersEmpty')}</p>
                        ) : (
                            <MatchChips matches={view.self.offers} />
                        )}
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100">{t('networks.partners.selfNeedsTitle')}</h4>
                        {view.self.requests.length === 0 ? (
                            <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.selfNeedsEmpty')}</p>
                        ) : (
                            <MatchChips matches={view.self.requests} />
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

function SuggestionCard({ suggestion }: Readonly<{ suggestion: PartnerSuggestion }>) {
    const { t } = useTranslation('networks');
    return (
        <li className="rounded-lg border border-gray-200 p-4 dark:border-gray-800">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <Link href={`/networks/${suggestion.networkId}`} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-300">
                        {suggestion.name}
                    </Link>
                    <span className="ml-2 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        {t(`networks.types.${suggestion.networkType}`)}
                    </span>
                </div>
                <span className="shrink-0 rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">
                    {t('networks.partners.scoreLabel', { score: suggestion.score })}
                </span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {suggestion.matchedOffers.length > 0 && (
                    <div className="space-y-1.5">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{t('networks.partners.theyOfferTitle')}</p>
                        <MatchChips matches={suggestion.matchedOffers} />
                    </div>
                )}
                {suggestion.matchedNeeds.length > 0 && (
                    <div className="space-y-1.5">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{t('networks.partners.theyNeedTitle')}</p>
                        <MatchChips matches={suggestion.matchedNeeds} />
                    </div>
                )}
            </div>
        </li>
    );
}

function FacetBar({
    view,
    selectedTypes,
    onTypes,
    selectedContrib,
    onContrib,
}: Readonly<{
    view: NetworkPartnersView;
    selectedTypes: string[];
    onTypes: (v: string[]) => void;
    selectedContrib: string[];
    onContrib: (v: string[]) => void;
}>) {
    const { t } = useTranslation('networks');
    const typeOptions: FilterOption[] = view.facets.networkTypes.map((nt) => ({ value: nt, label: t(`networks.types.${nt}`) }));
    const contribOptions: FilterOption[] = view.facets.contributionTypes.map((ct) => ({ value: ct, label: t(`networks.partners.contributionTypes.${ct}`) }));
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <SearchableFilter label={t('networks.partners.filterNetworkType')} options={typeOptions} value={selectedTypes} onChange={onTypes} />
            <SearchableFilter label={t('networks.partners.filterContributionType')} options={contribOptions} value={selectedContrib} onChange={onContrib} />
        </div>
    );
}

/**
 * Phase 3 (MVP) — read-only cross-network partner discovery tab. Consumes an already-computed,
 * plain-serializable `NetworkPartnersView` (fetched on tab-open by the `NetworkPartnersIsland`
 * lazy island via `getNetworkPartnersViewAction`, computed server-side by
 * `computeNetworkPartnersView`, `src/lib/network-partners.ts` — type-only import here, no
 * prisma over the client boundary). Two basic facets (network type / contribution type)
 * filter the already-loaded list client-side; URL-persisted / saved filter state is
 * intentionally out of MVP scope.
 */
export function NetworkPartnersPanel({ view }: Readonly<NetworkPartnersPanelProps>) {
    const { t } = useTranslation('networks');
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [selectedContrib, setSelectedContrib] = useState<string[]>([]);

    const filtered = useMemo(
        () =>
            view.suggestions.filter((s) => {
                const typeOk = selectedTypes.length === 0 || selectedTypes.includes(s.networkType);
                const contribOk =
                    selectedContrib.length === 0 ||
                    [...s.matchedOffers, ...s.matchedNeeds].some((m) => selectedContrib.includes(m.type));
                return typeOk && contribOk;
            }),
        [view.suggestions, selectedTypes, selectedContrib],
    );

    return (
        <div className="space-y-6">
            <SelfSummary view={view} />

            {view.suggestions.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.empty')}</p>
            ) : (
                <div className="space-y-4">
                    <FacetBar
                        view={view}
                        selectedTypes={selectedTypes}
                        onTypes={setSelectedTypes}
                        selectedContrib={selectedContrib}
                        onContrib={setSelectedContrib}
                    />
                    {filtered.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">{t('networks.partners.noResults')}</p>
                    ) : (
                        <ul className="space-y-3">
                            {filtered.map((s) => (
                                <SuggestionCard key={s.networkId} suggestion={s} />
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
