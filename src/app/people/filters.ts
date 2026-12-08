export interface Filters {
    query: string;
    city: string;
    archetypes: string[];
    values: string[];
    interests: string;
    skillsOffered: string;
    supportNeeded: string;
    rdgs: string[];
    causes: string;
    languages: string;
    availableOnly: boolean;
    changemakerLevel: string;
    verificationLevel: string;
}

export const EMPTY_FILTERS: Filters = {
    query: '',
    city: '',
    archetypes: [],
    values: [],
    interests: '',
    skillsOffered: '',
    supportNeeded: '',
    rdgs: [],
    causes: '',
    languages: '',
    availableOnly: false,
    changemakerLevel: '',
    verificationLevel: '',
};

export const CHANGEMAKER_LEVELS = [
    'LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4',
    'LEVEL_5', 'LEVEL_6', 'LEVEL_7', 'LEVEL_8', 'LEVEL_9',
] as const;

export const VERIFICATION_LEVELS = [
    'SELF_DECLARED', 'PEER_VOUCHED', 'COMMUNITY_VERIFIED', 'ADMIN_VERIFIED',
] as const;

export function splitList(raw: string): string[] {
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

export function toRequest(filters: Filters, page: number) {
    return {
        query: filters.query.trim() || undefined,
        city: filters.city.trim() || undefined,
        archetypes: filters.archetypes.length > 0 ? filters.archetypes : undefined,
        values: filters.values.length > 0 ? filters.values : undefined,
        interests: splitList(filters.interests),
        skillsOffered: splitList(filters.skillsOffered),
        supportNeeded: splitList(filters.supportNeeded),
        rdgs: filters.rdgs.length > 0 ? filters.rdgs : undefined,
        causes: splitList(filters.causes),
        languages: splitList(filters.languages),
        availableOnly: filters.availableOnly || undefined,
        changemakerLevel: (filters.changemakerLevel || undefined) as (typeof CHANGEMAKER_LEVELS)[number] | undefined,
        verificationLevel: (filters.verificationLevel || undefined) as (typeof VERIFICATION_LEVELS)[number] | undefined,
        page,
        pageSize: 20,
    };
}
