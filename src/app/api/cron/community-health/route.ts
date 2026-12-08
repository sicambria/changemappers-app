import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { computeCommunityHealth } from '@/lib/health';
import { reportError } from '@/lib/observability/report-error';
import { verifyCronSecret } from '@/lib/security-utils';
import { drainBatches } from '@/lib/prisma-batch';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!verifyCronSecret(authHeader)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Batched drain over communities that have members; per-community
    // health computation and alert flow unchanged, bounded memory.
    const results: { communityId: string; alertTriggered: boolean }[] = [];
    await drainBatches(
      100,
      (cursor) =>
        prisma.community.findMany({
          where: { members: { some: {} } },
          orderBy: { id: 'asc' },
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          take: 100,
          select: { id: true },
        }),
      async (communities) => {
    const batch = await Promise.all(
      communities.map(async ({ id }) => {
        const snapshot = await computeCommunityHealth(id);

        if (snapshot.alertTriggered) {
          // Find stewards/admins/owners of the community (role-filtered, tiny).
          // Accepted truncation: earliest-joined stewards alerted first; the
          // >100 cap is unchanged, order is deterministic.
          const stewards = await prisma.communityMember.findMany({
            where: {
              communityId: id,
              role: { in: ['OWNER', 'ADMIN', 'MODERATOR'] },
            },
            take: 100,
            orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
            select: { userId: true },
          });

          await Promise.all(
            stewards.map(({ userId }) =>
              prisma.notification.create({
                data: {
                  userId,
                  type: 'COMMUNITY_HEALTH_ALERT',
                  title: 'Community health alert',
                  message:
                    'Less than 15% of your community members are in a reflective or resting state.',
                  link: '/admin/health',
                },
              })
            )
          );
        }

        return { communityId: id, alertTriggered: snapshot.alertTriggered };
      })
    );
    results.push(...batch);
      },
    );

    return NextResponse.json({ ok: true, processed: results.length, results });
  } catch (error) {
    reportError(error, { scope: 'cron:community-health', msg: 'cron/community-health error' });
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
