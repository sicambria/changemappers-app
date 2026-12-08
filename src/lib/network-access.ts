import prisma from '@/lib/prisma';
import type { Prisma } from '@/lib/prisma';
import { canManageNetworkMembership, type PermissionActor } from '@/lib/permissions';

// Single read-authorization predicate for a network's detail surfaces (page + lazy actions),
// plus the lifecycle filters applied to RELATED entities in network projections
// (AUDIT-20261103-016 / -018). Owner decision 2026-12-03 D2 A: an affiliation (and any entity
// reached through a network) is shown only while the related entity is PUBLIC, APPROVED, not
// deleted and not archived; otherwise it is hidden from every network projection.

/** Communities that may appear inside a network projection (PUBLIC + APPROVED + live only). */
export const NETWORK_PROJECTION_COMMUNITY_WHERE = {
  deletedAt: null,
  moderationStatus: 'APPROVED',
  visibility: 'PUBLIC',
} satisfies Prisma.CommunityWhereInput;

/** Child networks that may appear inside a network projection. */
export const NETWORK_PROJECTION_CHILD_WHERE = {
  deletedAt: null,
  moderationStatus: 'APPROVED',
  visibility: 'PUBLIC',
} satisfies Prisma.NetworkWhereInput;

/** ACTIVE membership edges whose related entity (community or child network) is projectable. */
export const NETWORK_PROJECTION_MEMBERSHIP_WHERE = {
  status: 'ACTIVE',
  OR: [
    { community: { is: NETWORK_PROJECTION_COMMUNITY_WHERE } },
    { childNetwork: { is: NETWORK_PROJECTION_CHILD_WHERE } },
  ],
} satisfies Prisma.NetworkMembershipWhereInput;

const VIEWABLE_NETWORK_SELECT = {
  id: true,
  name: true,
  description: true,
  type: true,
  website: true,
  visibility: true,
  moderationStatus: true,
} as const;

export type ViewableNetwork = Pick<
  Prisma.NetworkGetPayload<{ select: typeof VIEWABLE_NETWORK_SELECT }>,
  'id' | 'name' | 'description' | 'type' | 'website'
>;

async function isActiveMemberOfNetwork(networkId: string, userId: string): Promise<boolean> {
  const row = await prisma.networkMembership.findFirst({
    where: {
      networkId,
      status: 'ACTIVE',
      // The member community must itself be live and APPROVED: members of an archived or hidden
      // community lose the access it granted (AUDIT-20261103-018 F1).
      community: { is: { deletedAt: null, moderationStatus: 'APPROVED', members: { some: { userId, status: 'ACTIVE' } } } },
    },
    select: { id: true },
  });
  return row !== null;
}

/**
 * Load a network only if the viewer may read it. Owner/admin (network managers) may always read;
 * everyone else needs an APPROVED network, and PUBLIC visibility (REGISTERED needs a signed-in
 * viewer; other visibilities need an ACTIVE member of an ACTIVE member community).
 */
export async function findViewableNetwork(id: string, actor: PermissionActor | null): Promise<ViewableNetwork | null> {
  const network = await prisma.network.findFirst({
    where: { id, deletedAt: null },
    select: VIEWABLE_NETWORK_SELECT,
  });
  if (!network) return null;
  const { visibility, moderationStatus, ...rest } = network;

  if (actor && (await canManageNetworkMembership(actor, id))) return rest;
  if (moderationStatus !== 'APPROVED') return null;
  if (visibility === 'PUBLIC') return rest;
  if (!actor) return null;
  if (visibility === 'REGISTERED') return rest;
  return (await isActiveMemberOfNetwork(id, actor.id)) ? rest : null;
}

/** ACTIVE, projectable affiliations (member communities + child networks) shown on a network's detail page. */
export async function loadProjectedNetworkMemberships(networkId: string) {
  return prisma.networkMembership.findMany({
    where: { networkId, ...NETWORK_PROJECTION_MEMBERSHIP_WHERE },
    include: {
      community: { select: { id: true, name: true } },
      childNetwork: { select: { id: true, name: true } },
    },
  });
}

/** Networks a community is an ACTIVE member of, only while each network is PUBLIC + APPROVED + live (D2 A). */
export async function loadProjectedCommunityNetworks(communityId: string) {
  const rows = await prisma.networkMembership.findMany({
    where: { communityId, status: 'ACTIVE', network: { is: NETWORK_PROJECTION_CHILD_WHERE } },
    select: { network: { select: { id: true, name: true, type: true } } },
  });
  return rows.map((m) => m.network);
}
