import prisma, { Prisma, BoardScope, Visibility } from '@/lib/prisma';

type PrismaLike = Pick<typeof prisma, 'communityMember' | 'boardCommunityAudience'>;

/**
 * Whether `userId` may view/participate in `board`. Public boards are open to all;
 * REGISTERED boards to any signed-in user; PERSONAL to the owner; COMMUNITY_INTERNAL to
 * active members; otherwise via an explicit community-audience share.
 *
 * Lives in the (non-`'use server'`) permissions layer so server actions can reuse it
 * without exposing it as a callable server action (which would be a membership oracle).
 */
export async function canAccessBoard(
  userId: string | null,
  board: { id?: string; scope: string; visibility: string; ownerId: string | null; communityId: string | null },
  db: PrismaLike = prisma,
): Promise<boolean> {
  if (board.visibility === 'PUBLIC') return true;
  if (!userId) return false;
  if (board.visibility === 'REGISTERED') return true;
  if (board.scope === 'PERSONAL' && board.ownerId === userId) return true;
  // PERSONAL boards are owner-only: a non-owner must never reach the
  // scope-blind community-audience check below via an audience row.
  if (board.scope === 'PERSONAL') return false;
  return hasBoardCommunityAccess(userId, board, db);
}

/** Community-scoped access: active membership of an INTERNAL board's community, or an
 *  explicit community-audience share. Split out of `canAccessBoard` to keep each under
 *  the McCabe-10 budget. */
async function hasBoardCommunityAccess(
  userId: string,
  board: { id?: string; scope: string; communityId: string | null },
  db: PrismaLike,
): Promise<boolean> {
  if (board.scope === 'COMMUNITY_INTERNAL' && board.communityId) {
    const membership = await db.communityMember.findFirst({
      where: { communityId: board.communityId, userId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (membership) return true;
  }

  if (!board.id) return false;
  const audienceMatch = await db.boardCommunityAudience.findFirst({
    where: {
      boardId: board.id,
      community: { members: { some: { userId, status: 'ACTIVE' } } },
    },
    select: { id: true },
  });
  return !!audienceMatch;
}

/**
 * The OR-clause that scopes a Board query — or a nested `Board` relation filter on
 * initiatives — to the boards `userId` may see: PUBLIC to all; REGISTERED + own PERSONAL
 * to any signed-in user; COMMUNITY_INTERNAL to active members; plus explicit
 * community-audience shares. Single source of the board-visibility rule, reused by
 * `getBoardsAction` (board.ts), `scanInitiativesAction` (board-scan.ts), and
 * `getInitiativesAction` (coordinate.ts) so a read cannot drift out from under it.
 */
export async function boardAccessConditions(
  userId: string | null,
  db: Pick<typeof prisma, 'communityMember'> = prisma,
): Promise<Prisma.BoardWhereInput[]> {
  const conditions: Prisma.BoardWhereInput[] = [{ visibility: 'PUBLIC' as Visibility }];
  if (!userId) return conditions;

  const memberships = await db.communityMember.findMany({
    where: { userId, status: 'ACTIVE' },
    select: { communityId: true },
  });
  const communityIds = memberships.map((m) => m.communityId);

  conditions.push(
    { visibility: 'REGISTERED' as Visibility },
    { scope: 'PERSONAL' as BoardScope, ownerId: userId },
  );

  if (communityIds.length > 0) {
    conditions.push(
      { scope: 'COMMUNITY_INTERNAL' as BoardScope, communityId: { in: communityIds } },
      { scope: { not: 'PERSONAL' as BoardScope }, communityAudience: { some: { communityId: { in: communityIds } } } },
    );
  }

  return conditions;
}
