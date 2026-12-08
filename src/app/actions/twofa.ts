'use server';

/**
 * TOTP two-factor server actions (AUDIT-20260613-041 #9).
 *
 *  - verifyTwoFactorAction: second-factor step of login. Consumes the MFA-challenge
 *    cookie, verifies a TOTP code OR a one-time backup code, then issues the full
 *    session. Rate-limited and anti-enumeration (generic errors).
 *  - start/confirm/disable enrollment + regenerate backup codes: management surface
 *    for an already-authenticated user (profile → Security).
 *
 * Secrets are encrypted at rest (totp-crypto, fail-closed). Backup codes are stored
 * only as hashes and consumed atomically.
 */
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { cookies } from 'next/headers';
import type { ApiResponse } from '@/types/common';
import { getLocale } from '@/lib/get-locale';
import { authT } from '@/lib/auth-localization';
import { rateLimitAsync } from '@/lib/rate-limit';
import { createAuditLog } from '@/lib/audit';
import { markUserActivity } from '@/lib/user-activity';
import { getCurrentUser } from '@/lib/get-current-user';
import { logActionError } from '@/lib/action-logger';
import { verifyAccessToken, verifyMfaChallengeToken } from '@/lib/auth';
import { issueFullSession, type SessionUser } from '@/lib/issue-session';
import { needsTotpEnrollment } from '@/lib/privileged-2fa';
import {
  ENROLLMENT_ROLE_SELECT,
  ENROLLMENT_STATE_SELECT,
  checkEnrollmentPassword,
  enableTotpAndEndSessions,
} from '@/lib/privileged-enrollment';
import { MFA_CHALLENGE_COOKIE, clearMfaChallengeCookie } from '@/lib/set-auth-cookies';
import {
  generateTotpSecret,
  buildOtpAuthUri,
  verifyTotpCode,
  generateBackupCodes,
  hashBackupCode,
} from '@/lib/totp';
import {
  encryptTotpSecret,
  decryptTotpSecret,
  isTotpEncryptionConfigured,
} from '@/lib/totp-crypto';
import { verifySecondFactor, claimTotpReplayStep } from '@/lib/second-factor';
import QRCode from 'qrcode';

const codeSchema = z
  .string()
  .min(1)
  .max(64)
  .transform((v) => v.trim());

// `verifySecondFactor` lives in `@/lib/second-factor` so the login second-factor step
// and the step-up re-auth flow share one TOTP replay counter. See that module's header.

/**
 * Login second factor. Reads ONLY the MFA-challenge cookie (never an access token),
 * verifies the code, and on success issues the full session.
 */
export async function verifyTwoFactorAction(
  input: { code: string },
): Promise<ApiResponse<{ user: { id: string; email: string; name: string } }>> {
  const lang = await getLocale();
  try {
    const cookieStore = await cookies();
    const challenge = cookieStore.get(MFA_CHALLENGE_COOKIE)?.value;
    const claim = challenge ? verifyMfaChallengeToken(challenge) : null;
    if (!claim) {
      await clearMfaChallengeCookie();
      return { success: false, error: authT(lang, 'server.errors.twoFactorChallengeExpired') };
    }

    const parsed = codeSchema.safeParse(input.code);
    if (!parsed.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    // Rate-limit per user (security-sensitive): 5 attempts / 5 minutes.
    const rl = await rateLimitAsync(`totp_verify_${claim.userId}`, 5, 5 * 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const user = await prisma.user.findUnique({
      where: { id: claim.userId },
      select: {
        id: true,
        email: true,
        name: true,
        profileType: true,
        isAdmin: true,
        isTotpEnabled: true,
        totpSecretEncrypted: true,
        totpLastUsedStep: true,
        deletedAt: true,
        isSuspended: true,
      },
    });

    if (!user || !user.isTotpEnabled || user.deletedAt || user.isSuspended) {
      await clearMfaChallengeCookie();
      return { success: false, error: authT(lang, 'server.errors.twoFactorChallengeExpired') };
    }

    const verification = await verifySecondFactor(user, parsed.data);
    if (!verification.ok) {
      await createAuditLog({
        userId: user.id,
        userEmail: user.email,
        action: 'TWO_FACTOR_FAILED',
        entityType: 'User',
        entityId: user.id,
      });
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    // Claim the consumed step with a single conditional write: fail closed on a lost
    // race (an equal-or-higher step won concurrently, so this code is a replay).
    // `claimTotpReplayStep` also keeps this action under the complexity budget.
    const stepClaimed = await claimTotpReplayStep(user.id, verification);
    if (!stepClaimed) {
      await createAuditLog({
        userId: user.id,
        userEmail: user.email,
        action: 'TWO_FACTOR_FAILED',
        entityType: 'User',
        entityId: user.id,
      });
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    await clearMfaChallengeCookie();
    await issueFullSession({
      id: user.id,
      email: user.email,
      profileType: user.profileType,
      isAdmin: user.isAdmin,
    });
    await markUserActivity(user.id, { login: true });

    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'TWO_FACTOR_VERIFIED',
      entityType: 'User',
      entityId: user.id,
      metadata: { viaBackup: verification.viaBackup },
    });
    if (verification.viaBackup) {
      await createAuditLog({
        userId: user.id,
        userEmail: user.email,
        action: 'TWO_FACTOR_BACKUP_CODE_USED',
        entityType: 'User',
        entityId: user.id,
      });
    }
    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
    });

    return {
      success: true,
      data: { user: { id: user.id, email: user.email, name: user.name } },
      message: authT(lang, 'server.errors.loginSuccess'),
    };
  } catch (error) {
    logActionError('verifyTwoFactorAction', error);
    return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
  }
}

type PendingEnrollment =
  | { ok: false; errorKey: string }
  | {
      ok: true;
      secret: string;
      sealedSecret: string;
      user: SessionUser;
      authorization: { isAdmin: boolean; isModerator: boolean; passwordHash: string | null };
    };

/** Loads the pending secret and applies the privileged password check. */
async function loadPendingEnrollment(userId: string, password: unknown): Promise<PendingEnrollment> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { ...ENROLLMENT_ROLE_SELECT, id: true, email: true, profileType: true, totpSecretEncrypted: true },
  });
  if (!user?.totpSecretEncrypted) return { ok: false, errorKey: 'server.errors.twoFactorNotStarted' };
  if (user.isTotpEnabled) return { ok: false, errorKey: 'server.errors.twoFactorAlreadyEnabled' };
  const refusal = await checkEnrollmentPassword(userId, user, password);
  if (refusal) return { ok: false, errorKey: refusal };
  try {
    const sealedSecret = user.totpSecretEncrypted;
    return {
      ok: true,
      secret: decryptTotpSecret(sealedSecret),
      sealedSecret,
      user,
      authorization: { isAdmin: user.isAdmin, isModerator: user.isModerator, passwordHash: user.passwordHash },
    };
  } catch {
    return { ok: false, errorKey: 'server.errors.twoFactorUnavailable' };
  }
}

/**
 * Keeps the confirming browser signed in. A failure must not lose the backup
 * codes: the owner can sign in again with the authenticator.
 */
async function reissueSessionAfterEnrollment(user: SessionUser, issuedAt: number): Promise<boolean> {
  try {
    await issueFullSession(user, issuedAt);
    return true;
  } catch (error) {
    logActionError('confirmTotpEnrollmentAction:reissue', error);
    return false;
  }
}

/** Current 2FA state for the authenticated user (drives the Security tab UI). */
export async function getTwoFactorStatusAction(): Promise<
  ApiResponse<{ isTotpEnabled: boolean; available: boolean; requiresPassword: boolean }>
> {
  const lang = await getLocale();
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.unauthorized') };
  }
  const user = await prisma.user.findUnique({
    where: { id: auth.data.id },
    select: ENROLLMENT_STATE_SELECT,
  });
  return {
    success: true,
    data: {
      isTotpEnabled: user?.isTotpEnabled ?? false,
      available: isTotpEncryptionConfigured(),
      requiresPassword: needsTotpEnrollment(user),
    },
  };
}

/**
 * Begin enrollment: generate + persist an (encrypted) secret without enabling 2FA,
 * and return the otpauth URI, a QR data-URL, and the manual-entry secret (shown once).
 */
export async function startTotpEnrollmentAction(
  input: { password?: string } = {},
): Promise<
  ApiResponse<{ secret: string; otpauthUri: string; qrDataUrl: string }>
> {
  const lang = await getLocale();
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.unauthorized') };
  }

  if (!isTotpEncryptionConfigured()) {
    return { success: false, error: authT(lang, 'server.errors.twoFactorUnavailable') };
  }

  try {
    const rl = await rateLimitAsync(`totp_enroll_${auth.data.id}`, 5, 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const existing = await prisma.user.findUnique({
      where: { id: auth.data.id },
      select: { ...ENROLLMENT_ROLE_SELECT, email: true, totpSecretEncrypted: true },
    });
    if (!existing) {
      return { success: false, error: authT(lang, 'server.errors.unauthorized') };
    }
    if (existing.isTotpEnabled) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorAlreadyEnabled') };
    }
    const refusal = await checkEnrollmentPassword(auth.data.id, existing, input.password);
    if (refusal) {
      return { success: false, error: authT(lang, refusal) };
    }

    const secret = generateTotpSecret();
    const stored = await prisma.user.updateMany({
      where: { id: auth.data.id, isTotpEnabled: false, totpSecretEncrypted: existing.totpSecretEncrypted },
      data: { totpSecretEncrypted: encryptTotpSecret(secret) },
    });
    if (stored.count !== 1) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorEnrollmentChanged') };
    }

    const otpauthUri = buildOtpAuthUri(existing.email, secret);
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 240 });

    return { success: true, data: { secret, otpauthUri, qrDataUrl } };
  } catch (error) {
    logActionError('startTotpEnrollmentAction', error);
    return { success: false, error: authT(lang, 'server.errors.twoFactorUnavailable') };
  }
}

/** Issue time (seconds) of the caller's access token, or null when it is missing or belongs to another user. */
async function readSessionIssuedAt(userId: string): Promise<number | null> {
  const accessToken = (await cookies()).get('accessToken')?.value;
  const authorization = accessToken ? verifyAccessToken(accessToken) : null;
  if (authorization?.userId !== userId || typeof authorization.iat !== 'number') return null;
  return authorization.iat;
}

/**
 * Confirm enrollment: verify a live code against the pending secret, enable 2FA, and
 * return freshly-generated backup codes (shown once; stored hashed).
 */
export async function confirmTotpEnrollmentAction(
  input: { code: string; password?: string },
): Promise<ApiResponse<{ backupCodes: string[] }>> {
  const lang = await getLocale();
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.unauthorized') };
  }

  try {
    const authorizationIat = await readSessionIssuedAt(auth.data.id);
    if (authorizationIat === null) {
      return { success: false, error: authT(lang, 'server.errors.unauthorized') };
    }

    const parsed = codeSchema.safeParse(input.code);
    if (!parsed.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    const rl = await rateLimitAsync(`totp_enroll_${auth.data.id}`, 5, 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const pending = await loadPendingEnrollment(auth.data.id, input.password);
    if (!pending.ok) {
      return { success: false, error: authT(lang, pending.errorKey) };
    }
    const { user, secret, sealedSecret } = pending;

    const result = verifyTotpCode(secret, parsed.data, null);
    if (!result.ok) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    const backupCodes = generateBackupCodes();
    const enabled = await enableTotpAndEndSessions({
      id: user.id,
      totpSecretEncrypted: sealedSecret,
      isAdmin: pending.authorization.isAdmin,
      isModerator: pending.authorization.isModerator,
      passwordHash: pending.authorization.passwordHash,
      authorizationIat,
    }, backupCodes.map(hashBackupCode), result.step);
    if (!enabled) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorEnrollmentChanged') };
    }
    const sessionKept = await reissueSessionAfterEnrollment(user, enabled.issuedAt);

    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'TWO_FACTOR_ENABLED',
      entityType: 'User',
      entityId: user.id,
      metadata: { sessionKept },
    });

    return { success: true, data: { backupCodes } };
  } catch (error) {
    logActionError('confirmTotpEnrollmentAction', error);
    return { success: false, error: authT(lang, 'server.errors.twoFactorUnavailable') };
  }
}

/**
 * Mandatory-2FA enrollment gate (Wave4b-A): a still-privileged account must not
 * be able to remove its own TOTP — that would reopen the password-only
 * destructive step-up path closed by the grant/guard enforcement. Returns the
 * localized refusal error after audit-logging the denial, or null when the
 * account may proceed. Extracted so disableTotpAction stays within the
 * complexity-10 ratchet.
 */
async function denyPrivilegedTotpDisable(
  user: { id: string; email: string; isAdmin: boolean; isModerator: boolean },
  lang: string,
): Promise<string | null> {
  if (user.isAdmin !== true && user.isModerator !== true) return null;
  await createAuditLog({
    userId: user.id,
    userEmail: user.email,
    action: 'TWO_FACTOR_FAILED',
    entityType: 'User',
    entityId: user.id,
    metadata: { reason: 'privileged-disable-denied' },
  });
  return authT(lang, 'server.errors.twoFactorDisableDenied');
}

/** Disable 2FA — requires a current TOTP code or a backup code as re-authentication. */
export async function disableTotpAction(input: { code: string }): Promise<ApiResponse<null>> {
  const lang = await getLocale();
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.unauthorized') };
  }

  try {
    const parsed = codeSchema.safeParse(input.code);
    if (!parsed.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    const rl = await rateLimitAsync(`totp_verify_${auth.data.id}`, 5, 5 * 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.data.id },
      select: { id: true, email: true, isAdmin: true, isModerator: true, isTotpEnabled: true, totpSecretEncrypted: true, totpLastUsedStep: true },
    });
    if (!user?.isTotpEnabled) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorNotEnabled') };
    }

    const denial = await denyPrivilegedTotpDisable(user, lang);
    if (denial) {
      return { success: false, error: denial };
    }

    const verification = await verifySecondFactor(user, parsed.data);
    if (!verification.ok) {
      await createAuditLog({
        userId: user.id,
        userEmail: user.email,
        action: 'TWO_FACTOR_FAILED',
        entityType: 'User',
        entityId: user.id,
      });
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    await prisma.$transaction(async (tx) => {
      await tx.twoFactorBackupCode.deleteMany({ where: { userId: user.id } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          isTotpEnabled: false,
          totpSecretEncrypted: null,
          totpEnrolledAt: null,
          totpLastUsedStep: null,
        },
        select: { id: true },
      });
    });

    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'TWO_FACTOR_DISABLED',
      entityType: 'User',
      entityId: user.id,
    });

    return { success: true, data: null, message: authT(lang, 'server.errors.twoFactorDisabledSuccess') };
  } catch (error) {
    logActionError('disableTotpAction', error);
    return { success: false, error: authT(lang, 'server.errors.twoFactorUnavailable') };
  }
}

/** Regenerate backup codes — requires a current TOTP/backup code; invalidates old codes. */
export async function regenerateBackupCodesAction(
  input: { code: string },
): Promise<ApiResponse<{ backupCodes: string[] }>> {
  const lang = await getLocale();
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.unauthorized') };
  }

  try {
    const parsed = codeSchema.safeParse(input.code);
    if (!parsed.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    const rl = await rateLimitAsync(`totp_verify_${auth.data.id}`, 5, 5 * 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.data.id },
      select: { id: true, email: true, isTotpEnabled: true, totpSecretEncrypted: true, totpLastUsedStep: true },
    });
    if (!user?.isTotpEnabled) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorNotEnabled') };
    }

    const verification = await verifySecondFactor(user, parsed.data);
    if (!verification.ok) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    // Pin the consumed step BEFORE rotating codes: a TOTP step consumed here must
    // not be replayable through the regenerate path. Fail closed on a lost race
    // (no sentinel thrown through the transaction).
    if (!(await claimTotpReplayStep(user.id, verification))) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }

    const backupCodes = generateBackupCodes();
    await prisma.$transaction(async (tx) => {
      await tx.twoFactorBackupCode.deleteMany({ where: { userId: user.id } });
      await tx.twoFactorBackupCode.createMany({
        data: backupCodes.map((code) => ({ userId: user.id, codeHash: hashBackupCode(code) })),
      });
    });

    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'TWO_FACTOR_BACKUP_CODES_REGENERATED',
      entityType: 'User',
      entityId: user.id,
    });

    return { success: true, data: { backupCodes } };
  } catch (error) {
    logActionError('regenerateBackupCodesAction', error);
    return { success: false, error: authT(lang, 'server.errors.twoFactorUnavailable') };
  }
}
