import { randomUUID } from 'node:crypto';
import { Prisma, type PhenomenaSourceRunStatus, type PhenomenaSourceRunTrigger } from '@/lib/prisma';
import {
  PHASE5_LIMITS,
  PhenomenaSourceError,
  assertPublicClassification,
  assertSourceRunTransition,
  assertSummaryBytes,
  retryAt,
  sourceDefinitionSchema,
  sourceIdempotencyKey,
  type SourceDefinitionInput,
} from './contracts';

export type PhenomenaPhase5RepositoryClient = Pick<Prisma.TransactionClient, 'phenomenaDataset' | 'phenomenaSourceDefinition' | 'phenomenaSourceRun'>;
export type PhenomenaPhase5TransactionalClient = PhenomenaPhase5RepositoryClient & {
  $transaction: <T>(work: (client: PhenomenaPhase5RepositoryClient) => Promise<T>) => Promise<T>;
};

const sourceSelect = {
  id: true,
  datasetId: true,
  slug: true,
  name: true,
  adapterKind: true,
  endpointUrl: true,
  cadenceSeconds: true,
  staleAfterSeconds: true,
  maxAttempts: true,
  enabled: true,
  nextRunAt: true,
  lastAttemptAt: true,
  lastSuccessAt: true,
  lastErrorCode: true,
} as const;

const runSelect = {
  id: true,
  sourceDefinitionId: true,
  idempotencyKey: true,
  trigger: true,
  status: true,
  attempt: true,
  availableAt: true,
  leaseToken: true,
  leaseExpiresAt: true,
  startedAt: true,
  finishedAt: true,
  datasetVersionId: true,
  rowsSeen: true,
  rowsAccepted: true,
  failureCode: true,
  summary: true,
  createdAt: true,
} as const;

async function publicSource(client: PhenomenaPhase5RepositoryClient, sourceDefinitionId: string) {
  const source = await client.phenomenaSourceDefinition.findUnique({ where: { id: sourceDefinitionId }, select: { ...sourceSelect, dataset: { select: { classification: true } } } });
  if (!source) throw new PhenomenaSourceError('RUN_NOT_FOUND', 'Phenomena source definition was not found');
  assertPublicClassification(source.dataset.classification);
  return source;
}

export async function createSourceDefinition(client: PhenomenaPhase5RepositoryClient, input: SourceDefinitionInput) {
  const parsed = sourceDefinitionSchema.parse(input);
  const dataset = await client.phenomenaDataset.findUnique({ where: { id: parsed.datasetId }, select: { classification: true } });
  if (!dataset) throw new PhenomenaSourceError('RUN_NOT_FOUND', 'Phenomena dataset was not found');
  assertPublicClassification(dataset.classification);
  return client.phenomenaSourceDefinition.create({ data: { ...parsed, nextRunAt: parsed.enabled ? new Date() : null }, select: sourceSelect });
}

export async function replaceSourceDefinition(client: PhenomenaPhase5RepositoryClient, sourceDefinitionId: string, input: Omit<SourceDefinitionInput, 'datasetId'>) {
  const current = await publicSource(client, sourceDefinitionId);
  const parsed = sourceDefinitionSchema.parse({ ...input, datasetId: current.datasetId });
  return client.phenomenaSourceDefinition.update({ where: { id: sourceDefinitionId }, data: { ...parsed, nextRunAt: parsed.enabled ? (current.nextRunAt ?? new Date()) : null }, select: sourceSelect });
}

export interface ScheduleSourceRunInput {
  sourceDefinitionId: string;
  scheduledFor: Date;
  trigger?: PhenomenaSourceRunTrigger;
}

export async function scheduleSourceRun(client: PhenomenaPhase5RepositoryClient, input: ScheduleSourceRunInput) {
  const source = await publicSource(client, input.sourceDefinitionId);
  if (!source.enabled) throw new PhenomenaSourceError('INVALID_SOURCE', 'Disabled source definitions cannot be scheduled');
  const trigger = input.trigger ?? 'SCHEDULED';
  const idempotencyKey = sourceIdempotencyKey(source.id, input.scheduledFor, trigger);
  const existing = await client.phenomenaSourceRun.findUnique({ where: { idempotencyKey }, select: runSelect });
  if (existing) return { run: existing, reused: true as const };
  try {
    const run = await client.phenomenaSourceRun.create({ data: { sourceDefinitionId: source.id, idempotencyKey, trigger, status: 'QUEUED', availableAt: input.scheduledFor }, select: runSelect });
    return { run, reused: false as const };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const run = await client.phenomenaSourceRun.findUnique({ where: { idempotencyKey }, select: runSelect });
      if (run) return { run, reused: true as const };
    }
    throw error;
  }
}

export async function listDueSourceRuns(client: PhenomenaPhase5RepositoryClient, now: Date, limit = PHASE5_LIMITS.maxQueueBatch) {
  if (!Number.isInteger(limit) || limit < 1 || limit > PHASE5_LIMITS.maxQueueBatch) throw new PhenomenaSourceError('INVALID_SOURCE', 'Queue limit exceeds the Phase 5 budget');
  return client.phenomenaSourceRun.findMany({ where: { sourceDefinition: { enabled: true, dataset: { classification: 'PUBLIC_NON_PERSONAL' } }, OR: [{ status: 'QUEUED', availableAt: { lte: now } }, { status: 'CLAIMED', leaseExpiresAt: { lt: now } }] }, orderBy: [{ availableAt: 'asc' }, { createdAt: 'asc' }], take: limit, select: runSelect });
}

export interface ClaimedSourceRun {
  runId: string;
  leaseToken?: string;
  now: Date;
  leaseSeconds?: number;
}

async function prepareClaim(transaction: PhenomenaPhase5RepositoryClient, input: ClaimedSourceRun): Promise<boolean> {
  await transaction.phenomenaSourceRun.updateMany({ where: { id: input.runId, status: 'CLAIMED', leaseExpiresAt: { lt: input.now }, sourceDefinition: { enabled: true, dataset: { classification: 'PUBLIC_NON_PERSONAL' } } }, data: { status: 'QUEUED', leaseToken: null, leaseExpiresAt: null, availableAt: input.now, failureCode: 'LEASE_EXPIRED' } });
  const candidate = await transaction.phenomenaSourceRun.findUnique({ where: { id: input.runId }, select: { status: true, attempt: true, sourceDefinition: { select: { id: true, enabled: true, maxAttempts: true, dataset: { select: { classification: true } } } } } });
  if (!candidate) throw new PhenomenaSourceError('RUN_NOT_FOUND', 'Phenomena source run was not found');
  assertPublicClassification(candidate.sourceDefinition.dataset.classification);
  if (!candidate.sourceDefinition.enabled) throw new PhenomenaSourceError('INVALID_SOURCE', 'Disabled source definitions cannot be claimed');
  if (candidate.status === 'QUEUED' && candidate.attempt >= candidate.sourceDefinition.maxAttempts) {
    await transaction.phenomenaSourceRun.updateMany({ where: { id: input.runId, status: 'QUEUED', attempt: candidate.attempt }, data: { status: 'FAILED', finishedAt: input.now, failureCode: 'RETRY_EXHAUSTED', availableAt: input.now } });
    await transaction.phenomenaSourceDefinition.update({ where: { id: candidate.sourceDefinition.id }, data: { lastAttemptAt: input.now, lastErrorCode: 'RETRY_EXHAUSTED' } });
    return true;
  }
  return false;
}

export async function claimSourceRun(client: PhenomenaPhase5TransactionalClient, input: ClaimedSourceRun) {
  const leaseSeconds = input.leaseSeconds ?? 300;
  if (leaseSeconds < PHASE5_LIMITS.minLeaseSeconds || leaseSeconds > PHASE5_LIMITS.maxLeaseSeconds) throw new PhenomenaSourceError('INVALID_SOURCE', 'Lease duration is outside the Phase 5 budget');
  const token = input.leaseToken ?? randomUUID();
  const claimed = await client.$transaction(async (transaction) => {
    if (await prepareClaim(transaction, input)) return null;
    const updated = await transaction.phenomenaSourceRun.updateMany({ where: { id: input.runId, status: 'QUEUED', availableAt: { lte: input.now }, sourceDefinition: { enabled: true, dataset: { classification: 'PUBLIC_NON_PERSONAL' } } }, data: { status: 'CLAIMED', attempt: { increment: 1 }, leaseToken: token, leaseExpiresAt: new Date(input.now.getTime() + leaseSeconds * 1000), startedAt: input.now } });
    if (updated.count !== 1) throw new PhenomenaSourceError('LEASE_LOST', 'Source run was already claimed, cancelled, or is not due');
    const sourceRun = await transaction.phenomenaSourceRun.findUniqueOrThrow({ where: { id: input.runId }, select: { sourceDefinitionId: true } });
    await transaction.phenomenaSourceDefinition.update({ where: { id: sourceRun.sourceDefinitionId }, data: { lastAttemptAt: input.now } });
    return transaction.phenomenaSourceRun.findUniqueOrThrow({ where: { id: input.runId } });
  });
  if (!claimed) throw new PhenomenaSourceError('INVALID_SOURCE', 'Source run retry attempts are exhausted');
  return claimed;
}

export async function renewSourceRun(client: PhenomenaPhase5RepositoryClient, input: { runId: string; leaseToken: string; now: Date; leaseSeconds?: number }) {
  const leaseSeconds = input.leaseSeconds ?? 300;
  if (leaseSeconds < PHASE5_LIMITS.minLeaseSeconds || leaseSeconds > PHASE5_LIMITS.maxLeaseSeconds) throw new PhenomenaSourceError('INVALID_SOURCE', 'Lease duration is outside the Phase 5 budget');
  const result = await client.phenomenaSourceRun.updateMany({ where: { id: input.runId, status: 'CLAIMED', leaseToken: input.leaseToken, leaseExpiresAt: { gt: input.now } }, data: { leaseExpiresAt: new Date(input.now.getTime() + leaseSeconds * 1000) } });
  if (result.count !== 1) throw new PhenomenaSourceError('LEASE_LOST', 'Source run lease is no longer owned');
  return client.phenomenaSourceRun.findUniqueOrThrow({ where: { id: input.runId } });
}

export interface FinishSourceRunInput {
  runId: string;
  leaseToken: string;
  now: Date;
  outcome: Extract<PhenomenaSourceRunStatus, 'SUCCEEDED' | 'FAILED' | 'CANCELLED'>;
  rowsSeen?: number;
  rowsAccepted?: number;
  failureCode?: string;
  summary?: unknown;
}

function validateFinishInput(input: FinishSourceRunInput): { rowsSeen: number; rowsAccepted: number } {
  if (input.outcome === 'FAILED' && !input.failureCode) throw new PhenomenaSourceError('INVALID_SOURCE', 'Failed source runs require a failure code');
  assertSummaryBytes(input.summary);
  const rowsSeen = input.rowsSeen ?? 0;
  const rowsAccepted = input.rowsAccepted ?? 0;
  if (!Number.isSafeInteger(rowsSeen) || !Number.isSafeInteger(rowsAccepted) || rowsSeen < 0 || rowsAccepted < 0 || rowsAccepted > rowsSeen) throw new PhenomenaSourceError('INVALID_SOURCE', 'Source run row counts are invalid');
  return { rowsSeen, rowsAccepted };
}

async function loadOwnedRun(transaction: PhenomenaPhase5RepositoryClient, input: FinishSourceRunInput) {
  const run = await transaction.phenomenaSourceRun.findUnique({ where: { id: input.runId }, include: { sourceDefinition: { select: { cadenceSeconds: true, maxAttempts: true, dataset: { select: { classification: true } } } } } });
  if (!run) throw new PhenomenaSourceError('RUN_NOT_FOUND', 'Phenomena source run was not found');
  assertPublicClassification(run.sourceDefinition.dataset.classification);
  assertSourceRunTransition(run.status, input.outcome);
  if (run.leaseToken !== input.leaseToken || !run.leaseExpiresAt || run.leaseExpiresAt <= input.now) throw new PhenomenaSourceError('LEASE_LOST', 'Source run lease is no longer owned');
  return run;
}

function nextRunAt(input: FinishSourceRunInput, attempt: number, cadenceSeconds: number, maxAttempts: number): Date {
  if (input.outcome === 'FAILED' && attempt < maxAttempts) return retryAt(input.now, attempt, cadenceSeconds);
  return new Date(input.now.getTime() + cadenceSeconds * 1000);
}

export async function finishSourceRun(client: PhenomenaPhase5TransactionalClient, input: FinishSourceRunInput) {
  const { rowsSeen, rowsAccepted } = validateFinishInput(input);
  return client.$transaction(async (transaction) => {
    const run = await loadOwnedRun(transaction, input);
    const updated = await transaction.phenomenaSourceRun.updateMany({ where: { id: input.runId, status: 'CLAIMED', leaseToken: input.leaseToken }, data: { status: input.outcome, leaseToken: null, leaseExpiresAt: null, finishedAt: input.now, rowsSeen, rowsAccepted, failureCode: input.failureCode ?? null, summary: (input.summary ?? null) as Prisma.InputJsonValue } });
    if (updated.count !== 1) throw new PhenomenaSourceError('LEASE_LOST', 'Source run changed concurrently; completion was not applied');
    await transaction.phenomenaSourceDefinition.update({ where: { id: run.sourceDefinitionId }, data: { nextRunAt: nextRunAt(input, run.attempt, run.sourceDefinition.cadenceSeconds, run.sourceDefinition.maxAttempts), lastAttemptAt: input.now, lastSuccessAt: input.outcome === 'SUCCEEDED' ? input.now : undefined, lastErrorCode: input.outcome === 'SUCCEEDED' ? null : input.failureCode ?? 'CANCELLED' } });
    return transaction.phenomenaSourceRun.findUniqueOrThrow({ where: { id: input.runId } });
  });
}

export const withPhenomenaPhase5Transaction = <T>(client: PhenomenaPhase5TransactionalClient, work: (transaction: PhenomenaPhase5RepositoryClient) => Promise<T>) => client.$transaction(work);
