'use server';

/**
 * Step-up re-authentication ("sudo mode") server actions — the keystone for sensitive,
 * destructive operations (account deletion, analytics reset, demo-DB wipe).
 *
 *  - grantStepUpAction: re-verify the authenticated user's password (always) and a second
 *    factor (when they have TOTP enabled — all admins do), then issue a short-lived,
 *    purpose-scoped, user-bound grant cookie. Rate-limited and audit-logged.
 *  - getStepUpStatusAction: lets the UI decide whether a code field is needed and whether
 *    a valid grant already exists (so it can skip the dialog).
 *
 * Verification goes through `@/lib/second-factor` so the TOTP replay counter stays shared
 * and monotonic with the login second-factor step. The grant is NOT a session: see the
 * security note on `generateStepUpGrantToken` in `@/lib/auth`.
 */
import prisma from '@/lib/prisma';
import type { ApiResponse } from '@/types/common';
import { getLocale } from '@/lib/get-locale';
import { authT } from '@/lib/auth-localization';
import { rateLimitAsync } from '@/lib/rate-limit';
import { createAuditLog } from '@/lib/audit';
import { getCurrentUser } from '@/lib/get-current-user';
import { logActionError } from '@/lib/action-logger';
import { verifyPassword, generateStepUpGrantToken } from '@/lib/auth';
import { isPendingRegistrationAccount } from '@/lib/registration-completion';
import { setStepUpGrantCookie } from '@/lib/set-auth-cookies';
import { verifySecondFactor, claimTotpReplayStep } from '@/lib/second-factor';
import { requireStepUp } from '@/lib/step-up-guard';
import { isStepUpPurpose, type StepUpPurpose } from '@/lib/step-up';

type StepUpUser = {
  id: string;
  email: string;
  passwordHash: string | null;
  isAdmin: boolean;
  isModerator: boolean;
  isTotpEnabled: boolean;
  totpSecretEncrypted: string | null;
  totpLastUsedStep: bigint | null;
  deletedAt: Date | null;
  isSuspended: boolean;
  isRegistrationPending: boolean;
};

const STEP_UP_USER_SELECT = {
  id: true,
  email: true,
  passwordHash: true,
  isAdmin: true,
  isModerator: true,
  isTotpEnabled: true,
  totpSecretEncrypted: true,
  totpLastUsedStep: true,
  deletedAt: true,
  isSuspended: true,
  isRegistrationPending: true,
} as const;

function isUsableAccount(user: StepUpUser | null): user is StepUpUser {
  return Boolean(user && !user.deletedAt && !user.isSuspended && !isPendingRegistrationAccount(user));
}

/**
 * Verify the password (always) and the second factor (only when the account has TOTP
 * enabled). Privileged accounts (admin/moderator) without TOTP enrolled are refused
 * outright (Wave4b-A mandatory-2FA enrollment gate): a password-only grant must never
 * authorize a destructive purpose for them. Returns a localized error key on failure;
 * persists TOTP replay protection on success. Audit-logs failures with `STEP_UP_FAILED`.
 */
async function verifyStepUpCredentials(
  user: StepUpUser,
  password: string,
  code: string | undefined,
  lang: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!user.passwordHash) {
    return { ok: false, error: authT(lang, 'server.errors.passwordLoginDisabled') };
  }

  // Mandatory-2FA enrollment gate: the caller is the authenticated user themselves
  // (grantStepUpAction requires getCurrentUser), so refusing before the password
  // check leaks nothing — and a password-only grant for a privileged account must
  // never exist, regardless of password correctness.
  if (isPrivileged(user) && !user.isTotpEnabled) {
    await auditStepUpFailed(user, 'enrollment');
    return { ok: false, error: authT(lang, 'server.errors.stepUpEnrollmentRequired') };
  }

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (!passwordOk) {
    await auditStepUpFailed(user, 'password');
    return { ok: false, error: authT(lang, 'server.errors.stepUpInvalidCredentials') };
  }

  if (user.isTotpEnabled) {
    if (!code) {
      return { ok: false, error: authT(lang, 'server.errors.stepUpCodeRequired') };
    }
    const verification = await verifySecondFactor(user, code);
    if (!verification.ok) {
      await auditStepUpFailed(user, 'second_factor');
      return { ok: false, error: authT(lang, 'server.errors.twoFactorInvalidCode') };
    }
    // Claim the consumed step with a single conditional write (fail closed on a
    // lost race) while keeping this function under the complexity budget.
    if (!(await claimTotpReplayStep(user.id, verification))) {
      await auditStepUpFailed(user, 'second_factor');
      return { ok: false, error: authT(lang, 'server.errors.stepUpInvalidCredentials') };
    }
  }

  return { ok: true };
}

function isPrivileged(user: Pick<StepUpUser, 'isAdmin' | 'isModerator'>): boolean {
  return user.isAdmin === true || user.isModerator === true;
}

async function auditStepUpFailed(user: StepUpUser, factor: 'password' | 'second_factor' | 'enrollment'): Promise<void> {
  await createAuditLog({
    userId: user.id,
    userEmail: user.email,
    action: 'STEP_UP_FAILED',
    entityType: 'User',
    entityId: user.id,
    metadata: { factor },
  });
}

/**
 * Re-authenticate the current user and issue a purpose-scoped step-up grant.
 */
export async function grantStepUpAction(
  input: { purpose: string; password: string; code?: string },
): Promise<ApiResponse<{ purpose: StepUpPurpose }>> {
  const lang = await getLocale();
  try {
    if (!isStepUpPurpose(input.purpose)) {
      return { success: false, error: authT(lang, 'server.errors.stepUpInvalidPurpose') };
    }
    const purpose = input.purpose;

    const auth = await getCurrentUser();
    if (!auth.success) {
      return { success: false, error: authT(lang, 'server.errors.notAuthenticated') };
    }

    const rl = await rateLimitAsync(`step_up_${auth.data.id}`, 5, 5 * 60_000);
    if (!rl.success) {
      return { success: false, error: authT(lang, 'server.errors.twoFactorTooManyAttempts') };
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.data.id },
      select: STEP_UP_USER_SELECT,
    });
    if (!isUsableAccount(user)) {
      return { success: false, error: authT(lang, 'server.errors.notAuthenticated') };
    }

    const verified = await verifyStepUpCredentials(user, input.password, input.code, lang);
    if (!verified.ok) {
      return { success: false, error: verified.error };
    }

    await setStepUpGrantCookie(generateStepUpGrantToken(user.id, purpose));
    await createAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'STEP_UP_GRANTED',
      entityType: 'User',
      entityId: user.id,
      metadata: { purpose },
    });

    return {
      success: true,
      data: { purpose },
      message: authT(lang, 'server.errors.stepUpGranted'),
    };
  } catch (error) {
    logActionError('grantStepUpAction', error);
    return { success: false, error: authT(lang, 'server.errors.stepUpFailed') };
  }
}

/**
 * Report whether the current user already holds a valid grant for `purpose`, and whether
 * a second factor will be required to obtain one. Drives the dialog (skip it if already
 * granted; hide the code field if the user has no TOTP).
 */
export async function getStepUpStatusAction(
  purpose: string,
): Promise<ApiResponse<{ granted: boolean; requiresSecondFactor: boolean }>> {
  const lang = await getLocale();
  if (!isStepUpPurpose(purpose)) {
    return { success: false, error: authT(lang, 'server.errors.stepUpInvalidPurpose') };
  }
  const auth = await getCurrentUser();
  if (!auth.success) {
    return { success: false, error: authT(lang, 'server.errors.notAuthenticated') };
  }
  const user = await prisma.user.findUnique({
    where: { id: auth.data.id },
    select: { isTotpEnabled: true },
  });
  const gate = await requireStepUp(purpose, auth.data.id);
  return {
    success: true,
    data: { granted: gate.ok, requiresSecondFactor: user?.isTotpEnabled === true },
  };
}
