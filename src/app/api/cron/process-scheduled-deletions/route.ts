import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { reportError } from '@/lib/observability/report-error';
import { eraseUserPersonalData } from '@/lib/gdpr/user-data';
import { createAuditLog } from '@/lib/audit';
import { verifyCronSecret } from '@/lib/security-utils';
import { drainBatches } from '@/lib/prisma-batch';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!verifyCronSecret(authHeader)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const now = new Date();
    logger.info({ msg: 'Starting scheduled account deletion processing' });

    // Batched drain: same per-user erasure+audit semantics, bounded memory.
    let processed = 0;
    await drainBatches(
      100,
      (cursor) =>
        prisma.user.findMany({
          where: {
            scheduledDeletionAt: { lte: now },
            deletedAt: null,
          },
          orderBy: { id: 'asc' },
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 100,
          select: { id: true },
        }),
      async (usersToDelete) => {
    for (const { id: userId } of usersToDelete) {
      try {
        await eraseUserPersonalData(prisma, userId, now);

        // Erasure audit (Wave4-C): post-transaction so the erasure's own auditLog
        // scrub cannot null it; subject link stays out (identity in entityId only).
        // Standalone (fail-open): an audit-write failure must not fail the erasure.
        await createAuditLog({
          action: 'DELETE',
          entityType: 'User',
          entityId: userId,
          metadata: { via: 'cron' },
        });

        processed++;
        logger.info({ msg: 'Account deletion processed', userId });
      } catch (err) {
        reportError(err, { scope: 'cron:process-scheduled-deletions', msg: 'Failed to process deletion for user', context: { userId } });
      }
    }
      },
    );

    logger.info({ msg: 'Scheduled deletions complete', processed });
    return NextResponse.json({ success: true, processed });
  } catch (error) {
    reportError(error, { scope: 'cron:process-scheduled-deletions', msg: 'process-scheduled-deletions error' });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
