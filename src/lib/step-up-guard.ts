/**
 * Server-only step-up guard. Reads the step-up grant cookie and verifies it against a
 * purpose AND the authenticated user. Kept separate from `@/lib/step-up` (client-safe)
 * because it imports `next/headers`.
 */
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { verifyStepUpGrantToken } from '@/lib/auth';
import { needsTotpEnrollment } from '@/lib/privileged-2fa';
import { STEP_UP_GRANT_COOKIE } from '@/lib/set-auth-cookies';
import type { StepUpPurpose } from '@/lib/step-up';

export type StepUpGuardResult = { ok: true } | { ok: false };

/**
 * Returns `{ ok: true }` only when the request carries a non-expired step-up grant that
 * was minted for exactly `purpose` AND is bound to `userId`, AND the account satisfies
 * the mandatory-2FA enrollment gate (Wave4b-A): a privileged account (admin/moderator)
 * without TOTP enrolled is refused even with a valid grant, so the enrollment policy
 * holds at the destructive-action boundary — not just as a proxy redirect that server
 * actions skip. Pure read apart from the enrollment lookup — does NOT consume the
 * grant, so the 5-minute window (a la GitHub "sudo mode") is the bound. Callers must
 * already have authenticated `userId` (e.g. via `getCurrentUser`). Fail-closed: a
 * missing user record refuses.
 */
export async function requireStepUp(
  purpose: StepUpPurpose,
  userId: string,
): Promise<StepUpGuardResult> {
  const cookieStore = await cookies();
  const token = cookieStore.get(STEP_UP_GRANT_COOKIE)?.value;
  if (!token) return { ok: false };

  const claim = verifyStepUpGrantToken(token, purpose);
  if (claim?.userId !== userId) return { ok: false };

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true, isModerator: true, isTotpEnabled: true },
  });
  if (!user) return { ok: false };
  if (needsTotpEnrollment(user)) return { ok: false };

  return { ok: true };
}
