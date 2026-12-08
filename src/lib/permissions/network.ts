import prisma from '@/lib/prisma';
import type { PermissionActor } from './community';

type PrismaLike = Pick<typeof prisma, 'network'>;

// P1: a user's authority over a network is ownership (or global admin). The
// NetworkMemberRole (MEMBER/COORDINATOR/STEWARD) describes a MEMBER ORG's role
// within the network, not a user's role, so it is not consulted here yet.
export async function getNetworkRole(userId: string, networkId: string, db: PrismaLike = prisma): Promise<'OWNER' | null> {
  const network = await db.network.findUnique({
    where: { id: networkId },
    select: { ownerId: true },
  });
  if (!network) return null;
  return network.ownerId === userId ? 'OWNER' : null;
}

export async function canEditNetwork(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) {
  if (actor.isAdmin === true) return true;
  return (await getNetworkRole(actor.id, networkId, db)) === 'OWNER';
}

// NOSONAR(S4144) — deliberately a separate predicate from canEditNetwork.
// Deciding membership requests (curating who joins the umbrella) is semantically
// distinct from editing the network's own attributes and must be free to diverge
// later without silently coupling the two authorization gates.
export async function canManageNetworkMembership(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) { // NOSONAR
  if (actor.isAdmin === true) return true;
  return (await getNetworkRole(actor.id, networkId, db)) === 'OWNER';
}

export async function assertCanEditNetwork(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) {
  if (!(await canEditNetwork(actor, networkId, db))) {
    throw new Error('Forbidden');
  }
}

export async function assertCanManageNetworkMembership(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) {
  if (!(await canManageNetworkMembership(actor, networkId, db))) {
    throw new Error('Forbidden');
  }
}

// NOSONAR(S4144) — deliberately a separate predicate from canEditNetwork / canManageNetworkMembership.
// Authoring a network's retrospectives and capturing its health snapshots (Phase 2 "see itself"
// surface) is a distinct authorization gate that must be free to diverge later (e.g. delegated to a
// COORDINATOR member) without silently coupling to network-attribute editing or member curation.
export async function canManageNetworkRetrospective(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) { // NOSONAR
  if (actor.isAdmin === true) return true;
  return (await getNetworkRole(actor.id, networkId, db)) === 'OWNER';
}

export async function assertCanManageNetworkRetrospective(actor: PermissionActor, networkId: string, db: PrismaLike = prisma) {
  if (!(await canManageNetworkRetrospective(actor, networkId, db))) {
    throw new Error('Forbidden');
  }
}
