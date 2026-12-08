import type { Prisma } from '@/lib/prisma';
import { NETWORK_PROJECTION_COMMUNITY_WHERE } from '@/lib/network-access';

export type CommunityViewer = { id: string; isAdmin?: boolean } | null;

/** Communities this viewer may be told about when another record points at them. */
export function viewableCommunityWhere(viewer: CommunityViewer): Prisma.CommunityWhereInput {
  if (!viewer) return NETWORK_PROJECTION_COMMUNITY_WHERE;
  if (viewer.isAdmin) return { deletedAt: null };
  return {
    deletedAt: null,
    moderationStatus: 'APPROVED',
    OR: [
      { visibility: { in: ['PUBLIC', 'REGISTERED'] } },
      { ownerId: viewer.id },
      { members: { some: { userId: viewer.id, status: 'ACTIVE' } } },
    ],
  };
}
