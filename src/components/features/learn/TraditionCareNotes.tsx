'use client';

import { useTranslation } from 'react-i18next';
import { HeartHandshakeIcon, UsersIcon } from 'lucide-react';

export function CareNotice() {
    const { t } = useTranslation('common');
    return (
        <section aria-labelledby="traditions-care-notice" className="mb-10 flex items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <HeartHandshakeIcon aria-hidden="true" size={24} className="shrink-0 text-emerald-700" />
            <div>
                <h2 id="traditions-care-notice" className="mb-1 text-base font-bold text-emerald-900">{t('traditions.careNotice.title')}</h2>
                <p className="text-sm leading-relaxed text-emerald-900">{t('traditions.careNotice.body')}</p>
            </div>
        </section>
    );
}

export function InPersonNote() {
    const { t } = useTranslation('common');
    return (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
            <UsersIcon aria-hidden="true" size={20} className="shrink-0 text-emerald-700" />
            <div>
                <h4 className="mb-1 text-sm font-bold text-emerald-900">{t('traditions.inPerson.title')}</h4>
                <p className="text-sm leading-relaxed text-emerald-900">{t('traditions.inPerson.body')}</p>
            </div>
        </div>
    );
}
