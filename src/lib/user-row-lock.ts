import type { Prisma } from '@/lib/prisma';

/**
 * Row lock on a user for the rest of a transaction. Enrollment and logout take it
 * exclusively, refresh rotation takes it shared, so a rotation cannot slip past a
 * new `tokenInvalidatedAt`. Take it before writing the user's session rows.
 */
export async function lockUserRow(
  tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
  userId: string,
  mode: 'share' | 'exclusive',
): Promise<void> {
  if (mode === 'share') {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR SHARE`;
    return;
  }
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}

/**
 * Revokes tokens from this second while preserving the next-second login boundary.
 * Future cutoffs advance only past the JWT second they represent, making retries
 * idempotent instead of extending a lockout on every duplicate revocation.
 */
export function nextTokenInvalidationCutoff(nowMs = Date.now(), previous: Date | null = null): Date {
  const baseline = Math.floor(nowMs / 1000) * 1000 + 1;
  if (!previous) return new Date(baseline);
  const stored = previous.getTime();
  return new Date(Math.max(baseline, stored, Math.floor(stored / 1000) * 1000 + 1));
}
