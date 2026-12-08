import { z } from 'zod';
import { hashStable } from '../phase1/contracts';
import type { PhenomenaSourceAdapterKind, PhenomenaSourceRunStatus, PhenomenaSourceRunTrigger } from '@/lib/prisma';

export const PHASE5_LIMITS = Object.freeze({
  minCadenceSeconds: 60,
  maxCadenceSeconds: 365 * 24 * 60 * 60,
  minStaleAfterSeconds: 60,
  maxStaleAfterSeconds: 2 * 365 * 24 * 60 * 60,
  minLeaseSeconds: 30,
  maxLeaseSeconds: 60 * 60,
  minAttempts: 1,
  maxAttempts: 10,
  maxQueueBatch: 100,
  maxSummaryBytes: 16 * 1024,
});

export const PHENOMENA_SOURCE_ADAPTERS = ['LOCAL_REPLAY', 'HTTP_CSV', 'HTTP_GEOJSON', 'CITY2GRAPH_ASYNC'] as const;
export type PhenomenaSourceAdapter = (typeof PHENOMENA_SOURCE_ADAPTERS)[number];
export const PHENOMENA_SOURCE_TRIGGERS = ['SCHEDULED', 'MANUAL', 'RETRY'] as const;
export const PHENOMENA_SOURCE_RUN_STATUSES = ['QUEUED', 'CLAIMED', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const;

const slug = z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
const boundedName = z.string().min(1).max(240).refine((value) => new TextEncoder().encode(value).byteLength <= 240, 'Name exceeds byte budget');

function validEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

export const sourceDefinitionSchema = z.object({
  datasetId: z.string().min(1).max(64),
  slug,
  name: boundedName,
  adapterKind: z.enum(PHENOMENA_SOURCE_ADAPTERS),
  endpointUrl: z.url().max(2048).optional(),
  cadenceSeconds: z.number().int().min(PHASE5_LIMITS.minCadenceSeconds).max(PHASE5_LIMITS.maxCadenceSeconds),
  staleAfterSeconds: z.number().int().min(PHASE5_LIMITS.minStaleAfterSeconds).max(PHASE5_LIMITS.maxStaleAfterSeconds),
  maxAttempts: z.number().int().min(PHASE5_LIMITS.minAttempts).max(PHASE5_LIMITS.maxAttempts).default(3),
  enabled: z.boolean().default(true),
}).superRefine((source, context) => {
  const remote = source.adapterKind !== 'LOCAL_REPLAY';
  if (remote && !source.endpointUrl) context.addIssue({ code: 'custom', path: ['endpointUrl'], message: 'A deferred remote adapter requires an HTTPS endpoint' });
  if (!remote && source.endpointUrl) context.addIssue({ code: 'custom', path: ['endpointUrl'], message: 'Local replay cannot persist a remote endpoint' });
  if (source.endpointUrl && !validEndpoint(source.endpointUrl)) context.addIssue({ code: 'custom', path: ['endpointUrl'], message: 'Endpoint must be HTTPS without credentials or fragments' });
  if (source.staleAfterSeconds < source.cadenceSeconds) context.addIssue({ code: 'custom', path: ['staleAfterSeconds'], message: 'Stale-after must be at least one cadence' });
});
export type SourceDefinitionInput = z.input<typeof sourceDefinitionSchema>;
export type ParsedSourceDefinition = z.output<typeof sourceDefinitionSchema>;

export class PhenomenaSourceError extends Error {
  constructor(public readonly code: 'INVALID_SOURCE' | 'PROVIDER_DEFERRED' | 'LEASE_LOST' | 'RUN_NOT_FOUND' | 'INVALID_TRANSITION' | 'PUBLIC_POLICY', message: string) {
    super(message);
    this.name = 'PhenomenaSourceError';
  }
}

export function assertPublicClassification(classification: string): void {
  if (classification !== 'PUBLIC_NON_PERSONAL') throw new PhenomenaSourceError('PUBLIC_POLICY', 'Only public non-personal sources are enabled in Phase 5');
}

const transitions: Record<PhenomenaSourceRunStatus, readonly PhenomenaSourceRunStatus[]> = {
  QUEUED: ['CLAIMED', 'CANCELLED'],
  CLAIMED: ['SUCCEEDED', 'FAILED', 'CANCELLED'],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};

export function assertSourceRunTransition(from: PhenomenaSourceRunStatus, to: PhenomenaSourceRunStatus): void {
  if (!transitions[from].includes(to)) throw new PhenomenaSourceError('INVALID_TRANSITION', `Source run cannot transition from ${from} to ${to}`);
}

export function sourceIdempotencyKey(sourceDefinitionId: string, scheduledFor: Date, trigger: PhenomenaSourceRunTrigger): string {
  return hashStable({ sourceDefinitionId, scheduledFor: scheduledFor.toISOString(), trigger }).slice(0, 192);
}

export function retryDelaySeconds(attempt: number, cadenceSeconds: number): number {
  if (!Number.isSafeInteger(attempt) || attempt < 1) throw new PhenomenaSourceError('INVALID_SOURCE', 'Retry attempt must be a positive integer');
  return Math.min(PHASE5_LIMITS.maxStaleAfterSeconds, Math.max(PHASE5_LIMITS.minCadenceSeconds, cadenceSeconds) * (2 ** Math.min(attempt - 1, 10)));
}

export function retryAt(now: Date, attempt: number, cadenceSeconds: number): Date {
  return new Date(now.getTime() + retryDelaySeconds(attempt, cadenceSeconds) * 1000);
}

export type FreshnessState = 'FRESH' | 'STALE' | 'UNKNOWN';
export function freshnessState(input: { lastSuccessAt: Date | null; staleAfterSeconds: number; now: Date }): FreshnessState {
  if (!input.lastSuccessAt) return 'UNKNOWN';
  return input.now.getTime() - input.lastSuccessAt.getTime() <= input.staleAfterSeconds * 1000 ? 'FRESH' : 'STALE';
}

export function freshnessDecision(input: { lastSuccessAt: Date | null; lastErrorCode: string | null; staleAfterSeconds: number; now: Date; staleIfError: boolean }): { state: FreshnessState; usable: boolean; disclosedError: string | null } {
  const state = freshnessState(input);
  return { state, usable: state === 'FRESH' || (state === 'STALE' && input.staleIfError && input.lastSuccessAt !== null), disclosedError: input.lastErrorCode };
}

export function deferredProvider(adapterKind: PhenomenaSourceAdapter): never {
  throw new PhenomenaSourceError('PROVIDER_DEFERRED', `${adapterKind} requires an approved worker/provider boundary`);
}

export function assertSummaryBytes(summary: unknown): void {
  const bytes = new TextEncoder().encode(JSON.stringify(summary ?? null)).byteLength;
  if (bytes > PHASE5_LIMITS.maxSummaryBytes) throw new PhenomenaSourceError('INVALID_SOURCE', 'Run summary exceeds the Phase 5 byte budget');
}

export type Phase5SourceAdapterKind = PhenomenaSourceAdapterKind;
