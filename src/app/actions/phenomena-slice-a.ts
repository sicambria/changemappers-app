'use server';

import { logActionError } from '@/lib/action-logger';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import { logger } from '@/lib/logger';
import { ZodError } from 'zod';
import type { ApiResponse } from '@/types/common';
import { assertSliceAEnabled, PhenomenaSliceAError, pilotQuerySchema, pilotSavedViewSchema } from '@/lib/phenomena/slice-a/contracts';
import { cancelPhenomenaImport, importPhenomenaCsv, listPublishedPhenomenaLayers, loadPhenomenaView, publishPhenomenaVersion, queryPublishedPhenomenaPoints, savePhenomenaView, withdrawPhenomenaVersion } from '@/lib/phenomena/slice-a/repository';

async function authenticatedUser() {
  const auth = await getCurrentUser();
  if (!auth.success) throw new PhenomenaSliceAError('AUTH_REQUIRED', 'Authentication is required');
  return auth.data;
}

function failure(error: unknown, fallback: string): ApiResponse<never> {
  if (error instanceof PhenomenaSliceAError) return { success: false, error: error.message, code: error.code };
  if (error instanceof ZodError) return { success: false, error: error.issues[0]?.message ?? fallback, code: 'VALIDATION_FAILED' };
  return { success: false, error: fallback, code: 'QUERY_FAILED' };
}

export async function getPhenomenaPilotLayersAction(): Promise<ApiResponse<Awaited<ReturnType<typeof listPublishedPhenomenaLayers>>>> {
  try {
    assertSliceAEnabled();
    await authenticatedUser();
    return { success: true, data: await listPublishedPhenomenaLayers(prisma) };
  } catch (error) {
    logActionError('Phenomena pilot layers error', error);
    return failure(error, 'Unable to load phenomena layers');
  }
}

export async function queryPhenomenaPilotAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof queryPublishedPhenomenaPoints>>>> {
  try {
    assertSliceAEnabled();
    await authenticatedUser();
    const parsed = pilotQuerySchema.parse(input);
    const data = await queryPublishedPhenomenaPoints(prisma, parsed);
    logger.info({ msg: 'Phenomena pilot query completed', datasetVersionId: data.datasetVersionId, layerSlug: data.layerSlug, queryHash: data.queryHash, truncated: data.truncated, rows: data.rows.length, count: data.count ?? null });
    return { success: true, data };
  } catch (error) {
    logActionError('Phenomena pilot query error', error);
    return failure(error, 'Unable to query the phenomena layer');
  }
}

export async function savePhenomenaPilotViewAction(input: unknown): Promise<ApiResponse<Awaited<ReturnType<typeof savePhenomenaView>>>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    const parsed = pilotSavedViewSchema.parse(input);
    return { success: true, data: await savePhenomenaView(prisma, user.id, parsed) };
  } catch (error) {
    logActionError('Phenomena pilot save view error', error);
    return failure(error, 'Unable to save the private view');
  }
}

export async function loadPhenomenaPilotViewAction(id: string): Promise<ApiResponse<Awaited<ReturnType<typeof loadPhenomenaView>>>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    return { success: true, data: await loadPhenomenaView(prisma, user.id, id) };
  } catch (error) {
    logActionError('Phenomena pilot load view error', error);
    return failure(error, 'Unable to load the private view');
  }
}

export async function importPhenomenaPilotCsvAction(formData: FormData): Promise<ApiResponse<Awaited<ReturnType<typeof importPhenomenaCsv>>>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    if (!user.isAdmin) throw new PhenomenaSliceAError('ADMIN_REQUIRED', 'Admin or named steward access is required');
    const file = formData.get('file');
    if (!(file instanceof File)) throw new PhenomenaSliceAError('FILE_REQUIRED', 'A local CSV file is required');
    const metadata = Object.fromEntries(['slug', 'name', 'publisher', 'description', 'canonicalUrl', 'licenseId', 'licenseUrl', 'attribution', 'sourceVersion', 'layerTitle'].map((key) => [key, formData.get(key) || undefined]));
    return { success: true, data: await importPhenomenaCsv(prisma, metadata, file, user.id, Boolean(user.isAdmin)) };
  } catch (error) {
    logActionError('Phenomena pilot import error', error);
    return failure(error, 'Unable to import the CSV');
  }
}

export async function publishPhenomenaPilotVersionAction(datasetVersionId: string): Promise<ApiResponse<{ datasetVersionId: string; publicationState: 'PUBLISHED' }>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    return { success: true, data: await publishPhenomenaVersion(prisma, datasetVersionId, user.id, Boolean(user.isAdmin)) };
  } catch (error) {
    logActionError('Phenomena pilot publish error', error);
    return failure(error, 'Unable to publish the dataset version');
  }
}

export async function cancelPhenomenaPilotImportAction(runId: string): Promise<ApiResponse<{ runId: string; status: 'CANCELLED' }>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    return { success: true, data: await cancelPhenomenaImport(prisma, runId, user.id, Boolean(user.isAdmin)) };
  } catch (error) {
    logActionError('Phenomena pilot cancel import error', error);
    return failure(error, 'Unable to cancel the import');
  }
}

export async function withdrawPhenomenaPilotVersionAction(datasetVersionId: string): Promise<ApiResponse<{ datasetVersionId: string; publicationState: 'WITHDRAWN' }>> {
  try {
    assertSliceAEnabled();
    const user = await authenticatedUser();
    return { success: true, data: await withdrawPhenomenaVersion(prisma, datasetVersionId, user.id, Boolean(user.isAdmin)) };
  } catch (error) {
    logActionError('Phenomena pilot withdraw error', error);
    return failure(error, 'Unable to withdraw the dataset version');
  }
}
