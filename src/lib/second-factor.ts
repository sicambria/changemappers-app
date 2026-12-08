/**
 * Shared second-factor (TOTP + one-time backup code) verification.
 *
 * Extracted from `src/app/actions/twofa.ts` so that BOTH the login second-factor step
 * AND the step-up re-auth flow (`src/app/actions/step-up.ts`) verify codes through the
 * same path. This is what keeps the TOTP replay counter (`User.totpLastUsedStep`)
 * monotonic across both surfaces — a code consumed by login can never be replayed for a
 * step-up grant, and vice-versa.
 *
 * Plain module (not `'use server'`) so it can be imported by server actions and tested
 * directly. It performs DB reads/writes but exposes no client-callable entry points.
 */
import prisma from '@/lib/prisma';
import { verifyTotpCode, hashBackupCode, normalizeBackupCode } from '@/lib/totp';
import { decryptTotpSecret } from '@/lib/totp-crypto';

export type SecondFactorUser = {
  id: string;
  totpSecretEncrypted: string | null;
  totpLastUsedStep: bigint | null;
};

export type SecondFactorResult =
  | { ok: true; viaBackup: boolean; step?: number }
  | { ok: false };

/**
 * Verify a TOTP code or one-time backup code for `user`. Returns whether it matched
 * and (for TOTP) the matched time-step so the caller can persist replay protection.
 * Backup-code consumption is atomic (updateMany ... where usedAt: null).
 */
export async function verifySecondFactor(
  user: SecondFactorUser,
  code: string,
): Promise<SecondFactorResult> {
  // Try TOTP first.
  if (user.totpSecretEncrypted) {
    let secret: string | null = null;
    try {
      secret = decryptTotpSecret(user.totpSecretEncrypted);
    } catch {
      secret = null;
    }
    if (secret) {
      const result = verifyTotpCode(
        secret,
        code,
        user.totpLastUsedStep === null ? null : Number(user.totpLastUsedStep),
      );
      if (result.ok) {
        return { ok: true, viaBackup: false, step: result.step };
      }
    }
  }

  // Fall back to a one-time backup code (only if it looks like one).
  const normalized = normalizeBackupCode(code);
  if (normalized.length >= 8) {
    const consumed = await prisma.twoFactorBackupCode.updateMany({
      where: { userId: user.id, codeHash: hashBackupCode(code), usedAt: null },
      data: { usedAt: new Date() },
    });
    if (consumed.count === 1) {
      return { ok: true, viaBackup: true };
    }
  }

  return { ok: false };
}

/**
 * Claim a verified TOTP step for replay protection. Returns `true` when there is
 * nothing to pin (backup-code path) or when this call advanced the high-water mark,
 * `false` on a lost race (an equal-or-higher step won concurrently — callers fail
 * closed). Keeps the conditional-write + count-check idiom in one place so the
 * login, step-up, and regenerate call sites stay under the complexity budget.
 */
export async function claimTotpReplayStep(
  userId: string,
  verification: SecondFactorResult,
): Promise<boolean> {
  if (verification.ok && !verification.viaBackup && typeof verification.step === 'number') {
    return persistTotpReplayStep(userId, verification.step);
  }
  return true;
}

/**
 * Persist TOTP replay protection: a single conditional `updateMany` (mirroring the
 * backup-code `usedAt: null` + count pattern). Returns `true` when this call advanced
 * the mark, `false` when a concurrent verification already consumed an equal-or-higher
 * step (callers fail closed — a lost race means an equal-or-higher step won).
 */
export async function persistTotpReplayStep(
  userId: string,
  step: number,
): Promise<boolean> {
  const result = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [
        { totpLastUsedStep: null },
        { totpLastUsedStep: { lt: BigInt(step) } },
      ],
    },
    data: { totpLastUsedStep: BigInt(step) },
  });
  return result.count === 1;
}
