import { createHash } from 'node:crypto';
import { Prisma, PhenomenaPublicationState } from '@/lib/prisma';
import { createPhenomenaDataset, beginImportRun, publishDatasetVersion, transitionImportRun, type PhenomenaRepositoryClient, type PhenomenaTransactionalClient } from '../phase1/repository';
import { ingestBatchReader } from '../phase1/ingest';
import { CsvBatchReader } from '../phase1/adapters';
import { hashStable } from '../phase1/contracts';
import { createPhenomenaLayerDefinition, getPhenomenaSavedViewForOwner, queryPhenomenaPoints, createPhenomenaSavedView, type PhenomenaPhase2RepositoryClient } from '../phase2/repository';
import { assertCsvFile, importMetadataSchema, PhenomenaSliceAError, type PhenomenaSliceAImportMetadata } from './contracts';

export type PhenomenaSliceAClient = PhenomenaTransactionalClient & PhenomenaPhase2RepositoryClient & Pick<Prisma.TransactionClient, 'phenomenaDatasetVersion' | 'phenomenaLayerDefinition' | 'phenomenaSavedView'>;
type PhenomenaRepositoryClientWithLayer = PhenomenaRepositoryClient & Pick<Prisma.TransactionClient, 'phenomenaLayerDefinition'>;

const importRunIdSelect = { id: true } as const;

async function latestImportRunId(client: PhenomenaSliceAClient, datasetVersionId: string): Promise<string | null> {
  const run = await client.phenomenaImportRun.findFirst({ where: { datasetVersionId }, orderBy: { createdAt: 'desc' }, select: importRunIdSelect });
  return run?.id ?? null;
}

const layerManifest = (metadata: PhenomenaSliceAImportMetadata) => ({
  slug: metadata.slug,
  title: metadata.layerTitle,
  renderer: 'POINTS' as const,
  attribution: metadata.attribution,
  capabilities: ['indicator', 'taxonomy', 'unit', 'numericRange', 'missingState', 'evidenceClass', 'viewport', 'validTimeOverlap'] as const,
});

async function hashFile(file: File): Promise<string> {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of file.stream() as unknown as AsyncIterable<Uint8Array>) {
    bytes += chunk.byteLength;
    if (bytes > 100 * 1024 * 1024) throw new PhenomenaSliceAError('VALIDATION_FAILED', 'The CSV exceeds the bounded source size');
    hash.update(chunk);
  }
  return hash.digest('hex');
}

function isUniqueConstraint(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002');
}

function assertDatasetAccess(dataset: { classification: string; stewardId: string | null }, stewardId: string, isAdmin: boolean): void {
  if (dataset.classification !== 'PUBLIC_NON_PERSONAL' || (!isAdmin && dataset.stewardId !== stewardId)) {
    throw new PhenomenaSliceAError('ADMIN_REQUIRED', 'The dataset is owned by another steward');
  }
}

async function getOrCreateDataset(client: PhenomenaSliceAClient, metadata: PhenomenaSliceAImportMetadata, stewardId: string, isAdmin: boolean) {
  const existing = await client.phenomenaDataset.findUnique({ where: { slug: metadata.slug }, select: { id: true, classification: true, stewardId: true } });
  if (existing) {
    assertDatasetAccess(existing, stewardId, isAdmin);
    return existing;
  }
  try {
    // R2a tail (r2-lib-hygiene S12): classification is steward-asserted at
    // create time (hardcoded 'PUBLIC_NON_PERSONAL') and content-unverified —
    // no PII-pattern lint exists at import (grep-verified 2026-11-14: zero
    // detectPII|scanPII|piiPattern hits in src/). An import-time PII scan is
    // an owner-scoped feature (scanner choice, false-positive handling,
    // quarantine UX), recorded here as the residual instead of implemented.
    return await createPhenomenaDataset(client, { ...metadata, classification: 'PUBLIC_NON_PERSONAL', stewardId });
  } catch (error) {
    if (!isUniqueConstraint(error)) throw error;
    const raced = await client.phenomenaDataset.findUnique({ where: { slug: metadata.slug }, select: { id: true, classification: true, stewardId: true } });
    if (!raced) throw error;
    assertDatasetAccess(raced, stewardId, isAdmin);
    return raced;
  }
}

async function findOrCreateVersion(client: PhenomenaSliceAClient, datasetId: string, metadata: PhenomenaSliceAImportMetadata, contentHash: string) {
  const version = `csv-${contentHash.slice(0, 16)}`;
  const existing = await client.phenomenaDatasetVersion.findUnique({ where: { datasetId_version: { datasetId, version } }, select: { id: true, importStatus: true, publicationState: true, recordCount: true } });
  if (existing) return { version: existing, reused: true as const };
  try {
    const created = await client.phenomenaDatasetVersion.create({ data: { datasetId, version, sourceVersion: metadata.sourceVersion, contentHash, schemaHash: hashStable({ adapter: 'CSV', parser: 'phenomena-phase1-v1' }) } });
    return { version: created, reused: false as const };
  } catch (error) {
    if (!isUniqueConstraint(error)) throw error;
    const raced = await client.phenomenaDatasetVersion.findUnique({ where: { datasetId_version: { datasetId, version } }, select: { id: true, importStatus: true, publicationState: true, recordCount: true } });
    if (!raced) throw error;
    return { version: raced, reused: true as const };
  }
}

export async function importPhenomenaCsv(client: PhenomenaSliceAClient, metadataInput: unknown, file: File, stewardId: string, isAdmin = false) {
  const metadata = importMetadataSchema.parse(metadataInput);
  assertCsvFile(file);
  const contentHash = await hashFile(file);
  const dataset = await getOrCreateDataset(client, metadata, stewardId, isAdmin);
  const versionResult = await findOrCreateVersion(client, dataset.id, metadata, contentHash);
  const version = versionResult.version;
  if (versionResult.reused) return { datasetId: dataset.id, datasetVersionId: version.id, runId: await latestImportRunId(client, version.id), reused: true, status: version.importStatus, publicationState: version.publicationState, recordCount: version.recordCount };
  const layer = await createPhenomenaLayerDefinition(client, { datasetVersionId: version.id, manifest: layerManifest(metadata), publicationState: 'DRAFT' });
  const started = await beginImportRun(client, { datasetVersionId: version.id, adapterKind: 'CSV', parserVersion: 'phenomena-phase1-v1', contentHash, initiatedById: stewardId });
  if (started.reused) return { datasetId: dataset.id, datasetVersionId: version.id, layerId: layer.id, runId: started.run.id, reused: true, status: started.run.status, publicationState: 'DRAFT', recordCount: 0 };
  const reader = new CsvBatchReader(file.stream() as unknown as AsyncIterable<Uint8Array>);
  try {
    const result = await ingestBatchReader(client, started.run.id, version.id, reader);
    return { datasetId: dataset.id, datasetVersionId: version.id, layerId: layer.id, runId: result.runId, reused: false, status: 'SUCCEEDED' as const, publicationState: 'DRAFT' as const, recordCount: result.rowsAccepted, rowsRejected: result.rowsRejected };
  } catch (error) {
    throw new PhenomenaSliceAError('IMPORT_FAILED', error instanceof Error ? error.message : 'The CSV import failed');
  }
}

export async function cancelPhenomenaImport(client: PhenomenaSliceAClient, runId: string, actorId: string, isAdmin: boolean) {
  const run = await client.phenomenaImportRun.findUnique({ where: { id: runId }, select: { status: true, datasetVersion: { select: { dataset: { select: { stewardId: true } } } } } });
  if (!run || (!isAdmin && run.datasetVersion.dataset.stewardId !== actorId)) throw new PhenomenaSliceAError('ADMIN_REQUIRED', 'Steward approval is required');
  if (!['PENDING', 'VALIDATING', 'LOADING'].includes(run.status)) throw new PhenomenaSliceAError('IMPORT_NOT_CANCELLABLE', 'Only an active import can be cancelled');
  await transitionImportRun(client, runId, 'CANCELLED');
  return { runId, status: 'CANCELLED' as const };
}

export async function listPublishedPhenomenaLayers(client: PhenomenaSliceAClient) {
  const layers = await client.phenomenaLayerDefinition.findMany({
    where: { publicationState: 'PUBLISHED', datasetVersion: { importStatus: 'SUCCEEDED', publicationState: 'PUBLISHED', dataset: { classification: 'PUBLIC_NON_PERSONAL' } } },
    select: { id: true, slug: true, title: true, manifest: true, publicationState: true, updatedAt: true, datasetVersion: { select: { id: true, version: true, sourceVersion: true, recordCount: true, importedAt: true, publishedAt: true, dataset: { select: { name: true, publisher: true, canonicalUrl: true, attribution: true, licenseId: true, licenseUrl: true } } } } },
    orderBy: { updatedAt: 'desc' },
  });
  return layers.map((layer) => ({ ...layer, updatedAt: layer.updatedAt.toISOString(), datasetVersion: { ...layer.datasetVersion, importedAt: layer.datasetVersion.importedAt?.toISOString() ?? null, publishedAt: layer.datasetVersion.publishedAt?.toISOString() ?? null } }));
}

export async function queryPublishedPhenomenaPoints(client: PhenomenaSliceAClient, input: unknown) {
  return queryPhenomenaPoints(client, input as never);
}

export async function savePhenomenaView(client: PhenomenaSliceAClient, ownerId: string, input: unknown) {
  const view = await createPhenomenaSavedView(client, ownerId, input as never);
  return { ...view, createdAt: view.createdAt.toISOString(), updatedAt: view.updatedAt.toISOString() };
}

export async function loadPhenomenaView(client: PhenomenaSliceAClient, ownerId: string, id: string) {
  const view = await getPhenomenaSavedViewForOwner(client, ownerId, id);
  if (!view) throw new PhenomenaSliceAError('NOT_FOUND', 'Saved view was not found');
  return { ...view, createdAt: view.createdAt.toISOString(), updatedAt: view.updatedAt.toISOString() };
}

export async function publishPhenomenaVersion(client: PhenomenaSliceAClient, datasetVersionId: string, actorId: string, isAdmin: boolean) {
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: datasetVersionId }, select: { dataset: { select: { stewardId: true } } } });
  if (!version || (!isAdmin && version.dataset.stewardId !== actorId)) throw new PhenomenaSliceAError('ADMIN_REQUIRED', 'Steward approval is required');
  await client.$transaction(async (transaction) => {
    await publishDatasetVersion(transaction, datasetVersionId);
    const layerClient = transaction as PhenomenaRepositoryClientWithLayer;
    const layer = await layerClient.phenomenaLayerDefinition.updateMany({ where: { datasetVersionId, publicationState: 'DRAFT' }, data: { publicationState: 'PUBLISHED' } });
    if (layer.count !== 1) throw new PhenomenaSliceAError('NOT_FOUND', 'Draft layer was not found');
  });
  return { datasetVersionId, publicationState: 'PUBLISHED' as const };
}

export async function withdrawPhenomenaVersion(client: PhenomenaSliceAClient, datasetVersionId: string, actorId: string, isAdmin: boolean) {
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: datasetVersionId }, select: { dataset: { select: { stewardId: true } } } });
  if (!version || (!isAdmin && version.dataset.stewardId !== actorId)) throw new PhenomenaSliceAError('ADMIN_REQUIRED', 'Steward approval is required');
  await client.$transaction(async (transaction) => {
    const layerClient = transaction as PhenomenaRepositoryClientWithLayer;
    const changed = await layerClient.phenomenaDatasetVersion.updateMany({ where: { id: datasetVersionId, publicationState: { in: ['DRAFT', 'PUBLISHED'] } }, data: { publicationState: 'WITHDRAWN' as PhenomenaPublicationState, withdrawnAt: new Date() } });
    await layerClient.phenomenaLayerDefinition.updateMany({ where: { datasetVersionId, publicationState: { in: ['DRAFT', 'PUBLISHED'] } }, data: { publicationState: 'WITHDRAWN' } });
    if (changed.count !== 1) throw new PhenomenaSliceAError('NOT_FOUND', 'Dataset version was not found or already withdrawn');
  });
  return { datasetVersionId, publicationState: 'WITHDRAWN' as const };
}
