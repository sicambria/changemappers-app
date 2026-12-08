const REGIONAL_BASE = 0x1f1e6;

function countryToFlag(country: string): string {
    const upper = country.toUpperCase();
    if (!/^[A-Z]{2}$/.test(upper)) return '';
    return String.fromCodePoint(
        ...[...upper].map((c) => REGIONAL_BASE + (c.codePointAt(0) ?? 65) - 65),
    );
}

// Frozen v1 table from the implementation plan: single dominant country
// association only. Ambiguous/multi-country codes intentionally return null.
const LANGUAGE_TO_COUNTRY: Record<string, string> = {
    hu: 'HU',
    en: 'GB',
    de: 'DE',
    fr: 'FR',
    es: 'ES',
    it: 'IT',
    nl: 'NL',
    pl: 'PL',
    cs: 'CZ',
    sk: 'SK',
    ro: 'RO',
    uk: 'UA',
    ja: 'JP',
    ko: 'KR',
    sv: 'SE',
    no: 'NO',
    da: 'DK',
    fi: 'FI',
    el: 'GR',
    tr: 'TR',
    he: 'IL',
};

export const MAX_LANGUAGE_FLAGS = 3;

export function normalizeLanguageCode(code: string | null | undefined): string | null {
    if (!code) return null;
    const base = code.trim().toLowerCase().split(/[-_]/)[0];
    return base.length >= 2 ? base : null;
}

export function getLanguageFlag(code: string | null | undefined): string | null {
    const normalized = normalizeLanguageCode(code);
    if (!normalized) return null;
    const country = LANGUAGE_TO_COUNTRY[normalized];
    if (!country) return null;
    return countryToFlag(country);
}

export interface UserLanguageFlags {
    flags: Array<{ code: string; flag: string }>;
    overflow: number;
}

export function getUserLanguageFlags(
    primaryLanguage?: string | null,
    spokenLanguages?: string[] | null,
    max: number = MAX_LANGUAGE_FLAGS,
): UserLanguageFlags {
    const seen = new Set<string>();
    const flags: Array<{ code: string; flag: string }> = [];
    let mappableTotal = 0;
    const codes = [primaryLanguage, ...(spokenLanguages ?? [])];
    for (const raw of codes) {
        const code = normalizeLanguageCode(raw);
        if (!code || seen.has(code)) continue;
        seen.add(code);
        const flag = getLanguageFlag(code);
        if (!flag) continue;
        mappableTotal += 1;
        if (flags.length < max) flags.push({ code, flag });
    }
    return { flags, overflow: Math.max(0, mappableTotal - flags.length) };
}
