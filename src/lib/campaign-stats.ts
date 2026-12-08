/**
 * Cohort statistics for invite campaigns.
 *
 * A plain module (NOT `'use server'`) so it can export a synchronous pure function: the
 * campaigns server-action file is `'use server'`, where every export must be async, and the
 * production build rejects a sync export there. Importing this helper keeps the stats math
 * unit-testable and out of the action boundary.
 */
import { InviteStatus } from '@/lib/prisma';

export interface CampaignStats {
  total: number;
  sent: number;
  accepted: number;
  acceptRate: number;
}

/** Derive cohort stats from a status-grouped invite aggregate. */
export function deriveCampaignStats(
  groups: Array<{ status: InviteStatus; _count: { _all: number } }>,
): CampaignStats {
  let total = 0;
  let sent = 0;
  let accepted = 0;
  for (const g of groups) {
    const n = g._count._all;
    total += n;
    // SENT counts every invite that has gone out (sent, opened, or accepted).
    if (g.status === InviteStatus.SENT || g.status === InviteStatus.OPENED || g.status === InviteStatus.ACCEPTED) {
      sent += n;
    }
    if (g.status === InviteStatus.ACCEPTED) accepted += n;
  }
  const acceptRate = total === 0 ? 0 : Math.round((accepted / total) * 1000) / 1000;
  return { total, sent, accepted, acceptRate };
}
