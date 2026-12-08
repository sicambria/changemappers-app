'use client';

import { useTranslation } from 'react-i18next';
import { ALL_ARCHETYPES, VALUES_OPTIONS, RDG_OPTIONS, archetypeLabelKey } from '@/lib/profile-options';
import { Button } from '@/components/ui';
import { CHANGEMAKER_LEVELS, VERIFICATION_LEVELS, type Filters } from './filters';

type Change = <K extends keyof Filters>(key: K, value: Filters[K]) => void;

const inputClass =
    'w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-sm';

function multiSelectValue(e: React.ChangeEvent<HTMLSelectElement>): string[] {
    return [...e.target.selectedOptions].map((o) => o.value);
}

function QueryCityFields({ filters, onChange }: { readonly filters: Filters; readonly onChange: Change }) {
    const { t } = useTranslation(['people']);
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <input
                type="text"
                aria-label={t('people:filters.query')}
                placeholder={t('people:filters.query')}
                value={filters.query}
                onChange={(e) => onChange('query', e.target.value)}
                className={inputClass}
            />
            <input
                type="text"
                aria-label={t('people:filters.city')}
                placeholder={t('people:filters.city')}
                value={filters.city}
                onChange={(e) => onChange('city', e.target.value)}
                className={inputClass}
            />
        </div>
    );
}

function ArchetypeValueFields({ filters, onChange }: { readonly filters: Filters; readonly onChange: Change }) {
    const { t } = useTranslation(['people', 'profiles']);
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
                <span className="text-xs font-semibold text-gray-500">{t('people:filters.archetypes')}</span>
                <select
                    multiple
                    value={filters.archetypes}
                    onChange={(e) => onChange('archetypes', multiSelectValue(e))}
                    className={`${inputClass} h-28`}
                >
                    {ALL_ARCHETYPES.map((a) => (
                        <option key={a.value} value={a.value}>
                            {t(`profiles:individual.archetypes.${archetypeLabelKey(a.value)}`, { defaultValue: a.label })}
                        </option>
                    ))}
                </select>
            </label>
            <label className="block">
                <span className="text-xs font-semibold text-gray-500">{t('people:filters.values')}</span>
                <select
                    multiple
                    value={filters.values}
                    onChange={(e) => onChange('values', multiSelectValue(e))}
                    className={`${inputClass} h-28`}
                >
                    {VALUES_OPTIONS.map((v) => (
                        <option key={v} value={v}>{v}</option>
                    ))}
                </select>
            </label>
        </div>
    );
}

function InterestRdgFields({ filters, onChange }: { readonly filters: Filters; readonly onChange: Change }) {
    const { t } = useTranslation(['people']);
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <input
                type="text"
                aria-label={t('people:filters.interests')}
                placeholder={t('people:filters.interestsPlaceholder')}
                value={filters.interests}
                onChange={(e) => onChange('interests', e.target.value)}
                className={inputClass}
            />
            <label className="block">
                <span className="text-xs font-semibold text-gray-500">{t('people:filters.rdgs')}</span>
                <select
                    multiple
                    value={filters.rdgs}
                    onChange={(e) => onChange('rdgs', multiSelectValue(e))}
                    className={`${inputClass} h-28`}
                >
                    {RDG_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                </select>
            </label>
        </div>
    );
}

function OfferNeedFields({ filters, onChange }: { readonly filters: Filters; readonly onChange: Change }) {
    const { t } = useTranslation(['people']);
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <input
                type="text"
                aria-label={t('people:filters.skillsOffered')}
                placeholder={t('people:filters.skillsOfferedPlaceholder')}
                value={filters.skillsOffered}
                onChange={(e) => onChange('skillsOffered', e.target.value)}
                className={inputClass}
            />
            <input
                type="text"
                aria-label={t('people:filters.supportNeeded')}
                placeholder={t('people:filters.supportNeededPlaceholder')}
                value={filters.supportNeeded}
                onChange={(e) => onChange('supportNeeded', e.target.value)}
                className={inputClass}
            />
            <input
                type="text"
                aria-label={t('people:filters.causes')}
                placeholder={t('people:filters.causesPlaceholder')}
                value={filters.causes}
                onChange={(e) => onChange('causes', e.target.value)}
                className={inputClass}
            />
            <input
                type="text"
                aria-label={t('people:filters.languages')}
                placeholder={t('people:filters.languagesPlaceholder')}
                value={filters.languages}
                onChange={(e) => onChange('languages', e.target.value)}
                className={inputClass}
            />
        </div>
    );
}

function LevelAvailabilityFields({ filters, onChange }: { readonly filters: Filters; readonly onChange: Change }) {
    const { t } = useTranslation(['people']);
    return (
        <div className="grid gap-3 sm:grid-cols-3 items-end">
            <label className="block">
                <span className="text-xs font-semibold text-gray-500">{t('people:filters.changemakerLevel')}</span>
                <select
                    value={filters.changemakerLevel}
                    onChange={(e) => onChange('changemakerLevel', e.target.value)}
                    className={inputClass}
                >
                    <option value="">{t('people:filters.any')}</option>
                    {CHANGEMAKER_LEVELS.map((l) => (
                        <option key={l} value={l}>{l.replace('LEVEL_', 'Level ')}</option>
                    ))}
                </select>
            </label>
            <label className="block">
                <span className="text-xs font-semibold text-gray-500">{t('people:filters.verificationLevel')}</span>
                <select
                    value={filters.verificationLevel}
                    onChange={(e) => onChange('verificationLevel', e.target.value)}
                    className={inputClass}
                >
                    <option value="">{t('people:filters.any')}</option>
                    {VERIFICATION_LEVELS.map((l) => (
                        <option key={l} value={l}>{l.replaceAll('_', ' ').toLowerCase()}</option>
                    ))}
                </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 pb-2">
                <input
                    type="checkbox"
                    checked={filters.availableOnly}
                    onChange={(e) => onChange('availableOnly', e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                {t('people:filters.availableOnly')}
            </label>
        </div>
    );
}

export function DirectoryFilterForm({
    filters,
    onChange,
    onSubmit,
    onClear,
    isSearching,
}: {
    readonly filters: Filters;
    readonly onChange: Change;
    readonly onSubmit: () => void;
    readonly onClear: () => void;
    readonly isSearching: boolean;
}) {
    const { t } = useTranslation(['people', 'common']);
    return (
        <form
            className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit();
            }}
        >
            <QueryCityFields filters={filters} onChange={onChange} />
            <ArchetypeValueFields filters={filters} onChange={onChange} />
            <InterestRdgFields filters={filters} onChange={onChange} />
            <OfferNeedFields filters={filters} onChange={onChange} />
            <LevelAvailabilityFields filters={filters} onChange={onChange} />
            <div className="flex gap-2">
                <Button type="submit" disabled={isSearching}>
                    {isSearching ? t('common:actions.loading') : t('people:filters.search')}
                </Button>
                <Button type="button" variant="ghost" onClick={onClear}>
                    {t('people:filters.clear')}
                </Button>
            </div>
        </form>
    );
}
