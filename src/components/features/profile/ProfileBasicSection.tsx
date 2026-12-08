'use client';

import { useId } from 'react';
import { UseFormRegister, UseFormSetValue, UseFormWatch, FieldErrors } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
    Input,
    Textarea,
    ValidatedInput,
    CityAutocomplete,
    LanguageCombobox,
    MultiLanguageCombobox,
} from '@/components/ui';
import { REGISTRATION_TIMEZONE_OPTIONS } from '@/lib/registration-location-options';
import { ValidationRule } from '@/hooks/useFieldValidation';
import { UserIcon, UsersIcon } from 'lucide-react';
import type { ProfileFormData } from './profile-form-schema';
import { countWords, PROFILE_WORD_LIMIT } from '@/lib/profile-word-count';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProfileBasicSectionProps {
    register: UseFormRegister<ProfileFormData>;
    setValue: UseFormSetValue<ProfileFormData>;
    watch: UseFormWatch<ProfileFormData>;
    errors: FieldErrors<ProfileFormData>;
    displayNameRules: ValidationRule[];
    websiteRules: ValidationRule[];
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ProfileBasicSection({
    register,
    setValue,
    watch,
    errors,
    displayNameRules,
    websiteRules,
}: Readonly<ProfileBasicSectionProps>) {
    const { t, i18n } = useTranslation(['profiles', 'common', 'validation']);
    const uiLanguage = i18n.resolvedLanguage ?? i18n.language;
    const displayNameId = useId();
    const bioId = useId();
    const canHelpWithId = useId();
    const lookingForHelpId = useId();
    const websiteId = useId();
    const mainCommunityId = useId();
    const timezone: string = watch('timezone') || '';
    const timezoneOptions: readonly string[] = timezone && !REGISTRATION_TIMEZONE_OPTIONS.includes(timezone as never)
        ? [timezone, ...REGISTRATION_TIMEZONE_OPTIONS]
        : REGISTRATION_TIMEZONE_OPTIONS;

    return (
        <div className="space-y-4">
            {/* ── DisplayName + Location ─────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label htmlFor={displayNameId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.displayName')} *
                    </label>
                    <div className="relative">
                        <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 z-10" />
                        <ValidatedInput
                            id={displayNameId}
                            {...register('displayName')}
                            rules={displayNameRules}
                            className="pl-10"
                            placeholder={t('edit.displayNamePlaceholder')}
                            error={errors.displayName?.message ? t(errors.displayName.message) : undefined}
                        />
                    </div>
                </div>
                <div>
                    <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.location')}
                    </span>
                    <CityAutocomplete
                        ariaLabel={t('edit.location')}
                        // Coordinates are display-only here; a stored city without coordinates must still
                        // show as set, otherwise the field looks empty and the user re-enters it.
                        value={
                            watch('location')
                                ? { name: watch('location') || '', country: watch('country') || '', lat: watch('latitude') ?? 0, lng: watch('longitude') ?? 0 }
                                : null
                        }
                        onChange={(val) => {
                            if (val) {
                                setValue('location', val.name, { shouldDirty: true });
                                setValue('country', val.country, { shouldDirty: true });
                                setValue('latitude', val.lat, { shouldDirty: true });
                                setValue('longitude', val.lng, { shouldDirty: true });
                            } else {
                                setValue('location', '', { shouldDirty: true });
                                setValue('country', '', { shouldDirty: true });
                                // null (not undefined) so the server clears the stored coordinates and the
                                // map pin disappears together with the city.
                                setValue('latitude', null, { shouldDirty: true });
                                setValue('longitude', null, { shouldDirty: true });
                            }
                        }}
                        placeholder={t('edit.locationPlaceholder', 'Search for a city...')}
                    />
                </div>
            </div>

            {/* ── Languages + time zone ──────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.primaryLanguage')}
                    </span>
                    <LanguageCombobox
                        label={t('edit.primaryLanguage')}
                        locale={uiLanguage}
                        value={watch('primaryLanguage') || ''}
                        onChange={(val) => setValue('primaryLanguage', val, { shouldDirty: true })}
                    />
                </div>
                <div>
                    <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.spokenLanguages')}
                    </span>
                    <MultiLanguageCombobox
                        label={t('edit.spokenLanguages')}
                        locale={uiLanguage}
                        values={watch('spokenLanguages') || []}
                        onChange={(vals) => setValue('spokenLanguages', vals, { shouldDirty: true })}
                    />
                </div>
                <div>
                    <label htmlFor="profile-timezone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('individual.basicInfo.timezone')}
                    </label>
                    <select
                        id="profile-timezone"
                        {...register('timezone')}
                        className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    >
                        <option value="">{t('profile.page.notSet')}</option>
                        {timezoneOptions.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                    </select>
                </div>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('edit.languagesVisibilityHint')}</p>

            {/* ── Pronouns + Motto ───────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label htmlFor="profile-pronouns" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('individual.basicInfo.pronouns')}
                    </label>
                    <Input id="profile-pronouns" {...register('pronouns')} maxLength={50} placeholder={t('edit.pronounsPlaceholder')} />
                </div>
                <div>
                    <label htmlFor="profile-motto" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('individual.basicInfo.motto')}
                    </label>
                    <Input id="profile-motto" {...register('motto')} maxLength={200} placeholder={t('edit.mottoPlaceholder')} />
                </div>
            </div>

            {/* ── Bio ───────────────────────────────────────────── */}
            <div>
                <label htmlFor={bioId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    {t('edit.bio')}
                </label>
                <Textarea id={bioId} {...register('bio')} rows={4} placeholder={t('edit.bioPlaceholder')} className="resize-none" />
                <p className="mt-1 text-xs text-gray-500">{t('edit.bioHelp')}</p>
            </div>

            {/* ── Help exchange (below Introduction) ───────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label htmlFor={canHelpWithId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.canHelpWith')}
                    </label>
                    <Textarea id={canHelpWithId} {...register('canHelpWith')} rows={3} placeholder={t('edit.canHelpWithPlaceholder')} className="resize-none" />
                    <p className="mt-1 text-xs text-gray-500">{`${countWords(watch('canHelpWith'))} / ${PROFILE_WORD_LIMIT} ${t('edit.words')}`}</p>
                </div>
                <div>
                    <label htmlFor={lookingForHelpId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.lookingForHelp')}
                    </label>
                    <Textarea id={lookingForHelpId} {...register('lookingForHelp')} rows={3} placeholder={t('edit.lookingForHelpPlaceholder')} className="resize-none" />
                    <p className="mt-1 text-xs text-gray-500">{`${countWords(watch('lookingForHelp'))} / ${PROFILE_WORD_LIMIT} ${t('edit.words')}`}</p>
                </div>
            </div>

            {/* ── Website + Main Community ───────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label htmlFor={websiteId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('edit.website')}
                    </label>
                    <ValidatedInput
                        id={websiteId}
                        {...register('website')}
                        type="url"
                        rules={websiteRules}
                        placeholder={t('edit.websitePlaceholder')}
                    />
                </div>
                <div>
                    <label htmlFor={mainCommunityId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1 flex items-center gap-1.5">
                        <UsersIcon className="h-4 w-4 text-gray-400" />
                        {t('edit.mainCommunity')}
                    </label>
                    <Input
                        id={mainCommunityId}
                        {...register('mainCommunity')}
                        placeholder={t('edit.mainCommunityPlaceholder')}
                    />
                    <p className="mt-1 text-xs text-gray-400">{t('edit.mainCommunityHelp')}</p>
                </div>
            </div>

            {/* ── Organization ───────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label htmlFor="profile-org-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('individual.basicInfo.organizationName')}
                    </label>
                    <Input id="profile-org-name" {...register('organizationName')} maxLength={200} placeholder={t('edit.organizationNamePlaceholder')} />
                </div>
                <div>
                    <label htmlFor="profile-org-desc" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('individual.basicInfo.organizationDescription')}
                    </label>
                    <Input id="profile-org-desc" {...register('organizationDescription')} maxLength={1000} placeholder={t('edit.organizationDescriptionPlaceholder')} />
                </div>
            </div>

            {/* ── isRemoteCapable ────────────────────────────────── */}
            <div className="flex items-center">
                <input
                    type="checkbox"
                    id="isRemoteCapable"
                    {...register('isRemoteCapable')}
                    className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500"
                />
                <label htmlFor="isRemoteCapable" className="ml-2 text-sm text-gray-700 dark:text-gray-300">
                    {t('edit.isRemoteCapable')}
                </label>
            </div>
        </div>
    );
}
