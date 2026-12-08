
import { z } from 'zod';
import { assertCanonicalRdgIds } from '@/lib/taxonomy';
import { isHttpUrl } from '@/lib/url-safety';
import { countWords, PROFILE_WORD_LIMIT, PROFILE_WORD_LIMIT_MESSAGE } from '@/lib/profile-word-count';

// IANA zone shape (Area/Location[/Sub]) or UTC: format check only, so a stored zone outside the registration picker still saves.
// Exported for reuse by scheduling validation (r2-lib-hygiene S11) — one pattern, no duplicate regex.
export const IANA_TIMEZONE_PATTERN = /^(?:UTC|[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){1,2})$/;

// R2d tail (r2-lib-hygiene S10): bounded string-list shape shared by the
// formerly-bare profile arrays (trim, non-empty, item ≤120, count ≤30 — same
// shape as the deleted user.ts relation lists, item cap widened 80→120 to
// match the other user.ts lists).
const boundedStringList = z.array(z.string().trim().min(1).max(120)).max(30);

const httpUrlSchema = z.string().trim().refine((value) => URL.canParse(value), 'A valid URL is required').refine(isHttpUrl, 'Only HTTP or HTTPS URLs are allowed');

const optionalHttpUrlSchema = z.union([z.literal(''), httpUrlSchema]).optional().nullable();
const maxPreNormalizationImageDataUrlLength = 10_900_000;
const fediverseSettingsSchema = z.object({
    consentVersion: z.number().nullable().optional(),
    publicProfile: z.object({
        showBio: z.boolean().optional(),
        showLocation: z.boolean().optional(),
        showWebsite: z.boolean().optional(),
        showSocialLinks: z.boolean().optional(),
        showAvatar: z.boolean().optional(),
        showCoverImage: z.boolean().optional(),
        showSkills: z.boolean().optional(),
        showOffers: z.boolean().optional(),
        showNeeds: z.boolean().optional(),
        showValues: z.boolean().optional(),
        showInterests: z.boolean().optional(),
        showRdgAreas: z.boolean().optional(),
        showCauses: z.boolean().optional(),
        showArchetypes: z.boolean().optional(),
        showChangemakerLevel: z.boolean().optional(),
        showIntentions: z.boolean().optional(),
        showBoundaries: z.boolean().optional(),
        showAboutMe: z.boolean().optional(),
        showOrganization: z.boolean().optional(),
        showMainCommunity: z.boolean().optional(),
    }).optional(),
    activityPub: z.object({
        enabled: z.boolean().optional(),
        discoverable: z.boolean().optional(),
        exposeProfile: z.boolean().optional(),
        exposePublicPosts: z.boolean().optional(),
        showWebsiteInActor: z.boolean().optional(),
        showSocialLinksInActor: z.boolean().optional(),
        showLocationInActor: z.boolean().optional(),
    }).optional(),
    verification: z.object({
        relMeLinks: z.boolean().optional(),
    }).optional(),
}).optional().nullable();

export const profileLocationPrecisionSchema = z.enum(['COUNTRY', 'CITY', 'EXACT']);

export const updateFullProfileSchema = z.object({
    userId: z.string().optional(),
    displayName: z.string().min(2).max(50).optional(),
    pronouns: z.string().trim().max(50).optional(),
    primaryLanguage: z.string().trim().min(2).max(35).optional(),
    spokenLanguages: z.array(z.string().trim().min(2).max(35)).max(30).optional(),
    timezone: z.string().trim().max(64).refine((value) => value === '' || IANA_TIMEZONE_PATTERN.test(value), 'Invalid time zone').optional(),
    motto: z.string().trim().max(200).optional(),
    organizationName: z.string().trim().max(200).optional(),
    organizationDescription: z.string().trim().max(1000).optional(),
    bio: z.string().max(2000).optional(),
    canHelpWith: z.string().max(2000).refine((value) => countWords(value) <= PROFILE_WORD_LIMIT, PROFILE_WORD_LIMIT_MESSAGE).optional(),
    lookingForHelp: z.string().max(2000).refine((value) => countWords(value) <= PROFILE_WORD_LIMIT, PROFILE_WORD_LIMIT_MESSAGE).optional(),
    calendlyUrl: optionalHttpUrlSchema,
    location: z.string().trim().max(200).optional(),
    city: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).optional(),
    // null = the user cleared their location; undefined = leave the stored coordinates untouched.
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    // Requested storage tier for the coordinates above. REGION is not offered
    // (matches onboarding + privacy settings); a stored REGION still flows
    // through the read-time fallback guard, never through input validation.
    locationPrecision: profileLocationPrecisionSchema.optional(),
    isRemoteCapable: z.boolean().optional(),

    // Questionnaire
    enjoyDoing: z.string().optional(),
    currentIntention: z.string().optional(),
    collaborationPreference: boundedStringList.optional(),
    constraints: z.string().optional(),
    // Structured day -> slot-key matrix (mirrors the client availabilitySchema
    // shape without importing client form code). Legacy JSON-string payloads
    // are parsed; legacy free-text strings fail closed (rejected, never stored).
    // R2d tail (r2-lib-hygiene S10): the matrix was an unbounded record —
    // cap keys (≤32 days), key length (≤80), slot lists (≤50) and slot text
    // (≤120) so a single field cannot carry an unbounded payload.
    availabilityDetails: z.preprocess((raw) => {
        if (typeof raw !== 'string') return raw;
        const trimmed = raw.trim();
        if (!trimmed) return undefined;
        try {
            return JSON.parse(trimmed) as unknown;
        } catch {
            return raw;
        }
    }, z.record(z.string().max(80), z.array(z.string().trim().min(1).max(120)).max(50)).refine(
        (matrix) => Object.keys(matrix).length <= 32,
        'Availability matrix must have at most 32 entries',
    ).optional()),

    // Relations
    skills: boundedStringList.optional(),
    offers: boundedStringList.optional(),
    needs: boundedStringList.optional(),
    values: boundedStringList.optional(),
    interests: boundedStringList.optional(),
    mainCauses: boundedStringList.optional(),
    interestedCauses: boundedStringList.optional(),

    website: optionalHttpUrlSchema,
    socialLinks: z.object({
        linkedin:  optionalHttpUrlSchema,
        twitter:   optionalHttpUrlSchema,
        facebook:  optionalHttpUrlSchema,
        instagram: optionalHttpUrlSchema,
        youtube:   optionalHttpUrlSchema,
        github:    optionalHttpUrlSchema,
        mastodon:  optionalHttpUrlSchema,
        diaspora:  optionalHttpUrlSchema,
        pixelfed:  optionalHttpUrlSchema,
        substack:  optionalHttpUrlSchema,
        telegram:  optionalHttpUrlSchema,
    }).optional().nullable(),
    federationSettings: fediverseSettingsSchema,
    archetypes: boundedStringList.optional(),
    rdgAreas: z.array(z.string()).optional().transform((values): string[] | undefined => values ? assertCanonicalRdgIds(values) : values),
    changemakeLevel: z.string().optional(),
    profileVisibility: z.string().optional(),

    profilePhoto: z.union([
        z.url('A valid URL is required').refine(url => url.startsWith('https://'), 'Only HTTPS URLs are allowed'),
        z.string()
            .refine(val => /^data:image\/(jpeg|jpg|png|gif|webp);base64,/.test(val), 'Only JPEG, PNG, GIF or WebP images are allowed')
            .refine(val => val.length <= maxPreNormalizationImageDataUrlLength, 'The input image may be at most 8 MB'),
        z.literal(''),
    ]).optional(),
    coverImage: z.union([
        z.url('A valid URL is required').refine(url => url.startsWith('https://'), 'Only HTTPS URLs are allowed'),
        z.string()
            .refine(val => /^data:image\/(jpeg|jpg|png|gif|webp);base64,/.test(val), 'Only JPEG, PNG, GIF or WebP images are allowed')
            .refine(val => val.length <= maxPreNormalizationImageDataUrlLength, 'The input image may be at most 8 MB'),
        z.literal(''),
    ]).optional(),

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

export type UpdateFullProfileInput = z.infer<typeof updateFullProfileSchema>;

/**
 * Self-scoped boolean flag maps (route overrides, feature-visibility prefs) persisted as JSON.
 * Caps key count/length so a caller cannot write an unbounded blob to their own row.
 */
export const MAX_BOOLEAN_MAP_KEYS = 100;
export const MAX_BOOLEAN_MAP_KEY_LENGTH = 100;
export const booleanFlagMapSchema = z
    .record(z.string().min(1).max(MAX_BOOLEAN_MAP_KEY_LENGTH), z.boolean())
    .refine((m) => Object.keys(m).length <= MAX_BOOLEAN_MAP_KEYS, {
        message: `At most ${MAX_BOOLEAN_MAP_KEYS} entries allowed`,
    });
