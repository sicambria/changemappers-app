'use server';

import { isDeleteConfirmation } from '@/lib/delete-confirmation';
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage } from '@/lib/action-result-i18n';
import { bustRecommendationCacheForUser } from '@/lib/matchmaking/recommendation-cache';
import { z } from 'zod';

import type { ApiResponse } from '@/types/common';

interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    pageSize: number;
    hasMore: boolean;
}

interface UserProfile {
    id: string;
    name: string;
    displayName?: string;
    profilePhoto?: string;
    coverImage?: string;
    archetypes?: string[];
    bio?: string;
    city?: string;

    country?: string;
    verificationLevel?: string;
    profileVisibility?: string;
    website?: string;
    isRemoteCapable?: boolean;
    enjoyDoing?: string;
    currentIntention?: string;
    constraints?: string;
    availabilityDetails?: unknown;
    collaborationPreference?: string[];
    changemakeLevel?: string;
    skills?: string[];
    skillsOffered?: string[];
    supportNeeded?: string[];
    values?: string[];
    interests?: string[];
}

interface UserSearchResult {
    id: string;
    displayName?: string;
    profilePhoto?: string;
    coverImage?: string;
    archetypes?: string[];
    city?: string;
    primaryLanguage?: string | null;
    spokenLanguages?: string[];
    values?: string[];
    interests?: string[];
    skillsOffered?: string[];
    supportNeeded?: string[];
    rdgAreas?: string[];
    enjoyDoing?: string;
    currentIntention?: string;
    matchScore?: number;
    isRecentlyActive?: boolean;
}

interface DirectoryFilterInput {
    values?: string[];
    interests?: string[];
    skillsOffered?: string[];
    supportNeeded?: string[];
    rdgs?: string[];
    causes?: string[];
    languages?: string[];
    availableOnly?: boolean;
    changemakerLevel?: string;
    verificationLevel?: string;
}

/**
 * DB-level directory filters (columns with no exposure flag).
 * Free-string taxonomies that need exposure gating are post-filtered in JS.
 */
function languageWhereClause(languages: string[] | undefined): Prisma.UserWhereInput | null {
    if (!languages?.length) return null;
    return {
        OR: [
            { primaryLanguage: { in: languages } },
            { spokenLanguages: { hasSome: languages } },
        ],
    };
}

function causesWhereClause(causes: string[] | undefined): Prisma.UserWhereInput | null {
    if (!causes?.length) return null;
    return {
        OR: [
            { interestedCauses: { some: { slug: { in: causes } } } },
            { mainCauses: { some: { slug: { in: causes } } } },
        ],
    };
}

function buildDirectoryWhereClause(filters: DirectoryFilterInput, canonicalRdgs: string[]): Prisma.UserWhereInput {
    const where: Prisma.UserWhereInput = {};
    if (filters.availableOnly) where.availability = 'AVAILABLE';
    // Schema column is misspelled `changemakeLevel` (prisma/schema.prisma); the
    // API param keeps the correct spelling and maps here.
    if (filters.changemakerLevel) where.changemakeLevel = filters.changemakerLevel as ChangemakerLevel;
    if (filters.verificationLevel) where.verificationLevel = filters.verificationLevel as VerificationLevel;
    if (filters.rdgs?.length) {
        if (canonicalRdgs.length) where.rdgAreas = { hasSome: canonicalRdgs };
        else where.id = { in: [] }; // Unresolvable RDG key matches nobody.
    }
    // Members who hide their level can never match a level search: the predicate runs in SQL so
    // pagination and counts stay exact (the visible-level check in matchesDirectoryFilters remains as defence in depth).
    const levelClause = filters.changemakerLevel ? getLevelExposedWhereInput() : null;
    const andClauses = [languageWhereClause(filters.languages), causesWhereClause(filters.causes), levelClause]
        .filter((clause): clause is Prisma.UserWhereInput => clause !== null);
    if (andClauses.length) where.AND = andClauses;
    return where;
}

interface VisibleDirectoryAttributes {
    values: string[];
    interests: string[];
    offers: string[];
    needs: string[];
    rdgAreas: string[];
    causes: string[];
    enjoyDoing?: string;
    currentIntention?: string;
    /** Level the member exposes (undefined when hidden); the level filter matches only this. */
    changemakerLevel?: string;
}

type DirectorySearchRow = DirectoryUserSelect & {
    id: string;
    displayName: string | null;
    name: string;
    profilePhoto: string | null;
    coverImage: string | null;
    archetypes: string[];
    city: string | null;
    lastActiveAt: Date | null;
    primaryLanguage?: string | null;
    spokenLanguages?: string[] | null;
};

function optionalList(items: string[]): string[] | undefined {
    return items.length > 0 ? items : undefined;
}

function optionalText(value: string | null | undefined): string | undefined {
    return value || undefined;
}

function toVisibleSearchRow(
    u: DirectorySearchRow & DirectoryUserSelect,
    publicProfile: ReturnType<typeof getProfileExposureSettings>,
): { row: UserSearchResult; directory: VisibleDirectoryAttributes } {
    const visibleArchetypes = toVisibleStringArray(u.archetypes, publicProfile, 'showArchetypes');
    const directory = visibleDirectoryAttributes(u, publicProfile);
    return {
        row: {
            id: u.id,
            displayName: u.displayName || u.name,
            profilePhoto: canExposeProfileField(publicProfile, 'showAvatar') ? optionalText(u.profilePhoto) : undefined,
            coverImage: canExposeProfileField(publicProfile, 'showCoverImage') ? optionalText(u.coverImage) : undefined,
            archetypes: optionalList(visibleArchetypes),
            city: canExposeProfileField(publicProfile, 'showLocation') ? optionalText(u.city) : undefined,
            values: optionalList(directory.values),
            interests: optionalList(directory.interests),
            skillsOffered: optionalList(directory.offers),
            supportNeeded: optionalList(directory.needs),
            rdgAreas: optionalList(directory.rdgAreas),
            enjoyDoing: directory.enjoyDoing,
            currentIntention: directory.currentIntention,
            // Language flags are always public (product decision 2026-10-15).
            primaryLanguage: u.primaryLanguage ?? null,
            spokenLanguages: u.spokenLanguages ?? [],
            matchScore: 80,
            isRecentlyActive: isRecentlyActive(u.lastActiveAt),
        },
        directory,
    };
}

type DirectoryUserSelect = {
    values?: { value: string }[] | null;
    interests?: { interest: string }[] | null;
    skills?: { skill: string; skillType: string }[] | null;
    rdgAreas?: string[] | null;
    interestedCauses?: { slug: string }[] | null;
    mainCauses?: { slug: string }[] | null;
    enjoyDoing?: string | null;
    currentIntention?: string | null;
    changemakeLevel?: string | null;
    federationSettings: unknown;
};

function visibleIntentions(
    user: Pick<DirectoryUserSelect, 'enjoyDoing' | 'currentIntention' | 'federationSettings'>,
    publicProfile: ReturnType<typeof getProfileExposureSettings>,
): { enjoyDoing?: string; currentIntention?: string } {
    if (!canExposeProfileField(publicProfile, 'showIntentions')) return {};
    return { enjoyDoing: user.enjoyDoing || undefined, currentIntention: user.currentIntention || undefined };
}

function visibleDirectoryAttributes(
    user: DirectoryUserSelect,
    publicProfile: ReturnType<typeof getProfileExposureSettings>,
): VisibleDirectoryAttributes {
    const { offers, needs } = splitProfileSkills(user.skills ?? [], publicProfile);
    const causeSlugs = [
        ...(user.interestedCauses ?? []).map((c) => c.slug),
        ...(user.mainCauses ?? []).map((c) => c.slug),
    ];
    return {
        values: toVisibleStringArray((user.values ?? []).map((v) => v.value), publicProfile, 'showValues'),
        interests: toVisibleStringArray((user.interests ?? []).map((i) => i.interest), publicProfile, 'showInterests'),
        offers,
        needs,
        rdgAreas: toVisibleStringArray(user.rdgAreas ?? [], publicProfile, 'showRdgAreas'),
        causes: canExposeProfileField(publicProfile, 'showCauses') ? causeSlugs : [],
        changemakerLevel: canExposeProfileField(publicProfile, 'showChangemakerLevel') ? user.changemakeLevel ?? undefined : undefined,
        ...visibleIntentions(user, publicProfile),
    };
}

type DirectoryMatchPair = [wanted: string[] | undefined, haystack: string[]];

function matchesDirectoryFilters(
    visible: VisibleDirectoryAttributes,
    filters: DirectoryFilterInput,
    canonicalRdgs: string[],
): boolean {
    const pairs: DirectoryMatchPair[] = [
        [filters.values, visible.values],
        [filters.interests, visible.interests],
        [filters.skillsOffered, visible.offers],
        [filters.supportNeeded, visible.needs],
        [filters.rdgs?.length ? canonicalRdgs : undefined, visible.rdgAreas],
        [filters.causes, visible.causes],
    ];
    if (filters.changemakerLevel && visible.changemakerLevel !== filters.changemakerLevel) return false;
    return pairs.every(([wanted, haystack]) => !wanted?.length || wanted.every((v) => haystack.includes(v)));
}

import { searchUsersSchema } from '@/lib/validations/user';
import { capExposedUserSearchTotal } from '@/lib/user-search/abuse';
import { getLevelExposedWhereInput } from '@/lib/changemaker-level-exposure';

import prisma, { AccountDeletionReason, Archetype, ChangemakerLevel, ConnectionStatus, VerificationLevel, Visibility, type Prisma } from '@/lib/prisma';
import { getHomepageRecentRegisteredUserWhereInput, getPublicMemberWhereInput, isEligibleVisibleMemberAccount } from '@/lib/public-member-eligibility';
import { getCurrentUser } from '@/app/actions/auth';
import { logger } from '@/lib/logger';
import { canExposeProfileField, getProfileExposureSettings, splitProfileSkills, toVisibleStringArray, type ProfileExposureSettings } from '@/lib/profile-exposure';
import { eraseUserPersonalData } from '@/lib/gdpr/user-data';
import { createAuditLog } from '@/lib/audit';
import { requireStepUp } from '@/lib/step-up-guard';
import { STEP_UP_PURPOSES, stepUpRequiredResponse, type StepUpRequiredResponse } from '@/lib/step-up';
import { isRecentlyActive } from '@/lib/user-activity';
import { normalizeRdgIds } from '@/lib/taxonomy';
import { excludeBlockedUsersWhereInput, isBlockedBetween } from '@/lib/blocking';


type ProfileUser = {
    id: string;
    name: string;
    displayName: string | null;
    profilePhoto: string | null;
    coverImage: string | null;
    federationSettings: unknown;
    archetypes: unknown;
    bio: string | null;
    city: string | null;
    country: string | null;
    verificationLevel: string | null;
    profileVisibility: string;
    website: string | null;
    isRemoteCapable: boolean;
    enjoyDoing: string | null;
    currentIntention: string | null;
    constraints: string | null;
    availabilityDetails: unknown;
    collaborationPreference: string[];
    changemakeLevel: string | null;
    interests: { interest: string }[];
    values: { value: string }[];
    skills: { skill: string; skillType: string }[];
};

function buildUserProfileData(user: ProfileUser, canSeeProfileFields: boolean): UserProfile {
    const publicProfile = getProfileExposureSettings(user.federationSettings);
    const show = (field: keyof ProfileExposureSettings) => canExposeProfileField(publicProfile, field, canSeeProfileFields);
    const interests = show('showInterests') ? user.interests.map((i) => i.interest) : [];
    const values = show('showValues') ? user.values.map((v) => v.value) : [];
    const { skills, offers: skillsOffered, needs: supportNeeded } = splitProfileSkills(user.skills, publicProfile, canSeeProfileFields);
    return {
        id: user.id,
        name: user.name,
        displayName: user.displayName || user.name,
        profilePhoto: show('showAvatar') ? user.profilePhoto || undefined : undefined,
        coverImage: show('showCoverImage') ? user.coverImage || undefined : undefined,
        archetypes: toVisibleStringArray(user.archetypes, publicProfile, 'showArchetypes', canSeeProfileFields),
        bio: show('showBio') ? user.bio || undefined : undefined,
        city: show('showLocation') ? user.city || undefined : undefined,
        country: show('showLocation') ? user.country || undefined : undefined,
        verificationLevel: user.verificationLevel ?? undefined,
        profileVisibility: user.profileVisibility,
        values,
        interests,
        skills,
        skillsOffered,
        supportNeeded,
        website: show('showWebsite') ? user.website || undefined : undefined,
        isRemoteCapable: user.isRemoteCapable,
        enjoyDoing: show('showIntentions') ? user.enjoyDoing || undefined : undefined,
        currentIntention: show('showIntentions') ? user.currentIntention || undefined : undefined,
        constraints: show('showBoundaries') ? user.constraints || undefined : undefined,
        availabilityDetails: show('showIntentions') ? user.availabilityDetails : undefined,
        collaborationPreference: show('showIntentions') ? user.collaborationPreference : [],
        changemakeLevel: show('showChangemakerLevel') ? user.changemakeLevel || 'LEVEL_2' : undefined,
    };
}

async function resolveUserProfileCanView(
    viewer: { id: string; isAdmin?: boolean | null },
    user: { id: string; profileVisibility: string },
    isDiscoverableAccount: boolean,
): Promise<boolean> {
    if (viewer.id === user.id || viewer.isAdmin === true) return true;
    if (!isDiscoverableAccount) return false;
    // Symmetric block: a blocked party (either direction) cannot view the profile.
    // After owner/admin + eligibility gates so they short-circuit without a block query.
    if (await isBlockedBetween(viewer.id, user.id)) return false;
    if (user.profileVisibility === Visibility.PUBLIC || user.profileVisibility === Visibility.REGISTERED) return true;
    if (user.profileVisibility !== Visibility.CONNECTIONS) return false;

    const connection = await prisma.connection.findFirst({
        where: {
            status: ConnectionStatus.ACCEPTED,
            deletedAt: null,
            OR: [
                { senderId: viewer.id, receiverId: user.id },
                { senderId: user.id, receiverId: viewer.id },
            ],
        },
        select: { id: true },
    });
    return !!connection;
}

/**
 * Get user profile by ID
 */
export async function getUserProfileAction(
    userId: string
): Promise<ApiResponse<UserProfile>> {
    try {
        if (!userId) {
            return { success: false, error: await localizeActionMessage('user.idRequired') };
        }

        const currentUser = await getCurrentUser();
        const viewer = currentUser.data?.user;
        if (!currentUser.success || !viewer) {
            return { success: false, error: await localizeActionMessage('common.loginRequired') };
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                name: true,
                displayName: true,
                profilePhoto: true,
                coverImage: true,
                federationSettings: true,
                email: true,
                isAdmin: true,
                isEmailVerified: true,
                isRegistrationPending: true,
                processingRestricted: true,
                termsAcceptedAt: true,
                archetypes: true,
                bio: true,
                city: true,
                country: true,
                verificationLevel: true,
                website: true,
                isRemoteCapable: true,
                enjoyDoing: true,
                currentIntention: true,
                constraints: true,
                availabilityDetails: true,
                collaborationPreference: true,
                changemakeLevel: true,
                profileVisibility: true,
                deletedAt: true,
                isSuspended: true,
                interests: { select: { interest: true } },
                values: { select: { value: true } },
                skills: { select: { skill: true, skillType: true } },
                onboardingState: { select: { lastStageCompleted: true } },
            },
        });

        if (!user || user.deletedAt || user.isSuspended) {
            return { success: false, error: await localizeActionMessage('user.notFound') };
        }

        const isOwner = viewer.id === user.id;
        const isAdmin = viewer.isAdmin === true;
        const isDiscoverableAccount = isEligibleVisibleMemberAccount(user);
        const canView = await resolveUserProfileCanView(viewer, user, isDiscoverableAccount);

        if (!canView) {
            return { success: false, error: await localizeActionMessage('profile.notAvailable') };
        }

        const canSeeProfileFields = isOwner || isAdmin;
        return { success: true, data: buildUserProfileData(user, canSeeProfileFields) };
    } catch (error) {
        logActionError('Profile fetch error', error);
        return { success: false, error: await localizeActionMessage('profile.loadFailed') };
    }
}

/**
 * Search users with filters
 */
export async function searchUsersAction(
    params: z.infer<typeof searchUsersSchema>
): Promise<ApiResponse<PaginatedResponse<UserSearchResult>>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || !currentUser.data?.user) {
            return { success: false, error: await localizeActionMessage('common.loginRequired') };
        }

        const { query, archetypes, city, page, pageSize, values, interests, skillsOffered, supportNeeded, rdgs, causes, languages, availableOnly, changemakerLevel, verificationLevel } = searchUsersSchema.parse(params);

        const searchFilters: Prisma.UserWhereInput = {};

        if (query) {
            searchFilters.OR = [
                { name: { contains: query, mode: 'insensitive' } },
                { displayName: { contains: query, mode: 'insensitive' } },
            ];
        }

        if (archetypes?.length) {
            const archetypeValues = new Set<string>(Object.values(Archetype));
            const validArchetypes = archetypes.filter((value): value is Archetype => archetypeValues.has(value));
            if (validArchetypes.length) searchFilters.archetypes = { hasSome: validArchetypes };
        }
        if (city) searchFilters.city = { contains: city, mode: 'insensitive' };
        const directoryFilters: DirectoryFilterInput = { values, interests, skillsOffered, supportNeeded, rdgs, causes, languages, availableOnly, changemakerLevel, verificationLevel };
        const canonicalRdgs = normalizeRdgIds(rdgs ?? []);
        Object.assign(searchFilters, buildDirectoryWhereClause(directoryFilters, canonicalRdgs));
        // Symmetric block: blocked-either-direction users never appear in search results.
        const where = getPublicMemberWhereInput({
            AND: [searchFilters, excludeBlockedUsersWhereInput(currentUser.data.user.id)],
        });

        const skip = (page - 1) * pageSize;
        const hasPrivacySensitiveFieldFilter = Boolean(archetypes?.length || city || values?.length || interests?.length || skillsOffered?.length || supportNeeded?.length || rdgs?.length || causes?.length);
        const [users, rawTotal] = await Promise.all([
            prisma.user.findMany({
                where,
                skip: hasPrivacySensitiveFieldFilter ? undefined : skip,
                take: hasPrivacySensitiveFieldFilter ? 500 : pageSize,
                // A stable order keeps both the fixed post-filter window (accepted cap: 500) and skip/take pages deterministic.
                orderBy: { id: 'asc' as const },
                select: {
                    id: true,
                    displayName: true,
                    name: true,
                    profilePhoto: true,
                    coverImage: true,
                    federationSettings: true,
                    archetypes: true,
                    city: true,
                    lastActiveAt: true,
                    primaryLanguage: true,
                    spokenLanguages: true,
                    skills: { select: { skill: true, skillType: true } },
                    interests: { select: { interest: true } },
                    values: { select: { value: true } },
                    rdgAreas: true,
                    interestedCauses: { select: { slug: true } },
                    mainCauses: { select: { slug: true } },
                    enjoyDoing: true,
                    currentIntention: true,
                    changemakeLevel: true,
                },
            }),
            hasPrivacySensitiveFieldFilter ? Promise.resolve(null) : prisma.user.count({ where }),
        ]);

        const visibleResults = users
            .map((u) => {
                const publicProfile = getProfileExposureSettings(u.federationSettings);
                return toVisibleSearchRow(u, publicProfile);
            })
            .filter(({ row, directory }) => {
                if (archetypes?.length && !archetypes.some((archetype) => row.archetypes?.includes(archetype))) return false;
                if (city && !row.city) return false;
                // Causes are filter-only (never projected): DB narrowed to matching
                // slugs; the visible-set re-check below guards exposure.
                return matchesDirectoryFilters(directory, directoryFilters, canonicalRdgs);
            })
            .map(({ row }) => row);

        const pagedResults = hasPrivacySensitiveFieldFilter ? visibleResults.slice(skip, skip + pageSize) : visibleResults;
        const total = rawTotal ?? visibleResults.length;

        const exposedTotal = capExposedUserSearchTotal(total);

        return {
            success: true,
            data: {
                data: pagedResults,
                total: exposedTotal,
                page,
                pageSize,
                hasMore: skip + pagedResults.length < total,
            },
        };
    } catch (error) {
        logActionError('Search error', error);
        return { success: false, error: await localizeActionMessage('common.searchFailed') };
    }
}


/**
 * Block a user
 */
export async function blockUserAction(
    userId: string,
    targetUserId: string
): Promise<ApiResponse<null>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }

        await prisma.connection.upsert({
            where: {
                senderId_receiverId: {
                    senderId: userId,
                    receiverId: targetUserId
                }
            },
            update: { status: 'BLOCKED' },
            create: {
                senderId: userId,
                receiverId: targetUserId,
                type: 'GENERAL',
                status: 'BLOCKED'
            }
        });

        return { success: true, data: null, message: await localizeActionMessage('user.blocked') };
    } catch (error) {
        logActionError('Block user error', error);
        return { success: false, error: await localizeActionMessage('user.blockFailed') };
    }
}

/**
 * Export user data (GDPR)
 */
export async function exportUserDataAction(
    userId: string
): Promise<ApiResponse<{ downloadUrl: string }>> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }

    const data = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        sentConnections: { select: { id: true } },
        receivedConnections: { select: { id: true } },
        hostedEvents: { select: { id: true } },
        eventRsvps: { select: { id: true } },
        communityMemberships: { select: { id: true } }
      }
    });

        // In real app: Write to file/S3 and return URL
        // Here we just return mock URL but verify data fetch worked
        if (!data) throw new Error('User not found');

        return {
            success: true,
            data: { downloadUrl: '/api/gdpr/export' },
            message: await localizeActionMessage('user.exportReady'),
        };
    } catch (error) {
        logActionError('Export user data error', error);
        return { success: false, error: await localizeActionMessage('user.exportFailed') };
    }
}

/**
 * Delete user account (GDPR)
 *
 * Personal data is anonymized. Created content (events, communities, etc.)
 * is kept as open-source but its author reference becomes anonymous.
 * A soft-delete timestamp is set and personal fields are cleared.
 */
export async function deleteAccountAction(
    userId: string,
    confirmation: string
): Promise<ApiResponse<null> | StepUpRequiredResponse> {
    try {
        const currentUser = await getCurrentUser();
        if (!currentUser.success || currentUser.data?.user.id !== userId) {
            return { success: false, error: await localizeActionMessage('common.unauthorized') };
        }

        // Step-up re-authentication gate: erasure is irreversible, so it requires a fresh
        // sudo-mode grant (purpose-scoped + user-bound) on TOP of the typed confirmation.
        const gate = await requireStepUp(STEP_UP_PURPOSES.ACCOUNT_DELETION, userId);
        if (!gate.ok) {
            return stepUpRequiredResponse(
                STEP_UP_PURPOSES.ACCOUNT_DELETION,
                await localizeActionMessage('user.stepUpRequired'),
            );
        }

        if (!isDeleteConfirmation(confirmation)) {
            return { success: false, error: await localizeActionMessage('user.invalidConfirmation') };
        }

        await eraseUserPersonalData(prisma, userId);

        // Erasure audit (Wave4-C): recorded AFTER the erasure transaction commits —
        // the transaction's auditLog scrub would null a pre-existing entry, and the
        // subject link stays out (userId/userEmail unset; identity in entityId only).
        await createAuditLog({
            action: 'DELETE',
            entityType: 'User',
            entityId: userId,
            metadata: { via: 'self' },
        });

        return { success: true, data: null, message: await localizeActionMessage('user.accountDeleted') };
    } catch (error) {
        logActionError('Delete account error', error);
        return { success: false, error: await localizeActionMessage('user.deleteFailed') };
    }
}

export type RecentUserEntry = {
    id: string;
    name: string;
    displayName: string | null;
    profilePhoto: string | null;
    coverImage: string | null;
    archetypes: string[];
    bio: string | null;
    isRecentlyActive: boolean;
    primaryLanguage: string | null;
    spokenLanguages: string[];
};

/**
 * Get recently registered users for the homepage
 */
export async function getRecentUsersAction(limit: number = 6): Promise<ApiResponse<RecentUserEntry[]>> {
    try {
        const normalizedLimit = Number.isFinite(limit) ? Math.trunc(limit) : 6;
        const safeLimit = Math.min(Math.max(normalizedLimit, 0), 6);
        if (safeLimit === 0) {
            return { success: true, data: [] };
        }

        const users = await prisma.user.findMany({
            where: getHomepageRecentRegisteredUserWhereInput(),
            orderBy: {
                createdAt: 'desc'
            },
            take: safeLimit,
            select: {
                id: true,
                name: true,
                displayName: true,
                profilePhoto: true,
                coverImage: true,
                archetypes: true,
                bio: true,
                federationSettings: true,
                lastActiveAt: true,
                primaryLanguage: true,
                spokenLanguages: true,
            }
        });

        return {
            success: true,
            data: users.map((user) => {
                const exposure = getProfileExposureSettings(user.federationSettings);
                return {
                    id: user.id,
                    name: user.name,
                    displayName: user.displayName,
                    profilePhoto: canExposeProfileField(exposure, 'showAvatar') ? user.profilePhoto : null,
                    coverImage: canExposeProfileField(exposure, 'showCoverImage') ? user.coverImage : null,
                    archetypes: toVisibleStringArray(user.archetypes, exposure, 'showArchetypes'),
                    bio: canExposeProfileField(exposure, 'showBio') ? user.bio : null,
                    isRecentlyActive: isRecentlyActive(user.lastActiveAt),
                    primaryLanguage: user.primaryLanguage,
                    spokenLanguages: user.spokenLanguages,
                };
            }),
        };
    } catch (error) {
        logActionError('getRecentUsersAction', error);
        return { success: false, error: await localizeActionMessage('user.recentFetchFailed') };
    }
}

// ---------------------------------------------------------------------------
// GDPR Art. 17 — Right to erasure: schedule account deletion with grace period
// ---------------------------------------------------------------------------

const DELETION_GRACE_DAYS = 30;

export async function scheduleAccountDeletionAction(
    userId: string,
    confirmation: string
): Promise<ApiResponse<{ scheduledAt: string }> | StepUpRequiredResponse> {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
        return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    // Step-up re-authentication gate (AUDIT-20260628-008): scheduling deletion is a sensitive
    // op a hijacked session could trigger unnoticed, so require a fresh sudo-mode grant on TOP
    // of the typed confirmation \u2014 consistent with deleteAccountAction (AUDIT-20260628-007).
    const gate = await requireStepUp(STEP_UP_PURPOSES.ACCOUNT_DELETION, userId);
    if (!gate.ok) {
        return stepUpRequiredResponse(
            STEP_UP_PURPOSES.ACCOUNT_DELETION,
            await localizeActionMessage('user.stepUpRequired'),
        );
    }

    if (!isDeleteConfirmation(confirmation)) {
        return { success: false, error: await localizeActionMessage('user.invalidConfirmation') };
    }

    try {
        const scheduledAt = new Date();
        scheduledAt.setDate(scheduledAt.getDate() + DELETION_GRACE_DAYS);

        await prisma.user.update({
            where: { id: userId },
            data: { scheduledDeletionAt: scheduledAt, scheduledDeletionReason: AccountDeletionReason.USER_REQUESTED },
        });

        logger.info({ msg: 'Account deletion scheduled', userId, scheduledAt });
        return {
            success: true,
            data: { scheduledAt: scheduledAt.toISOString() },
            message: await localizeActionMessage('user.deletionScheduled', { days: DELETION_GRACE_DAYS }),
        };
    } catch (error) {
        logActionError('scheduleAccountDeletionAction', error);
        return { success: false, error: await localizeActionMessage('user.deletionScheduleFailed') };
    }
}

export async function cancelScheduledDeletionAction(
    userId: string
): Promise<ApiResponse<null>> {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
        return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    try {
        await prisma.user.update({
            where: { id: userId },
            data: { scheduledDeletionAt: null, scheduledDeletionReason: null },
        });

        logger.info({ msg: 'Account deletion cancelled', userId });
        return { success: true, data: null, message: await localizeActionMessage('user.deletionCancelled') };
    } catch (error) {
        logActionError('cancelScheduledDeletionAction', error);
        return { success: false, error: await localizeActionMessage('user.cancelFailed') };
    }
}

// ---------------------------------------------------------------------------
// GDPR Art. 18 — Right to restrict processing
// ---------------------------------------------------------------------------

export async function toggleProcessingRestrictedAction(
    userId: string,
    restricted: boolean
): Promise<ApiResponse<null>> {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
        return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    try {
        await prisma.user.update({
            where: { id: userId },
            data: { processingRestricted: restricted },
        });

        // Eligibility gate input: bust + bump the generation. Never throws.
        await bustRecommendationCacheForUser(userId);

        logger.info({ msg: 'Processing restriction toggled', userId, restricted });
        return {
            success: true,
            data: null,
            message: restricted
                ? await localizeActionMessage('user.processingRestricted')
                : await localizeActionMessage('user.processingRestrictionLifted'),
        };
    } catch (error) {
        logActionError('toggleProcessingRestrictedAction', error);
        return { success: false, error: await localizeActionMessage('common.settingSaveFailed') };
    }
}

// ---------------------------------------------------------------------------
// GDPR Art. 22 — Right to object to automated decision-making
// ---------------------------------------------------------------------------

export async function withdrawSpecialCategoryConsentAction(
    userId: string
): Promise<ApiResponse<null>> {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
        return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    try {
        await prisma.user.update({
            where: { id: userId },
            data: {
                allowSensitiveMatching: false,
                specialCategoryConsentWithdrawnAt: new Date(),
                declineAlgorithmicMatching: true,
            },
        });

        // Consent withdrawal changes the recommendation key AND the candidate
        // population: bust the writer's own entries and bump the generation so
        // every seeker set containing this user invalidates. Never throws.
        await bustRecommendationCacheForUser(userId);

        logger.info({ msg: 'Special-category matching consent withdrawn', userId });
        return { success: true, data: null, message: await localizeActionMessage('user.sensitiveMatchingDisabled') };
    } catch (error) {
        logActionError('withdrawSpecialCategoryConsentAction', error);
        return { success: false, error: await localizeActionMessage('common.settingSaveFailed') };
    }
}

export async function toggleAlgorithmicMatchingAction(
    userId: string,
    decline: boolean
): Promise<ApiResponse<null>> {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || currentUser.data?.user.id !== userId) {
        return { success: false, error: await localizeActionMessage('common.unauthorized') };
    }

    try {
        await prisma.user.update({
            where: { id: userId },
            data: { declineAlgorithmicMatching: decline },
        });

        // Opt-out toggle is recommendation key material and candidate-population
        // state: bust + bump the generation. Never throws.
        await bustRecommendationCacheForUser(userId);

        logger.info({ msg: 'Algorithmic matching preference updated', userId, decline });
        return {
            success: true,
            data: null,
            message: decline
                ? await localizeActionMessage('user.algorithmicMatchingDisabled')
                : await localizeActionMessage('user.algorithmicMatchingEnabled'),
        };
    } catch (error) {
        logActionError('toggleAlgorithmicMatchingAction', error);
        return { success: false, error: await localizeActionMessage('common.settingSaveFailed') };
    }
}
