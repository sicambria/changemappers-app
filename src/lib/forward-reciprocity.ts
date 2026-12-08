/**
 * Read side of the CMAP2 pass-it-forward prompt. Server only and deliberately
 * not a server action: the caller passes an already verified session user id.
 */
import prisma from '@/lib/prisma';

/** After any answer, browsed-Case prompts stay quiet this long. */
export const BROWSED_CASE_QUIET_PERIOD_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export async function findPendingForwardReciprocityPrompt(
  userId: string,
  now: Date = new Date(),
): Promise<{ id: string } | null> {
  const since = new Date(now.getTime() - BROWSED_CASE_QUIET_PERIOD_DAYS * DAY_MS);
  const answeredRecently = await prisma.forwardReciprocityPrompt.findFirst({
    where: { userId, OR: [{ completedAt: { gte: since } }, { skippedAt: { gte: since } }] },
    select: { id: true },
  });

  return prisma.forwardReciprocityPrompt.findFirst({
    where: {
      userId,
      completedAt: null,
      skippedAt: null,
      // A new match is a new event; repeated Case browsing is not.
      ...(answeredRecently ? { trigger: { not: 'BROWSED_CASE' } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
}
