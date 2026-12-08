'use server';

import { ZodError } from 'zod';
import type { ApiResponse } from '@/types/common';
import { getCurrentUser } from '@/lib/get-current-user';
import { logActionError } from '@/lib/action-logger';
import prisma from '@/lib/prisma';
import { getEnergyCanvasWriteAccess } from '@/lib/permissions/energy-canvas';
import { getSystemsCanvasWriteAccess } from '@/lib/permissions/systems-canvas';
import {
  assertPhenomenaSliceBEnabled,
  PhenomenaSliceBContractError,
} from '@/lib/phenomena/slice-b/contracts';
import {
  canvasEvidenceInputSchema,
  gridQueryInputSchema,
  shareGrantInputSchema,
} from '@/lib/phenomena/slice-b/runtime';
import {
  createPhenomenaCanvasEvidenceBinding,
  createPhenomenaShareGrant,
  listPhenomenaCanvasEvidenceBindings,
  listPhenomenaShareGrants,
  PhenomenaSliceBRuntimeError,
  queryPhenomenaSharedGrid,
  redeemPhenomenaShareGrant,
  revokePhenomenaShareGrants,
} from '@/lib/phenomena/slice-b/repository';

async function authenticatedUser() {
  const auth = await getCurrentUser();
  if (!auth.success) throw new PhenomenaSliceBRuntimeError('AUTH_REQUIRED', 'Authentication is required');
  return auth.data;
}

function failure(error: unknown, fallback: string): ApiResponse<never> {
  if (error instanceof PhenomenaSliceBRuntimeError || error instanceof PhenomenaSliceBContractError) return { success: false, error: error.message, code: error.code };
  if (error instanceof ZodError) return { success: false, error: error.issues[0]?.message ?? fallback, code: 'VALIDATION_FAILED' };
  return { success: false, error: fallback, code: 'QUERY_FAILED' };
}

export async function createPhenomenaShareGrantAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof createPhenomenaShareGrant>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = shareGrantInputSchema.parse(input);
    return { success: true, data: await createPhenomenaShareGrant(prisma, user.id, parsed) };
  } catch (error) {
    logActionError('Phenomena share grant creation error', error);
    return failure(error, 'Unable to create the share grant');
  }
}

export async function listPhenomenaShareGrantsAction(savedViewId: string): Promise<ApiResponse<Awaited<ReturnType<typeof listPhenomenaShareGrants>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = gridQueryInputSchema.pick({ savedViewId: true }).parse({ savedViewId });
    return { success: true, data: await listPhenomenaShareGrants(prisma, user.id, parsed.savedViewId) };
  } catch (error) {
    logActionError('Phenomena share grant listing error', error);
    return failure(error, 'Unable to list share grants');
  }
}

export async function revokePhenomenaShareGrantsAction(savedViewId: string): Promise<ApiResponse<Awaited<ReturnType<typeof revokePhenomenaShareGrants>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = gridQueryInputSchema.pick({ savedViewId: true }).parse({ savedViewId });
    return { success: true, data: await revokePhenomenaShareGrants(prisma, user.id, parsed.savedViewId) };
  } catch (error) {
    logActionError('Phenomena share grant revocation error', error);
    return failure(error, 'Unable to revoke share grants');
  }
}

export async function redeemPhenomenaShareGrantAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof redeemPhenomenaShareGrant>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = gridQueryInputSchema.pick({ savedViewId: true, token: true }).parse(input);
    return { success: true, data: await redeemPhenomenaShareGrant(prisma, user.id, parsed) };
  } catch (error) {
    logActionError('Phenomena share grant redemption error', error);
    return failure(error, 'Unable to redeem the share grant');
  }
}

export async function queryPhenomenaSharedGridAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof queryPhenomenaSharedGrid>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = gridQueryInputSchema.parse(input);
    return { success: true, data: await queryPhenomenaSharedGrid(prisma, user.id, parsed) };
  } catch (error) {
    logActionError('Phenomena shared grid query error', error);
    return failure(error, 'Unable to query the shared grid');
  }
}

export async function createPhenomenaCanvasEvidenceBindingAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof createPhenomenaCanvasEvidenceBinding>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = canvasEvidenceInputSchema.parse(input);
    const canvas = parsed.targetCanvas === 'ENERGY'
      ? await getEnergyCanvasWriteAccess(parsed.targetCanvasId, user.id)
      : await getSystemsCanvasWriteAccess(parsed.targetCanvasId, user.id);
    return { success: true, data: await createPhenomenaCanvasEvidenceBinding(prisma, user.id, parsed, Boolean(canvas)) };
  } catch (error) {
    logActionError('Phenomena canvas evidence binding error', error);
    return failure(error, 'Unable to bind the evidence to the canvas');
  }
}

export async function listPhenomenaCanvasEvidenceBindingsAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof listPhenomenaCanvasEvidenceBindings>>>> {
  try {
    assertPhenomenaSliceBEnabled();
    const user = await authenticatedUser();
    const parsed = gridQueryInputSchema.pick({ savedViewId: true, token: true }).parse(input);
    const canAccessCanvas = async (target: string, canvasId: string) => Boolean(
      target === 'ENERGY'
        ? await getEnergyCanvasWriteAccess(canvasId, user.id)
        : await getSystemsCanvasWriteAccess(canvasId, user.id),
    );
    return { success: true, data: await listPhenomenaCanvasEvidenceBindings(prisma, user.id, parsed, canAccessCanvas) };
  } catch (error) {
    logActionError('Phenomena canvas evidence listing error', error);
    return failure(error, 'Unable to list canvas evidence bindings');
  }
}
