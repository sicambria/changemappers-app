'use server';

// NGO umbrella network actions: create/update/archive a network, and the
// request → decide → leave affiliation flow. A network's member is EITHER a
// Community (org) XOR another Network (network-of-networks); both sides must
// consent (member requests, umbrella accepts). See docs/plans Phase 1.
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage, localizeActionZodError } from '@/lib/action-result-i18n';
import { z } from 'zod';
import prisma, { AuditAction, NetworkType, NetworkMemberRole } from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import { revalidatePath } from 'next/cache';
import { createAuditLog } from '@/lib/audit';
import {
  assertCanEditCommunity,
  assertCanEditNetwork,
  assertCanManageNetworkMembership,
  canEditCommunity,
  canEditNetwork,
  canManageNetworkMembership,
  type PermissionActor,
} from '@/lib/permissions';
import { rateLimitAsync } from '@/lib/rate-limit';
import { isPrismaUniqueConstraintError } from '@/lib/auth-schemas';
import type { ApiResponse } from '@/types/common';

const createNetworkSchema = z.object({
  name: z.string().min(2, 'network.validation.nameMin').max(120, 'network.validation.nameMax'),
  description: z.string().max(2000, 'network.validation.descriptionMax').optional(),
  type: z.enum(NetworkType),
  website: z.url('network.validation.websiteUrl').max(300).optional().or(z.literal('')),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

const updateNetworkSchema = createNetworkSchema.partial();

const requestMembershipSchema = z
  .object({
    networkId: z.string().min(1),
    communityId: z.string().min(1).optional(),
    childNetworkId: z.string().min(1).optional(),
    role: z.enum(NetworkMemberRole).default(NetworkMemberRole.MEMBER),
  })
  .refine((d) => (d.communityId ? 1 : 0) + (d.childNetworkId ? 1 : 0) === 1, {
    message: 'network.validation.memberXor',
    path: ['communityId'],
  });

const decideMembershipSchema = z.object({
  membershipId: z.string().min(1),
  decision: z.enum(['ACCEPT', 'DECLINE']),
});

function actorOf(user: { id: string; isAdmin?: boolean | null }): PermissionActor {
  return { id: user.id, isAdmin: user.isAdmin ?? false };
}

/**
 * Would nesting `childNetworkId` under `parentNetworkId` create a cycle?
 * True iff the parent is already a (transitive) descendant of the child.
 * Bounded by a visited-set so malformed existing data cannot loop forever.
 */
// Paginated level drain for the cycle check below: a bare per-level take
// could silently miss an edge and return a false no-cycle, so every page is
// read via cursor.
async function fetchNetworkLevelEdges(frontier: string[]): Promise<{ id: string; childNetworkId: string | null }[]> {
  const edges: { id: string; childNetworkId: string | null }[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await prisma.networkMembership.findMany({
      where: { networkId: { in: frontier }, childNetworkId: { not: null }, status: { in: ['PENDING', 'ACTIVE'] } },
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: 500,
      select: { id: true, childNetworkId: true },
    });
    edges.push(...page);
    if (page.length < 500) break;
    cursor = page.at(-1)!.id;
  }
  return edges;
}

async function wouldCreateNetworkCycle(parentNetworkId: string, childNetworkId: string): Promise<boolean> {
  if (parentNetworkId === childNetworkId) return true;
  const visited = new Set<string>();
  let frontier = [childNetworkId];
  while (frontier.length > 0) {
    const edges = await fetchNetworkLevelEdges(frontier);
    const next: string[] = [];
    for (const edge of edges) {
      const id = edge.childNetworkId;
      if (!id || visited.has(id)) continue;
      if (id === parentNetworkId) return true;
      visited.add(id);
      next.push(id);
    }
    frontier = next;
  }
  return false;
}

export async function createNetworkAction(data: z.infer<typeof createNetworkSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    const rl = await rateLimitAsync(`network_create_${userId}`, 10, 3600000);
    if (!rl.success) return { success: false, error: await localizeActionMessage('network.rateLimited') };

    const validated = createNetworkSchema.parse(data);
    const network = await prisma.network.create({
      data: {
        name: validated.name,
        description: validated.description,
        type: validated.type,
        website: validated.website || null,
        latitude: validated.latitude,
        longitude: validated.longitude,
        ownerId: userId,
      },
      select: { id: true, name: true, type: true },
    });
    await createAuditLog({ userId, action: AuditAction.CREATE, entityType: 'Network', entityId: network.id, newState: { name: network.name, type: network.type } });
    revalidatePath('/networks');
    revalidatePath('/graph');
    return { success: true, data: { id: network.id } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('createNetworkAction error', e);
    return { success: false, error: await localizeActionMessage('network.createFailed') };
  }
}

export async function updateNetworkAction(networkId: string, data: z.infer<typeof updateNetworkSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    if (!(await networkExists(networkId))) return { success: false, error: await localizeActionMessage('network.notFound') };
    try {
      await assertCanEditNetwork(actorOf(currentUser.data.user), networkId);
    } catch {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }
    const validated = updateNetworkSchema.parse(data);
    await prisma.network.update({
      where: { id: networkId },
      data: { ...validated, website: validated.website === '' ? null : validated.website },
    });
    await createAuditLog({ userId, action: AuditAction.UPDATE, entityType: 'Network', entityId: networkId, newState: validated });
    revalidatePath('/networks');
    revalidatePath(`/networks/${networkId}`);
    return { success: true, data: { id: networkId } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('updateNetworkAction error', e);
    return { success: false, error: await localizeActionMessage('network.updateFailed') };
  }
}

export async function archiveNetworkAction(networkId: string): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    if (!(await networkExists(networkId))) return { success: false, error: await localizeActionMessage('network.notFound') };
    try {
      await assertCanEditNetwork(actorOf(currentUser.data.user), networkId);
    } catch {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }
    await prisma.network.update({ where: { id: networkId }, data: { deletedAt: new Date() } });
    await createAuditLog({ userId, action: AuditAction.SOFT_DELETE, entityType: 'Network', entityId: networkId });
    revalidatePath('/networks');
    revalidatePath('/graph');
    return { success: true, data: { id: networkId } };
  } catch (e: unknown) {
    logActionError('archiveNetworkAction error', e);
    return { success: false, error: await localizeActionMessage('network.updateFailed') };
  }
}

async function networkExists(networkId: string): Promise<boolean> {
  const n = await prisma.network.findFirst({ where: { id: networkId, deletedAt: null }, select: { id: true } });
  return n !== null;
}

/** Authorize the request against the member being added, then guard nesting cycles. */
async function authorizeAndGuardMember(
  actor: PermissionActor,
  input: { networkId: string; communityId?: string; childNetworkId?: string },
): Promise<{ success: false; error: string } | null> {
  if (input.communityId) {
    try {
      await assertCanEditCommunity(actor, input.communityId);
    } catch {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }
    return null;
  }
  // childNetwork branch
  try {
    await assertCanEditNetwork(actor, input.childNetworkId!);
  } catch {
    return { success: false, error: await localizeActionMessage('common.forbidden') };
  }
  if (await wouldCreateNetworkCycle(input.networkId, input.childNetworkId!)) {
    return { success: false, error: await localizeActionMessage('network.cycleDetected') };
  }
  return null;
}

/**
 * Re-opens a DECLINED or LEFT row for the pair, otherwise creates one. Null means the pair
 * already has a pending or active row, including one a concurrent request just wrote.
 * No wrapping transaction: a unique violation would abort it.
 */
async function openMembershipRequest(
  input: z.output<typeof requestMembershipSchema>,
  requestedById: string,
): Promise<{ id: string } | null> {
  const { networkId, communityId, childNetworkId, role } = input;
  const pair = communityId ? { networkId, communityId } : { networkId, childNetworkId: childNetworkId! };
  const [reopened] = await prisma.networkMembership.updateManyAndReturn({
    where: { ...pair, status: { in: ['DECLINED', 'LEFT'] } },
    data: { status: 'PENDING', requestedById },
    select: { id: true },
  });
  if (reopened) return reopened;
  try {
    return await prisma.networkMembership.create({ data: { ...pair, role, status: 'PENDING', requestedById }, select: { id: true } });
  } catch (e: unknown) {
    if (isPrismaUniqueConstraintError(e)) return null;
    throw e;
  }
}

export async function requestNetworkMembershipAction(data: z.input<typeof requestMembershipSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    const validated = requestMembershipSchema.parse(data);
    if (!(await networkExists(validated.networkId))) return { success: false, error: await localizeActionMessage('network.notFound') };

    const denied = await authorizeAndGuardMember(actorOf(currentUser.data.user), validated);
    if (denied) return denied;

    const membership = await openMembershipRequest(validated, userId);
    if (!membership) return { success: false, error: await localizeActionMessage('network.membershipAlreadyOpen') };
    await createAuditLog({ userId, action: AuditAction.CREATE, entityType: 'NetworkMembership', entityId: membership.id });
    revalidatePath(`/networks/${validated.networkId}`);
    return { success: true, data: { id: membership.id } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('requestNetworkMembershipAction error', e);
    return { success: false, error: await localizeActionMessage('network.membershipFailed') };
  }
}

/**
 * A decision only applies to a currently PENDING request (a LEFT/DECLINED/ACTIVE row must be
 * re-requested by the member side), and ACCEPT re-runs the cycle guard because the graph may
 * have changed since the request was made (AUDIT-20261103-017).
 */
async function validateDecisionTarget(
  membership: { networkId: string; childNetworkId: string | null; status: string },
  decision: 'ACCEPT' | 'DECLINE',
): Promise<{ success: false; error: string } | null> {
  if (membership.status !== 'PENDING') {
    return { success: false, error: await localizeActionMessage('network.membershipNotPending') };
  }
  if (decision === 'ACCEPT' && membership.childNetworkId
    && (await wouldCreateNetworkCycle(membership.networkId, membership.childNetworkId))) {
    return { success: false, error: await localizeActionMessage('network.cycleDetected') };
  }
  return null;
}

/**
 * Atomic PENDING -> decided transition: a concurrent leave/decision that already moved the
 * row makes count 0, so it can never be overwritten (AUDIT-20261103-017).
 */
async function applyPendingDecision(membershipId: string, decision: 'ACCEPT' | 'DECLINE'): Promise<boolean> {
  const { count } = await prisma.networkMembership.updateMany({
    where: { id: membershipId, status: 'PENDING' },
    data: { status: decision === 'ACCEPT' ? 'ACTIVE' : 'DECLINED' },
  });
  return count > 0;
}

export async function decideNetworkMembershipAction(data: z.infer<typeof decideMembershipSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    const { membershipId, decision } = decideMembershipSchema.parse(data);
    const membership = await prisma.networkMembership.findUnique({
      where: { id: membershipId },
      select: { id: true, networkId: true, childNetworkId: true, status: true },
    });
    if (!membership) return { success: false, error: await localizeActionMessage('network.membershipNotFound') };
    try {
      await assertCanManageNetworkMembership(actorOf(currentUser.data.user), membership.networkId);
    } catch {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }
    const staleOrCyclic = await validateDecisionTarget(membership, decision);
    if (staleOrCyclic) return staleOrCyclic;
    if (!(await applyPendingDecision(membershipId, decision))) {
      return { success: false, error: await localizeActionMessage('network.membershipNotPending') };
    }
    await createAuditLog({ userId, action: decision === 'ACCEPT' ? AuditAction.MEMBERSHIP_JOIN : AuditAction.UPDATE, entityType: 'NetworkMembership', entityId: membershipId });
    revalidatePath(`/networks/${membership.networkId}`);
    revalidatePath('/graph');
    return { success: true, data: { id: membershipId } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('decideNetworkMembershipAction error', e);
    return { success: false, error: await localizeActionMessage('network.membershipFailed') };
  }
}

export async function leaveNetworkAction(membershipId: string): Promise<ApiResponse<{ id: string }>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: await localizeActionMessage('common.loginRequired') };
    }
    const userId = currentUser.data.user.id;
    const membership = await prisma.networkMembership.findUnique({
      where: { id: membershipId },
      select: { id: true, networkId: true, communityId: true, childNetworkId: true },
    });
    if (!membership) return { success: false, error: await localizeActionMessage('network.membershipNotFound') };
    if (!(await canLeaveMembership(actorOf(currentUser.data.user), membership))) {
      return { success: false, error: await localizeActionMessage('common.forbidden') };
    }
    const { count } = await prisma.networkMembership.updateMany({
      where: { id: membershipId, status: { in: ['PENDING', 'ACTIVE'] } },
      data: { status: 'LEFT' },
    });
    if (count === 0) return { success: false, error: await localizeActionMessage('network.membershipNotOpen') };
    await createAuditLog({ userId, action: AuditAction.MEMBERSHIP_LEAVE, entityType: 'NetworkMembership', entityId: membershipId });
    revalidatePath(`/networks/${membership.networkId}`);
    revalidatePath('/graph');
    return { success: true, data: { id: membershipId } };
  } catch (e: unknown) {
    logActionError('leaveNetworkAction error', e);
    return { success: false, error: await localizeActionMessage('network.membershipFailed') };
  }
}

/** Either the member side (org/child-network editor) or the umbrella owner may end a membership. */
async function canLeaveMembership(
  actor: PermissionActor,
  membership: { networkId: string; communityId: string | null; childNetworkId: string | null },
): Promise<boolean> {
  if (await canManageNetworkMembership(actor, membership.networkId)) return true;
  if (membership.communityId) return canEditCommunity(actor, membership.communityId);
  if (membership.childNetworkId) return canEditNetwork(actor, membership.childNetworkId);
  return false;
}
