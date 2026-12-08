'use client';

import { UseFormRegister } from 'react-hook-form';
import type { ProfileFormData } from './profile-form-schema';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui';
import { SOCIAL_PLATFORMS } from '@/lib/profile-options';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProfileSocialLinksProps {
    register: UseFormRegister<ProfileFormData>;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ProfileSocialLinks({ register }: Readonly<ProfileSocialLinksProps>) {
    const { t } = useTranslation(['profiles']);

    return (
        <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <h3 className="font-semibold text-gray-900 dark:text-white text-sm">
                {t('edit.socialLinks')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SOCIAL_PLATFORMS.map(({ key, label, placeholder }) => (
                    <div key={key}>
                        <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                            {label}
                        </label>
                        <Input
                            {...register(`socialLinks.${key}`)}
                            type="url"
                            placeholder={placeholder}
                            className="text-sm"
                        />
                    </div>
                ))}
            </div>
            <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                    {t('edit.calendly')}
                </label>
                <Input
                    {...register('calendlyUrl')}
                    type="url"
                    placeholder={t('edit.calendlyPlaceholder')}
                    className="text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">{t('edit.calendlyHelp')}</p>
            </div>
        </div>
    );
}
