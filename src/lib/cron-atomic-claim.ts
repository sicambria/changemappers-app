import { prisma, type Prisma } from '@/lib/prisma';

// Timestamp fields that gate per-user cron cooldowns. Both are nullable:
// null means "never notified", which always passes the claim.
export type CronCooldownField = 'lastUnreadNotificationAt' | 'lastReflectionReminderAt';

/**
 * Atomic per-user cooldown claim (optimistic locking) for cron routes.
 * Only the invocation whose guarded UPDATE matches a row may proceed; a
 * concurrent run racing on the same candidate set gets count 0 and must
 * skip before any side effect. The claim re-checks the select's cooldown
 * predicate plus any extra select filters, scoped to the id, so the DB —
 * not the stale select — is the arbiter. Returns true when this caller won
 * the claim.
 */
export async function claimCronCooldown(
  field: CronCooldownField,
  userId: string,
  threshold: Date,
  now: Date,
  extraWhere: Prisma.UserWhereInput = {},
): Promise<boolean> {
  const claim = await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ [field]: null }, { [field]: { lt: threshold } }],
      ...extraWhere,
    } as Prisma.UserWhereInput,
    data: { [field]: now },
  });
  return claim.count > 0;
}

/**
 * Best-effort revert of a won claim after the guarded side effect failed,
 * restoring the pre-claim timestamp so the next scheduled run retries.
 * Reverting is safe: concurrent losers already skipped, and the revert only
 * runs when the side effect itself threw, so no delivered send is repeated.
 * Never throws — a failed revert keeps the claimed timestamp (retry waits
 * one cooldown) and never masks the original send error.
 */
export async function revertCronCooldown(
  field: CronCooldownField,
  userId: string,
  previous: Date | null,
): Promise<void> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { [field]: previous },
    });
  } catch {
    // Swallowed deliberately: the failure is already counted and logged by
    // the caller; losing the retry window is strictly better than crashing
    // the run.
  }
}
