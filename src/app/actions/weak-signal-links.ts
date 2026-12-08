'use server';

import { logActionError } from '@/lib/action-logger';
import { prisma, type Prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/app/actions/auth';
import { canContributeToInitiative, canModerateContent, getCommunityRole } from '@/lib/permissions';
import { boardAccessConditions } from '@/lib/permissions/board';
import { viewableCommunityWhere, type CommunityViewer } from '@/lib/viewable-community';
import type { ApiResponse } from '@/types/weak-signal';

export async function linkSignalToProject(
  signalId: string,
  projectId: string,
  note?: string
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const signal = await prisma.weakSignal.findUnique({
      where: { id: signalId },
      select: { id: true, deletedAt: true, createdById: true },
    });

    if (!signal || signal.deletedAt) {
      return { success: false, error: 'Signal not found' };
    }

    const userId = currentUser.data.user.id;
    const canModerate = canModerateContent(currentUser.data.user);
    if (signal.createdById !== userId && !canModerate) {
      return { success: false, error: 'Not authorized to link this signal' };
    }

    // AUDIT-20260613-002: the caller must also have a relationship with the
    // target initiative; a generic message avoids an existence oracle.
    const canLinkTarget = await canContributeToInitiative(currentUser.data.user, projectId);
    if (!canLinkTarget) {
      return { success: false, error: 'Project not found or not authorized' };
    }

    await prisma.signalProjectLink.upsert({
      where: { signalId_projectId: { signalId, projectId } },
      create: {
        signalId,
        projectId,
        linkedById: userId,
        note: note || null,
      },
      update: {
        note: note || null,
      },
    });

    revalidatePath(`/signals/${signalId}`);

    return { success: true, data: undefined };
  } catch (error: unknown) {
    logActionError('Error linking signal to project', error);
    return { success: false, error: 'Failed to link signal to project' };
  }
}

export async function unlinkSignalFromProject(
  signalId: string,
  projectId: string
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const signal = await prisma.weakSignal.findUnique({
      where: { id: signalId },
      select: { id: true, deletedAt: true, createdById: true },
    });

    if (!signal || signal.deletedAt) {
      return { success: false, error: 'Signal not found' };
    }

    const userId = currentUser.data.user.id;
    const canModerate = canModerateContent(currentUser.data.user);
    if (signal.createdById !== userId && !canModerate) {
      return { success: false, error: 'Not authorized to unlink this signal' };
    }

    // AUDIT-20260613-002: the original linker may always remove their own
    // link (e.g. after leaving the initiative); anyone else needs target-side
    // rights or moderation powers.
    const existingLink = await prisma.signalProjectLink.findUnique({
      where: { signalId_projectId: { signalId, projectId } },
      select: { linkedById: true },
    });
    if (!existingLink) {
      return { success: true, data: undefined };
    }
    const canUnlinkTarget =
      existingLink.linkedById === userId ||
      canModerate ||
      (await canContributeToInitiative(currentUser.data.user, projectId));
    if (!canUnlinkTarget) {
      return { success: false, error: 'Project not found or not authorized' };
    }

    await prisma.signalProjectLink.deleteMany({
      where: { signalId, projectId },
    });

    revalidatePath(`/signals/${signalId}`);

    return { success: true, data: undefined };
  } catch (error: unknown) {
    logActionError('Error unlinking signal from project', error);
    return { success: false, error: 'Failed to unlink signal from project' };
  }
}

export async function linkSignalToCommunity(
  signalId: string,
  communityId: string,
  note?: string
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const signal = await prisma.weakSignal.findUnique({
      where: { id: signalId },
      select: { id: true, deletedAt: true, createdById: true },
    });

    if (!signal || signal.deletedAt) {
      return { success: false, error: 'Signal not found' };
    }

    const userId = currentUser.data.user.id;
    const canModerate = canModerateContent(currentUser.data.user);
    if (signal.createdById !== userId && !canModerate) {
      return { success: false, error: 'Not authorized to link this signal' };
    }

    // AUDIT-20260613-002: linking requires an active membership in the target
    // community (any role) or moderation powers; a generic message avoids an
    // existence oracle for non-public communities.
    const communityRole = canModerate ? null : await getCommunityRole(userId, communityId);
    if (!canModerate && communityRole === null) {
      return { success: false, error: 'Community not found or not authorized' };
    }

    await prisma.signalCommunityLink.upsert({
      where: { signalId_communityId: { signalId, communityId } },
      create: {
        signalId,
        communityId,
        linkedById: userId,
        note: note || null,
      },
      update: {
        note: note || null,
      },
    });

    revalidatePath(`/signals/${signalId}`);

    return { success: true, data: undefined };
  } catch (error: unknown) {
    logActionError('Error linking signal to community', error);
    return { success: false, error: 'Failed to link signal to community' };
  }
}

export async function unlinkSignalFromCommunity(
  signalId: string,
  communityId: string
): Promise<ApiResponse<void>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const signal = await prisma.weakSignal.findUnique({
      where: { id: signalId },
      select: { id: true, deletedAt: true, createdById: true },
    });

    if (!signal || signal.deletedAt) {
      return { success: false, error: 'Signal not found' };
    }

    const userId = currentUser.data.user.id;
    const canModerate = canModerateContent(currentUser.data.user);
    if (signal.createdById !== userId && !canModerate) {
      return { success: false, error: 'Not authorized to unlink this signal' };
    }

    // AUDIT-20260613-002: the original linker may always remove their own
    // link; anyone else needs community membership or moderation powers.
    const existingLink = await prisma.signalCommunityLink.findUnique({
      where: { signalId_communityId: { signalId, communityId } },
      select: { linkedById: true },
    });
    if (!existingLink) {
      return { success: true, data: undefined };
    }
    const canUnlinkTarget =
      existingLink.linkedById === userId ||
      canModerate ||
      (await getCommunityRole(userId, communityId)) !== null;
    if (!canUnlinkTarget) {
      return { success: false, error: 'Community not found or not authorized' };
    }

    await prisma.signalCommunityLink.deleteMany({
      where: { signalId, communityId },
    });

    revalidatePath(`/signals/${signalId}`);

    return { success: true, data: undefined };
  } catch (error: unknown) {
    logActionError('Error unlinking signal from community', error);
    return { success: false, error: 'Failed to unlink signal from community' };
  }
}

/**
 * Admins pick from everything. Others pick from what they hold; a moderator also from what
 * the initiative list already shows them (owner decision 2026-12-05).
 */
async function pickerScope(user: { id: string; isAdmin?: boolean; isModerator?: boolean }): Promise<Prisma.InitiativeWhereInput> {
  if (user.isAdmin === true) return {};
  return {
    OR: [
      { createdById: user.id },
      { assigneeId: user.id },
      { roles: { some: { userId: user.id, leftAt: null } } },
      ...(canModerateContent(user) ? await visibleInitiativeClauses(user.id) : []),
    ],
  };
}

/** The initiative-list visibility rule: a readable board, or an active community membership. */
async function visibleInitiativeClauses(userId: string): Promise<Prisma.InitiativeWhereInput[]> {
  const boardAccess = await boardAccessConditions(userId);
  const memberships = await prisma.communityMember.findMany({
    where: { userId, status: 'ACTIVE' },
    take: 500,
    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
    select: { communityId: true },
  });
  return [
    { Board: { deletedAt: null, OR: boardAccess } },
    ...(memberships.length > 0 ? [{ communityId: { in: memberships.map((m) => m.communityId) } }] : []),
  ];
}

/**
 * AUDIT-20260613-023: bounded picker source for the signal→initiative link UI.
 * Admins list every initiative. Others list what they hold (creator, assignee, active
 * role); a moderator also lists what the initiative list already shows them (owner
 * decision 2026-12-05). A search filter and a hard cap apply on every path, so the
 * picker never dumps the whole table. Archived initiatives are excluded.
 * Server-side link authorization runs independently (AUDIT-20260613-002) and still lets
 * a moderator link any initiative by id; this only scopes what titles are listed.
 */
export async function listContributableInitiativesAction(input?: {
  query?: string;
  limit?: number;
}): Promise<ApiResponse<Array<{ id: string; name: string }>>> {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
      return { success: false, error: 'Unauthorized' };
    }

    const user = currentUser.data.user;
    const take = Math.min(Math.max(input?.limit ?? 10, 1), 25);
    const query = (input?.query ?? '').trim();

    const searchFilter = query
      ? { title: { contains: query, mode: 'insensitive' as const } }
      : {};

    const scopeFilter = await pickerScope(user);

    const initiatives = await prisma.initiative.findMany({
      where: {
        archivedAt: null,
        ...searchFilter,
        ...scopeFilter,
      },
      select: { id: true, title: true },
      orderBy: { updatedAt: 'desc' },
      take,
    });

    return {
      success: true,
      data: initiatives.map((i) => ({ id: i.id, name: i.title })),
    };
  } catch (error: unknown) {
    logActionError('Error listing contributable initiatives', error);
    return { success: false, error: 'Failed to list initiatives' };
  }
}

// AUDIT-20261207-007: a link names a community or an initiative, so each one is returned only
// to a viewer who may see its target. The member who made the link is never returned.
async function visibleProjectLinks(signalId: string, viewer: CommunityViewer) {
  const links = await prisma.signalProjectLink.findMany({
    where: { signalId },
    take: 50,
    select: { id: true, signalId: true, projectId: true, note: true, createdAt: true },
  });
  if (links.length === 0) return links;
  const boards = await boardAccessConditions(viewer?.id ?? null);
  const initiatives = await prisma.initiative.findMany({
    where: {
      id: { in: links.map((link) => link.projectId) },
      archivedAt: null,
      AND: [
        { OR: [{ communityId: null }, { Community: { is: viewableCommunityWhere(viewer) } }] },
        ...(viewer?.isAdmin ? [] : [{ OR: [{ boardId: null }, { Board: { is: { OR: boards } } }] }]),
      ],
    },
    select: { id: true },
    take: 50,
  });
  const visible = new Set(initiatives.map((initiative) => initiative.id));
  return links.filter((link) => visible.has(link.projectId));
}

export async function getSignalEntityLinks(signalId: string): Promise<ApiResponse<{
  projectLinks: unknown[];
  communityLinks: unknown[];
}>> {
  try {
    const currentUser = await getCurrentUser();
    const viewer = currentUser.success && currentUser.data ? currentUser.data.user : null;
    // Same readability test as the signal detail read.
    const signal = await prisma.weakSignal.findFirst({
      where: { id: signalId, deletedAt: null, status: { not: 'ARCHIVED' } },
      select: { id: true },
    });
    if (!signal) return { success: true, data: { projectLinks: [], communityLinks: [] } };

    const [projectLinks, communityLinks] = await Promise.all([
      visibleProjectLinks(signalId, viewer),
      prisma.signalCommunityLink.findMany({
        where: { signalId, community: { is: viewableCommunityWhere(viewer) } },
        take: 50,
        select: { id: true, signalId: true, communityId: true, note: true, createdAt: true, community: { select: { id: true, name: true } } },
      }),
    ]);

    return {
      success: true,
      data: { projectLinks, communityLinks },
    };
  } catch (error: unknown) {
    logActionError('Error fetching signal entity links', error);
    return { success: false, error: 'Failed to fetch entity links' };
  }
}
