import { z } from 'zod';

import { emptyStringToUndefined, hasUserSearchSignal, USER_SEARCH_ABUSE_LIMITS } from '@/lib/user-search/abuse';

// R2d tail (r2-lib-hygiene S10): the dead updateProfileSchema + UpdateProfileInput
// were deleted 2026-11-14 — zero production consumers (barrel-checked: only
// definition + its own test referenced them). The live profile path is
// updateFullProfileSchema in ./profile.ts, which now carries the aligned caps.

const optionalSearchTextSchema = z.preprocess(
    emptyStringToUndefined,
    z.string().trim().min(USER_SEARCH_ABUSE_LIMITS.minQueryLength).max(USER_SEARCH_ABUSE_LIMITS.maxQueryLength).optional(),
);

const optionalCitySchema = z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(100).optional(),
);

export const searchUsersSchema = z.object({
    query: optionalSearchTextSchema,
    archetypes: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    city: optionalCitySchema,
    radiusKm: z.coerce.number().min(1).max(500).optional(),
    values: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    interests: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    skillsOffered: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
    supportNeeded: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
    rdgs: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    causes: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    languages: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    availableOnly: z.boolean().optional(),
    changemakerLevel: z.enum([
        'LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4',
        'LEVEL_5', 'LEVEL_6', 'LEVEL_7', 'LEVEL_8', 'LEVEL_9',
    ]).optional(),
    verificationLevel: z.enum([
        'SELF_DECLARED', 'PEER_VOUCHED', 'COMMUNITY_VERIFIED', 'ADMIN_VERIFIED',
    ]).optional(),
    page: z.coerce.number().int().min(1).max(USER_SEARCH_ABUSE_LIMITS.maxPage).default(1),
    pageSize: z.coerce.number().int().min(1).max(USER_SEARCH_ABUSE_LIMITS.maxPageSize).default(20),
}).superRefine((value, ctx) => {
    if (value.radiusKm != null && !value.city) {
        ctx.addIssue({
            code: "custom",
            message: 'radiusKm requires a city filter until geo-radius search is implemented.',
            path: ['radiusKm'],
        });
    }

    if (!hasUserSearchSignal(value) && value.page > USER_SEARCH_ABUSE_LIMITS.maxBroadSearchPage) {
        ctx.addIssue({
            code: "custom",
            message: 'Broad member browse is limited to the first page.',
            path: ['page'],
        });
    }
});

export type SearchUsersInput = z.infer<typeof searchUsersSchema>;
