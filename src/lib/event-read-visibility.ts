// Shared event READ-visibility predicate (AUDIT-20261103-012/026). Pure: the
// caller supplies the viewer's ACTIVE community ids so this module stays free
// of Prisma wiring and is trivially unit-testable.
export type EventViewer = { id: string; isAdmin: boolean } | null;

type Where = Record<string, unknown>;

/**
 * Prisma `where` fragment restricting events to those the viewer may read.
 * - anonymous: PUBLIC only
 * - admin: unrestricted
 * - signed-in: PUBLIC, own hosted, co-organized, or COMMUNITY events of an
 *   ACTIVE community the viewer belongs to.
 * Callers still add their own deletedAt / moderation / lifecycle predicates.
 */
export function buildEventVisibilityWhere(viewer: EventViewer, activeCommunityIds: string[]): Where {
  if (viewer == null) return { type: 'PUBLIC' };
  if (viewer.isAdmin) return {};
  return {
    OR: [
      { type: 'PUBLIC' },
      { hostId: viewer.id },
      { organizers: { some: { userId: viewer.id } } },
      { type: 'COMMUNITY', communityId: { in: activeCommunityIds } },
    ],
  };
}
