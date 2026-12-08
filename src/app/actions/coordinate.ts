'use server';
import { flattenError } from 'zod';
import { revalidateTag } from 'next/cache';
import prisma, { Prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { redactHiddenCardFields } from '@/lib/profile-exposure';
import {
  createInitiativeSchema,
  moveInitiativeStateSchema,
  addInitiativeRoleSchema,
  addInitiativeUpdateSchema,
  submitRetrospectiveSchema,
  createBacklogItemSchema,
  INITIATIVE_STATE_TRANSITIONS,
  type CreateInitiativeInput,
  type MoveInitiativeStateInput,
  type AddInitiativeRoleInput,
  type AddInitiativeUpdateInput,
  type SubmitRetrospectiveInput,
  type CreateBacklogItemInput,
} from '@/lib/validations/coordinate';
import {
  initiativeTag,
  CACHE_TAG_INITIATIVES,
  CACHE_TAG_BACKLOG,
} from '@/lib/cache-tags';
import type { ApiResponse } from '@/types/modalities';
import { runAction } from '@/lib/server-action-wrapper';
import { getCommunityRole } from '@/lib/permissions/community';
import { canAccessBoard, boardAccessConditions } from '@/lib/permissions/board';
import { pickProvidedKeys } from '@/lib/pick-provided-keys';
import { reflectionRequestNotificationText } from '@/lib/forward-reciprocity-notification';

// ─────────────────────────────────────────
// INITIATIVE CRUD
// ─────────────────────────────────────────

// AUDIT-20260628-002: verify caller access to a caller-supplied board/community before
// (re)associating an initiative with it. Shared by create + edit so the gate can't drift.
async function canAssignInitiativeTargets(
  userId: string,
  targets: { boardId?: string | null; communityId?: string | null },
): Promise<boolean> {
  if (targets.boardId) {
    const board = await prisma.board.findUnique({
      where: { id: targets.boardId },
      select: { id: true, scope: true, visibility: true, ownerId: true, communityId: true },
    });
    if (!board || !(await canAccessBoard(userId, board))) return false;
  }
  if (targets.communityId) {
    if (!(await getCommunityRole(userId, targets.communityId))) return false;
  }
  return true;
}

// Read visibility for one initiative: its creator, anyone who can access its board, or an
// active member of its community. Mirrors getBoardAction's canAccessBoard gate.
async function initiativeVisibleToViewer(
  initiative: {
    createdById: string;
    communityId: string | null;
    Board: { id: string; scope: string; visibility: string; ownerId: string | null; communityId: string | null } | null;
  },
  userId: string | null,
): Promise<boolean> {
  if (userId != null && initiative.createdById === userId) return true;
  if (initiative.Board != null && (await canAccessBoard(userId, initiative.Board))) return true;
  if (initiative.communityId != null && userId != null) {
    return (await getCommunityRole(userId, initiative.communityId)) != null;
  }
  return false;
}

export async function createInitiativeAction(
  input: CreateInitiativeInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createInitiativeAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = createInitiativeSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  // AUDIT-20260628-002: boardId/communityId are caller-supplied — verify access before
  // planting an initiative onto them (private-board planting / non-member community).
  if (!(await canAssignInitiativeTargets(auth.data.id, parsed.data))) {
    return { success: false, error: 'Unauthorized' };
  }

  const initiative = await prisma.initiative.create({
    data: {
      ...parsed.data,
      createdById: auth.data.id,
      state: 'IMAGINED',
    },
    select: { id: true },
  });

  // Auto-add creator as COORDINATOR
  await prisma.initiativeRole.create({
    data: {
      initiativeId: initiative.id,
      userId: auth.data.id,
      roleType: 'COORDINATOR',
      contributionType: 'Initiative creator',
    },
  });

  revalidateTag(CACHE_TAG_INITIATIVES, 'default');
  return { success: true, data: initiative };
  });
}

export async function editInitiativeAction(
  id: string,
  input: Partial<CreateInitiativeInput>,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('editInitiativeAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const initiative = await prisma.initiative.findUnique({
    where: { id },
    select: { createdById: true, state: true },
  });
  if (!initiative) return { success: false, error: 'Not found' };

  // Only creator or coordinators can edit
  const isCreator = initiative.createdById === auth.data.id;
const isCoordinator = await prisma.initiativeRole.findFirst({
		where: { initiativeId: id, userId: auth.data.id, roleType: 'COORDINATOR', leftAt: null },
		select: { id: true },
	});
  if (!isCreator && !isCoordinator) return { success: false, error: 'Unauthorized' };

  // Validate + whitelist: `input` is a raw RPC param — writing it directly would let a
  // caller set server-controlled fields (createdById/state/assigneeId) on the model.
  // `createInitiativeSchema.partial()` strips everything not in the create contract.
  const parsed = createInitiativeSchema.partial().safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  // AUDIT-20260628-002 parity for the edit path — re-verify caller access to any relocated
  // board/community (else a coordinator could move the initiative onto a private board).
  if (!(await canAssignInitiativeTargets(auth.data.id, parsed.data))) {
    return { success: false, error: 'Unauthorized' };
  }

  await prisma.initiative.update({ where: { id }, data: pickProvidedKeys(parsed.data, input) });

  revalidateTag(initiativeTag(id), 'default');
  return { success: true, data: { id } };
  });
}

async function checkWipLimit(
  boardId: string,
  toState: string,
): Promise<string | null> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { wipLimits: true },
  });
  if (!board?.wipLimits) return null;

  const wipLimits = board.wipLimits as Record<string, number | null>;
  const limit = wipLimits[toState];
  if (limit === null || limit === undefined) return null;

  const currentCount = await prisma.initiative.count({
    where: { boardId, state: toState as never },
  });
  if (currentCount >= limit) {
    return `WIP limit reached for ${toState} (max: ${limit})`;
  }
  return null;
}

export async function moveInitiativeStateAction(
  input: MoveInitiativeStateInput,
): Promise<ApiResponse<void>> {
  return runAction('moveInitiativeStateAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = moveInitiativeStateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  const initiative = await prisma.initiative.findUnique({
    where: { id: parsed.data.initiativeId },
    select: { state: true, createdById: true, boardId: true },
  });
  if (!initiative) return { success: false, error: 'Initiative not found' };

  const allowedNext = INITIATIVE_STATE_TRANSITIONS[initiative.state as keyof typeof INITIATIVE_STATE_TRANSITIONS] ?? [];
  if (!allowedNext.includes(parsed.data.toState)) {
    return {
      success: false,
      error: `Cannot transition from ${initiative.state} to ${parsed.data.toState}`,
    };
  }

  if (initiative.boardId && parsed.data.toState !== initiative.state) {
    const wipError = await checkWipLimit(initiative.boardId, parsed.data.toState);
    if (wipError) return { success: false, error: wipError };
  }

  const isCreator = initiative.createdById === auth.data.id;
  const isCoordinator = await prisma.initiativeRole.findFirst({
    where: {
      initiativeId: parsed.data.initiativeId,
      userId: auth.data.id,
      roleType: 'COORDINATOR',
      leftAt: null,
    },
    select: { id: true },
  });
  if (!isCreator && !isCoordinator) return { success: false, error: 'Unauthorized' };

  const updateData: Record<string, unknown> = { state: parsed.data.toState };

  if (parsed.data.toState === 'COMPLETED') {
    updateData.completedAt = new Date();
  }
  if (parsed.data.toState === 'ARCHIVED') {
    updateData.archivedAt = new Date();
    updateData.archiveReason = parsed.data.archiveReason;
  }
  if (parsed.data.toState === 'INTEGRATING') {
    const coordinators = await prisma.initiativeRole.findMany({
    where: {
      initiativeId: parsed.data.initiativeId,
      roleType: { in: ['COORDINATOR', 'STEWARD'] },
      leftAt: null,
    },
    select: { userId: true },
    take: 50,
  });
    await Promise.all(
      coordinators.map(async (r) =>
        prisma.notification.create({
          data: {
            userId: r.userId,
            type: 'ENGAGEMENT_COMPLETE_FEEDBACK',
            ...(await reflectionRequestNotificationText(r.userId, 'retrospective')),
            link: `/tasks/initiative/${parsed.data.initiativeId}`,
          },
        }),
      ),
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.initiative.update({
      where: { id: parsed.data.initiativeId },
      data: updateData,
    });

    if (parsed.data.toState === 'IN_PROGRESS') {
      await tx.taskMetric.upsert({
        where: { initiativeId: parsed.data.initiativeId },
        create: {
          initiativeId: parsed.data.initiativeId,
          startedAt: new Date(),
        },
        update: {
          startedAt: new Date(),
        },
      });
    }

    if (parsed.data.toState === 'COMPLETED') {
      const initiative = await tx.initiative.findUnique({
        where: { id: parsed.data.initiativeId },
        select: { createdAt: true },
      });
      if (initiative) {
        const now = new Date();
        const leadTimeHours = Math.floor(
          (now.getTime() - initiative.createdAt.getTime()) / (1000 * 60 * 60),
        );

        const existingMetric = await tx.taskMetric.findUnique({
          where: { initiativeId: parsed.data.initiativeId },
          select: { startedAt: true },
        });

        let cycleTimeHours: number | null = null;
        let waitTimeHours: number | null = null;

        if (existingMetric?.startedAt) {
          cycleTimeHours = Math.floor(
            (now.getTime() - existingMetric.startedAt.getTime()) / (1000 * 60 * 60),
          );
          waitTimeHours = leadTimeHours - cycleTimeHours;
        }

        await tx.taskMetric.upsert({
          where: { initiativeId: parsed.data.initiativeId },
          create: {
            initiativeId: parsed.data.initiativeId,
            startedAt: existingMetric?.startedAt,
            completedAt: now,
            cycleTime: cycleTimeHours,
            leadTime: leadTimeHours,
            waitTime: waitTimeHours,
          },
          update: {
            completedAt: now,
            cycleTime: cycleTimeHours,
            leadTime: leadTimeHours,
            waitTime: waitTimeHours,
          },
        });
      }
    }
  });

  revalidateTag(initiativeTag(parsed.data.initiativeId), 'default');
  revalidateTag(CACHE_TAG_INITIATIVES, 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// ROLES
// ─────────────────────────────────────────

export async function addInitiativeRoleAction(
  input: AddInitiativeRoleInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('addInitiativeRoleAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = addInitiativeRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  // AUDIT-20260628-001: this writes a role with a caller-supplied initiativeId and a
  // caller-chosen roleType. COORDINATOR is the privilege source consumed by
  // editInitiativeAction / moveInitiativeStateAction, so self-granting it is a privilege
  // escalation. Non-privileged roles (CONTRIBUTOR, STEWARD, …) remain openly self-joinable
  // (an intended participation flow); COORDINATOR requires the caller to already be the
  // initiative creator or an active COORDINATOR (mirror the editInitiativeAction gate).
  if (parsed.data.roleType === 'COORDINATOR') {
    const initiative = await prisma.initiative.findUnique({
      where: { id: parsed.data.initiativeId },
      select: { createdById: true },
    });
    if (!initiative) return { success: false, error: 'Not found' };
    const isCreator = initiative.createdById === auth.data.id;
    const isCoordinator = await prisma.initiativeRole.findFirst({
      where: { initiativeId: parsed.data.initiativeId, userId: auth.data.id, roleType: 'COORDINATOR', leftAt: null },
      select: { id: true },
    });
    if (!isCreator && !isCoordinator) return { success: false, error: 'Unauthorized' };
  }

  const role = await prisma.initiativeRole.create({
    data: {
      initiativeId: parsed.data.initiativeId,
      userId: auth.data.id,
      roleType: parsed.data.roleType as never,
      contributionType: parsed.data.contributionType,
    },
    select: { id: true },
  });

  revalidateTag(initiativeTag(parsed.data.initiativeId), 'default');
  return { success: true, data: role };
  });
}

export async function removeInitiativeRoleAction(roleId: string): Promise<ApiResponse<void>> {
  return runAction('removeInitiativeRoleAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const role = await prisma.initiativeRole.findUnique({
    where: { id: roleId },
    select: { userId: true, initiativeId: true },
  });
  if (!role || role.userId !== auth.data.id) return { success: false, error: 'Not found' };

  await prisma.initiativeRole.update({
    where: { id: roleId },
    data: { leftAt: new Date() },
  });

  revalidateTag(initiativeTag(role.initiativeId), 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// UPDATES (narrative stream)
// ─────────────────────────────────────────

export async function addInitiativeUpdateAction(
  input: AddInitiativeUpdateInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('addInitiativeUpdateAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = addInitiativeUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  // Any role member can post an update
const hasRole = await prisma.initiativeRole.findFirst({
		where: { initiativeId: parsed.data.initiativeId, userId: auth.data.id, leftAt: null },
		select: { id: true },
	});
  if (!hasRole) {
    return { success: false, error: 'You must have a role in this initiative to post updates' };
  }

  const update = await prisma.initiativeUpdate.create({
    data: {
      initiativeId: parsed.data.initiativeId,
      authorId: auth.data.id,
      narrative: parsed.data.narrative,
      whatShifting: parsed.data.whatShifting ?? null,
      whatHard: parsed.data.whatHard ?? null,
      helpNeeded: parsed.data.helpNeeded ?? null,
    },
    select: { id: true },
  });

  revalidateTag(initiativeTag(parsed.data.initiativeId), 'default');
  return { success: true, data: update };
  });
}

// ─────────────────────────────────────────
// RETROSPECTIVE
// ─────────────────────────────────────────

export async function submitRetrospectiveAction(
  input: SubmitRetrospectiveInput,
): Promise<ApiResponse<void>> {
  return runAction('submitRetrospectiveAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = submitRetrospectiveSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

const initiative = await prisma.initiative.findUnique({
		where: { id: parsed.data.initiativeId },
		select: {
			id: true,
			state: true,
			retrospective: { select: { id: true } },
		},
	});
  if (!initiative) return { success: false, error: 'Initiative not found' };
  if (!['INTEGRATING', 'COMPLETED'].includes(initiative.state)) {
    return { success: false, error: 'Retrospective requires initiative to be in INTEGRATING or COMPLETED state' };
  }
  if (initiative.retrospective) {
    return { success: false, error: 'Retrospective already submitted' };
  }

  // Only coordinators/stewards can submit
const hasRole = await prisma.initiativeRole.findFirst({
		where: {
			initiativeId: parsed.data.initiativeId,
			userId: auth.data.id,
			roleType: { in: ['COORDINATOR', 'STEWARD'] },
			leftAt: null,
		},
		select: { id: true },
	});
  if (!hasRole) return { success: false, error: 'Only coordinators or stewards can submit retrospectives' };

  await prisma.initiativeRetrospective.create({
    data: {
      initiativeId: parsed.data.initiativeId,
      publicNarrative: parsed.data.publicNarrative,
    },
  });

  revalidateTag(initiativeTag(parsed.data.initiativeId), 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// BACKLOG
async function canAccessBacklogItem(userId: string, item: { communityId: string | null }): Promise<boolean> {
  if (!item.communityId) return true;
  const membership = await prisma.communityMember.findFirst({
    where: { communityId: item.communityId, userId, status: 'ACTIVE' },
    select: { id: true },
  });
  return !!membership;
}

async function getBacklogCommunityIdsForUser(userId: string): Promise<string[]> {
  const memberships = await prisma.communityMember.findMany({
    where: { userId, status: 'ACTIVE' },
    take: 500,
    // Accepted truncation: oldest memberships keep backlog access under
    // pathological >500 membership counts; order is deterministic.
    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
    select: { communityId: true },
  });
  return memberships.map((membership) => membership.communityId);
}
// ─────────────────────────────────────────

export async function createBacklogItemAction(
  input: CreateBacklogItemInput,
): Promise<ApiResponse<{ id: string }>> {
  return runAction('createBacklogItemAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const parsed = createBacklogItemSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, errors: flattenError(parsed.error).fieldErrors };
  }

  if (parsed.data.communityId) {
    const canCreateInCommunity = await canAccessBacklogItem(auth.data.id, { communityId: parsed.data.communityId });
    if (!canCreateInCommunity) return { success: false, error: 'Not a member of this community' };
  }

  const item = await prisma.backlogItem.create({
    data: { ...parsed.data, createdById: auth.data.id },
    select: { id: true },
  });

  revalidateTag(CACHE_TAG_BACKLOG, 'default');
  return { success: true, data: item };
  });
}

export async function flagBacklogResonanceAction(backlogItemId: string): Promise<ApiResponse<void>> {
  return runAction('flagBacklogResonanceAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const item = await prisma.backlogItem.findUnique({
    where: { id: backlogItemId },
    select: { communityId: true },
  });
  if (!item || !(await canAccessBacklogItem(auth.data.id, item))) {
    return { success: false, error: 'Backlog item not found' };
  }

  const existing = await prisma.backlogResonance.findUnique({
    where: { backlogItemId_userId: { backlogItemId, userId: auth.data.id } },
    select: { id: true },
  });
  if (existing) return { success: true, data: undefined };

  await prisma.$transaction(async (tx) => {
    await tx.backlogResonance.create({
      data: { backlogItemId, userId: auth.data.id },
    });
    await tx.backlogItem.update({
      where: { id: backlogItemId },
      data: { communityResonance: { increment: 1 } },
    });
  });

  revalidateTag(CACHE_TAG_BACKLOG, 'default');
  return { success: true, data: undefined };
  });
}

export async function unflagBacklogResonanceAction(backlogItemId: string): Promise<ApiResponse<void>> {
  return runAction('unflagBacklogResonanceAction', async () => {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return { success: false, error: 'Unauthorized' };

  const item = await prisma.backlogItem.findUnique({
    where: { id: backlogItemId },
    select: { communityId: true },
  });
  if (!item || !(await canAccessBacklogItem(auth.data.id, item))) {
    return { success: false, error: 'Backlog item not found' };
  }

  const existing = await prisma.backlogResonance.findUnique({
    where: { backlogItemId_userId: { backlogItemId, userId: auth.data.id } },
    select: { id: true },
  });
  if (!existing) return { success: false, error: 'Resonance not found' };

  await prisma.$transaction(async (tx) => {
    await tx.backlogResonance.delete({
      where: { backlogItemId_userId: { backlogItemId, userId: auth.data.id } },
    });
    await tx.backlogItem.updateMany({
      where: { id: backlogItemId, communityResonance: { gt: 0 } },
      data: { communityResonance: { decrement: 1 } },
    });
  });

  revalidateTag(CACHE_TAG_BACKLOG, 'default');
  return { success: true, data: undefined };
  });
}

// ─────────────────────────────────────────
// QUERIES
// ─────────────────────────────────────────

// List visibility: initiatives on a board the viewer can access, plus the viewer's own and
// community-scoped initiatives they actively belong to. Mirrors board-scan.ts so a list
// read cannot leak private/community-internal initiatives platform-wide.
async function initiativeListVisibilityFilter(userId: string | null): Promise<Prisma.InitiativeWhereInput[]> {
  const boardAccess = await boardAccessConditions(userId);
  const memberCommunityIds = userId
    ? (await prisma.communityMember.findMany({
        where: { userId, status: 'ACTIVE' },
        take: 500,
        // Accepted truncation: oldest memberships keep initiative visibility
        // under pathological >500 membership counts; order is deterministic.
        orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
        select: { communityId: true },
      })).map((m) => m.communityId)
    : [];
  const or: Prisma.InitiativeWhereInput[] = [{ Board: { deletedAt: null, OR: boardAccess } }];
  if (userId) or.push({ createdById: userId });
  if (memberCommunityIds.length > 0) or.push({ communityId: { in: memberCommunityIds } });
  return or;
}

export async function getInitiativesAction(filters?: {
state?: string;
communityId?: string;
}) {
const auth = await getCurrentUser();
const userId = auth.success && auth.data ? auth.data.id : null;
const visibilityOr = await initiativeListVisibilityFilter(userId);

// Validate the caller-supplied state filter against the InitiativeState enum and
// COMBINE it with the ARCHIVED exclusion (in + notIn): a later spread key would
// REPLACE `notIn` and re-list archived initiatives. An explicit ARCHIVED request
// yields { in: [ARCHIVED], notIn: [ARCHIVED] } (empty set); an invalid value falls
// back to the default exclusion. The exclusion is re-asserted in every branch.
const stateFilter = moveInitiativeStateSchema.shape.toState.safeParse(filters?.state);
const stateWhere = stateFilter.success
  ? { in: [stateFilter.data], notIn: ['ARCHIVED'] }
  : { notIn: ['ARCHIVED'] };

const initiatives = await prisma.initiative.findMany({
where: {
state: stateWhere as never,
...(filters?.communityId ? { communityId: filters.communityId } : {}),
OR: visibilityOr,
},
select: {
id: true,
title: true,
description: true,
why: true,
state: true,
createdAt: true,
updatedAt: true,
createdBy: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } },
roles: {
where: { leftAt: null },
select: {
id: true,
roleType: true,
contributionType: true,
user: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } }
},
},
_count: { select: { updates: true } },
retrospective: { select: { id: true } },
},
orderBy: { updatedAt: 'desc' },
take: 100,
});
// AUDIT-20261205-006: clear the card fields each creator and role holder hid (own card exempt).
return initiatives.map((i) => ({
  ...i,
  createdBy: redactHiddenCardFields(i.createdBy, userId),
  roles: i.roles.map((r) => ({ ...r, user: redactHiddenCardFields(r.user, userId) })),
}));
}

export async function getInitiativeAction(id: string) {
const auth = await getCurrentUser();
const userId = auth.success && auth.data ? auth.data.id : null;

const initiative = await prisma.initiative.findUnique({
where: { id },
select: {
id: true,
title: true,
description: true,
why: true,
state: true,
createdAt: true,
updatedAt: true,
createdById: true,
communityId: true,
Board: { select: { id: true, scope: true, visibility: true, ownerId: true, communityId: true } },
createdBy: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } },
roles: {
where: { leftAt: null },
select: {
id: true,
roleType: true,
contributionType: true,
user: { select: { id: true, name: true, displayName: true, profilePhoto: true, federationSettings: true } }
},
},
updates: {
select: {
id: true,
narrative: true,
whatShifting: true,
whatHard: true,
helpNeeded: true,
createdAt: true,
author: { select: { id: true, name: true, profilePhoto: true, federationSettings: true } }
},
orderBy: { createdAt: 'desc' },
},
retrospective: { select: { id: true, publicNarrative: true } },
},
});

if (!initiative) return null;

// Visibility gate — return a board/community-scoped initiative only to authorized viewers.
// Otherwise 404 (don't leak existence).
if (!(await initiativeVisibleToViewer(initiative, userId))) return null;

// AUDIT-20261205-006: clear the card fields each creator, role holder and update author hid.
return {
  ...initiative,
  createdBy: redactHiddenCardFields(initiative.createdBy, userId),
  roles: initiative.roles.map((r) => ({ ...r, user: redactHiddenCardFields(r.user, userId) })),
  updates: initiative.updates.map((u) => ({ ...u, author: redactHiddenCardFields(u.author, userId) })),
};
}

export async function getBacklogAction(communityId?: string) {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) return [];

  const communityIds = await getBacklogCommunityIdsForUser(auth.data.id);
  if (communityId && !communityIds.includes(communityId)) return [];

  return prisma.backlogItem.findMany({
    where: communityId
      ? { communityId }
      : { OR: [{ communityId: null }, { communityId: { in: communityIds } }] },
		select: {
			id: true,
			title: true,
			description: true,
			communityResonance: true,
			createdAt: true,
			createdBy: { select: { id: true, name: true } },
			_count: { select: { resonances: true } },
		},
		orderBy: { communityResonance: 'desc' },
		take: 100,
	});
}
