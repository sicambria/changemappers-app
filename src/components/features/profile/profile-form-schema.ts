import { z } from 'zod';
import {
    BASE_ARCHETYPES as SHARED_BASE_ARCHETYPES,
    ARCHETYPE_ICONS,
    SOCIAL_PLATFORMS,
} from '@/lib/profile-options';
import { countWords, PROFILE_WORD_LIMIT } from '@/lib/profile-word-count';

// Option lists, day/slot labels and archetype definitions live in `@/lib/profile-options`
// (single source of truth, localized hu/en/es). Re-exported here for the edit form.
export { DAYS, TIME_SLOTS, SKILLS_OPTIONS, NEEDS_OPTIONS, VALUES_OPTIONS } from '@/lib/profile-options';

// ─── Schemas ──────────────────────────────────────────────────────────────────

const availabilitySchema = z.record(z.string(), z.array(z.string()));

export const profileSchema = z.object({
    // Messages are locale keys (namespace `profiles`), translated at render time by the form.
    displayName: z.string().min(2, 'edit.errors.displayNameMin').max(50, 'edit.errors.displayNameMax'),
    pronouns: z.string().max(50).optional(),
    primaryLanguage: z.string().optional(),
    spokenLanguages: z.array(z.string()).optional(),
    timezone: z.string().optional(),
    motto: z.string().max(200).optional(),
    organizationName: z.string().max(200).optional(),
    organizationDescription: z.string().max(1000).optional(),
    bio: z.string().max(2000).optional(),
    canHelpWith: z.string().max(2000).refine((value) => countWords(value) <= PROFILE_WORD_LIMIT, 'edit.errors.wordLimit').optional(),
    lookingForHelp: z.string().max(2000).refine((value) => countWords(value) <= PROFILE_WORD_LIMIT, 'edit.errors.wordLimit').optional(),
    calendlyUrl: z.string().optional(),
    location: z.string().max(200).optional(),
    country: z.string().max(200).optional(),
    // null = location cleared by the user (persisted as null); undefined = untouched.
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    skills: z.string().optional(),
    offers: z.string().optional(),
    needs: z.string().optional(),
    values: z.string().optional(),
    interests: z.string().optional(),
    website: z.string().optional(),
    // Keys mirror SOCIAL_PLATFORMS (src/lib/profile-options.ts).
    socialLinks: z.object(Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, z.string().optional()]))).optional(),
    // BASE archetypes are mandatory (at least 1 required)
    archetypes: z.array(z.string()).min(1, 'edit.errors.archetypeRequired'),
    profilePhoto: z.string().optional(),
    coverImage: z.string().optional(),

    // Questionnaire
    isRemoteCapable: z.boolean().optional(),
    enjoyDoing: z.string().optional(),
    currentIntention: z.string().optional(),
    constraints: z.string().optional(),
    availabilityDetails: availabilitySchema.optional(),
    collaborationPreference: z.string().optional(),
    mainCauses: z.array(z.string()).optional(),
    interestedCauses: z.array(z.string()).optional(),

    // Community identity
    mainCommunity: z.string().optional(),

    // Intentions & Boundaries
    seekingConnections: z.boolean().optional(),
    seekingCoFounders: z.boolean().optional(),
    seekingSupport: z.boolean().optional(),
    seekingLocalEcoCommunity: z.boolean().optional(),
    seekingIntentionalCommunity: z.boolean().optional(),
    highStakesProjectHelp: z.boolean().optional(),
    strictNoRomance: z.boolean().optional(),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
export type AvailabilityMatrix = Record<string, string[]>;

// ─── Constants ────────────────────────────────────────────────────────────────

// BASE archetypes — user's functional role, selected manually (mandatory min 1).
// Derived from the shared definition so ids/icons/labels cannot drift.
export const BASE_ARCHETYPES = SHARED_BASE_ARCHETYPES.map(({ value }) => ({
    id: value,
    icon: ARCHETYPE_ICONS[value],
    labelKey: value.toLowerCase().replaceAll('_', ''),
}));
export const BASE_ARCHETYPE_IDS = new Set<string>(BASE_ARCHETYPES.map(a => a.id));

// Tag-chip offers for the edit form. Intentionally narrower than the map-filter list in
// `@/lib/profile-options` (OFFERS_OPTIONS): every key here has an `individual.offers.*`
// translation, which TagSelector needs for its label.
export const OFFERS_OPTIONS    = ['space','tools','time','transport','funding','networking','training'];
export const INTERESTS_OPTIONS = ['permaculture','transition','activism','ecovillage','sustainability','community','regenerative','education','art','technology','food','health','governance','economics'];
export const COLLAB_OPTIONS    = ['onetwoone','group','occasional','ongoing','remote','inperson'];

// ─── Props ────────────────────────────────────────────────────────────────────

/** Skill rows as fetched for the signed-in profile page. */
export type ProfileSkillEntry = { skill: string; skillType: 'OFFERED' | 'SEEKING' | 'EXPERIENCE' };
/** Legacy rows may be plain strings; current rows are keyed objects. */
export type ProfileValueEntry = string | { value: string };
export type ProfileInterestEntry = string | { interest: string };
export type ProfileCauseRef = string | { id: string; title?: string };
export type ProfileCauseOption = { id: string; title: string };
export type ProfileSocialLinksValue = Partial<Record<
    'linkedin' | 'twitter' | 'facebook' | 'instagram' | 'youtube' | 'github' |
    'mastodon' | 'diaspora' | 'pixelfed' | 'substack' | 'telegram',
    string | null
>> & Record<string, string | null | undefined>;

export interface ProfileEditFormProps {
    user: {
        id: string;
        name: string;
        displayName?: string;
        pronouns?: string;
        primaryLanguage?: string;
        spokenLanguages?: string[];
        timezone?: string;
        motto?: string;
        organizationName?: string;
        organizationDescription?: string;
        bio?: string;
        canHelpWith?: string | null;
        lookingForHelp?: string | null;
        calendlyUrl?: string | null;
        location?: string;
        city?: string;
        country?: string;
        latitude?: number;
        longitude?: number;

        isRemoteCapable?: boolean;
        enjoyDoing?: string;
        currentIntention?: string;
        constraints?: string;
        availabilityDetails?: unknown;
        collaborationPreference?: string[];

        seekingConnections?: boolean;
        seekingCoFounders?: boolean;
        seekingSupport?: boolean;
        seekingLocalEcoCommunity?: boolean;
        seekingIntentionalCommunity?: boolean;
        highStakesProjectHelp?: boolean;
        strictNoRomance?: boolean;

        skills?: ProfileSkillEntry[];
        values?: ProfileValueEntry[];
        interests?: ProfileInterestEntry[];

        website?: string;
        socialLinks?: ProfileSocialLinksValue | null;
        archetypes?: string[];
        profilePhoto?: string;
        coverImage?: string;
        mainCauses?: ProfileCauseRef[];
        interestedCauses?: ProfileCauseRef[];
        mainCommunity?: string;
    };
    onClose: () => void;
    onSave?: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function parseAvailability(raw: unknown): AvailabilityMatrix {
    if (!raw) return {};
    let obj: unknown = raw;
    if (typeof raw === 'string') {
        try { obj = JSON.parse(raw); } catch { return {}; }
    }
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return {};
    const result: AvailabilityMatrix = {};
    for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
        if (Array.isArray(val) && val.every(v => typeof v === 'string')) {
            result[key] = val;
        }
    }
    return result;
}
