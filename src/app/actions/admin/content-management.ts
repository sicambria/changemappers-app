'use server';

// Admin "manage any" CRUD for Pitch / Initiative / MentoringRequest.
//
// Owner CRUD (src/app/actions/{pitch,board,mentoring}.ts) is OWNER-scoped: a user can
// only mutate their own rows. These admin actions are the moderation surface — an admin
// (auth.data.isAdmin) can list / edit / soft-delete ANY user's row regardless of owner.
//
// Authorization: every export re-checks getCurrentUser().data.isAdmin server-side; it never
// relies on the /admin layout guard alone (defense in depth).
//
// Delete = SOFT. Hard delete is unsafe: Pitch.initiativeId -> Initiative and
// MentoringRelationship.requestId -> MentoringRequest are onDelete: Restrict, so a real
// delete would throw on referenced rows. Soft-archive also preserves the audit trail.
//
// Audit: every mutation writes a createAuditLog entry recording the acting admin, the
// entity, and the previous/new state (sensitive keys auto-redacted by redactAuditJson).

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { createAuditLog } from '@/lib/audit';
import { logActionError } from '@/lib/action-logger';

const UNAUTHORIZED = { success: false as const, error: 'common:errors.unauthorized' };

type Admin = { id: string; email: string };

async function requireAdmin(): Promise<Admin | null> {
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data?.isAdmin) return null;
  return { id: auth.data.id, email: auth.data.email };
}

// ─────────────────────────────────────────
// PITCH
// ─────────────────────────────────────────

export async function adminListPitchesAction() {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  const pitches = await prisma.pitch.findMany({
    take: 200,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      summary: true,
      status: true,
      authorId: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      User: { select: { id: true, name: true, displayName: true } },
    },
  });

  return { success: true as const, data: pitches };
}

export async function adminUpdatePitchAction(
  id: string,
  data: { name?: string; summary?: string; status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' },
) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  try {
    const existing = await prisma.pitch.findUnique({
      where: { id },
      select: { id: true, name: true, summary: true, status: true, authorId: true },
    });
    if (!existing) return { success: false as const, error: 'Pitch not found' };

    const updated = await prisma.pitch.update({
      where: { id },
      data,
      select: { id: true, name: true, summary: true, status: true, authorId: true },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'UPDATE',
      entityType: 'Pitch',
      entityId: id,
      previousState: { ...existing },
      newState: { ...updated },
      metadata: { adminAction: true, ownerId: existing.authorId },
    });

    revalidatePath('/admin/pitches');
    return { success: true as const, data: updated };
  } catch (error) {
    logActionError('[admin/content] Pitch update failed', error);
    return { success: false as const, error: 'Failed to update pitch' };
  }
}

export async function adminDeletePitchAction(id: string) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  try {
    const existing = await prisma.pitch.findUnique({
      where: { id },
      select: { id: true, status: true, authorId: true },
    });
    if (!existing) return { success: false as const, error: 'Pitch not found' };

    await prisma.pitch.update({
      where: { id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'SOFT_DELETE',
      entityType: 'Pitch',
      entityId: id,
      previousState: { status: existing.status },
      newState: { status: 'ARCHIVED' },
      metadata: { adminAction: true, ownerId: existing.authorId },
    });

    revalidatePath('/admin/pitches');
    return { success: true as const };
  } catch (error) {
    logActionError('[admin/content] Pitch delete failed', error);
    return { success: false as const, error: 'Failed to delete pitch' };
  }
}

// ─────────────────────────────────────────
// INITIATIVE
// ─────────────────────────────────────────

export async function adminListInitiativesAction() {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  const initiatives = await prisma.initiative.findMany({
    take: 200,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      state: true,
      createdById: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, name: true } },
    },
  });

  return { success: true as const, data: initiatives };
}

const INITIATIVE_STATES = [
  'IMAGINED',
  'EXPLORING',
  'PLANNED',
  'IN_PROGRESS',
  'INTEGRATING',
  'COMPLETED',
  'ARCHIVED',
] as const;
type InitiativeStateValue = (typeof INITIATIVE_STATES)[number];

export async function adminUpdateInitiativeAction(
  id: string,
  data: { title?: string; description?: string; why?: string; state?: InitiativeStateValue },
) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  if (data.state && !INITIATIVE_STATES.includes(data.state)) {
    return { success: false as const, error: 'Invalid state' };
  }

  try {
    const existing = await prisma.initiative.findUnique({
      where: { id },
      select: { id: true, title: true, description: true, why: true, state: true, createdById: true },
    });
    if (!existing) return { success: false as const, error: 'Initiative not found' };

    const updated = await prisma.initiative.update({
      where: { id },
      data,
      select: { id: true, title: true, description: true, why: true, state: true, createdById: true },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'UPDATE',
      entityType: 'Initiative',
      entityId: id,
      previousState: { ...existing },
      newState: { ...updated },
      metadata: { adminAction: true, ownerId: existing.createdById },
    });

    revalidatePath('/admin/initiatives');
    return { success: true as const, data: updated };
  } catch (error) {
    logActionError('[admin/content] Initiative update failed', error);
    return { success: false as const, error: 'Failed to update initiative' };
  }
}

export async function adminDeleteInitiativeAction(id: string) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  try {
    const existing = await prisma.initiative.findUnique({
      where: { id },
      select: { id: true, state: true, createdById: true },
    });
    if (!existing) return { success: false as const, error: 'Initiative not found' };

    await prisma.initiative.update({
      where: { id },
      data: { state: 'ARCHIVED', archivedAt: new Date() },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'SOFT_DELETE',
      entityType: 'Initiative',
      entityId: id,
      previousState: { state: existing.state },
      newState: { state: 'ARCHIVED' },
      metadata: { adminAction: true, ownerId: existing.createdById },
    });

    revalidatePath('/admin/initiatives');
    return { success: true as const };
  } catch (error) {
    logActionError('[admin/content] Initiative delete failed', error);
    return { success: false as const, error: 'Failed to delete initiative' };
  }
}

// ─────────────────────────────────────────
// MENTORING REQUEST
// ─────────────────────────────────────────

export async function adminListMentoringRequestsAction() {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  const requests = await prisma.mentoringRequest.findMany({
    take: 200,
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      domain: true,
      inflectionPoint: true,
      guidanceSought: true,
      isWithdrawn: true,
      requesterId: true,
      createdAt: true,
      updatedAt: true,
      requester: { select: { id: true, name: true } },
    },
  });

  return { success: true as const, data: requests };
}

export async function adminUpdateMentoringRequestAction(
  id: string,
  data: { domain?: string; inflectionPoint?: string; guidanceSought?: string; isWithdrawn?: boolean },
) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  try {
    const existing = await prisma.mentoringRequest.findUnique({
      where: { id },
      select: { id: true, domain: true, inflectionPoint: true, guidanceSought: true, isWithdrawn: true, requesterId: true },
    });
    if (!existing) return { success: false as const, error: 'Request not found' };

    const updated = await prisma.mentoringRequest.update({
      where: { id },
      data,
      select: { id: true, domain: true, inflectionPoint: true, guidanceSought: true, isWithdrawn: true, requesterId: true },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'UPDATE',
      entityType: 'MentoringRequest',
      entityId: id,
      previousState: { ...existing },
      newState: { ...updated },
      metadata: { adminAction: true, ownerId: existing.requesterId },
    });

    revalidatePath('/admin/mentoring');
    return { success: true as const, data: updated };
  } catch (error) {
    logActionError('[admin/content] Mentoring request update failed', error);
    return { success: false as const, error: 'Failed to update request' };
  }
}

export async function adminDeleteMentoringRequestAction(id: string) {
  const admin = await requireAdmin();
  if (!admin) return UNAUTHORIZED;

  try {
    const existing = await prisma.mentoringRequest.findUnique({
      where: { id },
      select: { id: true, isWithdrawn: true, requesterId: true },
    });
    if (!existing) return { success: false as const, error: 'Request not found' };

    await prisma.mentoringRequest.update({
      where: { id },
      data: { isWithdrawn: true },
    });

    await createAuditLog({
      userId: admin.id,
      userEmail: admin.email,
      action: 'SOFT_DELETE',
      entityType: 'MentoringRequest',
      entityId: id,
      previousState: { isWithdrawn: existing.isWithdrawn },
      newState: { isWithdrawn: true },
      metadata: { adminAction: true, ownerId: existing.requesterId },
    });

    revalidatePath('/admin/mentoring');
    return { success: true as const };
  } catch (error) {
    logActionError('[admin/content] Mentoring request delete failed', error);
    return { success: false as const, error: 'Failed to delete request' };
  }
}
