import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { reportError } from '@/lib/observability/report-error';
import { verifyCronSecret } from '@/lib/security-utils';
import { DAY_MS } from '@/lib/constants';
import { prioritiseReflections } from '@/lib/reflection-cadence';
import { createNotificationRecord } from '@/lib/notifications';
import { claimCronCooldown, revertCronCooldown } from '@/lib/cron-atomic-claim';
import { type ReflectionLevel } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// Minimum gap between two reminder notifications for the same user.
// Matches the shortest reflection cadence (L1_PULSE = 7 days) so we
// never remind faster than the pulse window itself.
const REMINDER_COOLDOWN_MS = 7 * DAY_MS;

const MAX_USERS_PER_RUN = 200;
const NOTIFY_BATCH_SIZE = 25;

function lastByLevelFromRecords(
  records: Array<{ level: ReflectionLevel; createdAt: Date }>,
): Partial<Record<ReflectionLevel, Date | null>> {
  const map: Partial<Record<ReflectionLevel, Date | null>> = {};
  for (const r of records) {
    const existing = map[r.level];
    if (!existing || r.createdAt > existing) {
      map[r.level] = r.createdAt;
    }
  }
  return map;
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!verifyCronSecret(authHeader)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    logger.info({ msg: 'Starting reflection reminders cron' });

    const now = new Date();
    const cooldownThreshold = new Date(now.getTime() - REMINDER_COOLDOWN_MS);

    const candidates = await prisma.user.findMany({
      where: {
        reflectionReminderOptOut: false,
        deletedAt: null,
        OR: [
          { lastReflectionReminderAt: null },
          { lastReflectionReminderAt: { lt: cooldownThreshold } },
        ],
        ReflectionRecord: {
          some: {},
        },
      },
      orderBy: [{ lastReflectionReminderAt: { sort: 'asc', nulls: 'first' } }],
      take: MAX_USERS_PER_RUN,
      select: {
        id: true,
        lastReflectionReminderAt: true,
        ReflectionRecord: {
          orderBy: { createdAt: 'desc' },
          select: { level: true, createdAt: true },
          // Latest record per level — fetch recent records, compute max in memory
          take: 20,
        },
      },
    });

    logger.info({ msg: 'Reflection reminder candidates found', count: candidates.length });

    let notifiedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < candidates.length; i += NOTIFY_BATCH_SIZE) {
      const batch = candidates.slice(i, i + NOTIFY_BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (user): Promise<'notified' | 'skipped' | 'failed'> => {
          const lastByLevel = lastByLevelFromRecords(user.ReflectionRecord);
          const top = prioritiseReflections(lastByLevel, now)[0];
          if (!top) return 'skipped';

          try {
            // Atomic claim (optimistic locking): only the winner notifies;
            // the loser (count 0) skips before writing any notification row,
            // so each user is reminded at most once per cooldown. This doubles
            // as the last-reminder timestamp write. See claimCronCooldown.
            const claimed = await claimCronCooldown('lastReflectionReminderAt', user.id, cooldownThreshold, now, { reflectionReminderOptOut: false, deletedAt: null, ReflectionRecord: { some: {} } });
            if (!claimed) return 'skipped'; // Lost the race

            await createNotificationRecord({
              userId: user.id,
              type: 'REFLECTION_RITUAL_PROMPT',
              title: 'Time for a reflection',
              link: top.href,
            });
            return 'notified';
          } catch (err) {
            // Best-effort revert: the notify failed, so restore the
            // pre-claim timestamp and let the next run retry.
            await revertCronCooldown('lastReflectionReminderAt', user.id, user.lastReflectionReminderAt);
            reportError(err, {
              scope: 'cron:reflection-reminders',
              msg: 'Failed to send reflection reminder',
              context: { userId: user.id },
            });
            return 'failed';
          }
        }),
      );

      for (const result of batchResults) {
        if (result === 'notified') notifiedCount++;
        else if (result === 'skipped') skippedCount++;
        else failedCount++;
      }
    }

    logger.info({ msg: 'Reflection reminders sent', notifiedCount, skippedCount, failedCount });

    return NextResponse.json({ success: true, notifiedCount, skippedCount, failedCount });
  } catch (error) {
    reportError(error, { scope: 'cron:reflection-reminders', msg: 'Error in reflection-reminders cron' });
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
