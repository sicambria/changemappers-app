export interface LanguageSource {
    primaryLanguage?: string | null;
    spokenLanguages?: string[] | null;
    federationSettings?: unknown;
}

export interface ExposedLanguages {
    primaryLanguage: string | null;
    spokenLanguages: string[];
}

/**
 * Expose an author's spoken languages next to their name.
 * Product decision (2026-10-15): language flags are always public wherever the
 * name renders — no opt-out. federationSettings is stripped so the raw
 * Json blob never leaks to the client.
 */
export function exposeAuthorLanguages<T extends LanguageSource>(author: T): T & ExposedLanguages {
    const rest = { ...author };
    delete (rest as Partial<LanguageSource>).federationSettings;
    return {
        ...rest,
        primaryLanguage: author.primaryLanguage ?? null,
        spokenLanguages: author.spokenLanguages ?? [],
    } as unknown as T & ExposedLanguages;
}
