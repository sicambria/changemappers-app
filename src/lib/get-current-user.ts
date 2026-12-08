/**
 * Server-side utility: get the currently authenticated user from cookies.
 *
 * This file intentionally has NO 'use server' directive so it can be called
 * as a plain function from both Server Actions and Server Components without
 * crossing a 'use server' module boundary (which can silently drop the
 * request-cookie context in Next.js 15/16 Turbopack builds).
 */

import { cache } from 'react';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { verifyAccessToken, refreshAccessToken, isPayloadStale } from '@/lib/auth';
import { setAuthCookies } from '@/lib/set-auth-cookies';
import { effectivePrivileges } from '@/lib/privileged-2fa';

export type CurrentUserCause = { id: string; title: string };

export interface CurrentUserData {
    id: string;
    email: string;
    name: string;
    displayName?: string;
    bio?: string;
    canHelpWith?: string | null;
    lookingForHelp?: string | null;
    website?: string;
    calendlyUrl?: string | null;
    didPublicKey?: string;
    socialLinks?: Record<string, string>;
    federationSettings?: unknown;
    federationConsentAt?: string;
    city?: string;
    country?: string;
    motto?: string;
    timezone?: string;
    latitude?: number;
    longitude?: number;
    organizationName?: string;
    organizationDescription?: string;
    isRemoteCapable: boolean;
    enjoyDoing?: string;
    currentIntention?: string;
    collaborationPreference: string[];
    constraints?: string;
    availabilityDetails?: unknown;
    mainCommunity?: string;
    rdgAreas: string[];
    archetypes: string[];
    changemakeLevel?: string;
    profileType?: string;
    isAdmin?: boolean;
    isModerator?: boolean;
    profileVisibility?: string;
    locationVisibility?: string;
    locationPrecision?: string;
    showOnMap?: boolean;
    showEmail?: boolean;
    pronouns?: string;
    primaryLanguage?: string;
    spokenLanguages?: string[];
    seekingConnections?: boolean;
    seekingCoFounders?: boolean;
    seekingSupport?: boolean;
    seekingLocalEcoCommunity?: boolean;
    seekingIntentionalCommunity?: boolean;
    highStakesProjectHelp?: boolean;
    strictNoRomance?: boolean;
    profilePhoto?: string;
    coverImage?: string;
    isEmailVerified: boolean;
    verificationLevel: string;
    uiLanguage?: string;
    skills?: unknown[];
    values?: unknown[];
    interests?: unknown[];
    mainCauses?: CurrentUserCause[];
    interestedCauses?: CurrentUserCause[];
    connectionCount?: number;
    cmapLevel?: number | null;
    featureVisibilityPreferences?: Record<string, boolean> | null;
    emailNotificationsEnabled?: boolean;
}

export type CurrentUserResult =
  | {
      success: true;
      data: { user: CurrentUserData };
      error?: never;
      message?: string;
    }
  | {
      success: false;
      data?: never;
      error: string;
      message?: string;
    };

const baseUserSelect = {
    id: true,
    email: true,
    name: true,
    displayName: true,
    bio: true,
    canHelpWith: true,
    lookingForHelp: true,
    website: true,
    didPublicKey: true,
    socialLinks: true,
    calendlyUrl: true,
    city: true,
    country: true,
    motto: true,
    timezone: true,
    latitude: true,
    longitude: true,
    organizationName: true,
    organizationDescription: true,
    isRemoteCapable: true,
    enjoyDoing: true,
    currentIntention: true,
    collaborationPreference: true,
    constraints: true,
    availabilityDetails: true,
    mainCommunity: true,
    rdgAreas: true,
    archetypes: true,
    changemakeLevel: true,
    profileType: true,
    isAdmin: true,
    isModerator: true,
    isTotpEnabled: true,
    isSuspended: true,
    deletedAt: true,
    tokenInvalidatedAt: true,
    profileVisibility: true,
    locationVisibility: true,
    locationPrecision: true,
    showOnMap: true,
    showEmail: true,
    pronouns: true,
    primaryLanguage: true,
    spokenLanguages: true,
    seekingConnections: true,
    seekingCoFounders: true,
    seekingSupport: true,
    seekingLocalEcoCommunity: true,
    seekingIntentionalCommunity: true,
    highStakesProjectHelp: true,
    strictNoRomance: true,
    profilePhoto: true,
    coverImage: true,
    isEmailVerified: true,
    verificationLevel: true,
    skills: true,
    values: true,
    interests: true,
    mainCauses: { select: { id: true, title: true } },
    interestedCauses: { select: { id: true, title: true } },
    uiLanguage: true,
    featureVisibilityPreferences: true,
    emailNotificationsEnabled: true,
    functionalProfile: { select: { cmapLevel: true } },
    // Only live, accepted connections count (pending / rejected / soft-deleted rows are not "connections").
    _count: {
        select: {
            sentConnections: { where: { status: 'ACCEPTED', deletedAt: null } },
            receivedConnections: { where: { status: 'ACCEPTED', deletedAt: null } },
        }
    },
} as const;

let supportsFederationColumns: boolean | null = null;

function isMissingFederationSettingsColumn(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
        return false;
    }

    const candidate = error as { code?: string; message?: string };
    return candidate.code === 'P2022'
        && typeof candidate.message === 'string'
        && candidate.message.includes('User.federationSettings');
}

function canPersistRotatedAuthCookies(cookieStore: Awaited<ReturnType<typeof cookies>>): boolean {
    try {
        cookieStore.set('__auth_cookie_write_probe', '1', {
            httpOnly: true,
            sameSite: 'strict',
            maxAge: 0,
            path: '/',
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Clears a rejected session's auth cookies, but only where Next allows cookie
 * writes (Server Action / Route Handler). During Server Component render the
 * store is sealed and `delete` throws, which previously surfaced as a generic
 * "Unexpected error" instead of the specific rejection. The request is
 * unauthenticated either way; a stale cookie in a render-only request is
 * cleared by the next action or route call (and by logout).
 */
function clearSessionCookies(cookieStore: Awaited<ReturnType<typeof cookies>>): void {
    if (!canPersistRotatedAuthCookies(cookieStore)) return;
    cookieStore.delete('accessToken');
    cookieStore.delete('refreshToken');
}

/**
 * Resolves a verified access token payload from the cookie store, performing
 * refresh-rotation when the access token is expired but a refresh token exists
 * and cookies are writable. Returns null if no valid payload can be obtained.
 */
async function resolveAccessPayload(
    cookieStore: Awaited<ReturnType<typeof cookies>>,
    token: string | undefined,
    refreshTokenCookie: string | undefined,
): Promise<ReturnType<typeof verifyAccessToken>> {
    let payload = token ? verifyAccessToken(token) : null;

    if (!payload && refreshTokenCookie) {
        if (canPersistRotatedAuthCookies(cookieStore)) {
            const newTokens = await refreshAccessToken(refreshTokenCookie);
            if (newTokens) {
                await setAuthCookies(newTokens.accessToken, newTokens.refreshToken);
                payload = verifyAccessToken(newTokens.accessToken);
            }
        }
    }

    return payload;
}

/**
 * Fetches the user row by id with federation columns when the schema supports
 * them, falling back to base columns when the column-missing Prisma error
 * (P2022 / User.federationSettings) indicates the migration has not yet run.
 * The `supportsFederationColumns` module-level flag is updated on each call so
 * subsequent requests avoid the redundant try/catch.
 */
async function fetchUserWithFederationFallback(userId: string) {
    try {
        if (supportsFederationColumns === false) {
            return await prisma.user.findUnique({
                where: { id: userId },
                select: baseUserSelect,
            });
        } else {
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: {
                    ...baseUserSelect,
                    federationSettings: true,
                    federationConsentAt: true,
                }
            });
            supportsFederationColumns = true;
            return user;
        }
    } catch (error) {
        if (!isMissingFederationSettingsColumn(error)) {
            throw error;
        }

        supportsFederationColumns = false;
        return await prisma.user.findUnique({
            where: { id: userId },
            select: baseUserSelect,
        });
    }
}

/**
 * Wrapped in React `cache()` so the user lookup (cookie verification + Prisma
 * query) runs at most once per request even when called from the root layout,
 * `getLocale()`, pages, and server actions in the same render pass
 * (AUDIT-20260613-013). `cache()` is request-scoped on the server (never
 * shared across users/requests); outside a React server request scope it is a
 * passthrough, so unit tests and scripts keep per-call semantics.
 */
export const getCurrentUserData = cache(async (): Promise<CurrentUserResult> => {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get('accessToken')?.value;
        const refreshTokenCookie = cookieStore.get('refreshToken')?.value;

        if (!token && !refreshTokenCookie) {
            return { success: false, error: 'No token' };
        }

        const payload = await resolveAccessPayload(cookieStore, token, refreshTokenCookie);

        if (!payload) {
            return { success: false, error: 'Invalid token' };
        }

        const user = await fetchUserWithFederationFallback(payload.userId);

  if (!user) {
    // User not found in DB - session is stale (e.g., after DB reset)
    // Clear the invalid session cookies
    console.warn('[getCurrentUser] User not found in DB for id:', payload.userId, '- clearing stale session');
    const cookieStore = await cookies();
    clearSessionCookies(cookieStore);
    return { success: false, error: 'User not found' };
  }

  // A suspended user must be treated as unauthenticated at request time, not
  // only blocked at login (AUDIT-20260627-002): otherwise a pre-existing access
  // token keeps executing Server Actions for the token's TTL. Clear the session.
  if (user.isSuspended) {
    const cookieStore = await cookies();
    clearSessionCookies(cookieStore);
    return { success: false, error: 'User suspended' };
  }

  // An erased / soft-deleted user must likewise be treated as unauthenticated at request
  // time (AUDIT-20260628-006): erasure deletes session rows + stamps deletedAt, but a
  // still-valid access token would otherwise keep executing Server Actions for its TTL.
  if (user.deletedAt) {
    const cookieStore = await cookies();
    clearSessionCookies(cookieStore);
    return { success: false, error: 'User not found' };
  }

  // A token minted before tokenInvalidatedAt (logout / password change / suspension
  // revocation) must not keep executing Server Actions for its TTL (Wave4b-A): the
  // refresh family is already revoked, but the live access token verifies on its own.
  // Mirrors the refresh-path check (auth.ts isPayloadStale); clear the session.
  if (isPayloadStale(user.tokenInvalidatedAt, payload.iat)) {
    const cookieStore = await cookies();
    clearSessionCookies(cookieStore);
    return { success: false, error: 'Token revoked' };
  }

        return {
            success: true,
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    displayName: user.displayName || undefined,
                    bio: user.bio || undefined,
                    website: user.website || undefined,
                    didPublicKey: user.didPublicKey || undefined,
                    socialLinks: (user.socialLinks as Record<string, string> | null) ?? undefined,
                    federationSettings: 'federationSettings' in user ? user.federationSettings ?? undefined : undefined,
                    federationConsentAt: 'federationConsentAt' in user
                        && user.federationConsentAt instanceof Date
                        ? user.federationConsentAt.toISOString()
                        : undefined,
                    city: user.city || undefined,
                    country: user.country || undefined,
                    motto: user.motto || undefined,
                    timezone: user.timezone || undefined,
                    latitude: user.latitude ?? undefined,
                    longitude: user.longitude ?? undefined,
                    organizationName: user.organizationName || undefined,
                    organizationDescription: user.organizationDescription || undefined,
                    isRemoteCapable: user.isRemoteCapable,
                    enjoyDoing: user.enjoyDoing || undefined,
                    currentIntention: user.currentIntention || undefined,
                    collaborationPreference: (user.collaborationPreference) || [],
                    constraints: user.constraints || undefined,
                    availabilityDetails: user.availabilityDetails,
                    mainCommunity: user.mainCommunity || undefined,
                    rdgAreas: (user.rdgAreas) || [],
                    archetypes: (user.archetypes as string[]) || [],
                    changemakeLevel: user.changemakeLevel || undefined,
                    profileType: user.profileType || 'GUEST',
                    ...effectivePrivileges(user),
                    profileVisibility: user.profileVisibility,
                    locationVisibility: user.locationVisibility,
                    locationPrecision: user.locationPrecision,
                    showOnMap: user.showOnMap,
                    pronouns: user.pronouns || undefined,
                    primaryLanguage: user.primaryLanguage || undefined,
                    spokenLanguages: user.spokenLanguages || [],
                    seekingConnections: user.seekingConnections,
                    seekingCoFounders: user.seekingCoFounders,
                    seekingSupport: user.seekingSupport,
                    seekingLocalEcoCommunity: user.seekingLocalEcoCommunity,
                    seekingIntentionalCommunity: user.seekingIntentionalCommunity,
                    highStakesProjectHelp: user.highStakesProjectHelp,
                    strictNoRomance: user.strictNoRomance,
                    profilePhoto: user.profilePhoto || undefined,
                    coverImage: user.coverImage || undefined,
                    isEmailVerified: user.isEmailVerified,
                    verificationLevel: user.verificationLevel,
                    uiLanguage: user.uiLanguage || 'en',
                    skills: user.skills,
                    values: user.values,
                    interests: user.interests,
                    mainCauses: user.mainCauses.map((c: { id: string; title: string | null }) => ({ id: c.id, title: c.title || c.id })),
                    interestedCauses: user.interestedCauses.map((c: { id: string; title: string | null }) => ({ id: c.id, title: c.title || c.id })),
                    connectionCount: (user._count?.sentConnections ?? 0) + (user._count?.receivedConnections ?? 0),
                    cmapLevel: user.functionalProfile?.cmapLevel ?? null,
                    featureVisibilityPreferences: (user.featureVisibilityPreferences as Record<string, boolean> | null) ?? null,
                    emailNotificationsEnabled: user.emailNotificationsEnabled ?? true,
                }
            }
        };
    } catch (err) {
        if (err && typeof err === 'object' && 'digest' in err && err.digest === 'DYNAMIC_SERVER_USAGE') {
            throw err;
        }
        console.error('[getCurrentUser] Unexpected error:', err);
        return { success: false, error: 'Failed to get current user' };
    }
});

/**
 * Flattened helper for use in server actions.
 * Returns `{ success: true, data: CurrentUserData }` so actions can write
 * `auth.data.id` without the extra `.user` nesting.
 */
export async function getCurrentUser(): Promise<
  { success: true; data: CurrentUserData } | { success: false; data: null; error: string }
> {
    const result = await getCurrentUserData();
    if (!result.success) {
        return { success: false, data: null, error: result.error };
    }
    return { success: true, data: result.data.user };
}
