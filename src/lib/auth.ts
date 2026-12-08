// Authentication utility functions
// JWT token generation and verification

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import prisma, { type Prisma } from '@/lib/prisma';
import { lockUserRow, nextTokenInvalidationCutoff } from '@/lib/user-row-lock';
import { DAY_MS } from '@/lib/constants';
import { rateLimitAsync } from '@/lib/rate-limit';
import { getAccessTokenExpiry } from '@/lib/auth-token-policy';
import { isPendingRegistrationAccount } from '@/lib/registration-completion';

let _jwtSecret: string | null = null;
let _jwtRefreshSecret: string | null = null;

function getJwtSecret(): string {
  if (!_jwtSecret) {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set');
    _jwtSecret = process.env.JWT_SECRET;
  }
  return _jwtSecret;
}

function getJwtRefreshSecret(): string {
  if (!_jwtRefreshSecret) {
    if (!process.env.JWT_REFRESH_SECRET) throw new Error('JWT_REFRESH_SECRET must be set');
    _jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
  }
  return _jwtRefreshSecret;
}

const REFRESH_TOKEN_EXPIRY = '7d';

export function _getJwtSecrets() {
  return { jwtSecret: getJwtSecret(), jwtRefreshSecret: getJwtRefreshSecret() };
}

export function _resetJwtSecrets() {
  _jwtSecret = null;
  _jwtRefreshSecret = null;
}

export interface TokenPayload {
    userId: string;
    email: string;
    profileType?: string;
    isAdmin?: boolean;
    isRegistrationPending?: boolean;
    // Standard JWT issued-at claim (seconds). Present on every minted token;
    // typed here (not just on RefreshTokenPayload) because revocation checks
    // (isPayloadStale / isAccessTokenRevoked) and getCurrentUserData compare
    // it against tokenInvalidatedAt for access tokens too (Wave4b-A).
    iat?: number;
}

export interface RefreshTokenPayload extends TokenPayload {
    refreshTokenFamilyId?: string;
    jti?: string;
    iat?: number;
    exp?: number;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

/**
 * MFA-challenge token (AUDIT-20260613-041 #9).
 *
 * SECURITY BOUNDARY: when a user with 2FA enabled authenticates the first factor
 * (password / magic link), we DO NOT issue an access token. We issue this distinct,
 * short-lived token instead — it carries only `userId`, no role/profile claims, and
 * a `typ: 'mfa_challenge'` discriminator. It is signed with the same key for
 * convenience but `verifyAccessToken` HARD-REJECTS any token carrying this `typ`, so
 * a challenge token is never a valid session anywhere except the verify-2fa step. A
 * stolen password therefore yields nothing but the ability to be prompted for a code.
 */
export const MFA_CHALLENGE_TYP = 'mfa_challenge';
const MFA_CHALLENGE_EXPIRY = '10m';

export interface MfaChallengePayload {
    userId: string;
    typ: typeof MFA_CHALLENGE_TYP;
    iat?: number;
    exp?: number;
}

export function generateMfaChallengeToken(userId: string): string {
    return jwt.sign({ userId, typ: MFA_CHALLENGE_TYP }, getJwtSecret(), {
        algorithm: 'HS256',
        expiresIn: MFA_CHALLENGE_EXPIRY,
    });
}

export function verifyMfaChallengeToken(token: string): { userId: string } | null {
    try {
        const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as MfaChallengePayload;
        if (decoded?.typ !== MFA_CHALLENGE_TYP || typeof decoded.userId !== 'string' || !decoded.userId) {
            return null;
        }
        return { userId: decoded.userId };
    } catch {
        return null;
    }
}

/**
 * Step-up ("sudo mode") grant token — the keystone for destructive/sensitive actions
 * (account deletion, analytics reset, demo-DB wipe).
 *
 * SECURITY BOUNDARY: this is NOT a session. Like the MFA-challenge token it carries no
 * role/profile claims, only `userId` + a `purpose` it was minted for, under a
 * `typ: 'step_up'` discriminator. `verifyAccessToken` HARD-REJECTS it, so planting it in
 * the accessToken cookie grants nothing. It is purpose-scoped (a grant earned for
 * `analytics-reset` cannot authorize `wipe-db`), user-bound, and short-lived (5 min), so
 * a stolen grant has a tiny window and a single capability.
 *
 * R2c tail (r2-lib-hygiene S12): the grant is deliberately NON-CONSUMING
 * (documented sudo-mode design, not a defect) — it stays valid for its 5-minute
 * window so a multi-step sensitive flow (confirm → execute) does not force a
 * re-auth mid-flow. Single-use would cost a server-side spent-grant store
 * (write per mint, check-and-set per verify, clock-skew replay handling);
 * recorded here explicitly per the tail instead of filed as a defect.
 */
export const STEP_UP_TYP = 'step_up';
const STEP_UP_GRANT_EXPIRY = '5m';

export interface StepUpGrantPayload {
    userId: string;
    purpose: string;
    typ: typeof STEP_UP_TYP;
    iat?: number;
    exp?: number;
}

export function generateStepUpGrantToken(userId: string, purpose: string): string {
    return jwt.sign({ userId, purpose, typ: STEP_UP_TYP }, getJwtSecret(), {
        algorithm: 'HS256',
        expiresIn: STEP_UP_GRANT_EXPIRY,
    });
}

/**
 * Verify a step-up grant for a specific purpose. Returns the bound `userId` only when the
 * token is valid, carries the step-up discriminator, AND was minted for `expectedPurpose`.
 * The caller still binds the result to the authenticated user (see `requireStepUp`).
 */
export function verifyStepUpGrantToken(
    token: string,
    expectedPurpose: string,
): { userId: string } | null {
    try {
        const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as StepUpGrantPayload;
        if (decoded?.typ !== STEP_UP_TYP) return null;
        if (decoded.purpose !== expectedPurpose) return null;
        if (typeof decoded.userId !== 'string' || !decoded.userId) return null;
        return { userId: decoded.userId };
    } catch {
        return null;
    }
}

const SALT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
}

/**
 * Generate access and refresh tokens
 */
export function generateTokens(payload: TokenPayload, refreshTokenFamilyId: string = crypto.randomUUID()): AuthTokens {
    const accessToken = jwt.sign(payload, getJwtSecret(), {
        algorithm: 'HS256',
        expiresIn: getAccessTokenExpiry(),
    });

    const refreshToken = jwt.sign(
        { ...payload, refreshTokenFamilyId },
        getJwtRefreshSecret(),
        {
        algorithm: 'HS256',
        expiresIn: REFRESH_TOKEN_EXPIRY,
        jwtid: crypto.randomUUID(),
    });

    return { accessToken, refreshToken };
}

/**
 * Verify an access token
 */
const deniedAccessTokenHashes = new Map<string, number>();

// Bound for the best-effort in-memory access-token denylist (Wave4b-A,
// minor-7): entries self-expire with their token, but a high-logout process
// could otherwise grow the Map without bound between lazy sweeps. Durable
// revocation comes from tokenInvalidatedAt (isAccessTokenRevoked); this Map
// stays an optimization only, so oldest-first eviction past the cap is safe.
const MAX_DENIED_ACCESS_TOKENS = 10_000;

function sweepExpiredDeniedTokens(now: number): void {
    for (const [hash, expiresAtMs] of deniedAccessTokenHashes) {
        if (expiresAtMs <= now) {
            deniedAccessTokenHashes.delete(hash);
        }
    }
}

function denyAccessToken(token: string): void {
    const decoded = jwt.decode(token) as (TokenPayload & { exp?: number }) | null;
    const expiresAtMs = typeof decoded?.exp === 'number' ? decoded.exp * 1000 : Date.now() + 15 * 60 * 1000;
    deniedAccessTokenHashes.set(hashRefreshToken(token), expiresAtMs);
    if (deniedAccessTokenHashes.size > MAX_DENIED_ACCESS_TOKENS) {
        sweepExpiredDeniedTokens(Date.now());
        // Still over budget (all entries live): evict oldest first — Map
        // iterates in insertion order, and every entry self-expires by `exp`.
        while (deniedAccessTokenHashes.size > MAX_DENIED_ACCESS_TOKENS) {
            const oldest = deniedAccessTokenHashes.keys().next();
            if (oldest.done) break;
            deniedAccessTokenHashes.delete(oldest.value);
        }
    }
}

function isAccessTokenDenied(token: string): boolean {
    const tokenHash = hashRefreshToken(token);
    const expiresAtMs = deniedAccessTokenHashes.get(tokenHash);
    if (!expiresAtMs) {
        return false;
    }

    if (expiresAtMs <= Date.now()) {
        deniedAccessTokenHashes.delete(tokenHash);
        return false;
    }

    return true;
}

export function verifyAccessToken(token: string): TokenPayload | null {
    try {
        if (isAccessTokenDenied(token)) {
            return null;
        }

        const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as TokenPayload & { typ?: string };
        // Defense in depth: neither an MFA-challenge token nor a step-up grant may ever
        // be accepted as an access token, even if an attacker plants it in the
        // accessToken cookie. Both carry only `userId` and a `typ` discriminator.
        const typ = (decoded as { typ?: string }).typ;
        if (decoded && (typ === MFA_CHALLENGE_TYP || typ === STEP_UP_TYP)) {
            return null;
        }
        return decoded;
    } catch {
        return null;
    }
}

/**
 * True when `tokenInvalidatedAt` postdates the token's `iat` claim — i.e. the
 * token was minted before a logout / password change / suspension revocation
 * (Wave4b-A, Problem 2). Pure predicate shared by the refresh path,
 * `getCurrentUserData`, and the direct-token endpoints. Missing `iat` fails
 * open exactly where the pre-existing refresh path already fails open
 * (tokens without `iat` predate the claim); a present stamp + present `iat`
 * always decides.
 */
export function isPayloadStale(tokenInvalidatedAt: Date | null | undefined, iat: unknown): boolean {
    return (
        !!tokenInvalidatedAt && typeof iat === 'number' && tokenInvalidatedAt.getTime() > iat * 1000
    );
}

/**
 * Fail-closed freshness check for endpoints that authorize directly on
 * `verifyAccessToken` instead of `getCurrentUserData` (unread-count,
 * entity-image, track-visit) and for the dashboard/graph pages. Returns true
 * (revoked) when the user is missing/suspended/deleted or the token predates
 * `tokenInvalidatedAt`.
 */
export async function isAccessTokenRevoked(
    payload: Pick<TokenPayload, 'userId'> & { iat?: unknown },
): Promise<boolean> {
    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { isSuspended: true, deletedAt: true, tokenInvalidatedAt: true },
    });
    if (!user || user.isSuspended || user.deletedAt) return true;
    return isPayloadStale(user.tokenInvalidatedAt, payload.iat);
}

/**
 * Verify a refresh token
 */
export function verifyRefreshToken(token: string): RefreshTokenPayload | null {
    try {
        const decoded = jwt.verify(token, getJwtRefreshSecret(), { algorithms: ['HS256'] }) as RefreshTokenPayload;
        return decoded;
    } catch {
        return null;
    }
}

export function hashRefreshToken(refreshToken: string): string {
    return crypto.createHash('sha256').update(refreshToken).digest('hex');
}

function getRefreshTokenExpiry(payload: RefreshTokenPayload): Date {
    if (typeof payload.exp === 'number') {
        return new Date(payload.exp * 1000);
    }

    return new Date(Date.now() + 7 * DAY_MS);
}

/**
 * Mint the rotated token pair from the live DB row, never from the stale
 * refresh-payload claim: a demoted admin's pre-demotion refresh token must
 * rotate into a NON-admin claim set. Strict `=== true` coercion keeps legacy
 * rows without the column falsy-safe. Throws when the minted pair fails to
 * verify (caller treats it as a rejected rotation).
 */
function mintRotatedTokenPair(
    payload: RefreshTokenPayload,
    user: { email: string | null; isAdmin: boolean },
    familyId: string,
): { tokens: AuthTokens; tokenHash: string; payload: RefreshTokenPayload } {
    const minted = generateTokens({
        userId: payload.userId,
        email: user.email ?? payload.email,
        profileType: payload.profileType,
        isAdmin: user.isAdmin === true,
        isRegistrationPending: false,
    }, familyId);
    const tokenHash = hashRefreshToken(minted.refreshToken);
    const nextPayload = verifyRefreshToken(minted.refreshToken);
    if (!nextPayload) {
        throw new Error('Minted refresh token failed verification');
    }
    return { tokens: minted, tokenHash, payload: nextPayload };
}

/**
 * Consume the presented session row (or record it when the session was never
 * persisted) and insert the rotated successor. Returns false — after revoking
 * the family — on replay/consumed/revoked/expired rows or lost consume races.
 * Extracted from refreshAccessToken to keep both functions under budget.
 */
async function rotateRefreshSessionRecords(
    tx: Prisma.TransactionClient,
    args: {
        userId: string;
        tokenHash: string;
        familyId: string;
        expiresAt: Date;
        now: Date;
        nextTokenHash: string;
        nextExpiresAt: Date;
    },
): Promise<boolean> {
    const existing = await tx.refreshTokenSession.findUnique({
        where: { tokenHash: args.tokenHash },
        select: {
            id: true,
            familyId: true,
            consumedAt: true,
            revokedAt: true,
            expiresAt: true,
        },
    });

    if (existing?.consumedAt || existing?.revokedAt || (existing && existing.expiresAt <= args.now)) {
        await tx.refreshTokenSession.updateMany({
            where: { familyId: existing.familyId },
            data: { revokedAt: args.now },
        });
        return false;
    }

    if (existing) {
        const consumed = await tx.refreshTokenSession.updateMany({
            where: { tokenHash: args.tokenHash, consumedAt: null, revokedAt: null },
            data: { consumedAt: args.now, replacedByHash: args.nextTokenHash },
        });

        if (consumed.count !== 1) {
            await tx.refreshTokenSession.updateMany({
                where: { familyId: existing.familyId },
                data: { revokedAt: args.now },
            });
            return false;
        }
    } else {
        await tx.refreshTokenSession.create({
            data: {
                userId: args.userId,
                tokenHash: args.tokenHash,
                familyId: args.familyId,
                expiresAt: args.expiresAt,
                consumedAt: args.now,
                replacedByHash: args.nextTokenHash,
            },
        });
    }

    await tx.refreshTokenSession.create({
        data: {
            userId: args.userId,
            tokenHash: args.nextTokenHash,
            familyId: args.familyId,
            expiresAt: args.nextExpiresAt,
        },
    });

    return true;
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(refreshToken: string): Promise<AuthTokens | null> {
    const payload = verifyRefreshToken(refreshToken);
    if (!payload) {
        return null;
    }

    const rl = await rateLimitAsync(`refresh_${payload.userId}`, 5, 60000);
    if (!rl.success) {
        return null;
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const familyId = payload.refreshTokenFamilyId ?? tokenHash;
    const now = new Date();
    const expiresAt = getRefreshTokenExpiry(payload);

    // Minted inside the rotation transaction from DB claims (see below); the
    // stale refresh-payload claim must never source privilege claims.
    let nextTokens: AuthTokens | null = null;

    try {
        const rotated = await prisma.$transaction(async (tx) => {
            await lockUserRow(tx, payload.userId, 'share');
            const user = await tx.user.findUnique({
                where: { id: payload.userId },
                select: {
                    tokenInvalidatedAt: true,
                    isRegistrationPending: true,
                    isSuspended: true,
                    deletedAt: true,
                    name: true,
                    passwordHash: true,
                    email: true,
                    isAdmin: true,
                    isModerator: true,
                },
            });

            if (!user) {
                throw new Error('Refresh token user not found');
            }

            // Pending-registration OR suspended OR erased/soft-deleted accounts must not
            // mint fresh access tokens; revoke the family (AUDIT-20260627-002 — suspension
            // guard; AUDIT-20260628-006 — deletedAt guard: erasure deletes session rows so
            // an orphan refresh token would otherwise hit the else-branch and mint anew).
            if (isPendingRegistrationAccount(user) || user.isSuspended || user.deletedAt) {
                await tx.refreshTokenSession.updateMany({
                    where: { familyId },
                    data: { revokedAt: now },
                });
                return false;
            }

            if (user.tokenInvalidatedAt && typeof payload.iat === 'number' && user.tokenInvalidatedAt.getTime() > payload.iat * 1000) {
                await tx.refreshTokenSession.updateMany({
                    where: { familyId },
                    data: { revokedAt: now },
                });
                return false;
            }

            // Privilege claims are minted from the live DB row (see
            // mintRotatedTokenPair), never from the stale refresh payload.
            const minted = mintRotatedTokenPair(payload, user, familyId);
            nextTokens = minted.tokens;

            return rotateRefreshSessionRecords(tx, {
                userId: payload.userId,
                tokenHash,
                familyId,
                expiresAt,
                now,
                nextTokenHash: minted.tokenHash,
                nextExpiresAt: getRefreshTokenExpiry(minted.payload),
            });
        });

        if (!rotated || !nextTokens) {
            return null;
        }

    } catch (error) {
        console.warn('[auth] Refresh token rotation rejected:', error);
        return null;
    }

    return nextTokens;
}
export async function revokeAuthTokens(refreshToken?: string, accessToken?: string): Promise<void> {
    if (accessToken) {
        denyAccessToken(accessToken);
    }

    if (!refreshToken) {
        return;
    }

    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashRefreshToken(refreshToken);
    await prisma.$transaction(async (tx) => {
        // User row first (same order as refresh and enrollment, so no deadlock),
        // and read the clock after the lock so the cut-off never moves back.
        if (payload?.userId) {
            await lockUserRow(tx, payload.userId, 'exclusive');
        }
        const now = new Date();

        if (payload?.userId) {
            const user = await tx.user.findUnique({
                where: { id: payload.userId },
                select: { tokenInvalidatedAt: true },
            });
            await tx.user.updateMany({
                where: { id: payload.userId },
                data: { tokenInvalidatedAt: nextTokenInvalidationCutoff(Date.now(), user?.tokenInvalidatedAt ?? null) },
            });
        }

        if (payload?.refreshTokenFamilyId) {
            await tx.refreshTokenSession.updateMany({
                where: { familyId: payload.refreshTokenFamilyId, revokedAt: null },
                data: { revokedAt: now },
            });
        } else {
            await tx.refreshTokenSession.updateMany({
                where: { tokenHash, revokedAt: null },
                data: { revokedAt: now },
            });
        }
    });
}
