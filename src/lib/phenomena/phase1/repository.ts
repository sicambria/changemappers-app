import { Prisma, PhenomenaAdapterKind, PhenomenaImportStatus, PhenomenaPublicationState } from '@/lib/prisma';
import {
  assertImportTransition,
  assertPublishableVersion,
  datasetManifestSchema,
  evidenceLocatorSchema,
  fieldDefinitionSchema,
  idempotencyKey,
  NormalizedObservation,
  PHASE1_LIMITS,
  validateSourceBudget,
  type DatasetManifest,
  type EvidenceLocator,
  type FieldDefinitionInput,
} from './contracts';

export type PhenomenaRepositoryClient = Pick<Prisma.TransactionClient, 'phenomenaDataset' | 'phenomenaDatasetVersion' | 'phenomenaFieldDefinition' | 'phenomenaImportRun' | 'phenomenaObservation' | 'phenomenaEvidenceLocator'>;
export type PhenomenaTransactionalClient = PhenomenaRepositoryClient & {
  $transaction: <T>(work: (client: PhenomenaRepositoryClient) => Promise<T>) => Promise<T>;
};

const runSelect = { id: true, status: true, datasetVersionId: true, adapterKind: true, parserVersion: true, idempotencyKey: true } as const;

const versionSelect = {
  id: true,
  publicationState: true,
  importStatus: true,
  contentHash: true,
  dataset: { select: { classification: true } },
} as const;


export interface CreatePhenomenaDatasetInput extends DatasetManifest {
  stewardId?: string;
}

export async function createPhenomenaDataset(client: PhenomenaRepositoryClient, input: CreatePhenomenaDatasetInput) {
  const manifest = datasetManifestSchema.parse(input);
  return client.phenomenaDataset.create({
    data: {
      ...manifest,
      classification: 'PUBLIC_NON_PERSONAL',
      stewardId: input.stewardId,
    },
  });
}

export async function writeFieldDefinitions(client: PhenomenaRepositoryClient, datasetVersionId: string, fields: readonly FieldDefinitionInput[]): Promise<number> {
  if (fields.length === 0) return 0;
  if (fields.length > PHASE1_LIMITS.maxFields) throw new RangeError('Field definitions exceed the Phase 1 field limit');
  const parsed = fields.map((field) => fieldDefinitionSchema.parse(field));
  const names = new Set(parsed.map((field) => field.name));
  const ordinals = new Set(parsed.map((field) => field.ordinal));
  if (names.size !== parsed.length || ordinals.size !== parsed.length) throw new Error('Field definitions must have unique names and ordinals');
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: datasetVersionId }, select: { importStatus: true, publicationState: true } });
  if (!version) throw new Error('Phenomena dataset version was not found');
  if (version.importStatus !== 'PENDING' || version.publicationState !== 'DRAFT') throw new Error('Field definitions can only be written to a pending draft version');
  const result = await client.phenomenaFieldDefinition.createMany({
    data: parsed.map((field) => ({
      datasetVersionId,
      name: field.name,
      label: field.label,
      logicalType: field.logicalType,
      unitCode: field.unitCode,
      nullMeaning: field.nullMeaning,
      vocabulary: field.vocabulary,
      geometryRole: field.geometryRole,
      timeRole: field.timeRole,
      sensitivity: field.sensitivity,
      ordinal: field.ordinal,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

export async function writeEvidenceLocatorBatch(client: PhenomenaRepositoryClient, datasetVersionId: string, locators: readonly EvidenceLocator[]): Promise<number> {
  if (locators.length === 0) return 0;
  if (locators.length > PHASE1_LIMITS.maxBatchSize) throw new RangeError('Evidence locator batch exceeds the Phase 1 batch limit');
  const parsed = locators.map((locator) => evidenceLocatorSchema.parse(locator));
  const keys = new Set(parsed.map((locator) => locator.observationId + '\u0000' + locator.locator));
  if (keys.size !== parsed.length) throw new Error('Evidence locators must be unique within a batch');
  const observationIds = [...new Set(parsed.map((locator) => locator.observationId))];
  const observations = await client.phenomenaObservation.findMany({ where: { datasetVersionId, id: { in: observationIds } }, select: { id: true } });
  if (observations.length !== observationIds.length) throw new Error('Evidence locator observation does not belong to the dataset version');
  const result = await client.phenomenaEvidenceLocator.createMany({
    data: parsed.map((locator) => ({ ...locator })),
    skipDuplicates: true,
  });
  return result.count;
}

export interface BeginImportInput {
  datasetVersionId: string;
  adapterKind: PhenomenaAdapterKind;
  parserVersion: string;
  contentHash: string;
  initiatedById?: string;
}

export async function beginImportRun(client: PhenomenaRepositoryClient, input: BeginImportInput) {
  const key = idempotencyKey(input.datasetVersionId, input.contentHash);
  const existing = await client.phenomenaImportRun.findUnique({ where: { idempotencyKey: key }, select: runSelect });
  if (existing) return { run: existing, reused: true as const };
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: input.datasetVersionId }, select: versionSelect });
  if (!version) throw new Error('Phenomena dataset version was not found');
  if (version.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new Error('Only public non-personal datasets are enabled in Phase 1');
  if (version.contentHash !== input.contentHash) throw new Error('Import content hash does not match the dataset version manifest');
  if (version.publicationState !== 'DRAFT') throw new Error('Only draft dataset versions accept imports');
  if (version.importStatus !== 'PENDING') throw new Error('Dataset version already has an import in progress or completed');
  const run = await client.phenomenaImportRun.create({
    data: {
      datasetVersionId: input.datasetVersionId,
      initiatedById: input.initiatedById,
      adapterKind: input.adapterKind,
      parserVersion: input.parserVersion,
      idempotencyKey: key,
      status: 'PENDING',
    },
  });
  return { run, reused: false as const };
}

async function transitionImportRunInTransaction(client: PhenomenaRepositoryClient, runId: string, to: PhenomenaImportStatus) {
  const current = await client.phenomenaImportRun.findUnique({ where: { id: runId }, select: { id: true, status: true, datasetVersionId: true } });
  if (!current) throw new Error('Phenomena import run was not found');
  assertImportTransition(current.status, to);
  const updated = await client.phenomenaImportRun.updateMany({ where: { id: runId, status: current.status }, data: { status: to } });
  if (updated.count !== 1) throw new Error('Phenomena import run changed concurrently; retry from its current state');
  const versionUpdated = await client.phenomenaDatasetVersion.updateMany({ where: { id: current.datasetVersionId, importStatus: current.status }, data: { importStatus: to } });
  if (versionUpdated.count !== 1) throw new Error('Phenomena dataset version changed concurrently; retry from its current state');
  return client.phenomenaImportRun.findUniqueOrThrow({ where: { id: runId } });
}

export async function transitionImportRun(client: PhenomenaTransactionalClient, runId: string, to: PhenomenaImportStatus) {
  return client.$transaction((transaction) => transitionImportRunInTransaction(transaction, runId, to));
}

function observationData(datasetVersionId: string, observation: NormalizedObservation): Prisma.PhenomenaObservationCreateManyInput {
  return {
    datasetVersionId,
    sourceRowKey: observation.sourceRowKey,
    latitude: observation.latitude,
    longitude: observation.longitude,
    indicator: observation.indicator,
    taxonomyCode: observation.taxonomyCode,
    value: observation.value,
    valueText: observation.valueText,
    unitCode: observation.unitCode,
    missingState: observation.missingState,
    validFrom: observation.validFrom,
    validTo: observation.validTo,
    recordedAt: observation.recordedAt,
    evidenceClass: observation.evidenceClass,
    sourceRowLocator: observation.sourceRowLocator,
  };
}

export async function writeObservationBatch(client: PhenomenaRepositoryClient, runId: string, datasetVersionId: string, observations: readonly NormalizedObservation[]): Promise<number> {
  if (observations.length === 0) return 0;
  if (observations.length > PHASE1_LIMITS.maxBatchSize) throw new RangeError('Observation batch exceeds the Phase 1 batch limit');
  const run = await client.phenomenaImportRun.findUnique({ where: { id: runId }, select: { status: true, datasetVersionId: true } });
  if (run?.datasetVersionId !== datasetVersionId) throw new Error('Phenomena import run does not match the dataset version');
  if (run.status !== 'LOADING') throw new Error('Observations can only be written while an import is LOADING');
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: datasetVersionId }, select: versionSelect });
  if (!version) throw new Error('Phenomena dataset version was not found');
  if (version.publicationState !== 'DRAFT' || version.dataset.classification !== 'PUBLIC_NON_PERSONAL') throw new Error('Phenomena observations are not writable for this dataset version');
  const result = await client.phenomenaObservation.createMany({ data: observations.map((observation) => observationData(datasetVersionId, observation)), skipDuplicates: true });
  return result.count;
}

function validateImportSummary(summary: { sourceBytes: number; rowsSeen: number; rowsAccepted: number; rowsRejected: number }): void {
  validateSourceBudget(summary.sourceBytes, summary.rowsSeen);
  if (!Number.isSafeInteger(summary.rowsAccepted) || !Number.isSafeInteger(summary.rowsRejected) || summary.rowsAccepted < 0 || summary.rowsRejected < 0 || summary.rowsAccepted + summary.rowsRejected > summary.rowsSeen) throw new RangeError('Import summary row counts are invalid');
}

function updateImportRun(input: { client: PhenomenaRepositoryClient; runId: string; status: PhenomenaImportStatus; summary: { sourceBytes: number; rowsSeen: number; rowsAccepted: number; rowsRejected: number; quarantine: unknown }; outcome: 'SUCCEEDED' | 'FAILED'; failureCode?: string }) {
  const { client, runId, status, summary, outcome, failureCode } = input;
  return client.phenomenaImportRun.updateMany({
    where: { id: runId, status },
    data: {
      status: outcome,
      sourceBytes: BigInt(summary.sourceBytes),
      rowsSeen: summary.rowsSeen,
      rowsAccepted: summary.rowsAccepted,
      rowsRejected: summary.rowsRejected,
      quarantineSummary: summary.quarantine as Prisma.InputJsonValue,
      finishedAt: new Date(),
      failureCode: failureCode ?? null,
    },
  });
}

function updateDatasetVersion(client: PhenomenaRepositoryClient, datasetVersionId: string, importStatus: PhenomenaImportStatus, rowsAccepted: number, outcome: 'SUCCEEDED' | 'FAILED') {
  return client.phenomenaDatasetVersion.updateMany({
    where: { id: datasetVersionId, importStatus },
    data: {
      importStatus: outcome,
      recordCount: rowsAccepted,
      importedAt: outcome === 'SUCCEEDED' ? new Date() : undefined,
    },
  });
}

async function finishImportRunInTransaction(client: PhenomenaRepositoryClient, runId: string, summary: { sourceBytes: number; rowsSeen: number; rowsAccepted: number; rowsRejected: number; quarantine: unknown }, outcome: 'SUCCEEDED' | 'FAILED', failureCode?: string) {
  const run = await client.phenomenaImportRun.findUnique({ where: { id: runId }, select: { status: true, datasetVersionId: true } });
  if (!run) throw new Error('Phenomena import run was not found');
  validateImportSummary(summary);
  assertImportTransition(run.status, outcome);
  const updated = await updateImportRun({ client, runId, status: run.status, summary, outcome, failureCode });
  if (updated.count !== 1) throw new Error('Phenomena import run changed concurrently; completion was not applied');
  const versionUpdated = await updateDatasetVersion(client, run.datasetVersionId, run.status, summary.rowsAccepted, outcome);
  if (versionUpdated.count !== 1) throw new Error('Phenomena dataset version changed concurrently; completion was not applied');
  return client.phenomenaImportRun.findUniqueOrThrow({ where: { id: runId } });
}

export async function finishImportRun(client: PhenomenaTransactionalClient, runId: string, summary: { sourceBytes: number; rowsSeen: number; rowsAccepted: number; rowsRejected: number; quarantine: unknown }, outcome: 'SUCCEEDED' | 'FAILED', failureCode?: string) {
  return client.$transaction((transaction) => finishImportRunInTransaction(transaction, runId, summary, outcome, failureCode));
}

export async function publishDatasetVersion(client: PhenomenaRepositoryClient, datasetVersionId: string) {
  const version = await client.phenomenaDatasetVersion.findUnique({ where: { id: datasetVersionId }, select: { importStatus: true, publicationState: true } });
  if (!version) throw new Error('Phenomena dataset version was not found');
  assertPublishableVersion(version.importStatus, version.publicationState);
  const updated = await client.phenomenaDatasetVersion.updateMany({ where: { id: datasetVersionId, importStatus: 'SUCCEEDED', publicationState: 'DRAFT' }, data: { publicationState: 'PUBLISHED', publishedAt: new Date() } });
  if (updated.count !== 1) throw new Error('Phenomena dataset version changed concurrently; publication was not applied');
  return client.phenomenaDatasetVersion.findUniqueOrThrow({ where: { id: datasetVersionId } });
}

export async function withPhenomenaTransaction<T>(client: PhenomenaTransactionalClient, work: (transaction: PhenomenaRepositoryClient) => Promise<T>): Promise<T> {
  return client.$transaction(work);
}

export const PHENOMENA_PUBLICATION_DRAFT: PhenomenaPublicationState = 'DRAFT';
