'use client';

import { useTranslation } from 'react-i18next';
import { getLanguageName } from '@/lib/languages';
import { MAX_LANGUAGE_FLAGS, getUserLanguageFlags } from '@/lib/language-flags';

interface LanguageFlagsProps {
    readonly primaryLanguage?: string | null;
    readonly spokenLanguages?: string[] | null;
    readonly max?: number;
    readonly className?: string;
}

export function LanguageFlags({ primaryLanguage, spokenLanguages, max = MAX_LANGUAGE_FLAGS, className }: LanguageFlagsProps) {
    const { i18n } = useTranslation();
    const locale = i18n?.resolvedLanguage ?? i18n?.language ?? 'en';
    const { flags, overflow } = getUserLanguageFlags(primaryLanguage, spokenLanguages, max);
    if (flags.length === 0) return null;
    const fullNames = flags.map(({ code }) => getLanguageName(code, locale)).join(', ');
    return (
        <span className={`notranslate inline-flex items-center gap-0.5 align-middle ${className ?? ''}`} title={overflow > 0 ? `${fullNames} +${overflow}` : fullNames}>
            {flags.map(({ code, flag }) => {
                const name = getLanguageName(code, locale);
                return (
                    <span key={code} role="img" aria-label={name} title={name} className="text-xs leading-none" /* NOSONAR typescript:S6819 — emoji glyph with accessible name (W3C text-alternative pattern); test-pinned by getByRole('img'); a plain span would drop SR announcement */>
                        {flag}
                    </span>
                );
            })}
            {overflow > 0 && <span className="text-[10px] leading-none text-gray-500">+{overflow}</span>}
        </span>
    );
}
