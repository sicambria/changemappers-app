'use server';

// Phase 2 — a network "sees & learns from itself": author network-level retrospectives and
// capture an aggregated health snapshot over its DIRECT ACTIVE member communities. All mutations
// are gated to the network owner/admin (canManageNetworkRetrospective). The health READ path is a
// pure lib call from the RSC (src/lib/network-health.ts) — not an action — so it needs no auth.
import { logActionError } from '@/lib/action-logger';
import { localizeActionMessage, localizeActionZodError } from '@/lib/action-result-i18n';
import { z } from 'zod';
import prisma, { AuditAction } from '@/lib/prisma';
import { getCurrentUser } from '@/app/actions/auth';
import { revalidatePath } from 'next/cache';
import { createAuditLog } from '@/lib/audit';
import { assertCanManageNetworkRetrospective, type PermissionActor } from '@/lib/permissions';
import { computeNetworkHealthAggregate } from '@/lib/network-health';
import type { ApiResponse } from '@/types/common';

const createRetrospectiveSchema = z.object({
  networkId: z.string().min(1),
  title: z.string().min(2, 'network.retro.validation.titleMin').max(160, 'network.retro.validation.titleMax'),
  publicNarrative: z.string().min(1, 'network.retro.validation.narrativeMin').max(10000, 'network.retro.validation.narrativeMax'),
});

const updateRetrospectiveSchema = z.object({
  title: z.string().min(2, 'network.retro.validation.titleMin').max(160, 'network.retro.validation.titleMax').optional(),
  publicNarrative: z.string().min(1, 'network.retro.validation.narrativeMin').max(10000, 'network.retro.validation.narrativeMax').optional(),
});

function actorOf(user: { id: string; isAdmin?: boolean | null }): PermissionActor {
  return { id: user.id, isAdmin: user.isAdmin ?? false };
}

type AuthedActor = { userId: string; actor: PermissionActor };

/** Resolve the current user or a localized login-required error. */
async function requireActor(): Promise<AuthedActor | { error: string }> {
  const currentUser = await getCurrentUser();
  if (!currentUser.success || !currentUser.data) {
    return { error: await localizeActionMessage('common.loginRequired') };
  }
  return { userId: currentUser.data.user.id, actor: actorOf(currentUser.data.user) };
}

async function networkExists(networkId: string): Promise<boolean> {
  const n = await prisma.network.findFirst({ where: { id: networkId, deletedAt: null }, select: { id: true } });
  return n !== null;
}

/** Assert the actor may manage the network's retrospectives; null on success, error result otherwise. */
async function guardManage(actor: PermissionActor, networkId: string): Promise<{ success: false; error: string } | null> {
  try {
    await assertCanManageNetworkRetrospective(actor, networkId);
    return null;
  } catch {
    return { success: false, error: await localizeActionMessage('common.forbidden') };
  }
}

export async function createNetworkRetrospectiveAction(data: z.infer<typeof createRetrospectiveSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const auth = await requireActor();
    if ('error' in auth) return { success: false, error: auth.error };
    const validated = createRetrospectiveSchema.parse(data);
    if (!(await networkExists(validated.networkId))) return { success: false, error: await localizeActionMessage('network.notFound') };
    const denied = await guardManage(auth.actor, validated.networkId);
    if (denied) return denied;

    const retro = await prisma.networkRetrospective.create({
      data: { networkId: validated.networkId, authorId: auth.userId, title: validated.title, publicNarrative: validated.publicNarrative },
      select: { id: true },
    });
    await createAuditLog({ userId: auth.userId, action: AuditAction.CREATE, entityType: 'NetworkRetrospective', entityId: retro.id });
    revalidatePath(`/networks/${validated.networkId}`);
    return { success: true, data: { id: retro.id } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('createNetworkRetrospectiveAction error', e);
    return { success: false, error: await localizeActionMessage('network.retro.saveFailed') };
  }
}

export async function updateNetworkRetrospectiveAction(retrospectiveId: string, data: z.infer<typeof updateRetrospectiveSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const auth = await requireActor();
    if ('error' in auth) return { success: false, error: auth.error };
    const existing = await prisma.networkRetrospective.findUnique({ where: { id: retrospectiveId }, select: { id: true, networkId: true } });
    if (!existing) return { success: false, error: await localizeActionMessage('network.retro.notFound') };
    const denied = await guardManage(auth.actor, existing.networkId);
    if (denied) return denied;
    const validated = updateRetrospectiveSchema.parse(data);

    await prisma.networkRetrospective.update({ where: { id: retrospectiveId }, data: validated });
    await createAuditLog({ userId: auth.userId, action: AuditAction.UPDATE, entityType: 'NetworkRetrospective', entityId: retrospectiveId });
    revalidatePath(`/networks/${existing.networkId}`);
    return { success: true, data: { id: retrospectiveId } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('updateNetworkRetrospectiveAction error', e);
    return { success: false, error: await localizeActionMessage('network.retro.saveFailed') };
  }
}

export async function deleteNetworkRetrospectiveAction(retrospectiveId: string): Promise<ApiResponse<{ id: string }>> {
  try {
    const auth = await requireActor();
    if ('error' in auth) return { success: false, error: auth.error };
    const existing = await prisma.networkRetrospective.findUnique({ where: { id: retrospectiveId }, select: { id: true, networkId: true } });
    if (!existing) return { success: false, error: await localizeActionMessage('network.retro.notFound') };
    const denied = await guardManage(auth.actor, existing.networkId);
    if (denied) return denied;

    await prisma.networkRetrospective.delete({ where: { id: retrospectiveId } });
    await createAuditLog({ userId: auth.userId, action: AuditAction.DELETE, entityType: 'NetworkRetrospective', entityId: retrospectiveId });
    revalidatePath(`/networks/${existing.networkId}`);
    return { success: true, data: { id: retrospectiveId } };
  } catch (e: unknown) {
    logActionError('deleteNetworkRetrospectiveAction error', e);
    return { success: false, error: await localizeActionMessage('network.retro.saveFailed') };
  }
}

const captureHealthSchema = z.object({ networkId: z.string().min(1) });

export async function captureNetworkHealthSnapshotAction(data: z.infer<typeof captureHealthSchema>): Promise<ApiResponse<{ id: string }>> {
  try {
    const auth = await requireActor();
    if ('error' in auth) return { success: false, error: auth.error };
    const { networkId } = captureHealthSchema.parse(data);
    if (!(await networkExists(networkId))) return { success: false, error: await localizeActionMessage('network.notFound') };
    const denied = await guardManage(auth.actor, networkId);
    if (denied) return denied;

    const agg = await computeNetworkHealthAggregate(networkId);
    const snapshot = await prisma.networkHealthSnapshot.create({
      data: {
        networkId,
        memberCommunityCount: agg.memberCommunityCount,
        coveredCommunityCount: agg.coveredCommunityCount,
        totalActiveMembers: agg.totalActiveMembers,
        deliveringCount: agg.deliveringCount,
        buildingCount: agg.buildingCount,
        betweenCount: agg.betweenCount,
        reflectingCount: agg.reflectingCount,
        restingCount: agg.restingCount,
        alertingCommunityCount: agg.alertingCommunityCount,
      },
      select: { id: true },
    });
    await createAuditLog({ userId: auth.userId, action: AuditAction.CREATE, entityType: 'NetworkHealthSnapshot', entityId: snapshot.id });
    revalidatePath(`/networks/${networkId}`);
    return { success: true, data: { id: snapshot.id } };
  } catch (e: unknown) {
    if (e instanceof z.ZodError) return { success: false, error: await localizeActionZodError(e, 'common.invalidData') };
    logActionError('captureNetworkHealthSnapshotAction error', e);
    return { success: false, error: await localizeActionMessage('network.health.captureFailed') };
  }
}
