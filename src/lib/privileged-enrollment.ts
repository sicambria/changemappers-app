/**
 * Binds privileged TOTP enrollment to the account password and ends every older
 * session when enrollment is confirmed.
 *
 * Limit: the password proves knowledge of the password, not who is typing it.
 */
import prisma from '@/lib/prisma';
import { isPayloadStale, verifyPassword } from '@/lib/auth';
import { createAuditLog } from '@/lib/audit';
import { rateLimitAsync } from '@/lib/rate-limit';
import { needsTotpEnrollment, type RoleRow } from '@/lib/privileged-2fa';
import { lockUserRow } from '@/lib/user-row-lock';

export const ENROLLMENT_STATE_SELECT = {
  isAdmin: true,
  isModerator: true,
  isTotpEnabled: true,
} as const;

export const ENROLLMENT_ROLE_SELECT = { ...ENROLLMENT_STATE_SELECT, passwordHash: true } as const;

type EnrollmentAccount = NonNullable<RoleRow> & {
  id: string;
  email: string;
  passwordHash?: string | null;
};

/** Returns the locale key of the refusal, or null when enrollment may proceed. */
export async function checkEnrollmentPassword(
  userId: string,
  user: Omit<EnrollmentAccount, 'id'>,
  password: unknown,
): Promise<string | null> {
  if (!needsTotpEnrollment(user)) return null;
  if (!user.passwordHash) return 'server.errors.twoFactorPasswordNotSet';
  if (typeof password !== 'string' || !password) return 'server.errors.twoFactorPasswordRequired'; /* SAFE: type guard */ // pragma: allowlist secret -- locale key

  // Shared with step-up re-auth so enrollment adds no extra password guesses.
  // Failures never touch the sign-in lockout counters: a session holder must not
  // be able to lock the owner out.
  const budget = await rateLimitAsync(`step_up_${userId}`, 5, 5 * 60_000);
  if (!budget.success) return 'server.errors.twoFactorTooManyAttempts';

  if (await verifyPassword(password, user.passwordHash)) return null;
  await createAuditLog({
    userId,
    userEmail: user.email,
    action: 'TWO_FACTOR_FAILED',
    entityType: 'User',
    entityId: userId,
    metadata: { reason: 'enrollment-password' },
  });
  return 'server.errors.currentPasswordIncorrect';
}

/**
 * Next whole second: JWT `iat` has second precision, so this makes every token
 * already issued stale while a token minted with `iat: issuedAt` stays fresh.
 */
export function nextSessionCutoff(nowMs = Date.now()): { invalidatedAt: Date; issuedAt: number } {
  const issuedAt = Math.floor(nowMs / 1000) + 1;
  return { invalidatedAt: new Date(issuedAt * 1000), issuedAt };
}

/**
 * Enables TOTP and revokes every existing session in one transaction. Returns
 * null, writing nothing, when the account was enabled or the verified secret was
 * replaced after the code was checked.
 */
export async function enableTotpAndEndSessions(
  account: {
    id: string;
    totpSecretEncrypted: string;
    isAdmin: boolean;
    isModerator: boolean;
    passwordHash: string | null;
    authorizationIat: number;
  },
  codeHashes: string[],
  usedStep: number | undefined,
): Promise<{ issuedAt: number } | null> {
  const userId = account.id;
  return prisma.$transaction(async (tx) => {
    await lockUserRow(tx, userId, 'exclusive');
    const current = await tx.user.findUnique({
      where: { id: userId },
      select: { isAdmin: true, isModerator: true, passwordHash: true, tokenInvalidatedAt: true },
    });
    if (
      !current
      || current.isAdmin !== account.isAdmin
      || current.isModerator !== account.isModerator
      || current.passwordHash !== account.passwordHash
      || isPayloadStale(current.tokenInvalidatedAt, account.authorizationIat)
    ) return null;
    // Read the clock only after the lock: earlier rotations are then older.
    const cutoff = nextSessionCutoff();
    const enabled = await tx.user.updateMany({
      where: {
        id: userId,
        isTotpEnabled: false,
        totpSecretEncrypted: account.totpSecretEncrypted,
        isAdmin: account.isAdmin,
        isModerator: account.isModerator,
        passwordHash: account.passwordHash,
        tokenInvalidatedAt: current.tokenInvalidatedAt,
      },
      data: {
        isTotpEnabled: true,
        totpEnrolledAt: new Date(),
        totpLastUsedStep: typeof usedStep === 'number' ? BigInt(usedStep) : null,
        tokenInvalidatedAt: cutoff.invalidatedAt,
      },
    });
    if (enabled.count !== 1) return null;
    await tx.refreshTokenSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.twoFactorBackupCode.deleteMany({ where: { userId } });
    await tx.twoFactorBackupCode.createMany({
      data: codeHashes.map((codeHash) => ({ userId, codeHash })),
    });
    return { issuedAt: cutoff.issuedAt };
  });
}
